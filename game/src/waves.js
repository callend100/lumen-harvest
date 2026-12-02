// What falls, and in what shapes. Each wave unlocks a new pattern, so the field reads
// differently as it speeds up: singles, then streams, V-fans, zigzag drifters, splitter
// orbs and shard walls with a gap. The world asks this module for spawn events; it never
// invents its own.

import { FALLING, FIELD, WAVES } from './tuning.js';

export const KIND_ORB = 'orb';
export const KIND_GOLDEN = 'golden';
export const KIND_SHARD = 'shard';
export const KIND_CAPSULE = 'capsule';

export const CAPSULE_WIDE = 'wide';
export const CAPSULE_AEGIS = 'aegis';
export const CAPSULE_DRIFT = 'drift';
const CAPSULE_KINDS = [CAPSULE_WIDE, CAPSULE_AEGIS, CAPSULE_DRIFT];

/** Fall speed for a wave: the base pace grown by the wave number. */
export function fallSpeedForWave(wave) {
  return WAVES.baseFallSpeed * (1 + WAVES.speedGrowth * (wave - 1));
}

/** Seconds between spawn events on a wave, shrinking as waves climb. */
export function spawnGapForWave(wave) {
  return Math.max(WAVES.minSpawnGap, WAVES.baseSpawnGap - WAVES.spawnShrink * (wave - 1));
}

/** Fraction of ordinary spawns that are shards on a wave. */
export function shardShareForWave(wave) {
  return Math.min(WAVES.maxShardShare, WAVES.baseShardShare + WAVES.shardGrowth * (wave - 1));
}

/** A fresh falling thing at the top of the field. */
function makeDrop(kind, x, speed, extra = {}) {
  return {
    kind,
    x,
    y: -24,
    vx: 0,
    vy: speed,
    radius: kind === KIND_SHARD ? FALLING.shardRadius : FALLING.orbRadius,
    spin: 0,
    spinRate: 0,
    driftPhase: 0,
    driftAmp: 0,
    splitter: false,
    grazed: false,
    capsule: null,
    active: true,
    ...extra,
  };
}

function randomX(rng, margin = 30) {
  return rng.range(margin, FIELD.width - margin);
}

/**
 * One spawn event for the wave: a list of drops to add now. `capsuleTurn` cycles the
 * power-up kinds so no two in a row are the same.
 */
export function spawnEvent(rng, wave, capsuleTurn) {
  const speed = fallSpeedForWave(wave);
  const drops = [];

  // Occasionally, from wave 6, a wall of shards with one gap to thread.
  if (wave >= 6 && rng.chance(0.07)) {
    const gapAt = rng.int(1, 7);
    for (let slot = 0; slot < 9; slot += 1) {
      if (slot === gapAt) continue;
      const shard = makeDrop(KIND_SHARD, 60 + slot * 105, speed * 0.92);
      shard.spinRate = rng.range(-1.6, 1.6);
      drops.push(shard);
    }
    return drops;
  }

  const roll = rng.next();
  if (roll < shardShareForWave(wave)) {
    const shard = makeDrop(KIND_SHARD, randomX(rng), speed * rng.range(0.95, 1.12));
    shard.spinRate = rng.range(-2.2, 2.2);
    if (wave >= 4 && rng.chance(0.35)) {
      shard.driftAmp = rng.range(40, 90);
      shard.driftPhase = rng.range(0, Math.PI * 2);
    }
    drops.push(shard);
    return drops;
  }

  // Orb patterns, richer as waves unlock them.
  const pattern = rng.next();
  if (wave >= 5 && pattern < 0.16) {
    const orb = makeDrop(KIND_ORB, randomX(rng), speed);
    orb.splitter = true;
    orb.radius = FALLING.orbRadius + 3;
    drops.push(orb);
  } else if (wave >= 3 && pattern < 0.34) {
    // A V-fan: five orbs in a shallow chevron.
    const centre = rng.range(140, FIELD.width - 140);
    for (let i = -2; i <= 2; i += 1) {
      const orb = makeDrop(KIND_ORB, centre + i * 52, speed);
      orb.y = -24 - Math.abs(i) * 26;
      drops.push(orb);
    }
  } else if (wave >= 2 && pattern < 0.55) {
    // A stream: five orbs in one column, evenly spaced.
    const x = randomX(rng);
    for (let i = 0; i < 5; i += 1) {
      const orb = makeDrop(KIND_ORB, x, speed);
      orb.y = -24 - i * 44;
      drops.push(orb);
    }
  } else {
    const orb = makeDrop(KIND_ORB, randomX(rng), speed * rng.range(0.92, 1.08));
    if (wave >= 4 && rng.chance(0.3)) {
      orb.driftAmp = rng.range(50, 110);
      orb.driftPhase = rng.range(0, Math.PI * 2);
    }
    drops.push(orb);
  }
  return drops;
}

/** A golden orb: fast, valuable, and always dropped near trouble. */
export function spawnGolden(rng, wave) {
  return makeDrop(KIND_GOLDEN, randomX(rng), FALLING.goldenSpeed * (1 + 0.03 * (wave - 1)), {
    radius: FALLING.goldenRadius,
  });
}

/** The next power-up capsule in the rotation. */
export function spawnCapsule(rng, capsuleTurn) {
  const drop = makeDrop(KIND_CAPSULE, randomX(rng, 60), FALLING.capsuleSpeed);
  drop.capsule = CAPSULE_KINDS[capsuleTurn % CAPSULE_KINDS.length];
  drop.radius = FALLING.capsuleWidth / 2;
  return drop;
}
