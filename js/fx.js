// Attack-effect renderer for hero attacks (data comes from js/heroes.js).
// Usage:
//   const fx = new FxEngine();
//   fx.play(items, { x, y } /* hero */, targets /* [{x,y}], first = main target */, wall /* {x,y,h} */);
//   each frame: fx.update(dt); fx.draw(ctx);
// It is self-contained so battle.js can use it later.

const rnd = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;

// Build the effect list for a hero at a given class step (0 = base, 1 = Lv5, 2 = Lv20, 3 = Lv35, 4 = Lv50)
export function attackFx(hero, step) {
  let items = [...hero.attack.fx];
  hero.ups.slice(0, step).forEach(u => { if (u.atk) items = items.concat(u.atk); });
  return items;
}
export function ultFx(hero, step) {
  let items = [...hero.ult.fx];
  hero.ups.slice(0, step).forEach(u => { if (u.ult) items = items.concat(u.ult); });
  return items;
}

export class FxEngine {
  constructor() { this.list = []; this.t = 0; }
  clear() { this.list = []; }

  add(o) { o.age = -(o.delay || 0); this.list.push(o); }

  play(items, hero, targets, wall) {
    if (!targets.length) return;
    const main = targets[0];
    // impact time = flight time of the first projectile in the list (impact effects wait for it)
    const firstProj = items.find(i => i.t === 'proj');
    const dist = Math.hypot(main.x - hero.x, main.y - hero.y);
    const impact = firstProj ? dist / (firstProj.speed || 600) : 0.12;
    for (const it of items) this.spawn(it, hero, targets, wall, impact);
  }

  spawn(it, hero, targets, wall, impact) {
    const main = targets[0];
    const others = targets.slice(1);
    const at = it.at === 'hero' ? { x: hero.x + 26, y: hero.y - 10 } : main;
    switch (it.t) {
      case 'proj': {
        const n = it.count || 1;
        for (let k = 0; k < n; k++) {
          const off = n > 1 ? (k - (n - 1) / 2) * (it.spread || 8) : (it.spread || 0);
          const tgt = { x: main.x, y: main.y + off };
          const d = Math.hypot(tgt.x - hero.x, tgt.y - hero.y);
          const extra = (it.pierce || 0) * 90;
          const ang = Math.atan2(tgt.y - hero.y, tgt.x - hero.x);
          const end = { x: tgt.x + Math.cos(ang) * extra, y: tgt.y + Math.sin(ang) * extra };
          this.add({ kind: 'proj', it, from: { x: hero.x + 20, y: hero.y - 14 }, to: end,
            dur: (d + extra) / (it.speed || 600), delay: k * 0.07 });
        }
        break;
      }
      case 'slash':
        for (let k = 0; k < (it.count || 1); k++)
          this.add({ kind: 'slash', it, x: main.x, y: main.y - 6, dur: 0.22, delay: impact * 0.3 + k * 0.12, flip: k % 2, rot: rnd(-0.5, 0.5) });
        break;
      case 'beam': this.add({ kind: 'beam', it, from: { x: hero.x + 20, y: hero.y - 14 }, to: { x: main.x + 260, y: main.y }, dur: 0.45, delay: 0.05 }); break;
      case 'boom': this.add({ kind: 'boom', it, x: main.x, y: main.y, dur: 0.5, delay: impact });
        this.burst(it.color, main.x, main.y, Math.round(it.r / 4), impact, it.r / 30); break;
      case 'burst': this.burst(it.color, at.x, at.y, it.n || 10, it.at === 'hero' ? 0 : impact, 1.4); break;
      case 'ring': this.add({ kind: 'ring', it, x: main.x, y: main.y, dur: 0.5, delay: impact }); break;
      case 'chain': {
        let prev = main;
        const pool = others.length ? others : [main];
        for (let k = 0; k < (it.n || 1); k++) {
          const nx = pool[k % pool.length];
          this.add({ kind: 'chain', it, a: prev, b: nx, dur: 0.28, delay: impact + k * 0.08 });
          prev = nx;
        }
        break;
      }
      case 'rain':
        for (let k = 0; k < (it.n || 10); k++) {
          const x = main.x + rnd(-it.r, it.r) * 0.8, y = main.y + rnd(-30, 30);
          this.add({ kind: 'proj', it: { shape: it.shape, color: it.color, size: 7 }, from: { x: x - 80, y: y - 360 }, to: { x, y }, dur: 0.45, delay: 0.15 + k * 0.035, land: it.color });
        }
        break;
      case 'pillar': this.add({ kind: 'pillar', it, x: main.x + rnd(-40, 40), y: main.y, dur: 0.9, delay: 0.1 + Math.random() * 0.25 }); break;
      case 'meteor':
        this.add({ kind: 'proj', it: { shape: 'meteor', color: it.color, size: 26, trail: it.color }, from: { x: main.x - 220, y: main.y - 420 }, to: main, dur: 0.7, delay: 0.5 });
        this.add({ kind: 'boom', it, x: main.x, y: main.y, dur: 0.7, delay: 1.2 });
        this.burst(it.color, main.x, main.y, 40, 1.2, 4);
        break;
      case 'heal': {
        const w = wall || { x: hero.x - 30, y: hero.y, h: 120 };
        for (let k = 0; k < (it.n || 8); k++)
          this.add({ kind: 'heal', it, x: w.x + rnd(-30, 40), y: w.y + rnd(-w.h / 2, w.h / 2), dur: 0.9, delay: rnd(0, 0.5) });
        break;
      }
      case 'aura': this.add({ kind: 'aura', it, x: hero.x, y: hero.y - 10, dur: 0.9, delay: 0 }); break;
      case 'dot':
        for (let k = 0; k < 10; k++) this.add({ kind: 'ember', it, x: main.x + rnd(-12, 12), y: main.y + rnd(-6, 14), dur: 0.7, delay: impact + k * 0.12 });
        break;
      case 'freeze':
        for (let k = 0; k < 7; k++) this.add({ kind: 'shard', it, x: main.x + rnd(-20, 20), y: main.y + rnd(-22, 18), rot: rnd(0, TAU), dur: 1.3, delay: impact + k * 0.03 });
        break;
      case 'zone': this.add({ kind: 'zone', it, x: main.x, y: main.y + 18, dur: 1.6, delay: impact }); break;
      case 'summon':
        for (let k = 0; k < (it.n || 1); k++) {
          const tg = targets[k % targets.length];
          this.add({ kind: 'summon', it, from: { x: hero.x, y: hero.y - 20 }, to: tg, dur: 0.6, delay: k * 0.1, wob: rnd(0, TAU) });
        }
        break;
    }
  }

