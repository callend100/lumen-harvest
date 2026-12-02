// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. Screens: title (with an autopilot attract mode behind it), play, paused, over.
//
// ?seed=N fixes the falling pattern. ?shot=title|cover|late|over (with &seed=N) stages
// that scene instead of running the loop, paints it and sets window.__shotReady.

import { BEST_KEY, FIELD, STEP } from './tuning.js';
import { createRng } from './rng.js';
import {
  EVENT_BLOCKED,
  EVENT_CATCH,
  EVENT_EXTRA_LIFE,
  EVENT_GOLDEN,
  EVENT_GRAZE,
  EVENT_HIT,
  EVENT_OVER,
  EVENT_POWERUP,
  EVENT_WAVE,
  createWorld,
} from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, createControls } from './controls.js';
import { SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, createRenderer } from './draw.js';
import { createSound } from './sound.js';
import { stageShot } from './staging.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRng(seed));
const renderer = createRenderer(canvas);
const sound = createSound();

/** Fit the 960x540 canvas into the window, letterboxed, and map pointer pixels back. */
function fitCanvas() {
  const scale = Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
  canvas.style.width = `${Math.floor(FIELD.width * scale)}px`;
  canvas.style.height = `${Math.floor(FIELD.height * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

const view = {
  toFieldX(clientX) {
    const rect = canvas.getBoundingClientRect();
    return ((clientX - rect.left) / rect.width) * FIELD.width;
  },
};

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  renderer.draw(world.state, scene.screen, scene.best);
  // Paint again next frame too, so a capture that waits a beat still sees the scene.
  requestAnimationFrame(() => {
    renderer.draw(world.state, scene.screen, scene.best);
    window.__shotReady = true;
  });
}

function runGame() {
  const controls = createControls(canvas, view);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let attractTarget = FIELD.width / 2;

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    sound.unlock();
    announce('Playing. Catch the orbs, dodge the shards.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    sound.over();
    announce(`Game over. Score ${world.state.score}. Best ${best}.`);
  }

  function playSounds(events) {
    if (events & EVENT_CATCH) sound.catchOrb(world.state.combo);
    if (events & EVENT_GOLDEN) sound.golden();
    if (events & EVENT_GRAZE) sound.graze();
    if (events & EVENT_HIT) sound.hit();
    if (events & EVENT_BLOCKED) sound.blocked();
    if (events & EVENT_POWERUP) sound.powerup();
    if (events & EVENT_WAVE) sound.wave();
    if (events & EVENT_EXTRA_LIFE) sound.extraLife();
  }

  function handleActions() {
    const actions = controls.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = sound.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startGame();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  /** The title backdrop: the drone drifts after the lowest orb, unhurt. */
  function attractIntent() {
    let lowest = null;
    for (const drop of world.state.drops) {
      if (drop.kind === 'shard') continue;
      if (lowest === null || drop.y > lowest.y) lowest = drop;
    }
    if (lowest !== null) attractTarget = lowest.x;
    return { dir: 0, targetX: attractTarget, dash: false };
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, attractIntent(), true);
      return;
    }
    const intent = {
      dir: controls.keyDirection(),
      targetX: controls.pointerTarget(),
      dash: controls.dashHeld(),
    };
    const wasDashing = world.state.drone.dashLeft > 0;
    const events = world.step(STEP, intent, false);
    if (!wasDashing && world.state.drone.dashLeft > 0) sound.dash();
    playSounds(events);
    if (events & EVENT_OVER) endGame();
    else if (events & EVENT_HIT) {
      announce(world.state.lives === 1 ? 'Hit. 1 life left.' : `Hit. ${world.state.lives} lives left.`);
    } else if (events & EVENT_WAVE) {
      announce(`Wave ${world.state.wave}.`);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Lumen Harvest. Click or press Enter to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
