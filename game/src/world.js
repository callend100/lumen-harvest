// The game itself, with no DOM in sight: state, the fixed-step update, collisions,
// scoring and wave progression. boot.js feeds it input; draw.js only reads it.
// Events come back as a bitmask so the caller can play sounds and announce changes.

import { COMBO, DRONE, FALLING, FIELD, FX, LIVES, WAVES } from './tuning.js';
import {
  CAPSULE_AEGIS,
  CAPSULE_DRIFT,
  CAPSULE_WIDE,
  KIND_CAPSULE,
  KIND_GOLDEN,
  KIND_ORB,
  KIND_SHARD,
  spawnCapsule,
  spawnEvent,
  spawnGolden,
  spawnGapForWave,
} from './waves.js';

export const EVENT_CATCH = 1;
export const EVENT_GOLDEN = 2;
export const EVENT_GRAZE = 4;
export const EVENT_HIT = 8;
export const EVENT_BLOCKED = 16; // a shard hit the shield instead of the hull
export const EVENT_MISS = 32;
export const EVENT_WAVE = 64;
export const EVENT_POWERUP = 128;
export const EVENT_EXTRA_LIFE = 256;
export const EVENT_OVER = 512;

/** The score multiplier a combo count earns. */
export function multiplierForCombo(combo) {
  return 1 + Math.min(COMBO.maxMultiplier - 1, Math.floor(combo / COMBO.perStep));
}

function freshState() {
  return {
    time: 0,
    score: 0,
    lives: LIVES.start,
    wave: 1,
    combo: 0,
    bestCombo: 0,
    caught: 0,
    grazes: 0,
    nextExtraLifeAt: LIVES.extraEvery,
    drone: {
      x: FIELD.width / 2,
      vx: 0,
      tilt: 0,
      dashLeft: 0,
      dashCooldown: 0,
      invulnLeft: 0,
      wideLeft: 0,
      slowLeft: 0,
      shield: false,
    },
    drops: [],
    particles: [],
    floaters: [],
    spawnTimer: 0.4,
    goldenTimer: 8,
    capsuleTimer: 10,
    capsuleTurn: 0,
    shakeLeft: 0,
    flashLeft: 0,
    waveBannerLeft: 0,
    over: false,
  };
}

/**
 * A world driven by `rng`. step(dt, intent) advances one fixed step, where intent is
 * { dir, targetX, dash } from the controls or the screenshot autopilot. In attract
 * mode (the title backdrop) the drone cannot be hurt and misses cost nothing.
 */
