// The screenshot scenes behind ?shot=start|day|night|end. Each one plays
// the real rules forward from a fresh world for a fixed number of steps,
// steered by an autopilot, so the frame is what a real game looks like and
// the same seed always gives the same frame.
//
// The pilot gathers like a player: it walks to the nearest resource node,
// swings when it is in reach, crafts a campfire as soon as it can afford
// one, eats when hungry, and at night it holds by its fire while the wolves
// pace around the light. The end scene's pilot is a hurried one: it
// wanders, never crafts, never eats, and the night catches it.

import { CRAFT, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const DAY_SECONDS = 42;
const NIGHT_SECONDS = 88;
const END_LIMIT_SECONDS = 600;

/** How far a swing can reach, for the pilot's distance checks. */
const SWING_REACH = 95;

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/**
 * The pilot's next input for one step. `mode` is 'day', 'night' or 'lost':
 * 'day' gathers and crafts, 'night' holds by the campfire while the wolves
 * pace around it, 'lost' wanders blindly.
 */
function autopilot(world, mode) {
  const s = world.state;
  const p = s.player;
  const input = { mx: 0, my: 0, swing: false, eat: false, feed: false, craft: null, aimX: p.x, aimY: p.y - 40 };

  if (mode === 'lost') {
    // A hurried wanderer: drift in a slow circle, never swing, never eat.
    const a = s.time * 0.5;
    input.mx = Math.cos(a);
    input.my = Math.sin(a);
    input.aimX = p.x + Math.cos(a) * 60;
    input.aimY = p.y + Math.sin(a) * 60;
    return input;
  }

  // Eat when hungry and there is food.
  if (p.hunger < 55 && p.food > 0) input.eat = true;

  // Feed a dying fire when there is wood to spare.
  const fire = s.fires[0];
  if (fire && fire.fuel < 40 && p.wood >= 2 && dist(p.x, p.y, fire.x, fire.y) < 110) input.feed = true;

  // Craft in priority order: a campfire first, then a spear, then a torch.
  if (!fire && p.wood >= CRAFT.campfire.wood && p.stone >= CRAFT.campfire.stone) input.craft = 'campfire';
  else if (!p.hasSpear && p.wood >= CRAFT.spear.wood && p.stone >= CRAFT.spear.stone) input.craft = 'spear';
  else if (!p.hasTorch && p.wood >= CRAFT.torch.wood && p.food >= CRAFT.torch.food) input.craft = 'torch';

  // At night, the pilot holds its ground by the campfire and never swings:
  // the wolves pace around the fire's edge where the shot can see them,
  // and the survivor faces the nearest one, axe ready. By day, the nearest
  // node is the target.
  let tx = null;
  let ty = null;
  let targetDist = Infinity;
  if (mode === 'night') {
    if (fire && dist(p.x, p.y, fire.x, fire.y) > 40) {
      tx = fire.x;
      ty = fire.y;
      targetDist = dist(p.x, p.y, tx, ty);
    } else if (fire) {
      tx = fire.x;
      ty = fire.y;
      targetDist = dist(p.x, p.y, tx, ty);
      // Face the nearest creature without leaving the fire.
      let nearest = null;
      let nearestD = Infinity;
      for (const c of s.creatures) {
        if (c.fleeing) continue;
        const d = dist(p.x, p.y, c.x, c.y);
        if (d < nearestD) {
          nearestD = d;
          nearest = c;
        }
      }
      if (nearest) {
        input.aimX = nearest.x;
        input.aimY = nearest.y;
        return input;
      }
    }
  }
  if (tx === null) {
    // Nearest live node, preferring the resource the pilot is shortest on.
    const needWood = p.wood < 8;
    const needStone = p.stone < 6;
    const needFood = p.food < 3;
    for (const n of s.nodes) {
      if (n.hp <= 0) continue;
      if (n.kind === 'tree' && !needWood && (needStone || needFood)) continue;
      if (n.kind === 'rock' && !needStone && (needWood || needFood)) continue;
      if (n.kind === 'bush' && !needFood && (needWood || needStone)) continue;
      const d = dist(p.x, p.y, n.x, n.y);
      if (d < targetDist) {
        targetDist = d;
        tx = n.x;
        ty = n.y;
      }
    }
  }
  if (tx === null) {
    // Nothing to chase: drift toward the middle of the vale.
    tx = 1280;
    ty = 900;
    targetDist = dist(p.x, p.y, tx, ty);
  }

  const dx = tx - p.x;
  const dy = ty - p.y;
  const len = Math.hypot(dx, dy) || 1;
  input.aimX = tx;
  input.aimY = ty;
  if (mode === 'night' && fire) {
    // By the fire at night: walk back when too far away, otherwise hold
    // still and let the wolves come to the light. Never swing at nothing.
    if (targetDist > SWING_REACH - 12) {
      input.mx = dx / len;
      input.my = dy / len;
    }
    return input;
  }
  if (targetDist > SWING_REACH - 12) {
    input.mx = dx / len;
    input.my = dy / len;
  } else {
    // Stand still and swing when the target is in reach.
    input.swing = true;
    input.mx = 0;
    input.my = 0;
  }
  return input;
}

function runFor(world, seconds, mode) {
  for (let i = 0; i < seconds / STEP; i += 1) {
    const events = world.step(STEP, autopilot(world, mode), false);
    if (events & EVENT_OVER) return true;
  }
  return world.state.over;
}

/**
 * Set `world` to the named scene (start, day, night or end; any other name
 * is start) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'day' && name !== 'night' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) world.step(STEP, { mx: 0, my: 0, swing: false }, false);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'day') {
    runFor(world, DAY_SECONDS, 'day');
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'night') {
    // Gather through the first day, then fight the first night.
    runFor(world, 78, 'day');
    runFor(world, NIGHT_SECONDS - 78, 'night');
    return { screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
  }
  // The lost pilot wanders until the vale takes it.
  const over = runFor(world, END_LIMIT_SECONDS, 'lost');
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}
