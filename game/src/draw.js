// Everything the player sees: the neon field, the drone, the falling orbs and shards,
// particles, floating score text, the HUD and the title / pause / game-over panels.
// Pure drawing from world state; it never changes the game.

import { COMBO, DRONE, FALLING, FIELD, FX } from './tuning.js';
import { CAPSULE_AEGIS, CAPSULE_DRIFT, CAPSULE_WIDE, KIND_CAPSULE, KIND_GOLDEN, KIND_SHARD } from './waves.js';
import { multiplierForCombo } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const FONT = 'system-ui, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
const COLOURS = {
  orbCore: '#eafff8',
  orbMid: '#5ff2d0',
  orbEdge: 'rgba(37, 214, 178, 0)',
  goldenCore: '#fff6d8',
  goldenMid: '#ffd94d',
  goldenEdge: 'rgba(255, 190, 40, 0)',
  shard: '#ff5470',
  shardDark: '#a11236',
  capsuleWide: '#4dc9ff',
  capsuleAegis: '#b18cff',
  capsuleDrift: '#ffb84d',
  droneHull: '#e8f4ff',
  droneAccent: '#37c8ff',
  text: '#f4f8ff',
  dim: 'rgba(200, 218, 255, 0.72)',
  panel: 'rgba(10, 14, 34, 0.82)',
  panelEdge: 'rgba(95, 242, 208, 0.55)',
};

/** A soft radial glow sprite, rendered once and blitted many times. */
function glowSprite(core, mid, edge, size) {
  const sprite = document.createElement('canvas');
  sprite.width = size;
  sprite.height = size;
  const ctx = sprite.getContext('2d');
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, core);
  gradient.addColorStop(0.35, mid);
  gradient.addColorStop(1, edge);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  return sprite;
}

