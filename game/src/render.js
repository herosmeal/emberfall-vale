// The renderer: everything the player sees, painted on one canvas.
// The world is drawn through a camera that follows the player; the HUD is
// painted in the same art so the screenshots carry it. Night is a darkness
// layer with light cut out around the player and every campfire.

import { CRAFT, FIRE, NODE, PALETTE, PLAYER, VIEW, WORLD } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const TAU = Math.PI * 2;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function bar(ctx, x, y, w, h, frac, fill, label, text) {
  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
  roundRect(ctx, x, y, w, h, 5);
  ctx.fill();
  ctx.fillStyle = fill;
  const inner = Math.max(0, Math.min(1, frac)) * (w - 4);
  if (inner > 0) {
    roundRect(ctx, x + 2, y + 2, inner, h - 4, 4);
    ctx.fill();
  }
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 13px ' + 'system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 8, y + h / 2 + 0.5);
  ctx.textAlign = 'right';
  ctx.fillText(text, x + w - 8, y + h / 2 + 0.5);
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const lightCanvas = document.createElement('canvas');
  const lightCtx = lightCanvas.getContext('2d');
  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;
  let lastCam = { x: 0, y: 0 };

  /** Convert a point in canvas CSS pixels to world coordinates. */
  function toWorld(cssX, cssY) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const viewX = (cssX * dpr - offsetX) / scale;
    const viewY = (cssY * dpr - offsetY) / scale;
    return { x: lastCam.x + viewX, y: lastCam.y + viewY };
  }

  function resize() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    scale = Math.min(canvas.width / VIEW.width, canvas.height / VIEW.height);
    offsetX = (canvas.width - VIEW.width * scale) / 2;
    offsetY = (canvas.height - VIEW.height * scale) / 2;
    lightCanvas.width = canvas.width;
    lightCanvas.height = canvas.height;
  }

  function drawGround(world, cam) {
    const s = world.state;
    const tile = WORLD.tile;
    const c0 = Math.max(0, Math.floor(cam.x / tile));
    const c1 = Math.min(world.cols - 1, Math.floor((cam.x + VIEW.width) / tile));
    const r0 = Math.max(0, Math.floor(cam.y / tile));
    const r1 = Math.min(world.rows - 1, Math.floor((cam.y + VIEW.height) / tile));
    for (let r = r0; r <= r1; r += 1) {
      for (let c = c0; c <= c1; c += 1) {
        const kind = s.tiles[r * world.cols + c];
        const x = c * tile;
        const y = r * tile;
        if (kind === 'water') {
          const shimmer = 0.5 + 0.5 * Math.sin(s.time * 1.3 + c * 1.7 + r * 2.3);
          ctx.fillStyle = shimmer > 0.6 ? PALETTE.water : PALETTE.waterDeep;
          ctx.fillRect(x, y, tile, tile);
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
          ctx.beginPath();
          ctx.moveTo(x + 8, y + tile / 2 + Math.sin(s.time + c) * 3);
          ctx.lineTo(x + tile - 8, y + tile / 2 + Math.sin(s.time + c) * 3);
          ctx.stroke();
        } else if (kind === 'dry') {
          ctx.fillStyle = PALETTE.grassDry;
          ctx.fillRect(x, y, tile, tile);
        } else if (kind === 'dirt') {
          ctx.fillStyle = PALETTE.dirt;
          ctx.fillRect(x, y, tile, tile);
        } else {
          ctx.fillStyle = kind === 'grass2' ? PALETTE.grassB : PALETTE.grassA;
          ctx.fillRect(x, y, tile, tile);
        }
        // Specks of texture so the ground is not flat colour.
        if (kind !== 'water' && ((c * 7 + r * 13) % 5 === 0)) {
          ctx.fillStyle = 'rgba(0, 0, 0, 0.10)';
          ctx.fillRect(x + 12 + ((c * 11) % 30), y + 10 + ((r * 17) % 34), 5, 3);
        }
      }
    }
  }

  function drawNode(n, t) {
    if (n.kind === 'tree') {
      const sway = Math.sin(t * 0.9 + n.sway) * 3;
      ctx.fillStyle = PALETTE.treeTrunk;
      ctx.fillRect(n.x - 5, n.y - 6, 10, 22);
      if (n.hp > 0) {
        ctx.fillStyle = PALETTE.treeLeaf;
        ctx.beginPath();
        ctx.arc(n.x + sway, n.y - 26, 24, 0, TAU);
        ctx.arc(n.x - 14 + sway, n.y - 12, 16, 0, TAU);
        ctx.arc(n.x + 14 + sway, n.y - 12, 16, 0, TAU);
        ctx.fill();
        ctx.fillStyle = PALETTE.treeLeafLight;
        ctx.beginPath();
        ctx.arc(n.x - 6 + sway, n.y - 30, 12, 0, TAU);
        ctx.fill();
      } else {
        ctx.fillStyle = PALETTE.treeTrunk;
        ctx.beginPath();
        ctx.arc(n.x, n.y - 4, 9, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#8a6a42';
        ctx.beginPath();
        ctx.arc(n.x, n.y - 6, 5, 0, TAU);
        ctx.fill();
      }
      if (n.hp > 0 && n.hp < n.maxHp) {
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(n.x - 16, n.y - 52, 32, 5);
        ctx.fillStyle = PALETTE.gold;
        ctx.fillRect(n.x - 15, n.y - 51, 30 * (n.hp / n.maxHp), 3);
      }
    } else if (n.kind === 'rock') {
      ctx.fillStyle = PALETTE.rockDark;
      ctx.beginPath();
      ctx.moveTo(n.x - 22, n.y + 8);
      ctx.lineTo(n.x - 14, n.y - 16);
      ctx.lineTo(n.x + 8, n.y - 20);
      ctx.lineTo(n.x + 22, n.y + 2);
      ctx.lineTo(n.x + 12, n.y + 12);
      ctx.lineTo(n.x - 12, n.y + 12);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = PALETTE.rock;
      ctx.beginPath();
      ctx.moveTo(n.x - 14, n.y - 14);
      ctx.lineTo(n.x + 6, n.y - 18);
      ctx.lineTo(n.x + 16, n.y - 2);
      ctx.lineTo(n.x - 4, n.y + 4);
      ctx.closePath();
      ctx.fill();
      if (n.hp <= 0) {
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.beginPath();
        ctx.arc(n.x, n.y + 4, 14, 0, TAU);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = PALETTE.bushLeaf;
      ctx.beginPath();
      ctx.arc(n.x - 10, n.y, 13, 0, TAU);
      ctx.arc(n.x + 10, n.y, 13, 0, TAU);
      ctx.arc(n.x, n.y - 10, 14, 0, TAU);
      ctx.fill();
      if (n.hp > 0) {
        ctx.fillStyle = PALETTE.berry;
        for (let i = 0; i < 5; i += 1) {
          const a = (i / 5) * TAU + n.sway;
          ctx.beginPath();
          ctx.arc(n.x + Math.cos(a) * 10, n.y - 6 + Math.sin(a) * 8, 3, 0, TAU);
          ctx.fill();
        }
      }
    }
  }

  function drawFire(f, t) {
    const flick = Math.sin(t * 9 + f.born) * 0.5 + Math.sin(t * 13.7 + f.born * 2) * 0.5;
    ctx.fillStyle = 'rgba(255, 140, 46, 0.16)';
    ctx.beginPath();
    ctx.arc(f.x, f.y, FIRE.lightRadius * 0.45, 0, TAU);
    ctx.fill();
    ctx.fillStyle = PALETTE.rockDark;
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * TAU;
      ctx.beginPath();
      ctx.arc(f.x + Math.cos(a) * 20, f.y + Math.sin(a) * 14, 5, 0, TAU);
      ctx.fill();
    }
    const h = 26 + flick * 5;
    ctx.fillStyle = PALETTE.fireOuter;
    ctx.beginPath();
    ctx.moveTo(f.x - 12, f.y);
    ctx.quadraticCurveTo(f.x - 8, f.y - h, f.x + flick * 2, f.y - h - 6);
    ctx.quadraticCurveTo(f.x + 9, f.y - h * 0.6, f.x + 12, f.y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.fireMid;
    ctx.beginPath();
    ctx.moveTo(f.x - 7, f.y);
    ctx.quadraticCurveTo(f.x - 4, f.y - h * 0.65, f.x, f.y - h * 0.8);
    ctx.quadraticCurveTo(f.x + 5, f.y - h * 0.4, f.x + 7, f.y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.fireCore;
    ctx.beginPath();
    ctx.arc(f.x, f.y - 4, 5 + flick, 0, TAU);
    ctx.fill();
    if (f.fuel < 30) {
      ctx.fillStyle = PALETTE.text;
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('fire dying — press E nearby to feed it', f.x, f.y - 42);
    }
  }

  function drawCreature(c, t) {
    const spec = c.kind === 'brute' ? PALETTE.brute : PALETTE.wolf;
    const dark = c.kind === 'brute' ? PALETTE.bruteDark : PALETTE.wolfDark;
    const bob = Math.sin(t * 10 + c.wobble) * 2;
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.ellipse(c.x, c.y + bob, c.radius + 6, c.radius * 0.72, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = spec;
    ctx.beginPath();
    ctx.ellipse(c.x, c.y - 2 + bob, c.radius + 2, c.radius * 0.62, 0, 0, TAU);
    ctx.fill();
    // Head toward the player is drawn at the creature's front (left here;
    // the renderer does not track facing, the body reads as a prowling shape).
    ctx.fillStyle = spec;
    ctx.beginPath();
    ctx.arc(c.x - c.radius * 0.7, c.y - 6 + bob, c.radius * 0.55, 0, TAU);
    ctx.fill();
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.moveTo(c.x - c.radius - 4, c.y - 16 + bob);
    ctx.lineTo(c.x - c.radius + 2, c.y - 28 + bob);
    ctx.lineTo(c.x - c.radius + 10, c.y - 15 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(c.x - c.radius + 10, c.y - 16 + bob);
    ctx.lineTo(c.x - c.radius + 16, c.y - 28 + bob);
    ctx.lineTo(c.x - c.radius + 22, c.y - 14 + bob);
    ctx.closePath();
    ctx.fill();
    if (c.kind === 'brute') {
      ctx.fillStyle = '#d8c9a0';
      ctx.beginPath();
      ctx.moveTo(c.x - 8, c.y - c.radius - 2 + bob);
      ctx.lineTo(c.x - 2, c.y - c.radius - 16 + bob);
      ctx.lineTo(c.x + 4, c.y - c.radius - 2 + bob);
      ctx.closePath();
      ctx.fill();
    }
    // A pale rim so the creature reads against the dark ground at night.
    ctx.strokeStyle = 'rgba(220, 225, 255, 0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(c.x, c.y - 2 + bob, c.radius + 2, c.radius * 0.62, 0, 0, TAU);
    ctx.stroke();
    // Eyes glow at night.
    ctx.fillStyle = 'rgba(255, 106, 85, 0.25)';
    ctx.beginPath();
    ctx.arc(c.x - c.radius * 0.85, c.y - 8 + bob, 6, 0, TAU);
    ctx.arc(c.x - c.radius * 0.45, c.y - 8 + bob, 6, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ff6a55';
    ctx.beginPath();
    ctx.arc(c.x - c.radius * 0.85, c.y - 8 + bob, 3.2, 0, TAU);
    ctx.arc(c.x - c.radius * 0.45, c.y - 8 + bob, 3.2, 0, TAU);
    ctx.fill();
    if (c.hp < c.maxHp) {
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(c.x - 20, c.y - c.radius - 16, 40, 5);
      ctx.fillStyle = '#e5534b';
      ctx.fillRect(c.x - 19, c.y - c.radius - 15, 38 * (c.hp / c.maxHp), 3);
    }
  }

  function drawPlayer(p, t) {
    const bob = p.moving ? Math.sin(t * 12) * 2 : Math.sin(t * 2) * 1;
    ctx.save();
    ctx.translate(p.x, p.y + bob);
    // Shadow.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.beginPath();
    ctx.ellipse(0, 14 - bob, 16, 6, 0, 0, TAU);
    ctx.fill();
    // Cloak.
    ctx.fillStyle = PALETTE.playerCloak;
    ctx.beginPath();
    ctx.moveTo(-14, 12);
    ctx.quadraticCurveTo(-16, -6, -8, -12);
    ctx.quadraticCurveTo(0, -16, 8, -12);
    ctx.quadraticCurveTo(16, -6, 14, 12);
    ctx.quadraticCurveTo(0, 16, -14, 12);
    ctx.closePath();
    ctx.fill();
    // Hood and face, looking toward the aim.
    ctx.fillStyle = PALETTE.playerHood;
    ctx.beginPath();
    ctx.arc(0, -12, 10, 0, TAU);
    ctx.fill();
    ctx.fillStyle = PALETTE.playerSkin;
    ctx.beginPath();
    ctx.arc(p.faceX * 3, -12 + p.faceY * 3, 6.5, 0, TAU);
    ctx.fill();
    // Tool in hand: an axe, or the spear once crafted.
    const swing = p.swingAnim > 0 ? Math.sin((0.28 - p.swingAnim) / 0.28 * Math.PI) * 1.1 : 0;
    const toolAngle = Math.atan2(p.faceY, p.faceX) - 0.6 + swing;
    ctx.save();
    ctx.translate(p.faceX * 12, p.faceY * 12);
    ctx.rotate(toolAngle);
    if (p.hasSpear) {
      ctx.strokeStyle = '#8a6a42';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-14, 0);
      ctx.lineTo(20, 0);
      ctx.stroke();
      ctx.fillStyle = '#d8d8e0';
      ctx.beginPath();
      ctx.moveTo(20, 0);
      ctx.lineTo(30, -4);
      ctx.lineTo(30, 4);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.strokeStyle = '#8a6a42';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(16, 0);
      ctx.stroke();
      ctx.fillStyle = '#c9c9d4';
      ctx.beginPath();
      ctx.arc(18, 0, 6, -Math.PI / 2, Math.PI / 2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    ctx.restore();
    // Brief invulnerability blink after a hit.
    if (p.hurtCooldown > 0 && Math.floor(t * 12) % 2 === 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER.radius + 6, 0, TAU);
      ctx.fill();
    }
  }

  function drawNight(world, cam) {
    const s = world.state;
    const dark = world.darkness();
    if (dark <= 0.01) return;
    lightCtx.clearRect(0, 0, lightCanvas.width, lightCanvas.height);
    lightCtx.fillStyle = `rgba(6, 10, 30, ${0.62 * dark})`;
    lightCtx.fillRect(0, 0, lightCanvas.width, lightCanvas.height);
    lightCtx.globalCompositeOperation = 'destination-out';
    function hole(wx, wy, r, strength) {
      const sx = offsetX + (wx - cam.x) * scale;
      const sy = offsetY + (wy - cam.y) * scale;
      const grad = lightCtx.createRadialGradient(sx, sy, 0, sx, sy, r * scale);
      grad.addColorStop(0, `rgba(0,0,0,${strength})`);
      grad.addColorStop(0.7, `rgba(0,0,0,${strength * 0.7})`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      lightCtx.fillStyle = grad;
      lightCtx.beginPath();
      lightCtx.arc(sx, sy, r * scale, 0, TAU);
      lightCtx.fill();
    }
    hole(s.player.x, s.player.y, world.lightRadius(), 0.95);
    for (const f of s.fires) {
      if (f.fuel > 0) hole(f.x, f.y, FIRE.lightRadius, 0.95);
    }
    lightCtx.globalCompositeOperation = 'source-over';
    ctx.drawImage(lightCanvas, 0, 0);
  }

  function drawRain(s) {
    if (!s.raining) return;
    ctx.strokeStyle = 'rgba(200, 220, 255, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < 90; i += 1) {
      const x = ((i * 137 + s.time * 420) % (VIEW.width + 40)) - 20;
      const y = ((i * 211 + s.time * 640) % (VIEW.height + 40)) - 20;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 6, y + 16);
    }
    ctx.stroke();
  }

  function drawThreatArrows(world, cam) {
    const s = world.state;
    if (!world.isNight()) return;
    for (const c of s.creatures) {
      if (c.fleeing) continue;
      const sx = c.x - cam.x;
      const sy = c.y - cam.y;
      if (sx > -20 && sx < VIEW.width + 20 && sy > -20 && sy < VIEW.height + 20) continue;
      const cx = clamp(sx, 30, VIEW.width - 30);
      const cy = clamp(sy, 30, VIEW.height - 30);
      const a = Math.atan2(sy - cy, sx - cx);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a);
      ctx.fillStyle = '#ff5a4a';
      ctx.beginPath();
      ctx.moveTo(12, 0);
      ctx.lineTo(-8, -8);
      ctx.lineTo(-4, 0);
      ctx.lineTo(-8, 8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  function drawHud(world, screen, best) {
    const s = world.state;
    const p = s.player;
    ctx.textBaseline = 'alphabetic';
    // Top-left: health and hunger.
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, 14, 12, 250, 62, 10);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelBorder;
    ctx.stroke();
    bar(ctx, 24, 20, 230, 18, p.health / PLAYER.maxHealth, PALETTE.health, 'HP', `${Math.ceil(p.health)}`);
    bar(ctx, 24, 46, 230, 18, p.hunger / PLAYER.maxHunger, PALETTE.hunger, 'FOOD', `${Math.ceil(p.hunger)}`);

    // Top-centre: day dial with a progress bar for the whole day+night cycle.
    const cx = VIEW.width / 2;
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, cx - 110, 12, 220, 74, 10);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelBorder;
    ctx.stroke();
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`Day ${s.day}`, cx, 38);
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(world.isNight() ? 'Night — stay by the fire' : s.raining ? 'Rain over the vale' : 'Daylight — gather while you can', cx, 58);
    // Cycle bar: gold while the sun is up, pale at night; a tick marks nightfall.
    const total = 75 + 45;
    const frac = s.clock / total;
    const bx0 = cx - 84;
    const bx1 = cx + 84;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
    roundRect(ctx, bx0, 68, bx1 - bx0, 5, 2);
    ctx.fill();
    ctx.fillStyle = world.isNight() ? '#9fb4ff' : '#ffd23e';
    roundRect(ctx, bx0, 68, Math.max(5, (bx1 - bx0) * frac), 5, 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.fillRect(bx0 + (bx1 - bx0) * (75 / total) - 0.5, 66, 1, 9);
    ctx.fillStyle = world.isNight() ? '#dfe6ff' : '#ffd23e';
    ctx.beginPath();
    ctx.arc(bx0 + (bx1 - bx0) * frac, 70.5, 6, 0, TAU);
    ctx.fill();

    // Top-right: resources and score.
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, VIEW.width - 264, 12, 250, 62, 10);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelBorder;
    ctx.stroke();
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(`Wood ${p.wood}   Stone ${p.stone}   Food ${p.food}`, VIEW.width - 250, 36);
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText(`Score ${s.score}   Kills ${s.kills}   Best ${Math.max(best, s.score)}`, VIEW.width - 250, 60);

    // Bottom: crafting bar.
    const craftY = VIEW.height - 58;
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, 14, craftY, 630, 44, 10);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelBorder;
    ctx.stroke();
    const items = [
      { key: '1', name: CRAFT.campfire.label, cost: '5 wood 3 stone', ok: p.wood >= 5 && p.stone >= 3 },
      { key: '2', name: CRAFT.spear.label, cost: '4 wood 2 stone', ok: !p.hasSpear && p.wood >= 4 && p.stone >= 2 },
      { key: '3', name: CRAFT.torch.label, cost: '2 wood 1 food', ok: !p.hasTorch && p.wood >= 2 && p.food >= 1 },
    ];
    ctx.font = 'bold 12px system-ui, sans-serif';
    let x = 26;
    for (const item of items) {
      ctx.fillStyle = item.ok ? PALETTE.text : PALETTE.muted;
      ctx.textAlign = 'left';
      ctx.fillText(`[${item.key}] ${item.name} ${item.cost}`, x, craftY + 18);
      ctx.font = '11px system-ui, sans-serif';
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText(item.key === '1' ? 'heals, holds wolves back' : item.key === '2' ? 'harder, longer swings' : 'a wider circle of light', x, craftY + 35);
      ctx.font = 'bold 12px system-ui, sans-serif';
      x += 200;
    }

    // Bottom-right: controls reminder.
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, VIEW.width - 296, craftY, 282, 44, 10);
    ctx.fill();
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('WASD move · Click / Space swing · F eat', VIEW.width - 284, craftY + 18);
    ctx.fillText('E feed fire · P pause · M mute', VIEW.width - 284, craftY + 35);

    // Toasts.
    ctx.textAlign = 'center';
    let ty = 96;
    for (const m of s.messages) {
      const remain = m.until - s.time;
      const alpha = Math.min(1, remain);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = PALETTE.panel;
      roundRect(ctx, VIEW.width / 2 - 260, ty - 16, 520, 26, 8);
      ctx.fill();
      ctx.fillStyle = PALETTE.text;
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.fillText(m.text, VIEW.width / 2, ty + 2);
      ctx.globalAlpha = 1;
      ty += 32;
    }

    // Context hint: eat when hungry, feed when the fire is low.
    if (screen === SCREEN_PLAY) {
      let hint = '';
      if (p.hunger < 45 && p.food > 0) hint = 'Hungry — press F to eat';
      else if (p.hunger < 25 && p.food === 0) hint = 'Starving — gather berries from bushes';
      if (hint) {
        ctx.fillStyle = PALETTE.panel;
        roundRect(ctx, VIEW.width / 2 - 130, VIEW.height - 118, 260, 26, 8);
        ctx.fill();
        ctx.fillStyle = '#f2a33c';
        ctx.font = 'bold 14px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(hint, VIEW.width / 2, VIEW.height - 100);
      }
    }
  }

  function drawTitle(world, best) {
    const s = world.state;
    ctx.fillStyle = 'rgba(6, 10, 24, 0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText('EMBERFALL VALE', VIEW.width / 2, 210);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '22px system-ui, sans-serif';
    ctx.fillText('A tiny survival tale — gather by day, endure the night', VIEW.width / 2, 252);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText('Chop trees for wood · Break rocks for stone · Pick berries to eat', VIEW.width / 2, 300);
    ctx.fillText('Build a campfire to heal and hold the wolves back · Craft a spear and a torch', VIEW.width / 2, 326);
    ctx.fillText('WASD or arrows to move · Mouse to aim, click or Space to swing', VIEW.width / 2, 352);
    ctx.fillText('F eat · 1 campfire · 2 spear · 3 torch · E feed the fire · P pause', VIEW.width / 2, 378);
    if (best > 0) {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.fillText(`Best score: ${best}`, VIEW.width / 2, 420);
    }
    const pulse = 0.6 + 0.4 * Math.sin(s.time * 3);
    ctx.globalAlpha = pulse;
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText('Press Enter or click to begin', VIEW.width / 2, 480);
    ctx.globalAlpha = 1;
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(6, 10, 24, 0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Paused', VIEW.width / 2, VIEW.height / 2 - 10);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText('Press P or Enter to keep playing', VIEW.width / 2, VIEW.height / 2 + 30);
  }

  function drawOver(world, best) {
    const s = world.state;
    ctx.fillStyle = 'rgba(6, 8, 20, 0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e5534b';
    ctx.font = 'bold 54px system-ui, sans-serif';
    ctx.fillText('The vale keeps you', VIEW.width / 2, 220);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText(s.overReason, VIEW.width / 2, 262);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText(`Score ${s.score}`, VIEW.width / 2, 330);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText(`You survived ${s.day - 1} night${s.day - 1 === 1 ? '' : 's'} · gathered ${s.gathered} resources · felled ${s.kills} creatures`, VIEW.width / 2, 372);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText(`Best score: ${Math.max(best, s.score)}`, VIEW.width / 2, 404);
    const pulse = 0.6 + 0.4 * Math.sin(s.time * 3);
    ctx.globalAlpha = pulse;
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText('Press R or Enter to try again', VIEW.width / 2, 470);
    ctx.globalAlpha = 1;
  }

  function draw(world, screen, best) {
    resize();
    const s = world.state;
    const cam = {
      x: clamp(s.player.x - VIEW.width / 2, 0, WORLD.width - VIEW.width),
      y: clamp(s.player.y - VIEW.height / 2, 0, WORLD.height - VIEW.height),
    };
    lastCam = cam;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0c1220';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY);
    ctx.save();
    ctx.translate(-cam.x, -cam.y);
    drawGround(world, cam);
    for (const f of s.fires) {
      if (f.fuel > 0) drawFire(f, s.time);
    }
    const sorted = [...s.nodes, ...s.creatures].sort((a, b) => a.y - b.y);
    for (const e of sorted) {
      if (e.kind === 'tree' || e.kind === 'rock' || e.kind === 'bush') drawNode(e, s.time);
      else drawCreature(e, s.time);
    }
    drawPlayer(s.player, s.time);
    for (const pt of s.particles) {
      ctx.globalAlpha = Math.max(0, 1 - pt.age / pt.life);
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    for (const f of s.floaters) {
      ctx.globalAlpha = Math.max(0, 1 - f.age / f.life);
      ctx.fillStyle = f.color;
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    // Screen-space layers: rain in view space, night in device pixels
    // (its light canvas is device-sized), then the HUD back in view space.
    if (s.raining) drawRain(s);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    drawNight(world, cam);
    ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY);
    drawThreatArrows(world, cam);
    drawHud(world, screen, best);
    if (screen === SCREEN_TITLE) drawTitle(world, best);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawOver(world, best);
  }

  return { draw, resize, toWorld };
}
