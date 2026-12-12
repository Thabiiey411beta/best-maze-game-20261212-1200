// audio.js — tiny WebAudio blips for Lantern Labyrinth. No audio files:
// every sound is a short oscillator envelope, created lazily on the first
// user gesture so browsers never block it.

let ctx = null;
let muted = false;

function ensureContext() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

/** One enveloped tone. `slideTo` optionally glides the pitch. */
function tone(freq, { dur = 0.12, type = 'sine', gain = 0.12, slideTo = null, delay = 0 } = {}) {
  if (muted) return;
  const ac = ensureContext();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  amp.gain.setValueAtTime(0, t0);
  amp.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

export const sfx = {
  step() { tone(180 + Math.random() * 40, { dur: 0.05, type: 'triangle', gain: 0.03 }); },
  bump() { tone(90, { dur: 0.09, type: 'square', gain: 0.05 }); },
  gem() { tone(880, { dur: 0.14, gain: 0.1 }); tone(1318, { dur: 0.18, gain: 0.08, delay: 0.06 }); },
  key() { tone(659, { dur: 0.12, type: 'triangle', gain: 0.12 }); tone(988, { dur: 0.2, type: 'triangle', gain: 0.12, delay: 0.09 }); },
  gate() { tone(196, { dur: 0.35, type: 'sawtooth', gain: 0.06, slideTo: 98 }); tone(523, { dur: 0.2, delay: 0.18, gain: 0.08 }); },
  flask() { tone(440, { dur: 0.2, gain: 0.09, slideTo: 740 }); },
  hurt() { tone(320, { dur: 0.3, type: 'sawtooth', gain: 0.1, slideTo: 110 }); },
  hint() { tone(1175, { dur: 0.16, gain: 0.07 }); tone(1568, { dur: 0.22, gain: 0.06, delay: 0.08 }); },
  clear() { [523, 659, 784, 1047].forEach((f, i) => tone(f, { dur: 0.24, gain: 0.1, delay: i * 0.11 })); },
  victory() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, { dur: 0.3, gain: 0.1, delay: i * 0.13 })); },
  gameOver() { [392, 330, 262, 196].forEach((f, i) => tone(f, { dur: 0.32, type: 'triangle', gain: 0.1, delay: i * 0.16 })); },
};