  burst(color, x, y, n, delay, speed = 1) {
    for (let k = 0; k < n; k++) {
      const a = rnd(0, TAU), v = rnd(40, 160) * speed;
      this.add({ kind: 'spark', color, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, dur: rnd(0.3, 0.6), delay });
    }
  }

  update(dt) {
    for (const o of this.list) {
      o.age += dt;
      if (o.age > 0 && o.kind === 'spark') { o.x += o.vx * dt; o.y += o.vy * dt; o.vy += 220 * dt; }
      if (o.age > 0 && o.kind === 'ember') { o.y -= 40 * dt; }
      if (o.age > 0 && o.kind === 'heal') { o.y -= 35 * dt; }
      if (o.kind === 'proj' && o.land && o.age >= o.dur && !o.landed) {
        o.landed = true; this.burst(o.land, o.to.x, o.to.y, 4, 0, 0.8);
      }
    }
    this.list = this.list.filter(o => o.age < o.dur);
  }

  draw(ctx) {
    for (const o of this.list) {
      if (o.age < 0) continue;
      const p = Math.min(1, o.age / o.dur);
      ctx.save();
      DRAW[o.kind]?.(ctx, o, p);
      ctx.restore();
    }
  }
}

function glow(ctx, color, blur = 12) { ctx.shadowColor = color; ctx.shadowBlur = blur; }

