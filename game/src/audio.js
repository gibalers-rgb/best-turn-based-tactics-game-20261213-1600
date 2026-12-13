// Emberfall Tactics — sound WebAudio murni (tanpa file audio eksternal).
// Semua bunyi disintesis: nada pendek, noise untuk ledakan/panah, arpeggio.

let ctx = null;
let master = null;
let muted = false;
let ambientNodes = null;

export function initAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
}

export function setMuted(value) {
  muted = !!value;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

export function isMuted() { return muted; }

function tone(freq, dur, type, vol, slideTo, delay) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + (delay || 0);
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  gain.gain.setValueAtTime(vol || 0.2, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur, vol, filterFreq, delay) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + (delay || 0);
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFreq || 1200;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol || 0.25, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(gain).connect(master);
  src.start(t0);
}

export const sfx = {
  select() { tone(660, 0.07, 'triangle', 0.12); tone(880, 0.06, 'triangle', 0.08, null, 0.04); },
  deselect() { tone(440, 0.07, 'triangle', 0.08, 330); },
  step() { noise(0.05, 0.05, 500); },
  move() { tone(300, 0.12, 'sine', 0.08, 420); },
  sword() { noise(0.12, 0.2, 3200); tone(180, 0.14, 'square', 0.1, 90); },
  bow() { tone(900, 0.16, 'sawtooth', 0.05, 300); noise(0.1, 0.08, 2400); },
  fire() { noise(0.45, 0.3, 900); tone(120, 0.4, 'sine', 0.25, 45); },
  magic() { tone(520, 0.25, 'sine', 0.14, 1040); tone(780, 0.25, 'triangle', 0.1, 1560, 0.06); },
  heal() { [523, 659, 784].forEach((f, i) => tone(f, 0.28, 'sine', 0.12, null, i * 0.09)); },
  shield() { tone(392, 0.2, 'triangle', 0.16); tone(587, 0.3, 'triangle', 0.14, null, 0.08); },
  shadow() { tone(1200, 0.2, 'sine', 0.1, 240); noise(0.15, 0.06, 1800); },
  hurt() { tone(220, 0.15, 'square', 0.1, 140); },
  death() { tone(330, 0.5, 'triangle', 0.16, 82); noise(0.3, 0.12, 700); },
  miss() { noise(0.12, 0.07, 3000); },
  crit() { noise(0.18, 0.25, 3600); tone(1046, 0.2, 'square', 0.1, 1568); },
  turn() { tone(587, 0.14, 'triangle', 0.14); tone(880, 0.2, 'triangle', 0.14, null, 0.11); },
  enemyTurn() { tone(294, 0.18, 'triangle', 0.14); tone(220, 0.26, 'triangle', 0.14, null, 0.13); },
  error() { tone(196, 0.16, 'square', 0.08); },
  victory() {
    [523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone(f, 0.34, 'triangle', 0.16, null, i * 0.14));
  },
  defeat() {
    [392, 370, 349, 311].forEach((f, i) => tone(f, 0.42, 'triangle', 0.15, null, i * 0.2));
  },
  levelup() { [440, 554, 659, 880].forEach((f, i) => tone(f, 0.24, 'sine', 0.13, null, i * 0.08)); },
};

// Pad ambient pelan: dua osilator detuned + LFO gain. Dimulai setelah
// interaksi pertama (kebijakan autoplay browser).
export function startAmbient() {
  if (!ctx || ambientNodes) return;
  const gain = ctx.createGain();
  gain.gain.value = 0.035;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 520;
  const oscA = ctx.createOscillator();
  const oscB = ctx.createOscillator();
  oscA.type = 'sine'; oscA.frequency.value = 110;
  oscB.type = 'sine'; oscB.frequency.value = 164.8;
  const lfo = ctx.createOscillator();
  const lfoGain = ctx.createGain();
  lfo.frequency.value = 0.07;
  lfoGain.gain.value = 0.015;
  lfo.connect(lfoGain).connect(gain.gain);
  oscA.connect(filter); oscB.connect(filter);
  filter.connect(gain).connect(master);
  oscA.start(); oscB.start(); lfo.start();
  ambientNodes = { oscA, oscB, lfo, gain };
}

export function stopAmbient() {
  if (!ambientNodes) return;
  try {
    ambientNodes.oscA.stop(); ambientNodes.oscB.stop(); ambientNodes.lfo.stop();
  } catch (e) { /* sudah berhenti */ }
  ambientNodes = null;
}
