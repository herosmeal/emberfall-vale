// Every tuning number and colour for Emberfall Vale, in one place.
// The world is a fixed logical size; the renderer scales the camera view
// to the window, so no rule below depends on the screen size.

export const STEP = 1 / 60; // fixed simulation step, seconds

export const WORLD = { width: 2560, height: 1792, tile: 64 };
export const VIEW = { width: 1280, height: 720 };

export const PLAYER = {
  radius: 16,
  speed: 175,
  maxHealth: 100,
  maxHunger: 100,
  swingCooldown: 0.38,
  swingRange: 102,
  swingArc: 1.15, // half-angle of the swing cone, radians
  axeDamage: 14,
  spearDamage: 30,
  hurtCooldown: 0.6, // brief invulnerability after taking a hit
  regenDelay: 4, // seconds without damage before health regens
  regenRate: 2.2, // health per second while well fed
  fireRegenRate: 4.5, // extra health per second near a campfire
  hungerDrain: 0.5, // hunger per second
  starveDamage: 2, // health per second while hunger is 0
  eatRestore: 30, // hunger restored by one berry meal
};

export const CYCLE = {
  dayLength: 75, // seconds of daylight
  nightLength: 45, // seconds of night
  dawnScore: 100, // points for surviving a night
};

export const NODE = {
  tree: { hp: 3, wood: 3, stone: 0, food: 0, radius: 26, solid: true, regrow: 50, points: 5 },
  rock: { hp: 3, wood: 0, stone: 3, food: 0, radius: 24, solid: true, regrow: 60, points: 5 },
  bush: { hp: 2, wood: 0, stone: 0, food: 2, radius: 20, solid: false, regrow: 35, points: 5 },
};

export const CRAFT = {
  campfire: { wood: 5, stone: 3, food: 0, label: 'Campfire', hint: 'heals you, holds wolves back' },
  spear: { wood: 4, stone: 2, food: 0, label: 'Ember Spear', hint: 'longer reach, heavy hits' },
  torch: { wood: 2, stone: 0, food: 1, label: 'Pine Torch', hint: 'a wider circle of light' },
};

export const FIRE = {
  radius: 150, // wolves will not step inside this circle
  lightRadius: 260,
  burnSeconds: 150, // a campfire burns out unless fed
  feedWood: 2, // wood spent to feed it, near the fire with E
  feedSeconds: 75,
};

export const CREATURE = {
  wolf: { hp: 34, speed: 128, damage: 10, radius: 17, score: 15, attackCooldown: 0.9 },
  brute: { hp: 95, speed: 74, damage: 18, radius: 24, score: 30, attackCooldown: 1.2 },
};

export const WEATHER = {
  rainChance: 0.35, // rolled at each dawn
};

export const PALETTE = {
  grassA: '#4a7a3d',
  grassB: '#3f6d36',
  grassDry: '#6d7a3d',
  dirt: '#7a5c38',
  water: '#2e6d8c',
  waterDeep: '#245a75',
  treeTrunk: '#5d4126',
  treeLeaf: '#2c5a24',
  treeLeafLight: '#3a7030',
  rock: '#8d8d94',
  rockDark: '#6e6e75',
  berry: '#c94f5e',
  bushLeaf: '#2f6b2a',
  playerCloak: '#2f7f8f',
  playerHood: '#256b7a',
  playerSkin: '#e8b98a',
  wolf: '#4a4a58',
  wolfDark: '#33333e',
  brute: '#5e3a5e',
  bruteDark: '#452a45',
  fireCore: '#ffd23e',
  fireMid: '#ff8c2e',
  fireOuter: '#e5532e',
  night: '#060a1e',
  panel: 'rgba(12, 18, 28, 0.72)',
  panelBorder: 'rgba(255, 220, 140, 0.35)',
  text: '#f2ead8',
  muted: '#b8ac93',
  health: '#e5534b',
  hunger: '#f2a33c',
  gold: '#ffd23e',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best run is kept between visits (this browser only). */
export const BEST_KEY = 'emberfall-vale.best';