const DRAW = {
  proj(ctx, o, p) {
    const { from, to, it } = o;
    let x = from.x + (to.x - from.x) * p, y = from.y + (to.y - from.y) * p;
    if (it.arc) y -= Math.sin(p * Math.PI) * 90;
    const px = from.x + (to.x - from.x) * Math.max(0, p - 0.04);
    let py = from.y + (to.y - from.y) * Math.max(0, p - 0.04);
    if (it.arc) py -= Math.sin(Math.max(0, p - 0.04) * Math.PI) * 90;
    const ang = Math.atan2(y - py, x - px);
    if (it.trail) {
      ctx.strokeStyle = it.trail; ctx.globalAlpha = 0.6; ctx.lineWidth = Math.max(2, (it.size || 6) * 0.6);
      glow(ctx, it.trail, 10);
      ctx.beginPath(); ctx.moveTo(x - Math.cos(ang) * 40, y - Math.sin(ang) * 40); ctx.lineTo(x, y); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.translate(x, y); ctx.rotate(ang);
    shape(ctx, it.shape, it.size || 6, it.color, o.age);
  },
  slash(ctx, o, p) {
    const { it } = o; const s = it.size || 40;
    ctx.translate(o.x, o.y); ctx.rotate(o.rot); if (o.flip) ctx.scale(1, -1);
    ctx.globalAlpha = 1 - p; glow(ctx, it.color, 16);
    ctx.strokeStyle = it.color; ctx.lineWidth = 6 * (1 - p) + 2;
    ctx.beginPath(); ctx.arc(-s * 0.3, 0, s, -1.1 + p * 0.6, 0.9 + p * 0.6); ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(-s * 0.3, 0, s * 0.92, -0.9 + p * 0.6, 0.7 + p * 0.6); ctx.stroke();
  },
  beam(ctx, o, p) {
    const { it, from, to } = o; const w = (it.width || 10) * (1 - Math.abs(p - 0.3));
    glow(ctx, it.color, 25); ctx.globalAlpha = 1 - p * 0.8;
    ctx.strokeStyle = it.color; ctx.lineWidth = w; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(from.x, from.y); ctx.lineTo(to.x, to.y); ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = w * 0.35;
    ctx.beginPath(); ctx.moveTo(from.x, from.y); ctx.lineTo(to.x, to.y); ctx.stroke();
  },
  boom(ctx, o, p) {
    const r = (o.it.r || 50) * (0.3 + p * 0.9);
    glow(ctx, o.it.color, 30);
    const g = ctx.createRadialGradient(o.x, o.y, 0, o.x, o.y, r);
    g.addColorStop(0, 'rgba(255,255,255,' + (1 - p) + ')');
    g.addColorStop(0.35, hexA(o.it.color, 0.9 * (1 - p)));
    g.addColorStop(1, hexA(o.it.color, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(o.x, o.y, r, 0, TAU); ctx.fill();
  },
  ring(ctx, o, p) {
    ctx.globalAlpha = 1 - p; glow(ctx, o.it.color, 14);
    ctx.strokeStyle = o.it.color; ctx.lineWidth = 4 * (1 - p) + 1;
    ctx.beginPath(); ctx.ellipse(o.x, o.y + 10, (o.it.r || 50) * p, (o.it.r || 50) * p * 0.45, 0, 0, TAU); ctx.stroke();
  },
  chain(ctx, o, p) {
    const { a, b, it } = o; ctx.globalAlpha = 1 - p; glow(ctx, it.color, 16);
    ctx.strokeStyle = it.color; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(a.x, a.y);
    const seg = 6;
    for (let i = 1; i < seg; i++) {
      const t = i / seg;
      ctx.lineTo(a.x + (b.x - a.x) * t + rnd(-10, 10), a.y + (b.y - a.y) * t + rnd(-10, 10));
    }
    ctx.lineTo(b.x, b.y); ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.stroke();
  },
  pillar(ctx, o, p) {
    const w = (o.it.w || 50) * (p < 0.2 ? p / 0.2 : 1 - (p - 0.2) / 0.8 * 0.7);
    const g = ctx.createLinearGradient(o.x - w / 2, 0, o.x + w / 2, 0);
    g.addColorStop(0, hexA(o.it.color, 0)); g.addColorStop(0.5, hexA(o.it.color, 0.95 * (1 - p * 0.6))); g.addColorStop(1, hexA(o.it.color, 0));
    glow(ctx, o.it.color, 30); ctx.fillStyle = g;
    ctx.fillRect(o.x - w / 2, -50, w, o.y + 70);
    ctx.globalAlpha = 1 - p; ctx.fillStyle = '#fff';
    ctx.fillRect(o.x - w / 8, -50, w / 4, o.y + 70);
  },
  heal(ctx, o, p) {
    ctx.globalAlpha = 1 - p; glow(ctx, o.it.color, 10); ctx.fillStyle = o.it.color;
    ctx.fillRect(o.x - 2, o.y - 7, 4, 14); ctx.fillRect(o.x - 7, o.y - 2, 14, 4);
  },
  aura(ctx, o, p) {
    const r = (o.it.r || 50) * (0.6 + 0.4 * Math.sin(p * Math.PI));
    ctx.globalAlpha = 0.8 * (1 - p); glow(ctx, o.it.color, 30);
    const g = ctx.createRadialGradient(o.x, o.y, r * 0.2, o.x, o.y, r);
    g.addColorStop(0, hexA(o.it.color, 0)); g.addColorStop(0.7, hexA(o.it.color, 0.35)); g.addColorStop(1, hexA(o.it.color, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(o.x, o.y, r, 0, TAU); ctx.fill();
    ctx.strokeStyle = o.it.color; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(o.x, o.y + 40, r, r * 0.3, 0, 0, TAU); ctx.stroke();
  },
  spark(ctx, o, p) {
    ctx.globalAlpha = 1 - p; ctx.fillStyle = o.color; glow(ctx, o.color, 8);
    const s = 3 * (1 - p) + 1; ctx.fillRect(o.x - s / 2, o.y - s / 2, s, s);
  },
  ember(ctx, o, p) {
    ctx.globalAlpha = 1 - p; ctx.fillStyle = o.it.color; glow(ctx, o.it.color, 8);
    ctx.beginPath(); ctx.arc(o.x, o.y, 3 * (1 - p) + 1, 0, TAU); ctx.fill();
  },
  shard(ctx, o, p) {
    ctx.globalAlpha = p > 0.75 ? (1 - p) * 4 : 1; glow(ctx, o.it.color, 10);
    ctx.translate(o.x, o.y); ctx.rotate(o.rot); ctx.fillStyle = o.it.color;
    ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(4, 0); ctx.lineTo(0, 10); ctx.lineTo(-4, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillRect(-1, -6, 2, 8);
  },
  zone(ctx, o, p) {
    const r = o.it.r || 50;
    ctx.globalAlpha = (p < 0.15 ? p / 0.15 : 1 - (p - 0.15) / 0.85) * 0.75;
    glow(ctx, o.it.color, 20);
    const g = ctx.createRadialGradient(o.x, o.y, 0, o.x, o.y, r);
    g.addColorStop(0, hexA(o.it.color, 0.8)); g.addColorStop(1, hexA(o.it.color, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(o.x, o.y, r, r * 0.35, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = o.it.color; ctx.lineWidth = 2; ctx.stroke();
  },
  summon(ctx, o, p) {
    const { from, to, it } = o;
    const x = from.x + (to.x - from.x) * p, y = from.y + (to.y - from.y) * p - Math.sin(p * Math.PI) * 60 + Math.sin(o.wob + p * 12) * 6;
    ctx.globalAlpha = p > 0.85 ? (1 - p) / 0.15 : 0.9;
    ctx.translate(x, y);
    shape(ctx, it.shape, 12, it.color, o.age);
  },
};

function shape(ctx, s, size, color, t) {
  glow(ctx, color, 10);
  ctx.fillStyle = color; ctx.strokeStyle = color;
  const z = size;
  switch (s) {
    case 'arrow': case 'bolt':
      ctx.lineWidth = s === 'bolt' ? 3 : 2;
      ctx.beginPath(); ctx.moveTo(-z * 2.2, 0); ctx.lineTo(z, 0); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(z + 4, 0); ctx.lineTo(z - 3, -4); ctx.lineTo(z - 3, 4); ctx.closePath(); ctx.fill();
      if (s === 'arrow') { ctx.fillRect(-z * 2.2, -3, 5, 2); ctx.fillRect(-z * 2.2, 1, 5, 2); }
      break;
    case 'bullet':
      ctx.beginPath(); ctx.ellipse(0, 0, z * 1.6, z * 0.7, 0, 0, TAU); ctx.fill(); break;
    case 'orb':
      ctx.beginPath(); ctx.arc(0, 0, z, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, z * 0.45, 0, TAU); ctx.fill(); break;
    case 'bomb':
      ctx.shadowBlur = 0; ctx.fillStyle = '#222';
      ctx.beginPath(); ctx.arc(0, 0, z, 0, TAU); ctx.fill();
      ctx.fillStyle = (Math.floor(t * 20) % 2) ? '#ffe066' : '#ff6a2a';
      ctx.fillRect(-2, -z - 5, 4, 4); break;
    case 'knife':
      ctx.rotate(t * 25);
      ctx.beginPath(); ctx.moveTo(z * 1.4, 0); ctx.lineTo(-z * 0.4, -2.5); ctx.lineTo(-z * 0.4, 2.5); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#333'; ctx.fillRect(-z, -1.5, z * 0.6, 3); break;
    case 'spear':
      ctx.lineWidth = Math.max(2, z / 4);
      ctx.beginPath(); ctx.moveTo(-z * 3, 0); ctx.lineTo(z, 0); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(z + 8, 0); ctx.lineTo(z - 2, -5); ctx.lineTo(z - 2, 5); ctx.closePath(); ctx.fill(); break;
    case 'note':
      ctx.rotate(-Math.atan2(0, 1));
      ctx.beginPath(); ctx.ellipse(0, 4, z * 0.6, z * 0.45, -0.4, 0, TAU); ctx.fill();
      ctx.fillRect(z * 0.45, -z * 1.2, 2, z * 1.6); ctx.fillRect(z * 0.45, -z * 1.2, z * 0.7, 2); break;
    case 'rock': case 'meteor':
      ctx.rotate(t * 6);
      ctx.beginPath();
      for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, r = z * (0.75 + ((i * 37) % 10) / 30); ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      ctx.closePath(); ctx.fill();
      if (s === 'meteor') { ctx.fillStyle = '#fff'; ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.arc(-z * 0.2, -z * 0.2, z * 0.4, 0, TAU); ctx.fill(); }
      break;
    case 'star':
      ctx.rotate(t * 8);
      ctx.beginPath();
      for (let i = 0; i < 10; i++) { const a = i / 10 * TAU - Math.PI / 2, r = i % 2 ? z * 0.45 : z; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      ctx.closePath(); ctx.fill(); break;
    case 'flask':
      ctx.rotate(t * 10);
      ctx.beginPath(); ctx.arc(0, 2, z, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ddd'; ctx.fillRect(-2, -z - 4, 4, 6); break;
    case 'hammer':
      ctx.rotate(t * 18); ctx.fillStyle = '#7a5a3a'; ctx.fillRect(-z, -1.5, z * 2, 3);
      ctx.fillStyle = color; ctx.fillRect(z * 0.6, -z * 0.6, z * 0.6, z * 1.2); break;
    case 'wolf': // spirit beast
      ctx.globalAlpha *= 0.85;
      ctx.beginPath(); ctx.ellipse(0, 0, z * 1.4, z * 0.6, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(z * 1.1, -z * 0.3); ctx.lineTo(z * 2, -z * 0.6); ctx.lineTo(z * 1.8, z * 0.2); ctx.fill();
      ctx.fillRect(-z, z * 0.3, 3, z * 0.7); ctx.fillRect(z * 0.7, z * 0.3, 3, z * 0.7); break;
    case 'sword':
      ctx.rotate(0.2);
      ctx.fillRect(-z * 1.2, -2, z * 2.2, 4); ctx.fillRect(-z * 1.2, -z * 0.5, 3, z);
      ctx.beginPath(); ctx.moveTo(z * 1.0, -2); ctx.lineTo(z * 1.5, 0); ctx.lineTo(z * 1.0, 2); ctx.fill(); break;
    case 'bird': case 'feather': {
      const f = Math.sin(t * 30) * z * 0.8;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-z, -f); ctx.lineTo(0, 0); ctx.lineTo(-z, f * 0.2 + 2); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0, 0, z * 0.6, z * 0.3, 0, 0, TAU); ctx.fill(); break;
    }
    case 'wisp': default:
      ctx.globalAlpha *= 0.8;
      ctx.beginPath(); ctx.arc(0, 0, z * 0.8, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-z * 0.6, -z * 0.5); ctx.quadraticCurveTo(-z * 2.4, 0, -z * 0.6, z * 0.5); ctx.fill();
  }
}

function hexA(hex, a) {
  const h = hex.replace('#', '');
  const f = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
  const n = parseInt(f, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${Math.max(0, Math.min(1, a))})`;
}
