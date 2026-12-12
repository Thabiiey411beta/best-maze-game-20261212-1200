// Tiny synthesized sound effects. No audio files: every blip is an oscillator
// shaped on the spot, so the game stays a handful of static text files.

let context = null;
let muted = false;

export function setMuted(value) {
  muted = value;
}

export function isMuted() {
  return muted;
}

function ensureContext() {
  if (!context) {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    context = new AudioCtor();
  }
  if (context.state === 'suspended') context.resume();
  return context;
}

function tone(freq, seconds, type = 'sine', gain = 0.08, slideTo = null, delay = 0) {
  if (muted) return;
  const ctx = ensureContext();
  if (!ctx) return;
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
  amp.gain.setValueAtTime(gain, start);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  osc.connect(amp).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + seconds + 0.02);
}

export const sounds = {
  step() { tone(180 + Math.random() * 40, 0.05, 'triangle', 0.015); },
  bump() { tone(90, 0.09, 'square', 0.03, 60); },
  gem() { tone(880, 0.12, 'sine', 0.06); tone(1318, 0.16, 'sine', 0.05, null, 0.07); },
  key() { tone(659, 0.12, 'triangle', 0.07); tone(988, 0.2, 'triangle', 0.07, null, 0.1); },
  gate() { tone(196, 0.35, 'sawtooth', 0.04, 392); },
  oil() { tone(523, 0.14, 'sine', 0.05, 784); },
  trap() { tone(1400, 0.18, 'square', 0.05, 300); },
  caught() { tone(392, 0.3, 'sawtooth', 0.06, 98); },
  hint() { tone(1046, 0.2, 'sine', 0.05); },
  clear() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.28, 'triangle', 0.07, null, i * 0.12)); },
  win() { [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => tone(f, 0.34, 'triangle', 0.07, null, i * 0.15)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.36, 'triangle', 0.06, null, i * 0.17)); },
};
