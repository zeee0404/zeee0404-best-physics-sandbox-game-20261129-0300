// audio.js — all of Rubble Yard's sound, synthesized with WebAudio.
// No audio files ship with the game: every blip, thud and chime is an
// oscillator shaped by an envelope. The AudioContext is created lazily on
// the first user gesture, so importing this file touches no browser API.

let audioContext = null;
let muted = false;

export function ensureAudio() {
  if (audioContext) return audioContext;
  const Ctor = typeof window !== 'undefined' ? window.AudioContext || window.webkitAudioContext : null;
  if (!Ctor) return null;
  audioContext = new Ctor();
  return audioContext;
}

export function setMuted(value) {
  muted = Boolean(value);
}

export function isMuted() {
  return muted;
}

function tone(freq, duration, type, volume, slideTo = null, delay = 0) {
  if (muted) return;
  const ctx = ensureAudio();
  if (!ctx) return;
  if (ctx.state === 'suspended') void ctx.resume();
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), start + duration);
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

function noiseBurst(duration, volume, lowpass) {
  if (muted) return;
  const ctx = ensureAudio();
  if (!ctx) return;
  if (ctx.state === 'suspended') void ctx.resume();
  const length = Math.floor(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = lowpass;
  const gain = ctx.createGain();
  gain.gain.value = volume;
  source.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  source.start();
}

export function playPlace() {
  tone(340, 0.09, 'triangle', 0.18, 520);
}

export function playThud(strength) {
  noiseBurst(0.12, Math.min(0.3, 0.08 + strength * 0.02), 700);
  tone(90, 0.12, 'sine', 0.2, 55);
}

export function playExplosion() {
  noiseBurst(0.5, 0.5, 900);
  tone(160, 0.45, 'sawtooth', 0.22, 40);
}

export function playGoal() {
  // A little rising chime: C, E, G, C.
  const notes = [523, 659, 784, 1047];
  notes.forEach((freq, i) => tone(freq, 0.28, 'sine', 0.22, null, i * 0.11));
}

export function playClick() {
  tone(660, 0.05, 'square', 0.08, 880);
}

export function playSnap() {
  noiseBurst(0.08, 0.25, 2400);
  tone(220, 0.1, 'triangle', 0.15, 110);
}