export function createWorld(rng) {
  const state = freshState();

  function reset() {
    Object.assign(state, freshState());
  }

  function addFloater(x, y, text, kind) {
    state.floaters.push({ x, y, text, kind, life: FX.floaterLife });
  }

  function burst(x, y, count, colour, speed) {
    for (let i = 0; i < count; i += 1) {
      const angle = rng.range(0, Math.PI * 2);
      const pace = rng.range(speed * 0.3, speed);
      state.particles.push({
        x,
        y,
        vx: Math.cos(angle) * pace,
        vy: Math.sin(angle) * pace - 40,
        life: rng.range(FX.particleLife * 0.5, FX.particleLife),
        colour,
        size: rng.range(2, 4.5),
      });
    }
  }

  function award(points, x, y, label) {
    const gained = points * multiplierForCombo(state.combo);
    state.score += gained;
    addFloater(x, y, label ?? `+${gained}`, 'score');
    return gained;
  }

  function catchDrop(drop) {
    if (drop.kind === KIND_CAPSULE) {
      applyCapsule(drop);
      return EVENT_POWERUP;
    }
    state.combo += 1;
    state.bestCombo = Math.max(state.bestCombo, state.combo);
    if (drop.kind === KIND_GOLDEN) {
      award(FALLING.goldenScore, drop.x, drop.y);
      burst(drop.x, drop.y, 18, '#ffd94d', 240);
      return EVENT_GOLDEN;
    }
    state.caught += 1;
    award(FALLING.orbScore, drop.x, drop.y);
    burst(drop.x, drop.y, 8, '#5ff2d0', 170);
    return EVENT_CATCH;
  }

  function applyCapsule(drop) {
    const drone = state.drone;
    if (drop.capsule === CAPSULE_WIDE) {
      drone.wideLeft = DRONE.wideSeconds;
      addFloater(drop.x, drop.y, 'WIDE SCOOP', 'power');
    } else if (drop.capsule === CAPSULE_AEGIS) {
      drone.shield = true;
      addFloater(drop.x, drop.y, 'AEGIS SHIELD', 'power');
    } else if (drop.capsule === CAPSULE_DRIFT) {
      drone.slowLeft = DRONE.slowSeconds;
      addFloater(drop.x, drop.y, 'DRIFT SLOW', 'power');
    }
    burst(drop.x, drop.y, 12, '#b18cff', 180);
  }

  function hitShard(drop) {
    const drone = state.drone;
    if (drone.shield) {
      drone.shield = false;
      drone.invulnLeft = DRONE.invulnSeconds;
      addFloater(drop.x, drop.y, 'SHIELD BLOCK', 'power');
      burst(drop.x, drop.y, 16, '#b18cff', 220);
      return EVENT_BLOCKED;
    }
    state.lives -= 1;
    state.combo = 0;
    drone.invulnLeft = DRONE.invulnSeconds;
    state.shakeLeft = FX.shakeSeconds;
    state.flashLeft = FX.flashSeconds;
    addFloater(drone.x, DRONE.y - 30, 'HULL BREACH', 'danger');
    burst(drop.x, drop.y, 22, '#ff5470', 260);
    return state.lives <= 0 ? EVENT_HIT | EVENT_OVER : EVENT_HIT;
  }

  function moveDrone(dt, intent) {
    const drone = state.drone;
    const half = DRONE.width / 2;
    let speed = intent.targetX === null ? DRONE.keySpeed : DRONE.mouseSpeed;
    if (intent.dash && drone.dashCooldown <= 0 && drone.dashLeft <= 0) {
      drone.dashLeft = DRONE.dashSeconds;
      drone.dashCooldown = DRONE.dashCooldown;
    }
    if (drone.dashLeft > 0) speed *= DRONE.dashFactor;

    let wanted = 0;
    if (intent.targetX !== null) {
      const gap = intent.targetX - drone.x;
      wanted = Math.max(-speed, Math.min(speed, gap / Math.max(dt, 0.001)));
      if (Math.abs(gap) < 1.5) wanted = 0;
    } else {
      wanted = intent.dir * speed;
    }
    drone.vx = wanted;
    drone.x = Math.max(half, Math.min(FIELD.width - half, drone.x + wanted * dt));
    drone.tilt += ((wanted / DRONE.mouseSpeed) * 0.35 - drone.tilt) * Math.min(1, dt * 12);
  }

  function step(dt, intent, attract) {
    if (state.over && !attract) return 0;
    let events = 0;
    state.time += dt;
    const drone = state.drone;

    drone.dashLeft = Math.max(0, drone.dashLeft - dt);
    drone.dashCooldown = Math.max(0, drone.dashCooldown - dt);
    drone.invulnLeft = Math.max(0, drone.invulnLeft - dt);
    drone.wideLeft = Math.max(0, drone.wideLeft - dt);
    drone.slowLeft = Math.max(0, drone.slowLeft - dt);
    state.shakeLeft = Math.max(0, state.shakeLeft - dt);
    state.flashLeft = Math.max(0, state.flashLeft - dt);
    state.waveBannerLeft = Math.max(0, state.waveBannerLeft - dt);

    moveDrone(dt, intent);

    // Spawning: ordinary events on the wave's gap, goldens and capsules on their own clocks.
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      state.spawnTimer += spawnGapForWave(state.wave);
      state.drops.push(...spawnEvent(rng, state.wave, state.capsuleTurn));
    }
    state.goldenTimer -= dt;
    if (state.goldenTimer <= 0) {
      state.goldenTimer = rng.range(FALLING.goldenEveryMin, FALLING.goldenEveryMax);
      state.drops.push(spawnGolden(rng, state.wave));
    }
    state.capsuleTimer -= dt;
    if (state.capsuleTimer <= 0) {
      state.capsuleTimer = rng.range(FALLING.capsuleEveryMin, FALLING.capsuleEveryMax);
      state.drops.push(spawnCapsule(rng, state.capsuleTurn));
      state.capsuleTurn += 1;
    }

    const fallScale = drone.slowLeft > 0 ? DRONE.slowFactor : 1;
    const scoopHalf = (DRONE.width / 2) * (drone.wideLeft > 0 ? DRONE.wideFactor : 1);
    const scoopTop = DRONE.y - 6;
    const scoopBottom = DRONE.y + DRONE.height;

    for (const drop of state.drops) {
      if (!drop.active) continue;
      drop.y += drop.vy * fallScale * dt;
      drop.x += drop.vx * dt;
      drop.spin += drop.spinRate * dt;
      if (drop.driftAmp > 0) {
        drop.driftPhase += dt * 2.1;
        drop.x += Math.cos(drop.driftPhase) * drop.driftAmp * dt;
      }
      drop.x = Math.max(drop.radius, Math.min(FIELD.width - drop.radius, drop.x));

      // Splitter orbs burst into two smaller orbs partway down.
      if (drop.splitter && drop.y >= WAVES.splitterY) {
        drop.splitter = false;
        drop.active = false;
        for (const side of [-1, 1]) {
          state.drops.push({
            ...drop,
            active: true,
            splitter: false,
            radius: FALLING.orbRadius - 2,
            x: drop.x + side * 14,
            vx: side * 70,
          });
        }
        burst(drop.x, drop.y, 6, '#5ff2d0', 120);
        continue;
      }

      const inScoopX = Math.abs(drop.x - drone.x) <= scoopHalf + drop.radius * 0.4;
      const inScoopY = drop.y + drop.radius >= scoopTop && drop.y - drop.radius <= scoopBottom;

      if (drop.kind === KIND_SHARD) {
        const dx = drop.x - drone.x;
        const dy = drop.y - (DRONE.y + DRONE.height / 2);
        const dist = Math.hypot(dx, dy);
        if (!attract && drone.invulnLeft <= 0 && dist <= DRONE.hullRadius + drop.radius) {
          drop.active = false;
          events |= hitShard(drop);
          if (events & EVENT_OVER) state.over = true;
          continue;
        }
        // A shard that slips past close to the hull pays a graze bonus, once each.
        if (!drop.grazed && drop.y > DRONE.y && dist <= DRONE.hullRadius + drop.radius + FALLING.grazeBand) {
          drop.grazed = true;
          if (!attract) {
            state.grazes += 1;
            award(FALLING.grazeScore, drop.x, drop.y, `GRAZE +${FALLING.grazeScore * multiplierForCombo(state.combo)}`);
            burst(drop.x, drop.y, 3, '#ffd94d', 110);
            events |= EVENT_GRAZE;
          }
        }
      } else if (inScoopX && inScoopY) {
        drop.active = false;
        if (!attract) events |= catchDrop(drop);
        else burst(drop.x, drop.y, 5, '#5ff2d0', 130);
        continue;
      }

      if (drop.y - drop.radius > FIELD.groundY) {
        drop.active = false;
        if (!attract && (drop.kind === KIND_ORB || drop.kind === KIND_GOLDEN)) {
          if (state.combo > 0) addFloater(drop.x, FIELD.groundY - 14, 'COMBO LOST', 'danger');
          state.combo = 0;
          events |= EVENT_MISS;
        }
      }
    }
    state.drops = state.drops.filter((drop) => drop.active);

    // Wave progression and extra lives ride on the catch count and score.
    const earnedWave = 1 + Math.floor(state.caught / WAVES.catchesPerWave);
    if (!attract && earnedWave > state.wave) {
      state.wave = earnedWave;
      state.waveBannerLeft = FX.waveBannerSeconds;
      events |= EVENT_WAVE;
    }
    if (!attract && state.score >= state.nextExtraLifeAt) {
      state.nextExtraLifeAt += LIVES.extraEvery;
      if (state.lives < LIVES.max) {
        state.lives += 1;
        addFloater(drone.x, DRONE.y - 44, 'EXTRA LIFE', 'power');
        events |= EVENT_EXTRA_LIFE;
      }
    }

    for (const particle of state.particles) {
      particle.life -= dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vy += 260 * dt;
    }
    state.particles = state.particles.filter((particle) => particle.life > 0);

    for (const floater of state.floaters) {
      floater.life -= dt;
      floater.y -= 42 * dt;
    }
    state.floaters = state.floaters.filter((floater) => floater.life > 0);

    return events;
  }

  return { state, reset, step };
}
