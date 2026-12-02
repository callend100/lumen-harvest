// Screenshot scenes behind ?shot=title|cover|late|over. Each scene plays the real rules
// forward from a fresh world under a simple autopilot, so the frame is what a real game
// looks like and the same seed always gives the same frame. The autopilot chases the
// lowest orb, but checks first whether a shard would reach the drone on the way.

import { DRONE, FIELD, STEP } from './tuning.js';
import { EVENT_OVER } from './world.js';
import { KIND_SHARD } from './waves.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './draw.js';

const SAMPLE = 1 / 30;
const MARGIN = 12;

/** Seconds until steering toward `targetX` at full speed runs into a shard; Infinity if never. */
function timeToShard(state, targetX, horizon) {
  const drone = state.drone;
  for (let t = SAMPLE; t <= horizon; t += SAMPLE) {
    const step = Math.sign(targetX - drone.x) * Math.min(Math.abs(targetX - drone.x), DRONE.mouseSpeed * t);
    const x = Math.max(DRONE.width / 2, Math.min(FIELD.width - DRONE.width / 2, drone.x + step));
    for (const drop of state.drops) {
      if (drop.kind !== KIND_SHARD) continue;
      const y = drop.y + drop.vy * t;
      const dx = drop.x - x;
      const dy = y - (DRONE.y + DRONE.height / 2);
      if (Math.hypot(dx, dy) <= DRONE.hullRadius + drop.radius + MARGIN) return t;
    }
  }
  return Infinity;
}

/**
 * Where the autopilot wants the drone centre: the lowest catchable orb, unless a shard
 * guards that lane, in which case the nearest safe lane. A short horizon makes it careless,
 * which is how the game-over scene ends.
 */
function autopilotTarget(state, horizon) {
  const drone = state.drone;
  let target = null;
  for (const drop of state.drops) {
    if (drop.kind === KIND_SHARD) continue;
    if (target === null || drop.y > target.y) target = drop;
  }
  const wanted = target === null ? FIELD.width / 2 : target.x;
  if (timeToShard(state, wanted, horizon) === Infinity) return wanted;
  // Try lanes either side of the drone, nearest first, and take the first safe one.
  for (const offset of [90, -90, 180, -180, 300, -300]) {
    const lane = Math.max(DRONE.width / 2, Math.min(FIELD.width - DRONE.width / 2, drone.x + offset));
    if (timeToShard(state, lane, horizon) === Infinity) return lane;
  }
  return drone.x;
}

/** Play `seconds` of game under the autopilot; stops early if the run ends. */
function playSeconds(world, seconds, horizon, attract) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const targetX = autopilotTarget(world.state, horizon);
    const events = world.step(STEP, { dir: 0, targetX, dash: false }, attract);
    if (events & EVENT_OVER) break;
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the best
 * score to show. Scenes: title (attract mode behind the panel), cover (a lively
 * mid-game frame), late (a dense high-wave frame), over (the run has ended).
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'title') {
    playSeconds(world, 7, 0.8, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'late') {
    playSeconds(world, 110, 0.9, false);
    if (!world.state.over) {
      // Top the field up so the frame is dense even if the pilot had a quiet stretch:
      // keep playing until the sky is busy, at most ten more seconds.
      for (let i = 0; i < 600 && world.state.drops.length < 14; i += 1) {
        const events = world.step(STEP, { dir: 0, targetX: autopilotTarget(world.state, 0.9), dash: false }, false);
        if (events & EVENT_OVER) break;
      }
    }
    return { screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'over') {
    // No lookahead at all: the pilot chases orbs straight into shards and dies within
    // the first minutes, like a careless first run.
    playSeconds(world, 240, 0, false);
    // Let the hit flash and shake settle so the panel reads cleanly.
    world.state.flashLeft = 0;
    world.state.shakeLeft = 0;
    return { screen: SCREEN_OVER, best: world.state.score };
  }
  // cover: a solid mid-game frame with score, combo and traffic on screen.
  playSeconds(world, 38, 0.8, false);
  if (!world.state.over) {
    for (let i = 0; i < 300 && world.state.drops.length < 9; i += 1) {
      const events = world.step(STEP, { dir: 0, targetX: autopilotTarget(world.state, 0.8), dash: false }, false);
      if (events & EVENT_OVER) break;
    }
  }
  return { screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}
