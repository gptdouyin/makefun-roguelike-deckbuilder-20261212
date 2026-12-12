// Tiny WebAudio synth: card plays, hits, coins, heals, victory jingle. No assets.
let ctx = null;
let muted = false;
export function setMuted(m) { muted = m; }
export function isMuted() { return muted; }

function ac() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

function tone(freq, dur, type = 'sine', vol = 0.12, when = 0, slideTo = null) {
  const a = ac(); if (!a || muted) return;
  const t = a.currentTime + when;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t); o.stop(t + dur + 0.02);
}

export const sfx = {
  play() { tone(520, 0.09, 'triangle', 0.1, 0, 760); },
  hit() { tone(180, 0.12, 'square', 0.10, 0, 70); tone(90, 0.15, 'sawtooth', 0.06); },
  block() { tone(320, 0.1, 'triangle', 0.1, 0, 240); },
  hurt() { tone(140, 0.16, 'sawtooth', 0.12, 0, 60); },
  draw() { tone(660, 0.06, 'sine', 0.06); },
  coin() { tone(990, 0.08, 'square', 0.07); tone(1320, 0.12, 'square', 0.07, 0.07); },
  heal() { tone(523, 0.12, 'sine', 0.09); tone(659, 0.12, 'sine', 0.09, 0.1); tone(784, 0.18, 'sine', 0.09, 0.2); },
  die() { tone(220, 0.4, 'sawtooth', 0.1, 0, 40); },
  win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, 'triangle', 0.11, i * 0.13)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.25, 'triangle', 0.1, i * 0.15)); },
  click() { tone(740, 0.05, 'square', 0.06); },
  relic() { tone(880, 0.15, 'sine', 0.1); tone(1174, 0.2, 'sine', 0.1, 0.12); },
};
