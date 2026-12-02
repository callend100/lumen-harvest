// Every balance number for Lumen Harvest in one place: field size, drone handling, fall
// speeds, scoring, wave growth and effect timings. world.js reads these; nothing else
// hard-codes a gameplay number.

/** Logical playfield, in pixels. The canvas is exactly this size and CSS scales it. */
export const FIELD = { width: 960, height: 540, groundY: 504 };

/** Fixed simulation step, in seconds. The world only ever advances by this much. */
export const STEP = 1 / 60;

/** The harvester drone: a wide scoop on a hull, parked just above the ground line. */
export const DRONE = {
  width: 84,
  height: 24,
  y: 470,
  keySpeed: 600, // px/s under keyboard control
  mouseSpeed: 1500, // px/s cap when chasing the pointer, so it feels instant but physical
  dashFactor: 2.3,
  dashSeconds: 0.18,
  dashCooldown: 0.9,
  hullRadius: 20, // circle used for shard hits
  invulnSeconds: 1.2,
  wideFactor: 1.6,
  wideSeconds: 10,
  slowSeconds: 6,
  slowFactor: 0.55,
};

/** Falling things: sizes, base speeds and score values before the combo multiplier. */
export const FALLING = {
  orbRadius: 11,
  orbScore: 10,
  goldenRadius: 12,
  goldenScore: 100,
  goldenSpeed: 275,
  goldenEveryMin: 11,
  goldenEveryMax: 16,
  shardRadius: 14,
  capsuleWidth: 34,
  capsuleHeight: 18,
  capsuleSpeed: 135,
  capsuleEveryMin: 13,
  capsuleEveryMax: 19,
  grazeScore: 5,
  grazeBand: 16, // px beyond the hull that still counts as a near miss
};

/** Combo: each catch adds one; the multiplier steps up every five, capped at eight. */
export const COMBO = { perStep: 5, maxMultiplier: 8 };

/** Lives: start with three, earn one back every 5000 points. */
export const LIVES = { start: 3, extraEvery: 5000, max: 6 };

/** Wave growth: every `catchesPerWave` orbs caught advances the wave. */
export const WAVES = {
  catchesPerWave: 15,
  baseFallSpeed: 155,
  speedGrowth: 0.07, // +7% fall speed per wave
  baseSpawnGap: 0.95, // seconds between spawns on wave 1
  spawnShrink: 0.05, // seconds shaved off the gap per wave
  minSpawnGap: 0.42,
  baseShardShare: 0.18, // fraction of spawns that are shards
  shardGrowth: 0.02,
  maxShardShare: 0.42,
  splitterY: 270, // height where a splitter orb bursts into two
};

/** How long juice lasts: particles, floating text, screen shake, hit flash. */
export const FX = {
  particleLife: 0.55,
  floaterLife: 0.9,
  shakeSeconds: 0.35,
  shakePixels: 9,
  flashSeconds: 0.3,
  waveBannerSeconds: 1.6,
};

/** localStorage key for the best score. */
export const BEST_KEY = 'lumen-harvest-best';
