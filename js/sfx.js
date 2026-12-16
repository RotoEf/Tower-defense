// Procedural sound effects (Web Audio API, no audio files needed).
let ctx = null, master = null, noiseBuf = null;
let muted = localStorage.getItem('pte_muted') === '1';
const last = {};

function init() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = muted ? 0 : 0.55;
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6;
  master.connect(comp); comp.connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return ctx;
}
// Browsers only allow audio after a user gesture.
export function unlock() { if (init() && ctx.state === 'suspended') ctx.resume(); }
['pointerdown', 'keydown', 'touchstart'].forEach(ev => window.addEventListener(ev, unlock, { passive: true }));

export function isMuted() { return muted; }
export function setMuted(m) {
  muted = m; localStorage.setItem('pte_muted', m ? '1' : '0');
  if (master) master.gain.setTargetAtTime(m ? 0 : 0.55, ctx.currentTime, 0.02);
}

function env(g, t, a, peak, dec) {
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
}
function noise(t, dur, { type = 'bandpass', f = 1000, f2 = null, q = 1, vol = 0.5, a = 0.005 } = {}) {
  const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
  const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
  if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = ctx.createGain(); env(g, t, a, vol, dur);
  s.connect(fl); fl.connect(g); g.connect(master); s.start(t, Math.random() * 0.5); s.stop(t + a + dur + 0.05);
}
function tone(t, dur, { f = 440, f2 = null, type = 'sine', vol = 0.3, a = 0.005 } = {}) {
  const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = ctx.createGain(); env(g, t, a, vol, dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + a + dur + 0.05);
}

