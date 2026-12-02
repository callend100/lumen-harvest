// Sound effects synthesized with WebAudio: no audio files, nothing to load. The context
// is created lazily on the first user gesture (browsers require one), and every call is
// a no-op until then or when muted.

/** Pentatonic ladder the catch blip climbs as the combo grows. */
const LADDER = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

export function createSound() {
  let ctx = null;
  let master = null;
  let muted = false;

  function ensure() {
    if (ctx !== null) return true;
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return false;
    ctx = new AudioCtor();
    master = ctx.createGain();
    master.gain.value = 0.16;
    master.connect(ctx.destination);
    return true;
  }

  function tone(freq, seconds, type, volume, slideTo) {
    if (muted || !ensure()) return;
    if (ctx.state === 'suspended') ctx.resume();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + seconds);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + seconds + 0.02);
  }

  function noise(seconds, volume, filterFreq) {
    if (muted || !ensure()) return;
    if (ctx.state === 'suspended') ctx.resume();
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(now);
  }

  return {
    /** Call from a click or keypress so the browser allows audio. */
    unlock() {
      ensure();
      if (ctx && ctx.state === 'suspended') ctx.resume();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    catchOrb(combo) {
      tone(LADDER[Math.min(LADDER.length - 1, Math.floor(combo / 3))], 0.12, 'sine', 0.5);
    },
    golden() {
      tone(1046.5, 0.1, 'triangle', 0.5);
      tone(1318.51, 0.12, 'triangle', 0.45);
      tone(1567.98, 0.18, 'triangle', 0.4);
    },
    graze() {
      tone(2093, 0.05, 'square', 0.12);
    },
    hit() {
      tone(140, 0.28, 'sawtooth', 0.6, 55);
      noise(0.22, 0.5, 700);
    },
    blocked() {
      tone(660, 0.12, 'triangle', 0.45, 440);
    },
    powerup() {
      tone(659.25, 0.09, 'triangle', 0.45);
      tone(987.77, 0.14, 'triangle', 0.45);
    },
    wave() {
      tone(523.25, 0.1, 'triangle', 0.4);
      tone(659.25, 0.1, 'triangle', 0.4);
      tone(783.99, 0.16, 'triangle', 0.45);
    },
    extraLife() {
      tone(783.99, 0.1, 'sine', 0.45);
      tone(1046.5, 0.18, 'sine', 0.45);
    },
    dash() {
      noise(0.14, 0.25, 1800);
    },
    over() {
      tone(392, 0.22, 'triangle', 0.5);
      tone(311.13, 0.22, 'triangle', 0.5);
      tone(233.08, 0.4, 'triangle', 0.5);
    },
  };
}
