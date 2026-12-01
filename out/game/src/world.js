// The simulation of Emberfall Vale: a seeded top-down survival world.
// Pure logic, no DOM: the same seed and the same inputs always give the
// same world, so the game is deterministic at its fixed 1/60 s step and the
// screenshot scenes can replay it exactly.
//
// The loop: gather wood, stone and food from the vale in daylight, spend
// them on a campfire, a spear and a torch, and live through the nights,
// when gloom wolves and thorn brutes come out of the dark. Hunger falls
// all the time; a campfire heals you and holds the wolves back; dawn pays
// you for every night you survive.

import { CRAFT, CREATURE, CYCLE, FIRE, NODE, PALETTE, PLAYER, WEATHER, WORLD } from './config.js';

export const EVENT_NONE = 0;
export const EVENT_PICKUP = 1;
export const EVENT_HIT = 2;
export const EVENT_KILL = 4;
export const EVENT_CRAFT = 8;
export const EVENT_EAT = 16;
export const EVENT_OVER = 32;
export const EVENT_DAWN = 64;
export const EVENT_NIGHT = 128;
export const EVENT_DENIED = 256;
export const EVENT_FEED = 512;
export const EVENT_CHOP = 1024;

const TAU = Math.PI * 2;

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function createWorld(random) {
  const cols = Math.floor(WORLD.width / WORLD.tile);
  const rows = Math.floor(WORLD.height / WORLD.tile);
  const state = {
    random,
    time: 0, // total seconds simulated (drives flicker, rain, drift)
    day: 1,
    clock: 8, // seconds into the day+night cycle; day starts in the morning
    raining: false,
    rainUntil: 0,
    score: 0,
    kills: 0,
    gathered: 0,
    over: false,
    overReason: '',
    player: null,
    nodes: [],
    creatures: [],
    fires: [],
    particles: [],
    floaters: [],
    messages: [],
    tiles: [],
    spawnQueue: [],
    spawnTimer: 0,
    nightAnnounced: false,
  };

  function tileAt(x, y) {
    const c = clamp(Math.floor(x / WORLD.tile), 0, cols - 1);
    const r = clamp(Math.floor(y / WORLD.tile), 0, rows - 1);
    return state.tiles[r * cols + c];
  }

  function makeTiles() {
    // A pond in the north-west and a dry clearing in the south-east, the
    // rest grass with seeded patches.
    const pond = { x: 560, y: 420, rx: 300, ry: 190 };
    const dry = { x: 2050, y: 1350, rx: 260, ry: 170 };
    state.tiles = new Array(cols * rows);
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const x = c * WORLD.tile + WORLD.tile / 2;
        const y = r * WORLD.tile + WORLD.tile / 2;
        const inPond = ((x - pond.x) / pond.rx) ** 2 + ((y - pond.y) / pond.ry) ** 2 < 1;
        const inDry = ((x - dry.x) / dry.rx) ** 2 + ((y - dry.y) / dry.ry) ** 2 < 1;
        const roll = random();
        state.tiles[r * cols + c] = inPond ? 'water' : inDry ? 'dry' : roll < 0.55 ? 'grass' : roll < 0.85 ? 'grass2' : 'dirt';
      }
    }
  }

  function scatter(kind, count, minSpawnDist) {
    const spec = NODE[kind];
    let placed = 0;
    let tries = 0;
    while (placed < count && tries < count * 40) {
      tries += 1;
      const x = 90 + random() * (WORLD.width - 180);
      const y = 90 + random() * (WORLD.height - 180);
      const cx = WORLD.width / 2;
      const cy = WORLD.height / 2;
      if (dist(x, y, cx, cy) < minSpawnDist) continue;
      if (tileAt(x, y) === 'water') continue;
      let clear = true;
      for (const n of state.nodes) {
        if (dist(x, y, n.x, n.y) < 110) {
          clear = false;
          break;
        }
      }
      if (!clear) continue;
      state.nodes.push({
        kind,
        x,
        y,
        hp: spec.hp,
        maxHp: spec.hp,
        radius: spec.radius,
        regrow: 0,
        sway: random() * TAU,
      });
      placed += 1;
    }
  }

  function reset() {
    state.time = 0;
    state.day = 1;
    state.clock = 8;
    state.raining = false;
    state.rainUntil = 0;
    state.score = 0;
    state.kills = 0;
    state.gathered = 0;
    state.over = false;
    state.overReason = '';
    state.nodes = [];
    state.creatures = [];
    state.fires = [];
    state.particles = [];
    state.floaters = [];
    state.messages = [];
    state.spawnQueue = [];
    state.spawnTimer = 0;
    state.nightAnnounced = false;
    makeTiles();
    scatter('tree', 30, 160);
    scatter('rock', 18, 160);
    scatter('bush', 16, 140);
    state.player = {
      x: WORLD.width / 2,
      y: WORLD.height / 2,
      health: PLAYER.maxHealth,
      hunger: PLAYER.maxHunger,
      wood: 0,
      stone: 0,
      food: 1,
      hasSpear: false,
      hasTorch: false,
      faceX: 0,
      faceY: -1,
      swingCooldown: 0,
      swingAnim: 0,
      hurtCooldown: 0,
      sinceHurt: 99,
      moving: false,
    };
    say('Day 1 — gather wood, stone and berries before dark.', 6);
  }

  function say(text, seconds) {
    state.messages.push({ text, until: state.time + seconds });
  }

  function addParticles(x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const a = random() * TAU;
      const v = speed * (0.4 + random() * 0.8);
      state.particles.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 30,
        life: 0.5 + random() * 0.5,
        age: 0,
        color,
        size: 2 + random() * 3,
      });
    }
    if (state.particles.length > 240) state.particles.splice(0, state.particles.length - 240);
  }

  function addFloater(x, y, text, color) {
    state.floaters.push({ x, y, text, color: color || PALETTE.text, age: 0, life: 1.4 });
  }

  function isNight() {
    return state.clock >= CYCLE.dayLength;
  }

  function cycleLength() {
    return CYCLE.dayLength + CYCLE.nightLength;
  }

  /** 0 in full daylight, 1 in the deep of night. */
  function darkness() {
    const d = CYCLE.dayLength;
    const n = CYCLE.nightLength;
    const c = state.clock;
    if (c < d - 8) return 0;
    if (c < d) return (c - (d - 8)) / 8 * 0.55;
    if (c < d + 6) return 0.55 + ((c - d) / 6) * 0.45;
    if (c < d + n - 6) return 1;
    return 1 - ((c - (d + n - 6)) / 6) * 1;
  }

  function lightRadius() {
    return (state.player.hasTorch ? 230 : 150) * (state.raining ? 0.85 : 1);
  }

  function nearestFire(x, y) {
    let best = null;
    let bestD = Infinity;
    for (const f of state.fires) {
      const d = dist(x, y, f.x, f.y);
      if (d < bestD) {
        bestD = d;
        best = f;
      }
    }
    return best ? { fire: best, dist: bestD } : null;
  }

  function tryCraft(kind) {
    const recipe = CRAFT[kind];
    const p = state.player;
    if (!recipe) return EVENT_DENIED;
    if (kind === 'spear' && p.hasSpear) return EVENT_DENIED;
    if (kind === 'torch' && p.hasTorch) return EVENT_DENIED;
    if (p.wood < recipe.wood || p.stone < recipe.stone || p.food < recipe.food) return EVENT_DENIED;
    p.wood -= recipe.wood;
    p.stone -= recipe.stone;
    p.food -= recipe.food;
    if (kind === 'campfire') {
      const fx = clamp(p.x + p.faceX * 56, 60, WORLD.width - 60);
      const fy = clamp(p.y + p.faceY * 56, 60, WORLD.height - 60);
      state.fires.push({ x: fx, y: fy, fuel: FIRE.burnSeconds, born: state.time });
      say('Campfire lit — it heals you and holds the wolves back.', 5);
    } else if (kind === 'spear') {
      p.hasSpear = true;
      say('Ember Spear crafted — your swings hit harder and further.', 5);
    } else {
      p.hasTorch = true;
      say('Pine Torch lit — the dark shrinks back around you.', 5);
    }
    addParticles(p.x, p.y, PALETTE.gold, 14, 90);
    return EVENT_CRAFT;
  }

  function tryEat() {
    const p = state.player;
    if (p.food <= 0) return EVENT_DENIED;
    if (p.hunger >= PLAYER.maxHunger) return EVENT_DENIED;
    p.food -= 1;
    p.hunger = Math.min(PLAYER.maxHunger, p.hunger + PLAYER.eatRestore);
    p.health = Math.min(PLAYER.maxHealth, p.health + 4);
    addFloater(p.x, p.y - 26, '+food', '#f2a33c');
    return EVENT_EAT;
  }

  function tryFeed() {
    const p = state.player;
    const near = nearestFire(p.x, p.y);
    if (!near || near.dist > 110 || p.wood < FIRE.feedWood) return EVENT_DENIED;
    p.wood -= FIRE.feedWood;
    near.fire.fuel += FIRE.feedSeconds;
    addParticles(near.fire.x, near.fire.y, PALETTE.fireCore, 12, 70);
    say('You feed the fire. It will burn longer.', 3);
    return EVENT_FEED;
  }

  function swingAt(aimX, aimY) {
    const p = state.player;
    if (p.swingCooldown > 0) return EVENT_NONE;
    p.swingCooldown = PLAYER.swingCooldown;
    p.swingAnim = 0.28;
    const dx = aimX - p.x;
    const dy = aimY - p.y;
    const aimLen = Math.hypot(dx, dy) || 1;
    const ax = dx / aimLen;
    const ay = dy / aimLen;
    p.faceX = ax;
    p.faceY = ay;
    const range = p.hasSpear ? PLAYER.swingRange + 26 : PLAYER.swingRange;
    const damage = p.hasSpear ? PLAYER.spearDamage : PLAYER.axeDamage;

    let best = null;
    let bestScore = Infinity;
    function consider(x, y, radius, kind, ref) {
      const d = dist(p.x, p.y, x, y) - radius;
      if (d > range) return;
      const tx = (x - p.x) / (Math.hypot(x - p.x, y - p.y) || 1);
      const ty = (y - p.y) / (Math.hypot(x - p.x, y - p.y) || 1);
      const dot = tx * ax + ty * ay;
      if (dot < Math.cos(PLAYER.swingArc)) return;
      const score = d - dot * 20;
      if (score < bestScore) {
        bestScore = score;
        best = { kind, ref };
      }
    }
    for (const n of state.nodes) {
      if (n.hp > 0) consider(n.x, n.y, n.radius, 'node', n);
    }
    for (const c of state.creatures) {
      if (!c.fleeing) consider(c.x, c.y, c.radius, 'creature', c);
    }
    if (!best) return EVENT_NONE;

    if (best.kind === 'node') {
      const n = best.ref;
      const spec = NODE[n.kind];
      n.hp -= 1;
      addParticles(n.x, n.y - 10, n.kind === 'tree' ? '#7a9a4a' : n.kind === 'rock' ? '#b9b9c0' : '#c94f5e', 8, 80);
      if (n.hp <= 0) {
        n.regrow = spec.regrow;
        p.wood += spec.wood;
        p.stone += spec.stone;
        p.food += spec.food;
        state.gathered += spec.wood + spec.stone + spec.food;
        state.score += spec.points;
        const got = spec.wood ? `+${spec.wood} wood` : spec.stone ? `+${spec.stone} stone` : `+${spec.food} food`;
        addFloater(n.x, n.y - 30, got, '#ffd23e');
        addParticles(n.x, n.y, '#ffd23e', 10, 100);
        return EVENT_PICKUP;
      }
      return EVENT_CHOP;
    }

    const c = best.ref;
    const spec = CREATURE[c.kind];
    c.hp -= damage;
    const kb = 140;
    c.x += ax * kb * 0.12;
    c.y += ay * kb * 0.12;
    c.x = clamp(c.x, 30, WORLD.width - 30);
    c.y = clamp(c.y, 30, WORLD.height - 30);
    addParticles(c.x, c.y, '#e5534b', 8, 110);
    if (c.hp <= 0) {
      c.dead = true;
      state.kills += 1;
      state.score += spec.score;
      addParticles(c.x, c.y, '#c9c9d4', 16, 130);
      addFloater(c.x, c.y - 24, `+${spec.score}`, '#ffd23e');
      if (random() < 0.5) {
        p.food += 1;
        addFloater(c.x, c.y - 44, '+1 food', '#f2a33c');
      }
      return EVENT_KILL;
    }
    return EVENT_HIT;
  }

  function hurtPlayer(amount) {
    const p = state.player;
    if (p.hurtCooldown > 0 || state.over) return EVENT_NONE;
    p.health -= amount;
    p.hurtCooldown = PLAYER.hurtCooldown;
    p.sinceHurt = 0;
    addParticles(p.x, p.y, '#e5534b', 10, 120);
    if (p.health <= 0) {
      p.health = 0;
      state.over = true;
      state.overReason = 'The vale keeps what it takes.';
      return EVENT_OVER;
    }
    return EVENT_HIT;
  }

  function planNightSpawns() {
    const wolves = Math.min(3 + state.day * 2, 11);
    const brutes = state.day >= 2 ? Math.min(state.day - 1, 4) : 0;
    state.spawnQueue = [];
    for (let i = 0; i < wolves; i += 1) state.spawnQueue.push('wolf');
    for (let i = 0; i < brutes; i += 1) state.spawnQueue.push('brute');
    // Shuffle the queue with the seeded rng.
    for (let i = state.spawnQueue.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      const t = state.spawnQueue[i];
      state.spawnQueue[i] = state.spawnQueue[j];
      state.spawnQueue[j] = t;
    }
    state.spawnTimer = 0;
  }

  function spawnCreature(kind) {
    const spec = CREATURE[kind];
    const p = state.player;
    const angle = random() * TAU;
    const r = 620 + random() * 260;
    const x = clamp(p.x + Math.cos(angle) * r, 50, WORLD.width - 50);
    const y = clamp(p.y + Math.sin(angle) * r, 50, WORLD.height - 50);
    state.creatures.push({
      kind,
      x,
      y,
      hp: spec.hp,
      maxHp: spec.hp,
      speed: spec.speed * (0.9 + random() * 0.2),
      radius: spec.radius,
      attackCooldown: 0,
      fleeing: false,
      fleeTimer: 0,
      wobble: random() * TAU,
    });
  }

  function stepCreatures(dt) {
    const p = state.player;
    for (const c of state.creatures) {
      if (c.dead) continue;
      c.attackCooldown -= dt;
      c.wobble += dt * 3;
      if (c.fleeing) {
        const dx = c.x - p.x;
        const dy = c.y - p.y;
        const len = Math.hypot(dx, dy) || 1;
        c.x += (dx / len) * c.speed * 1.4 * dt;
        c.y += (dy / len) * c.speed * 1.4 * dt;
        c.fleeTimer -= dt;
        if (c.fleeTimer <= 0 || c.x < 20 || c.x > WORLD.width - 20 || c.y < 20 || c.y > WORLD.height - 20) c.dead = true;
        continue;
      }
      let dx = p.x - c.x;
      let dy = p.y - c.y;
      let len = Math.hypot(dx, dy) || 1;
      // Wolves will not step inside a campfire's circle: skirt around it.
      for (const f of state.fires) {
        const fd = dist(c.x, c.y, f.x, f.y);
        if (fd < FIRE.radius + 26) {
          const push = (FIRE.radius + 26 - fd) / (FIRE.radius + 26);
          dx += ((c.x - f.x) / (fd || 1)) * push * len * 2.2;
          dy += ((c.y - f.y) / (fd || 1)) * push * len * 2.2;
          len = Math.hypot(dx, dy) || 1;
        }
      }
      const wob = Math.sin(c.wobble) * 0.35;
      const nx = dx / len;
      const ny = dy / len;
      const mx = nx - ny * wob;
      const my = ny + nx * wob;
      const ml = Math.hypot(mx, my) || 1;
      c.x += (mx / ml) * c.speed * dt;
      c.y += (my / ml) * c.speed * dt;
      c.x = clamp(c.x, 30, WORLD.width - 30);
      c.y = clamp(c.y, 30, WORLD.height - 30);
      // A campfire's circle is a hard line: no creature steps inside it.
      for (const f of state.fires) {
        if (f.fuel <= 0) continue;
        const fd = dist(c.x, c.y, f.x, f.y);
        if (fd < FIRE.radius) {
          const pushOut = FIRE.radius - fd;
          const ux = fd > 0.01 ? (c.x - f.x) / fd : 1;
          const uy = fd > 0.01 ? (c.y - f.y) / fd : 0;
          c.x += ux * pushOut;
          c.y += uy * pushOut;
        }
      }
      if (len < c.radius + PLAYER.radius + 6 && c.attackCooldown <= 0) {
        c.attackCooldown = CREATURE[c.kind].attackCooldown;
        const ev = hurtPlayer(CREATURE[c.kind].damage);
        if (ev === EVENT_OVER) return EVENT_OVER;
        if (ev === EVENT_HIT) {
          // Shove the player a step back from the bite.
          p.x = clamp(p.x + nx * 14, 30, WORLD.width - 30);
          p.y = clamp(p.y + ny * 14, 30, WORLD.height - 30);
        }
      }
    }
    state.creatures = state.creatures.filter((c) => !c.dead);
    return EVENT_NONE;
  }

  function step(dt, input, attract) {
    let events = EVENT_NONE;
    state.time += dt;

    // Ambient particles and floaters always tick, even on the title screen.
    for (const pt of state.particles) {
      pt.age += dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 40 * dt;
    }
    state.particles = state.particles.filter((pt) => pt.age < pt.life);
    for (const f of state.floaters) {
      f.age += dt;
      f.y -= 26 * dt;
    }
    state.floaters = state.floaters.filter((f) => f.age < f.life);
    state.messages = state.messages.filter((m) => m.until > state.time);

    if (attract || state.over) {
      // The title screen and the game-over screen watch a living world.
      if (state.over) return events;
      return events;
    }

    const p = state.player;
    p.swingCooldown = Math.max(0, p.swingCooldown - dt);
    p.swingAnim = Math.max(0, p.swingAnim - dt);
    p.hurtCooldown = Math.max(0, p.hurtCooldown - dt);
    p.sinceHurt += dt;

    // --- clock, dawn and nightfall ---
    const wasNight = isNight();
    state.clock += dt;
    if (state.clock >= cycleLength()) {
      state.clock -= cycleLength();
      state.day += 1;
      state.score += CYCLE.dawnScore;
      events |= EVENT_DAWN;
      say(`Day ${state.day} — you survived the night. +${CYCLE.dawnScore}`, 6);
      for (const c of state.creatures) {
        c.fleeing = true;
        c.fleeTimer = 4;
      }
      state.raining = random() < WEATHER.rainChance;
      state.rainUntil = state.time + 20 + random() * 40;
      if (state.raining) say('Rain moves in over the vale.', 4);
    }
    const nightNow = isNight();
    if (nightNow && !wasNight) {
      events |= EVENT_NIGHT;
      state.nightAnnounced = true;
      planNightSpawns();
      say('Night falls — something stirs in the dark.', 6);
    }
    if (state.raining && state.time > state.rainUntil) state.raining = false;

    // --- night spawns ---
    if (nightNow && state.spawnQueue.length > 0) {
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0) {
        state.spawnTimer = 1.6;
        spawnCreature(state.spawnQueue.shift());
      }
    }

    // --- input: move, swing, eat, feed, craft ---
    const mx = input && input.mx ? input.mx : 0;
    const my = input && input.my ? input.my : 0;
    let vx = 0;
    let vy = 0;
    if (mx !== 0 || my !== 0) {
      const len = Math.hypot(mx, my);
      vx = (mx / len) * PLAYER.speed;
      vy = (my / len) * PLAYER.speed;
      p.faceX = mx / len;
      p.faceY = my / len;
      p.moving = true;
    } else {
      p.moving = false;
    }
    if (tileAt(p.x, p.y) === 'water') {
      vx *= 0.55;
      vy *= 0.55;
    }
    p.x = clamp(p.x + vx * dt, 30, WORLD.width - 30);
    p.y = clamp(p.y + vy * dt, 30, WORLD.height - 30);
    // Standing still, the survivor faces where they aim (the mouse, or the
    // pilot's target) rather than where they last walked.
    if (!p.moving && input && input.aimX !== undefined && input.aimY !== undefined) {
      const ax = input.aimX - p.x;
      const ay = input.aimY - p.y;
      const alen = Math.hypot(ax, ay);
      if (alen > 4) {
        p.faceX = ax / alen;
        p.faceY = ay / alen;
      }
    }
    // Solid nodes push the player out.
    for (const n of state.nodes) {
      if (n.hp <= 0 || !NODE[n.kind].solid) continue;
      const d = dist(p.x, p.y, n.x, n.y);
      const min = n.radius + PLAYER.radius - 4;
      if (d < min && d > 0.01) {
        p.x = n.x + ((p.x - n.x) / d) * min;
        p.y = n.y + ((p.y - n.y) / d) * min;
      }
    }

    if (input) {
      if (input.swing) {
        const ev = swingAt(input.aimX ?? p.x + p.faceX * 80, input.aimY ?? p.y + p.faceY * 80);
        events |= ev;
        if (ev === EVENT_OVER) return events;
      }
      if (input.eat) events |= tryEat();
      if (input.feed) events |= tryFeed();
      if (input.craft) events |= tryCraft(input.craft);
    }

    // --- hunger, health, fires ---
    p.hunger = Math.max(0, p.hunger - PLAYER.hungerDrain * dt);
    if (p.hunger <= 0) {
      p.health -= PLAYER.starveDamage * dt;
      if (p.health <= 0) {
        p.health = 0;
        state.over = true;
        state.overReason = 'Hunger took you before the dark did.';
        return events | EVENT_OVER;
      }
    } else if (p.hunger > 50 && p.sinceHurt > PLAYER.regenDelay) {
      p.health = Math.min(PLAYER.maxHealth, p.health + PLAYER.regenRate * dt);
    }
    for (const f of state.fires) {
      f.fuel -= dt;
      if (f.fuel <= 0) continue;
      if (dist(p.x, p.y, f.x, f.y) < FIRE.radius) {
        p.health = Math.min(PLAYER.maxHealth, p.health + PLAYER.fireRegenRate * dt);
      }
    }
    const beforeFires = state.fires.length;
    state.fires = state.fires.filter((f) => f.fuel > 0);
    if (state.fires.length < beforeFires) say('A campfire has burned out.', 4);

    // --- nodes regrow ---
    for (const n of state.nodes) {
      if (n.hp <= 0) {
        n.regrow -= dt;
        if (n.regrow <= 0) {
          n.hp = NODE[n.kind].hp;
          n.maxHp = NODE[n.kind].hp;
        }
      }
    }

    // --- creatures ---
    const cev = stepCreatures(dt);
    events |= cev;
    if (state.over) return events | EVENT_OVER;

    return events;
  }

  reset();

  return {
    state,
    reset,
    step,
    isNight,
    darkness,
    lightRadius,
    tileAt,
    cols,
    rows,
  };
}