const SOUNDS = {
  swing: t => noise(t, 0.16, { f: 600, f2: 3200, q: 1.5, vol: 0.35, a: 0.03 }),
  slash: t => { noise(t, 0.09, { type: 'highpass', f: 2500, vol: 0.3 }); tone(t, 0.12, { f: 180, f2: 60, type: 'triangle', vol: 0.45 }); tone(t, 0.25, { f: 1800 + Math.random() * 400, f2: 1500, type: 'sine', vol: 0.06 }); },
  thrust: t => { noise(t, 0.08, { f: 1500, f2: 400, q: 2, vol: 0.35 }); tone(t, 0.1, { f: 220, f2: 80, type: 'triangle', vol: 0.4 }); },
  aura: t => { tone(t, 0.35, { f: 330, f2: 660, type: 'sine', vol: 0.08, a: 0.03 }); tone(t, 0.35, { f: 495, f2: 990, type: 'sine', vol: 0.05, a: 0.03 }); },
  arrow: t => { tone(t, 0.09, { f: 900, f2: 300, type: 'triangle', vol: 0.18 }); noise(t, 0.12, { type: 'highpass', f: 3000, vol: 0.12, a: 0.02 }); },
  magic: t => { tone(t, 0.25, { f: 500, f2: 1400, type: 'sawtooth', vol: 0.07 }); tone(t, 0.3, { f: 750, f2: 2100, type: 'sine', vol: 0.08 }); },
  // magic attack: soft rising hum while charging, airy whoosh on cast, deep boom + sparkle on impact
  charge: t => { tone(t, 0.3, { f: 220, f2: 660, type: 'sine', vol: 0.05, a: 0.12 }); noise(t, 0.3, { f: 800, f2: 3000, q: 4, vol: 0.06, a: 0.15 }); },
  cast: t => { noise(t, 0.28, { f: 500, f2: 2600, q: 1.2, vol: 0.4, a: 0.02 }); tone(t, 0.22, { f: 700, f2: 1500, type: 'sine', vol: 0.05 }); },
  magicBoom: t => { tone(t, 0.32, { f: 120, f2: 38, type: 'sine', vol: 0.55 }); noise(t, 0.35, { type: 'lowpass', f: 2200, f2: 180, vol: 0.45 });
    tone(t + 0.01, 0.25, { f: 1900 + Math.random() * 500, f2: 1200, type: 'triangle', vol: 0.05 }); noise(t + 0.02, 0.3, { type: 'highpass', f: 6000, vol: 0.08, a: 0.01 }); },
  // base hit: short punchy thump + crack; big hit adds a deeper body and crunch
  hit: t => { tone(t, 0.09, { f: 190, f2: 55, type: 'sine', vol: 0.5 }); noise(t, 0.06, { type: 'bandpass', f: 2600, q: 0.8, vol: 0.35, a: 0.002 }); },
  hitBig: t => { tone(t, 0.18, { f: 150, f2: 35, type: 'sine', vol: 0.7 }); noise(t, 0.16, { type: 'lowpass', f: 3000, f2: 250, vol: 0.55, a: 0.002 }); noise(t, 0.05, { type: 'highpass', f: 4000, vol: 0.2, a: 0.001 }); },
    impact: t => { noise(t, 0.12, { type: 'lowpass', f: 1200, vol: 0.35 }); tone(t, 0.1, { f: 140, f2: 60, vol: 0.3 }); },
  zap: t => { noise(t, 0.22, { f: 2000, f2: 600, q: 3, vol: 0.25 }); tone(t, 0.2, { f: 1200, f2: 300, type: 'square', vol: 0.05 }); },
  cannonFire: t => { noise(t, 0.35, { type: 'lowpass', f: 900, f2: 200, vol: 0.6 }); tone(t, 0.3, { f: 90, f2: 40, vol: 0.5 }); },
  explosion: t => { noise(t, 0.7, { type: 'lowpass', f: 1400, f2: 120, vol: 0.8, a: 0.01 }); tone(t, 0.5, { f: 70, f2: 30, vol: 0.6 }); },
  wallHit: t => { noise(t, 0.15, { type: 'lowpass', f: 500, vol: 0.4 }); tone(t, 0.12, { f: 110, f2: 70, type: 'triangle', vol: 0.3 }); },
  enemyDie: t => { tone(t, 0.25, { f: 300, f2: 90, type: 'sawtooth', vol: 0.07 }); noise(t, 0.2, { f: 800, f2: 200, vol: 0.15 }); },
  gem: t => { tone(t, 0.18, { f: 1568, type: 'sine', vol: 0.06 }); tone(t + 0.06, 0.22, { f: 2093, type: 'sine', vol: 0.05 }); },
  heroDown: t => { tone(t, 0.6, { f: 330, f2: 110, type: 'triangle', vol: 0.25 }); },
  ultCharge: t => { tone(t, 0.6, { f: 200, f2: 800, type: 'sawtooth', vol: 0.06, a: 0.1 }); noise(t, 0.6, { f: 400, f2: 4000, q: 2, vol: 0.2, a: 0.2 }); [523, 659, 784].forEach((f, i) => tone(t + 0.1 + i * 0.07, 0.5, { f, vol: 0.07, a: 0.02 })); },
  ultBoom: t => { SOUNDS.explosion(t); [262, 330, 392, 523].forEach(f => tone(t, 1.0, { f, type: 'triangle', vol: 0.06, a: 0.02 })); noise(t + 0.05, 1.0, { type: 'highpass', f: 5000, f2: 2000, vol: 0.12, a: 0.05 }); },
  heal: t => { [523, 659, 784, 1047].forEach((f, i) => tone(t + i * 0.08, 0.6, { f, vol: 0.08, a: 0.02 })); noise(t, 0.8, { type: 'highpass', f: 6000, vol: 0.06, a: 0.2 }); },
  order: t => { [392, 523, 659].forEach((f, i) => tone(t + i * 0.12, 0.35, { f, type: 'square', vol: 0.05 })); tone(t + 0.36, 0.7, { f: 784, type: 'square', vol: 0.06 }); },
  build: t => { noise(t, 0.08, { type: 'lowpass', f: 900, vol: 0.4 }); tone(t, 0.08, { f: 200, f2: 120, type: 'triangle', vol: 0.3 }); noise(t + 0.12, 0.08, { type: 'lowpass', f: 900, vol: 0.3 }); },
  click: t => tone(t, 0.05, { f: 900, type: 'triangle', vol: 0.08 }),
  wave: t => { [196, 262, 330].forEach((f, i) => tone(t + i * 0.18, 0.5, { f, type: 'sawtooth', vol: 0.05, a: 0.03 })); },
  win: t => { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(t + i * 0.13, i === 5 ? 0.8 : 0.2, { f, type: 'square', vol: 0.06 })); },
  lose: t => { [392, 370, 349, 262].forEach((f, i) => tone(t + i * 0.25, i === 3 ? 0.9 : 0.3, { f, type: 'triangle', vol: 0.12 })); },
};
// Minimum gap between two plays of the same sound, so big fights don't turn into noise.
const GAP = { swing: 0.05, slash: 0.05, thrust: 0.05, aura: 0.08, arrow: 0.06, magic: 0.08, charge: 0.1, cast: 0.07, magicBoom: 0.06, hit: 0.045, hitBig: 0.08, impact: 0.05, zap: 0.08, enemyDie: 0.07, gem: 0.08, wallHit: 0.15, explosion: 0.12 };

export function play(name, delay = 0) {
  if (muted || !init() || ctx.state !== 'running') return;
  const fn = SOUNDS[name]; if (!fn) return;
  const t = ctx.currentTime + Math.max(0, delay);
  if (GAP[name] && last[name] && t - last[name] < GAP[name]) return;
  last[name] = t;
  try { fn(t); } catch (e) { /* ignore audio errors */ }
}

// UI: click blip on every button, plus a floating mute toggle.
document.addEventListener('click', ev => { if (ev.target.closest?.('button') && !ev.target.closest('#sfx-toggle')) play('click'); });
function addToggle() {
  if (document.getElementById('sfx-toggle')) return;
  const b = document.createElement('button'); b.id = 'sfx-toggle'; b.title = 'Sound on/off';
  const draw = () => { b.textContent = muted ? '🔇' : '🔊'; };
  b.onclick = () => { unlock(); setMuted(!muted); draw(); if (!muted) play('click'); };
  draw(); document.body.appendChild(b);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addToggle); else addToggle();