/** Deterministic star positions, so the sky is the same every run. */
function starField(count, seed) {
  const stars = [];
  let s = seed >>> 0;
  const rand = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < count; i += 1) {
    stars.push({ x: rand() * FIELD.width, y: rand() * FIELD.groundY, r: 0.6 + rand() * 1.5, tw: rand() * Math.PI * 2 });
  }
  return stars;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const orbGlow = glowSprite(COLOURS.orbCore, COLOURS.orbMid, COLOURS.orbEdge, 64);
  const goldenGlow = glowSprite(COLOURS.goldenCore, COLOURS.goldenMid, COLOURS.goldenEdge, 72);
  const starsFar = starField(90, 1234567);
  const starsNear = starField(45, 7654321);

  function roundedRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawBackground(time) {
    const sky = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    sky.addColorStop(0, '#0b0e2a');
    sky.addColorStop(0.55, '#10163d');
    sky.addColorStop(1, '#1a1140');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);

    // Two parallax star layers drifting slowly down, like falling through the field.
    ctx.fillStyle = 'rgba(180, 210, 255, 0.5)';
    for (const star of starsFar) {
      const y = (star.y + time * 6) % FIELD.groundY;
      ctx.globalAlpha = 0.35 + 0.3 * Math.sin(time * 1.7 + star.tw);
      ctx.beginPath();
      ctx.arc(star.x, y, star.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(220, 240, 255, 0.85)';
    for (const star of starsNear) {
      const y = (star.y + time * 14) % FIELD.groundY;
      ctx.globalAlpha = 0.55 + 0.4 * Math.sin(time * 2.3 + star.tw);
      ctx.beginPath();
      ctx.arc(star.x, y, star.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Distant glowing hills and the ground line the orbs land on.
    ctx.fillStyle = 'rgba(38, 30, 92, 0.85)';
    ctx.beginPath();
    ctx.moveTo(0, FIELD.groundY);
    for (let x = 0; x <= FIELD.width; x += 48) {
      ctx.lineTo(x, FIELD.groundY - 26 - 18 * Math.sin(x * 0.011 + 1.3) - 10 * Math.sin(x * 0.023));
    }
    ctx.lineTo(FIELD.width, FIELD.groundY);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#0d1233';
    ctx.fillRect(0, FIELD.groundY, FIELD.width, FIELD.height - FIELD.groundY);
    ctx.fillStyle = 'rgba(95, 242, 208, 0.65)';
    ctx.fillRect(0, FIELD.groundY, FIELD.width, 2);
  }

  function drawOrb(drop, time) {
    const pulse = 1 + 0.12 * Math.sin(time * 6 + drop.x * 0.05);
    const size = drop.radius * 4.4 * pulse;
    const sprite = drop.kind === KIND_GOLDEN ? goldenGlow : orbGlow;
    ctx.drawImage(sprite, drop.x - size / 2, drop.y - size / 2, size, size);
    ctx.fillStyle = drop.kind === KIND_GOLDEN ? '#fff3c4' : '#eafff8';
    ctx.beginPath();
    ctx.arc(drop.x, drop.y, drop.radius * 0.55, 0, Math.PI * 2);
    ctx.fill();
    if (drop.kind === KIND_GOLDEN) {
      ctx.strokeStyle = 'rgba(255, 217, 77, 0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(drop.x, drop.y, drop.radius * (1.25 + 0.15 * Math.sin(time * 8)), 0, Math.PI * 2);
      ctx.stroke();
    }
    if (drop.splitter) {
      ctx.strokeStyle = 'rgba(234, 255, 248, 0.85)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(drop.x - drop.radius * 0.7, drop.y);
      ctx.lineTo(drop.x + drop.radius * 0.7, drop.y);
      ctx.stroke();
    }
  }

  function drawShard(drop) {
    ctx.save();
    ctx.translate(drop.x, drop.y);
    ctx.rotate(drop.spin);
    const r = drop.radius;
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.25);
    ctx.lineTo(r * 0.85, -r * 0.2);
    ctx.lineTo(r * 0.5, r * 1.1);
    ctx.lineTo(-r * 0.55, r * 0.95);
    ctx.lineTo(-r * 0.9, -r * 0.25);
    ctx.closePath();
    ctx.fillStyle = COLOURS.shard;
    ctx.fill();
    ctx.strokeStyle = '#ffd7de';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = COLOURS.shardDark;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.55);
    ctx.lineTo(r * 0.4, r * 0.35);
    ctx.lineTo(-r * 0.35, r * 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawCapsule(drop) {
    const colour =
      drop.capsule === CAPSULE_WIDE ? COLOURS.capsuleWide : drop.capsule === CAPSULE_AEGIS ? COLOURS.capsuleAegis : COLOURS.capsuleDrift;
    const label = drop.capsule === CAPSULE_WIDE ? 'W' : drop.capsule === CAPSULE_AEGIS ? 'A' : 'D';
    const w = FALLING.capsuleWidth;
    const h = FALLING.capsuleHeight;
    roundedRect(drop.x - w / 2, drop.y - h / 2, w, h, h / 2);
    ctx.fillStyle = colour;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = '#0b0e2a';
    ctx.font = `800 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, drop.x, drop.y + 1);
  }

  function drawDrone(state, time) {
    const drone = state.drone;
    const blink = drone.invulnLeft > 0 && Math.floor(time * 14) % 2 === 0;
    ctx.save();
    ctx.translate(drone.x, DRONE.y + DRONE.height / 2);
    ctx.rotate(drone.tilt);
    if (blink) ctx.globalAlpha = 0.35;

    // A soft pool of light under the hull so the drone reads against the dark hills.
    ctx.save();
    ctx.scale(1, 0.32);
    const pool = ctx.createRadialGradient(0, 0, 0, 0, 0, DRONE.width * 0.85);
    pool.addColorStop(0, 'rgba(95, 242, 208, 0.28)');
    pool.addColorStop(1, 'rgba(95, 242, 208, 0)');
    ctx.fillStyle = pool;
    ctx.beginPath();
    ctx.arc(0, DRONE.height * 1.6, DRONE.width * 0.85, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Thruster flame, longer while dashing.
    const flame = 10 + 5 * Math.sin(time * 31) + (drone.dashLeft > 0 ? 14 : 0);
    ctx.fillStyle = 'rgba(255, 170, 60, 0.85)';
    ctx.beginPath();
    ctx.moveTo(-7, DRONE.height / 2);
    ctx.lineTo(0, DRONE.height / 2 + flame);
    ctx.lineTo(7, DRONE.height / 2);
    ctx.closePath();
    ctx.fill();

    // Hull: a wide scoop over a rounded body.
    const w = DRONE.width;
    const h = DRONE.height;
    ctx.fillStyle = COLOURS.droneHull;
    ctx.beginPath();
    ctx.moveTo(-w / 2, -h / 2 + 4);
    ctx.quadraticCurveTo(0, -h / 2 - 7, w / 2, -h / 2 + 4);
    ctx.lineTo(w / 2 - 8, h / 2);
    ctx.quadraticCurveTo(0, h / 2 + 5, -w / 2 + 8, h / 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = COLOURS.droneAccent;
    ctx.fillRect(-w / 2 + 3, -h / 2 + 2, w - 6, 5);
    // Cockpit dome.
    ctx.fillStyle = '#123a5e';
    ctx.beginPath();
    ctx.arc(0, -2, 8, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = 'rgba(180, 235, 255, 0.9)';
    ctx.beginPath();
    ctx.arc(-2.5, -5, 2.6, 0, Math.PI * 2);
    ctx.fill();
    // Scoop glow line, brighter while WIDE is active.
    ctx.strokeStyle = drone.wideLeft > 0 ? '#4dc9ff' : 'rgba(95, 242, 208, 0.75)';
    ctx.lineWidth = drone.wideLeft > 0 ? 3.4 : 2.2;
    ctx.beginPath();
    ctx.moveTo(-w / 2 - (drone.wideLeft > 0 ? 10 : 0), -h / 2 - 3);
    ctx.quadraticCurveTo(0, -h / 2 - 11, w / 2 + (drone.wideLeft > 0 ? 10 : 0), -h / 2 - 3);
    ctx.stroke();
    ctx.restore();

    if (drone.shield) {
      ctx.strokeStyle = 'rgba(177, 140, 255, 0.85)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(drone.x, DRONE.y + DRONE.height / 2, DRONE.hullRadius + 12 + 2 * Math.sin(time * 5), 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawParticles(state) {
    for (const particle of state.particles) {
      ctx.globalAlpha = Math.max(0, particle.life / FX.particleLife);
      ctx.fillStyle = particle.colour;
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawFloaters(state) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const floater of state.floaters) {
      const alpha = Math.min(1, floater.life / 0.35);
      ctx.globalAlpha = alpha;
      ctx.font = floater.kind === 'score' ? `800 19px ${FONT}` : `800 16px ${FONT}`;
      ctx.fillStyle = floater.kind === 'danger' ? '#ff8296' : floater.kind === 'power' ? '#cdb4ff' : '#a7ffe9';
      ctx.strokeStyle = 'rgba(5, 8, 24, 0.85)';
      ctx.lineWidth = 4;
      ctx.strokeText(floater.text, floater.x, floater.y);
      ctx.fillText(floater.text, floater.x, floater.y);
    }
    ctx.globalAlpha = 1;
  }

  function hudBacking(x, y, w, h) {
    roundedRect(x, y, w, h, 8);
    ctx.fillStyle = 'rgba(6, 9, 26, 0.55)';
    ctx.fill();
  }

  function drawHud(state) {
    const drone = state.drone;
    ctx.textBaseline = 'middle';

    // Lives, top-left corner: one drone glyph per life.
    hudBacking(10, 10, 168, 46);
    ctx.fillStyle = COLOURS.dim;
    ctx.font = `700 13px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('LIVES', 20, 24);
    for (let i = 0; i < state.lives; i += 1) {
      const x = 24 + i * 24;
      ctx.fillStyle = COLOURS.droneHull;
      ctx.beginPath();
      ctx.moveTo(x, 44);
      ctx.lineTo(x + 8, 34);
      ctx.lineTo(x + 16, 44);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = COLOURS.droneAccent;
      ctx.fillRect(x + 2, 42, 12, 3);
    }

    // Score, top centre, with the combo multiplier and its progress bar beneath.
    hudBacking(FIELD.width / 2 - 130, 10, 260, 62);
    ctx.textAlign = 'center';
    ctx.fillStyle = COLOURS.dim;
    ctx.font = `700 13px ${FONT}`;
    ctx.fillText('SCORE', FIELD.width / 2, 24);
    ctx.fillStyle = COLOURS.text;
    ctx.font = `800 30px ${FONT}`;
    ctx.fillText(String(state.score), FIELD.width / 2, 48);
    const multiplier = multiplierForCombo(state.combo);
    const intoStep = (state.combo % COMBO.perStep) / COMBO.perStep;
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(FIELD.width / 2 - 70, 66, 140, 5);
    ctx.fillStyle = '#5ff2d0';
    ctx.fillRect(FIELD.width / 2 - 70, 66, 140 * (multiplier >= COMBO.maxMultiplier ? 1 : intoStep), 5);
    ctx.fillStyle = '#a7ffe9';
    ctx.font = `800 15px ${FONT}`;
    ctx.fillText(`COMBO x${multiplier}`, FIELD.width / 2, 84);

    // Wave, top-right corner.
    hudBacking(FIELD.width - 158, 10, 148, 46);
    ctx.textAlign = 'right';
    ctx.fillStyle = COLOURS.dim;
    ctx.font = `700 13px ${FONT}`;
    ctx.fillText('WAVE', FIELD.width - 20, 24);
    ctx.fillStyle = COLOURS.text;
    ctx.font = `800 24px ${FONT}`;
    ctx.fillText(String(state.wave), FIELD.width - 20, 44);

    // Active power-up chips, bottom-left; dash readiness, bottom-right.
    ctx.textAlign = 'left';
    let chipY = FIELD.height - 58;
    const chips = [];
    if (drone.wideLeft > 0) chips.push([`WIDE ${drone.wideLeft.toFixed(1)}s`, COLOURS.capsuleWide]);
    if (drone.slowLeft > 0) chips.push([`DRIFT ${drone.slowLeft.toFixed(1)}s`, COLOURS.capsuleDrift]);
    if (drone.shield) chips.push(['AEGIS READY', COLOURS.capsuleAegis]);
    for (const [text, colour] of chips) {
      hudBacking(10, chipY, 128, 24);
      ctx.fillStyle = colour;
      ctx.font = `800 13px ${FONT}`;
      ctx.fillText(text, 18, chipY + 13);
      chipY -= 30;
    }
    ctx.textAlign = 'right';
    ctx.fillStyle = drone.dashCooldown <= 0 ? '#a7ffe9' : 'rgba(200,218,255,0.5)';
    ctx.font = `700 13px ${FONT}`;
    ctx.fillText(drone.dashCooldown <= 0 ? 'DASH READY (SPACE)' : 'DASH ...', FIELD.width - 14, FIELD.height - 16);
  }

  function panel(x, y, w, h) {
    roundedRect(x, y, w, h, 16);
    ctx.fillStyle = COLOURS.panel;
    ctx.fill();
    ctx.strokeStyle = COLOURS.panelEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  function drawTitle(state, best) {
    panel(FIELD.width / 2 - 300, 96, 600, 300);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#5ff2d0';
    ctx.font = `900 58px ${FONT}`;
    ctx.fillText('LUMEN HARVEST', FIELD.width / 2, 168);
    ctx.fillStyle = COLOURS.text;
    ctx.font = `600 19px ${FONT}`;
    ctx.fillText('Catch the falling lumen orbs. Dodge the red blight shards.', FIELD.width / 2, 214);
    ctx.fillStyle = COLOURS.dim;
    ctx.font = `500 16px ${FONT}`;
    ctx.fillText('Move: mouse or arrow keys   Dash: Space   Pause: P', FIELD.width / 2, 250);
    ctx.fillText('Chain catches to raise your combo. Golden orbs pay big.', FIELD.width / 2, 276);
    ctx.fillText('Graze shards for bonus points. Do not let orbs hit the ground.', FIELD.width / 2, 302);
    ctx.fillStyle = '#ffd94d';
    ctx.font = `800 21px ${FONT}`;
    ctx.fillText('CLICK OR PRESS ENTER TO START', FIELD.width / 2, 346);
    if (best > 0) {
      ctx.fillStyle = COLOURS.dim;
      ctx.font = `700 15px ${FONT}`;
      ctx.fillText(`BEST ${best}`, FIELD.width / 2, 374);
    }
  }

  function drawOver(state, best) {
    panel(FIELD.width / 2 - 270, 110, 540, 290);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff8296';
    ctx.font = `900 52px ${FONT}`;
    ctx.fillText('GAME OVER', FIELD.width / 2, 178);
    ctx.fillStyle = COLOURS.dim;
    ctx.font = `700 14px ${FONT}`;
    ctx.fillText('FINAL SCORE', FIELD.width / 2, 222);
    ctx.fillStyle = COLOURS.text;
    ctx.font = `900 46px ${FONT}`;
    ctx.fillText(String(state.score), FIELD.width / 2, 258);
    ctx.font = `600 17px ${FONT}`;
    ctx.fillStyle = COLOURS.dim;
    ctx.fillText(
      `Wave ${state.wave}   Best combo x${multiplierForCombo(state.bestCombo)}   Orbs ${state.caught}   Grazes ${state.grazes}`,
      FIELD.width / 2,
      298,
    );
    ctx.fillText(`Best ${best}`, FIELD.width / 2, 324);
    ctx.fillStyle = '#ffd94d';
    ctx.font = `800 20px ${FONT}`;
    ctx.fillText('PRESS R OR CLICK TO PLAY AGAIN', FIELD.width / 2, 364);
  }

  function draw(state, screen, best) {
    const time = state.time;
    ctx.save();
    if (state.shakeLeft > 0) {
      const mag = FX.shakePixels * (state.shakeLeft / FX.shakeSeconds);
      ctx.translate((Math.random() * 2 - 1) * mag, (Math.random() * 2 - 1) * mag);
    }
    drawBackground(time);
    for (const drop of state.drops) {
      if (drop.kind === KIND_SHARD) drawShard(drop);
      else if (drop.kind === KIND_CAPSULE) drawCapsule(drop);
      else drawOrb(drop, time);
    }
    drawParticles(state);
    drawDrone(state, time);
    drawFloaters(state);
    ctx.restore();

    if (state.flashLeft > 0) {
      ctx.fillStyle = `rgba(255, 40, 70, ${0.22 * (state.flashLeft / FX.flashSeconds)})`;
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    }

    if (screen !== SCREEN_TITLE) drawHud(state);
    if (state.waveBannerLeft > 0 && screen === SCREEN_PLAY) {
      ctx.globalAlpha = Math.min(1, state.waveBannerLeft / 0.4);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#a7ffe9';
      ctx.font = `900 44px ${FONT}`;
      ctx.strokeStyle = 'rgba(5, 8, 24, 0.8)';
      ctx.lineWidth = 7;
      ctx.strokeText(`WAVE ${state.wave}`, FIELD.width / 2, 150);
      ctx.fillText(`WAVE ${state.wave}`, FIELD.width / 2, 150);
      ctx.globalAlpha = 1;
    }
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    if (screen === SCREEN_OVER) drawOver(state, best);
    if (screen === SCREEN_PAUSED) {
      panel(FIELD.width / 2 - 170, 210, 340, 110);
      ctx.textAlign = 'center';
      ctx.fillStyle = COLOURS.text;
      ctx.font = `900 36px ${FONT}`;
      ctx.fillText('PAUSED', FIELD.width / 2, 258);
      ctx.fillStyle = COLOURS.dim;
      ctx.font = `600 15px ${FONT}`;
      ctx.fillText('Press P to resume', FIELD.width / 2, 290);
    }
  }

  return { draw };
}
