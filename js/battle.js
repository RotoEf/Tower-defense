import { ENEMIES, computeSynergies } from './data.js';
import { heroStats } from './state.js';

const W = 960, H = 540, WALL_X = 140, STOP_X = 160;

export function runBattle({ canvas, ui, stage, heroes, event, blessing, wallUpgrade, onEnd }) {
  const ctx = canvas.getContext('2d');
  const syn = computeSynergies(heroes);
  const sum = k => syn.reduce((a, s) => a + (s[k] || 0), 0);
  const atkBonus = sum('atk'), defBonus = sum('def') + sum('physDef'), rateBonus = sum('rate'), splashBonus = sum('splash');
  const fearImmune = syn.some(s => s.fearImmune);
  const ev = event?.id, bl = blessing?.id;

  let rangeMult = 1;
  if (ev === 'nightRaid' && bl !== 'owlSight') rangeMult *= 0.65;
  if (bl === 'owlSight') rangeMult *= 1.2;
  let rateMult = 1 + rateBonus;
  if (ev === 'terror' && !fearImmune) rateMult *= 0.7;
  let countMult = 1;
  if (ev === 'brood') countMult *= 1.4;
  if (bl === 'narrowFront') countMult *= 0.75;

  // Place heroes on wall slots: knights in front row
  const sorted = [...heroes].sort((a, b) => (b.job === 'knight') - (a.job === 'knight'));
  const units = sorted.map((h, i) => {
    const s = heroStats(h);
    const slotY = 95 + (i % 6) * 75;
    return { h, s, x: s.melee ? 128 : 78, y: slotY, cd: Math.random() * 0.5, flash: 0 };
  });

  const totalDef = units.reduce((a, u) => a + u.s.def, 0) * (1 + defBonus);
  const defRed = Math.min(0.75, totalDef / (totalDef + 160));
  const healPerSec = units.reduce((a, u) => a + u.s.heal, 0) * (1 + atkBonus);
  let wallMax = stage.tutorial ? 5000 : (600 + stage.n * 70) * (1 + wallUpgrade * 0.15);
  if (bl === 'solenneGrace') wallMax *= 1.3;
  let wallHp = wallMax;

  // Build spawn queue
  const queue = [];
  for (const sp of stage.spawns) {
    const cnt = ENEMIES[sp.type].boss ? sp.count : Math.max(1, Math.round(sp.count * countMult));
    for (let i = 0; i < cnt; i++) queue.push({ type: sp.type, t: (sp.delay || 0) + i * (sp.every || 1) + Math.random() * 0.4, scale: sp.scale });
  }
  queue.sort((a, b) => a.t - b.t);
  const totalEnemies = queue.length;

  const enemies = [], shots = [], effects = [], pits = [];
  let time = 0, kills = 0, xpPool = 0, speed = Number(new URLSearchParams(location.search).get('speed')) || 1, ended = false, last = performance.now();
  let orderTime = 0, orderCd = 0, pitCd = 0, cannonCd = 0, mode = null;
  const hasCommander = heroes.some(h => h.job === 'commander');

  function spawn(q) {
    const d = ENEMIES[q.type];
    const sc = stage.scale * (q.scale || 1);
    const band = bl === 'narrowFront' ? [250, 330] : d.flying ? [60, 300] : [90, 490];
    enemies.push({ d, x: W + 20 + Math.random() * 30, y: band[0] + Math.random() * (band[1] - band[0]),
      hp: d.hp * sc, max: d.hp * sc, atk: d.atk * sc, atkCd: 1, slow: 0 });
  }

  function damage(e, amount, type) {
    const res = type === 'magic' ? e.d.magRes : e.d.physRes;
    e.hp -= amount * (1 - res);
    effects.push({ x: e.x, y: e.y - e.d.r - 6, txt: Math.round(amount * (1 - res)), t: 0.6, c: type === 'magic' ? '#ffb070' : '#fff' });
    if (e.hp <= 0 && !e.dead) { e.dead = true; kills++; xpPool += e.d.xp; }
  }

  // --- input: skills ---
  const btn = (id) => ui.querySelector(id);
  btn('#sk-order').style.display = hasCommander ? '' : 'none';
  btn('#sk-order').onclick = () => { if (orderCd <= 0) { orderTime = 8; orderCd = 30; } };
  btn('#sk-pit').onclick = () => { if (pitCd <= 0) mode = mode === 'pit' ? null : 'pit'; };
  btn('#sk-cannon').onclick = () => { if (cannonCd <= 0) mode = mode === 'cannon' ? null : 'cannon'; };
  btn('#sk-speed').onclick = () => { speed = speed === 1 ? 2 : 1; btn('#sk-speed').textContent = `Kecepatan ${speed}x`; };
  btn('#sk-speed').textContent = `Kecepatan ${speed}x`;
  canvas.onclick = (ev) => {
    if (!mode) return;
    const r = canvas.getBoundingClientRect();
    const x = (ev.clientX - r.left) * W / r.width, y = (ev.clientY - r.top) * H / r.height;
    if (mode === 'pit') { pits.push({ x, y, r: 65, t: 10 }); pitCd = 15; }
    if (mode === 'cannon') {
      const dmg = 90 * Math.max(1, stage.scale);
      for (const e of enemies) if (Math.hypot(e.x - x, e.y - y) < 90 + e.d.r) damage(e, dmg, 'phys');
      effects.push({ x, y, boom: 90, t: 0.4 }); cannonCd = 12;
    }
    mode = null;
  };

  function update(dt) {
    time += dt;
    while (queue.length && queue[0].t <= time) spawn(queue.shift());
    orderTime = Math.max(0, orderTime - dt); orderCd = Math.max(0, orderCd - dt);
    pitCd = Math.max(0, pitCd - dt); cannonCd = Math.max(0, cannonCd - dt);
    wallHp = Math.min(wallMax, wallHp + (healPerSec + (bl === 'solenneGrace' ? 3 : 0)) * dt);
    for (const p of pits) p.t -= dt;

    for (const e of enemies) {
      const inPit = !e.d.flying && pits.some(p => p.t > 0 && Math.hypot(p.x - e.x, p.y - e.y) < p.r);
      if (inPit) { e.hp -= 4 * dt * stage.scale; if (e.hp <= 0 && !e.dead) { e.dead = true; kills++; xpPool += e.d.xp; } }
      const sp = e.d.speed * (inPit ? 0.35 : 1);
      if (e.x > STOP_X + e.d.r) e.x -= sp * dt;
      else {
        e.atkCd -= dt;
        if (e.atkCd <= 0) { e.atkCd = e.d.boss ? 1.6 : 1.1; wallHp -= e.atk * (1 - defRed); effects.push({ x: WALL_X, y: e.y, hit: true, t: 0.2 }); }
      }
    }

    const rate = rateMult * (orderTime > 0 ? 1.5 : 1);
    for (const u of units) {
      u.cd -= dt; u.flash = Math.max(0, u.flash - dt);
      if (u.cd > 0) continue;
      const range = u.s.range * rangeMult;
      let best = null, bd = 1e9;
      for (const e of enemies) {
        if (e.dead || e.x > W) continue;
        if (u.s.melee && e.d.flying) continue;
        const d = Math.hypot(e.x - u.x, e.y - u.y);
        if (d <= range + e.d.r && e.x < bd) { bd = e.x; best = e; }
      }
      if (!best) continue;
      u.cd = 1 / (u.s.rate * rate); u.flash = 0.12;
      const dmg = u.s.atk * (1 + atkBonus);
      if (u.s.melee) damage(best, dmg, 'phys');
      else shots.push({ x: u.x, y: u.y, tgt: best, dmg, type: u.s.dmgType, splash: u.s.splash * (1 + splashBonus), color: u.h.job === 'mage' ? '#ff7a3d' : u.h.job === 'healer' ? '#7fe6ff' : '#ffe9a8' });
    }

    for (const s of shots) {
      const t = s.tgt; const dx = t.x - s.x, dy = t.y - s.y, d = Math.hypot(dx, dy);
      const v = 520 * dt;
      if (d <= v || t.dead) {
        s.done = true;
        if (s.splash) { for (const e of enemies) if (!e.dead && Math.hypot(e.x - t.x, e.y - t.y) < s.splash + e.d.r) damage(e, s.dmg, s.type); effects.push({ x: t.x, y: t.y, boom: s.splash, t: 0.25, c: 'rgba(255,120,40,' }); }
        else if (!t.dead) damage(t, s.dmg, s.type);
      } else { s.x += dx / d * v; s.y += dy / d * v; }
    }
    for (let i = enemies.length - 1; i >= 0; i--) if (enemies[i].dead) enemies.splice(i, 1);
    for (let i = shots.length - 1; i >= 0; i--) if (shots[i].done) shots.splice(i, 1);
    for (let i = effects.length - 1; i >= 0; i--) { effects[i].t -= dt; if (effects[i].t <= 0) effects.splice(i, 1); }
    for (let i = pits.length - 1; i >= 0; i--) if (pits[i].t <= 0) pits.splice(i, 1);

    if (stage.tutorial && time >= stage.survive) return end(true);
    if (wallHp <= 0) return end(stage.tutorial);
    if (!queue.length && !enemies.length) return end(true);
  }

  function end(win) {
    ended = true;
    canvas.onclick = null;
    onEnd({ win, kills, xpPool, wallHp: Math.max(0, wallHp), wallMax, totalEnemies });
  }

  function draw() {
    const night = ev === 'nightRaid';
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, night ? '#0d1226' : '#3c5a3a'); g.addColorStop(1, night ? '#1a2238' : '#59744a');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    if (bl === 'narrowFront') { ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(STOP_X, 0, W, 240); ctx.fillRect(STOP_X, 340, W, H); }
    // pits
    for (const p of pits) { ctx.fillStyle = 'rgba(40,25,10,0.75)'; ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r, p.r * 0.55, 0, 0, 7); ctx.fill(); }
    // wall
    ctx.fillStyle = '#6d6a64'; ctx.fillRect(0, 0, WALL_X, H);
    ctx.fillStyle = '#8a857c';
    for (let y = 0; y < H; y += 30) for (let x = (y / 30) % 2 ? 0 : 20; x < WALL_X; x += 40) ctx.fillRect(x + 1, y + 1, 38, 28);
    ctx.fillStyle = '#4b4842'; for (let y = 10; y < H; y += 44) ctx.fillRect(WALL_X - 6, y, 16, 26);
    // units
    for (const u of units) {
      ctx.beginPath(); ctx.arc(u.x, u.y, 17, 0, 7);
      ctx.fillStyle = u.flash > 0 ? '#fff' : (u.h.job ? jobColor(u.h.job) : '#999'); ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = rarityColor(u.h.rarity); ctx.stroke();
      ctx.fillStyle = '#111'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(u.h.name[0], u.x, u.y + 1);
      ctx.fillStyle = '#fff'; ctx.font = '10px sans-serif'; ctx.fillText(`Lv${u.h.level}`, u.x, u.y + 26);
      if (orderTime > 0) { ctx.strokeStyle = 'rgba(255,216,79,0.8)'; ctx.beginPath(); ctx.arc(u.x, u.y, 22, 0, 7); ctx.stroke(); }
    }
    // enemies
    for (const e of enemies) {
      if (e.d.flying) { ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(e.x, e.y + 40, e.d.r, e.d.r * 0.4, 0, 0, 7); ctx.fill(); }
      ctx.fillStyle = e.d.color; ctx.beginPath(); ctx.arc(e.x, e.y, e.d.r, 0, 7); ctx.fill();
      if (e.d.boss) { ctx.strokeStyle = '#ff4f6d'; ctx.lineWidth = 3; ctx.stroke(); }
      if (e.d.physRes >= 0.6) { ctx.strokeStyle = '#d0d8e0'; ctx.lineWidth = 2; ctx.stroke(); }
      ctx.fillStyle = '#ff3b3b'; ctx.fillRect(e.x - e.d.r, e.y - e.d.r - 7, 2 * e.d.r * Math.max(0, e.hp / e.max), 3);
      ctx.fillStyle = '#ffeb3b'; ctx.beginPath(); ctx.arc(e.x - e.d.r * 0.4, e.y - 2, 2, 0, 7); ctx.arc(e.x - e.d.r * 0.4, e.y + 4, 2, 0, 7); ctx.fill();
      if (e.d.boss) { ctx.fillStyle = '#fff'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(e.d.name, e.x, e.y - e.d.r - 14); }
    }
    for (const s of shots) { ctx.fillStyle = s.color; ctx.beginPath(); ctx.arc(s.x, s.y, s.splash ? 6 : 3, 0, 7); ctx.fill(); }
    for (const f of effects) {
      if (f.boom) { ctx.fillStyle = (f.c || 'rgba(255,200,80,') + (f.t * 1.5) + ')'; ctx.beginPath(); ctx.arc(f.x, f.y, f.boom, 0, 7); ctx.fill(); }
      else if (f.hit) { ctx.fillStyle = 'rgba(255,60,60,0.6)'; ctx.fillRect(WALL_X - 8, f.y - 10, 10, 20); }
      else { ctx.fillStyle = f.c; ctx.font = '11px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(f.txt, f.x, f.y - (0.6 - f.t) * 30); f.y -= 0; }
    }
    if (night) { ctx.fillStyle = `rgba(0,0,20,${bl === 'owlSight' ? 0.15 : 0.35})`; ctx.fillRect(0, 0, W, H); }
    if (mode) { ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(mode === 'pit' ? 'Klik medan untuk memasang Jebakan Lubang' : 'Klik medan untuk menembakkan Meriam', W / 2 + 70, 28); }
  }

  function hud() {
    ui.querySelector('#wall-bar').style.width = `${Math.max(0, wallHp / wallMax * 100)}%`;
    ui.querySelector('#wall-txt').textContent = `Tembok ${Math.max(0, Math.round(wallHp))} / ${Math.round(wallMax)}`;
    ui.querySelector('#b-info').textContent = stage.tutorial
      ? `Bertahan: ${Math.max(0, Math.ceil(stage.survive - time))} detik lagi`
      : `Musuh: ${totalEnemies - kills - 0} tersisa · Dikalahkan ${kills}`;
    const setCd = (id, cd, label) => { const b = btn(id); b.disabled = cd > 0; b.textContent = cd > 0 ? `${label} (${Math.ceil(cd)})` : label; };
    setCd('#sk-order', orderCd, 'Perintah Agung'); setCd('#sk-pit', pitCd, 'Jebakan Lubang'); setCd('#sk-cannon', cannonCd, 'Meriam');
    btn('#sk-pit').classList.toggle('active', mode === 'pit'); btn('#sk-cannon').classList.toggle('active', mode === 'cannon');
  }

  function frame(now) {
    if (ended) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    for (let i = 0; i < speed && !ended; i++) update(dt);
    draw(); hud();
    if (!ended) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  return { synergies: syn, defRed };
}

const jobColor = j => ({ recruit: '#8d8d8d', knight: '#c9ced6', archer: '#6fcf6a', mage: '#ff7a3d', healer: '#7fe6ff', commander: '#ffd84f' }[j]);
const rarityColor = r => ({ N: '#9aa3ad', R: '#4fa3ff', SR: '#b56cff', SSR: '#ffb431', EX: '#ff4f6d' }[r]);
