import { ENEMIES, computeSynergies, JOBS } from './data.js';
import { heroStats } from './state.js';
import { fortParams, GADGETS } from './economy.js';

const W = 960, H = 540;
// The fortress wall in the background art runs diagonally: its far (top) end is further right.
const wallEdge = y => Math.max(30, 236 - (y - 215) * 0.67);
const FIELD_TOP = 205, FIELD_BOT = 525;

const IMG = {};
function img(src) { if (!IMG[src]) { const i = new Image(); i.src = src; IMG[src] = i; } return IMG[src]; }
export function preloadArt() {
  for (const a of ['field.jpg', 'barricade.png', 'golem.png', 'tower_archer.png', 'tower_mage.png']) img('assets/art/' + a);
  for (const k of Object.keys(ENEMIES)) img(`assets/monsters/${k}.png`);
}
function drawSprite(src, x, y, size, alpha = 1) {
  const im = img(src);
  if (!im.complete || !im.naturalWidth) return false;
  const s = size / Math.max(im.naturalWidth, im.naturalHeight);
  const w = im.naturalWidth * s, h = im.naturalHeight * s;
  ctxRef.globalAlpha = alpha; ctxRef.drawImage(im, x - w / 2, y - h / 2, w, h); ctxRef.globalAlpha = 1;
  return true;
}
let ctxRef;

// gadgets: { towers: [gadgetId...], golems: n }
export function runBattle({ canvas, ui, stage, heroes, event, blessing, fort, gadgets, wallStartFrac = 1, onEnd }) {
  const ctx = ctxRef = canvas.getContext('2d');
  const fp = fortParams(fort);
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

  const sorted = [...heroes].sort((a, b) => (b.job === 'knight') - (a.job === 'knight'));
  const units = sorted.map((h, i) => {
    const s = heroStats(h);
    const y = 235 + (i % 6) * 50;
    return { h, s, x: Math.max(22, wallEdge(y) - (s.melee ? 18 : 48)), y, cd: Math.random() * 0.5, flash: 0 };
  });

  const totalDef = (units.reduce((a, u) => a + u.s.def, 0) + fp.wallDef) * (1 + defBonus);
  const defRed = Math.min(0.75, totalDef / (totalDef + 160));
  const healPerSec = units.reduce((a, u) => a + u.s.heal, 0) * (1 + atkBonus);
  let wallMax = stage.tutorial ? 5000 : (600 + stage.n * 70) * fp.wallHpMult;
  if (bl === 'solenneGrace') wallMax *= 1.3;
  let wallHp = wallMax * wallStartFrac;

  const queue = [];
  for (const sp of stage.spawns) {
    const cnt = ENEMIES[sp.type].boss ? sp.count : Math.max(1, Math.round(sp.count * countMult));
    for (let i = 0; i < cnt; i++) queue.push({ type: sp.type, t: (sp.delay || 0) + i * (sp.every || 1) + Math.random() * 0.4, scale: sp.scale });
  }
  queue.sort((a, b) => a.t - b.t);
  const totalEnemies = queue.length;

  const enemies = [], shots = [], effects = [], pits = [], barricades = [], towers = [], golems = [];
  const towerStock = [...(gadgets?.towers || [])];
  let golemStock = gadgets?.golems || 0;
  let time = 0, kills = 0, xpPool = 0, stones = { small: 0, large: 0 }, ended = false, last = performance.now();
  let speed = Number(new URLSearchParams(location.search).get('speed')) || 1;
  let orderTime = 0, orderCd = 0, pitCd = 0, cannonCd = 0, mode = null;
  let phase = stage.tutorial ? 'fight' : 'prep';
  const hasCommander = heroes.some(h => h.job === 'commander');

  function spawn(q) {
    const d = ENEMIES[q.type];
    const sc = stage.scale * (q.scale || 1);
    const band = bl === 'narrowFront' ? [330, 420] : d.flying ? [130, 420] : [FIELD_TOP + 10, FIELD_BOT - 10];
    enemies.push({ type: q.type, d, x: W + 30 + Math.random() * 30, y: band[0] + Math.random() * (band[1] - band[0]),
      hp: d.hp * sc, max: d.hp * sc, atk: d.atk * sc, atkCd: 1, dir: 0, phase: Math.random() * 6 });
  }
  function kill(e) {
    if (e.dead) return;
    e.dead = true; kills++; xpPool += e.d.xp;
    // Every slain monster leaves a magic stone; bosses leave large ones
    if (e.d.boss) stones.large += 3; else stones.small += 1;
    effects.push({ x: e.x, y: e.y, gem: true, t: 0.6 });
  }
  function damage(e, amount, type) {
    const res = type === 'magic' ? e.d.magRes : e.d.physRes;
    e.hp -= amount * (1 - res);
    effects.push({ x: e.x, y: e.y - e.d.r - 6, txt: Math.round(amount * (1 - res)), t: 0.6, c: type === 'magic' ? '#ffb070' : '#fff' });
    if (e.hp <= 0) kill(e);
  }

  // --- input ---
  const btn = id => ui.querySelector(id);
  btn('#sk-order').style.display = hasCommander ? '' : 'none';
  btn('#sk-order').onclick = () => { if (phase === 'fight' && orderCd <= 0) { orderTime = 8; orderCd = 30; } };
  btn('#sk-pit').onclick = () => { if (pitCd <= 0) mode = mode === 'pit' ? null : 'pit'; };
  btn('#sk-cannon').onclick = () => { if (phase === 'fight' && cannonCd <= 0) mode = mode === 'cannon' ? null : 'cannon'; };
  btn('#sk-barricade').onclick = () => { mode = mode === 'barricade' ? null : 'barricade'; };
  btn('#sk-tower').onclick = () => { if (towerStock.length) mode = mode === 'tower' ? null : 'tower'; };
  btn('#sk-golem').onclick = () => { if (golemStock > 0) mode = mode === 'golem' ? null : 'golem'; };
  btn('#sk-speed').onclick = () => { speed = speed >= 3 ? 1 : speed + 1; };
  btn('#sk-start').onclick = () => { phase = 'fight'; mode = null; };

  const onField = (x, y) => x > wallEdge(y) + 60 && x < W - 60 && y > FIELD_TOP + 15 && y < FIELD_BOT;
  canvas.onclick = ev => {
    const r = canvas.getBoundingClientRect();
    const x = (ev.clientX - r.left) * W / r.width, y = (ev.clientY - r.top) * H / r.height;
    const hitB = barricades.findIndex(b => Math.abs(b.x - x) < 22 && Math.abs(b.y - y) < b.len / 2);
    if (phase === 'prep' && hitB >= 0 && !mode) { barricades.splice(hitB, 1); return; }
    const hitT = towers.findIndex(t => Math.hypot(t.x - x, t.y - y) < 26);
    if (phase === 'prep' && hitT >= 0 && !mode) { towerStock.push(towers[hitT].id); towers.splice(hitT, 1); return; }
    if (!mode) return;
    if (mode === 'barricade') {
      if (barricades.length >= fp.barricades) return flash(`Maksimal ${fp.barricades} barikade (upgrade di Bengkel Benteng)`);
      if (!onField(x, y)) return flash('Barikade hanya bisa dipasang di tanah lapang');
      barricades.push({ x, y: Math.min(FIELD_BOT - 45, Math.max(FIELD_TOP + 45, y)), len: 95, hp: fp.barricadeHp, max: fp.barricadeHp });
      if (barricades.length >= fp.barricades) mode = null;
      return;
    }
    if (mode === 'tower') {
      if (!onField(x, y)) return flash('Menara mini hanya bisa dipasang di tanah lapang');
      const id = towerStock.shift(); towers.push({ id, g: GADGETS[id], x, y, cd: 0 });
      if (!towerStock.length) mode = null;
      return;
    }
    if (mode === 'golem') {
      if (!onField(x, y)) return flash('Golem hanya bisa dipanggil di tanah lapang');
      const g = GADGETS.golem; golems.push({ x, y, hp: g.hp * Math.max(1, stage.scale * 0.7), max: g.hp * Math.max(1, stage.scale * 0.7), atk: g.atk * Math.max(1, stage.scale * 0.7), cd: 0, r: 22 });
      golemStock--; mode = null; return;
    }
    if (mode === 'pit') { pits.push({ x, y, r: 65, t: fp.trapDur }); pitCd = 15; }
    if (mode === 'cannon') {
      for (const e of enemies) if (Math.hypot(e.x - x, e.y - y) < fp.cannonR + e.d.r) damage(e, fp.cannonDmg * Math.max(1, stage.scale * 0.8), 'phys');
      effects.push({ x, y, boom: fp.cannonR, t: 0.4 }); cannonCd = fp.cannonCd;
    }
    mode = null;
  };
  let msg = '', msgT = 0;
  function flash(m) { msg = m; msgT = 2; }

  // Obstacles a ground monster bumps into: barricades (rectangles) and golems (circles)
  function blocker(e) {
    for (const b of barricades) {
      if (e.x >= b.x - 4 && e.x <= b.x + 12 + e.d.r + 2 && Math.abs(e.y - b.y) < b.len / 2 + e.d.r * 0.6) return { kind: 'b', o: b, top: b.y - b.len / 2 - e.d.r - 4, bot: b.y + b.len / 2 + e.d.r + 4, y: b.y };
    }
    for (const g of golems) {
      if (e.x >= g.x && e.x <= g.x + g.r + e.d.r + 2 && Math.abs(e.y - g.y) < g.r + e.d.r * 0.6) return { kind: 'g', o: g };
    }
    return null;
  }

  function update(dt) {
    msgT = Math.max(0, msgT - dt);
    if (phase === 'prep') return;
    time += dt;
    while (queue.length && queue[0].t <= time) spawn(queue.shift());
    orderTime = Math.max(0, orderTime - dt); orderCd = Math.max(0, orderCd - dt);
    pitCd = Math.max(0, pitCd - dt); cannonCd = Math.max(0, cannonCd - dt);
    wallHp = Math.min(wallMax, wallHp + (healPerSec + (bl === 'solenneGrace' ? 3 : 0)) * dt);
    for (const p of pits) p.t -= dt;

    for (const e of enemies) {
      e.phase += dt * (4 + e.d.speed / 20);
      const inPit = !e.d.flying && pits.some(p => p.t > 0 && Math.hypot(p.x - e.x, p.y - e.y) < p.r);
      if (inPit) { e.hp -= fp.trapDps * dt * stage.scale; if (e.hp <= 0) kill(e); }
      const sp = e.d.speed * (inPit ? 1 - fp.trapSlow : 1);
      const stopX = wallEdge(e.y) + e.d.r;
      const blk = e.d.flying ? null : blocker(e);
      if (blk && blk.kind === 'g') {
        // Monsters stop and fight a golem
        e.atkCd -= dt;
        if (e.atkCd <= 0) { e.atkCd = 1; blk.o.hp -= e.atk; }
      } else if (blk) {
        // Breakers and bosses smash barricades; the rest walk around them, which funnels them into a killzone
        const b = blk.o;
        if (!e.dir) e.dir = (e.y < b.y ? -1 : 1);
        if (e.dir < 0 && blk.top < FIELD_TOP) e.dir = 1;
        if (e.dir > 0 && blk.bot > FIELD_BOT) e.dir = -1;
        if (e.d.breaker || e.d.boss || (blk.top < FIELD_TOP && blk.bot > FIELD_BOT)) {
          e.atkCd -= dt;
          if (e.atkCd <= 0) { e.atkCd = 1; b.hp -= e.atk; effects.push({ x: b.x, y: e.y, hit: true, t: 0.2 }); }
        } else e.y += e.dir * sp * dt;
      } else if (e.x > stopX) { e.x -= sp * dt; e.dir = 0; }
      else {
        e.atkCd -= dt;
        if (e.atkCd <= 0) { e.atkCd = e.d.boss ? 1.6 : 1.1; wallHp -= e.atk * (1 - defRed); effects.push({ x: wallEdge(e.y), y: e.y, hit: true, t: 0.2 }); }
      }
    }
    for (let i = barricades.length - 1; i >= 0; i--) if (barricades[i].hp <= 0) { effects.push({ x: barricades[i].x, y: barricades[i].y, boom: 40, t: 0.3, c: 'rgba(150,100,50,' }); barricades.splice(i, 1); }
    for (let i = golems.length - 1; i >= 0; i--) if (golems[i].hp <= 0) { effects.push({ x: golems[i].x, y: golems[i].y, boom: 45, t: 0.4, c: 'rgba(160,160,170,' }); golems.splice(i, 1); }

    // Golems punch everything next to them
    for (const g of golems) {
      g.cd -= dt; if (g.cd > 0) continue;
      const near = enemies.filter(e => !e.dead && !e.d.flying && Math.hypot(e.x - g.x, e.y - g.y) < g.r + e.d.r + 20);
      if (near.length) { g.cd = 1.2; near.slice(0, 3).forEach(e => damage(e, g.atk, 'phys')); effects.push({ x: g.x + 20, y: g.y, slash: true, t: 0.15 }); }
    }
    // Mini towers shoot like heroes
    for (const t of towers) {
      t.cd -= dt; if (t.cd > 0) continue;
      let best = null, bd = 1e9;
      for (const e of enemies) { if (e.dead || e.x > W) continue; const d = Math.hypot(e.x - t.x, e.y - t.y); if (d <= t.g.range && d < bd) { bd = d; best = e; } }
      if (!best) continue;
      t.cd = 1 / t.g.rate;
      shots.push({ x: t.x, y: t.y - 20, tgt: best, dmg: t.g.atk * Math.max(1, stage.scale * 0.8), type: t.g.dmgType, splash: t.g.splash || 0, color: t.g.dmgType === 'magic' ? '#7fb3ff' : '#ffe9a8' });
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
      const dmg = u.s.atk * (1 + atkBonus) * (best.d.boss && u.h.traits?.includes('giantSlayer') ? 1.25 : 1);
      if (u.s.melee) { damage(best, dmg, 'phys'); effects.push({ x: best.x, y: best.y, slash: true, t: 0.15 }); }
      else shots.push({ x: u.x, y: u.y, tgt: best, dmg, type: u.s.dmgType, splash: u.s.splash * (1 + splashBonus), color: u.h.job === 'mage' ? '#ff7a3d' : u.h.job === 'healer' ? '#7fe6ff' : '#ffe9a8' });
    }

    for (const s of shots) {
      const t = s.tgt; const dx = t.x - s.x, dy = t.y - s.y, d = Math.hypot(dx, dy);
      const v = 560 * dt;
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
    onEnd({ win, kills, xpPool, stones, wallHp: Math.max(0, wallHp), wallMax, totalEnemies, golemsUsed: (gadgets?.golems || 0) - golemStock });
  }

  function drawEnemy(e) {
    const size = e.d.r * 2.8;
    const bob = Math.sin(e.phase) * (e.d.flying ? 5 : 2);
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath();
    if (e.d.flying) ctx.ellipse(e.x, e.y + 45, e.d.r, e.d.r * 0.35, 0, 0, 7); else ctx.ellipse(e.x, e.y + size * 0.38, size * 0.38, size * 0.1, 0, 0, 7);
    ctx.fill();
    if (!drawSprite(`assets/monsters/${e.type}.png`, e.x, e.y + bob, size)) { ctx.fillStyle = '#333'; ctx.beginPath(); ctx.arc(e.x, e.y, e.d.r, 0, 7); ctx.fill(); }
    const bw = Math.max(24, e.d.r * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(e.x - bw / 2, e.y - size / 2 - 6, bw, 4);
    ctx.fillStyle = e.d.boss ? '#ff4f6d' : '#ff3b3b'; ctx.fillRect(e.x - bw / 2, e.y - size / 2 - 6, bw * Math.max(0, e.hp / e.max), 4);
    if (e.d.boss) { ctx.fillStyle = '#fff'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(e.d.name, e.x, e.y - size / 2 - 12); }
  }
  const bar = (x, y, w, f, c) => { ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(x - w / 2, y, w, 4); ctx.fillStyle = c; ctx.fillRect(x - w / 2, y, w * Math.max(0, f), 4); };

  function draw() {
    const night = ev === 'nightRaid';
    const bg = img('assets/art/field.jpg');
    if (bg.complete && bg.naturalWidth) ctx.drawImage(bg, 0, 0, W, H); else { ctx.fillStyle = '#3c5a3a'; ctx.fillRect(0, 0, W, H); }
    if (bl === 'narrowFront') { ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(0, FIELD_TOP, W, 120); ctx.fillRect(0, 430, W, H); }
    if (phase === 'prep' || ['barricade', 'tower', 'golem'].includes(mode)) {
      ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.setLineDash([6, 6]); ctx.lineWidth = 1.5; ctx.beginPath();
      ctx.moveTo(wallEdge(FIELD_TOP) + 60, FIELD_TOP); ctx.lineTo(W - 60, FIELD_TOP); ctx.lineTo(W - 60, FIELD_BOT); ctx.lineTo(wallEdge(FIELD_BOT) + 60, FIELD_BOT); ctx.closePath(); ctx.stroke(); ctx.setLineDash([]);
    }
    for (const p of pits) {
      ctx.fillStyle = 'rgba(30,18,8,0.8)'; ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r, p.r * 0.5, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = '#8a6a3a'; ctx.lineWidth = 2; ctx.stroke();
    }
    for (const b of barricades) {
      const h = b.len / 2;
      for (let i = 0; i < 2; i++) drawSprite('assets/art/barricade.png', b.x, b.y - b.len / 2 + h / 2 + i * h, h * 1.1);
      bar(b.x, b.y - b.len / 2 - 8, 40, b.hp / b.max, '#d9a441');
    }
    for (const t of towers) {
      drawSprite(`assets/art/${t.g.sprite}.png`, t.x, t.y - 18, 62);
      if (phase === 'prep') { ctx.strokeStyle = 'rgba(127,179,255,0.25)'; ctx.beginPath(); ctx.arc(t.x, t.y, t.g.range, 0, 7); ctx.stroke(); }
    }
    for (const g of golems) { drawSprite('assets/art/golem.png', g.x, g.y - 8, 64); bar(g.x, g.y - 44, 40, g.hp / g.max, '#7fe6ff'); }
    const sortedE = [...enemies].sort((a, b) => a.y - b.y);
    for (const e of sortedE) if (!e.d.flying) drawEnemy(e);
    for (const u of units) {
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(u.x, u.y + 16, 16, 5, 0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(u.x, u.y, 16, 0, 7);
      ctx.fillStyle = u.flash > 0 ? '#fff' : JOBS[u.h.job].color; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = rarityColor(u.h.rarity); ctx.stroke();
      ctx.fillStyle = '#111'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(u.h.name[0], u.x, u.y + 1);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 10px sans-serif'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3;
      ctx.strokeText(`Lv${u.h.level}`, u.x, u.y + 25); ctx.fillText(`Lv${u.h.level}`, u.x, u.y + 25);
      if (orderTime > 0) { ctx.strokeStyle = 'rgba(255,216,79,0.9)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(u.x, u.y, 21, 0, 7); ctx.stroke(); }
    }
    ctx.textBaseline = 'alphabetic';
    for (const e of sortedE) if (e.d.flying) drawEnemy(e);
    for (const s of shots) { ctx.fillStyle = s.color; ctx.beginPath(); ctx.arc(s.x, s.y, s.splash ? 6 : 3, 0, 7); ctx.fill(); }
    for (const f of effects) {
      if (f.boom) { ctx.fillStyle = (f.c || 'rgba(255,200,80,') + (f.t * 1.5) + ')'; ctx.beginPath(); ctx.arc(f.x, f.y, f.boom, 0, 7); ctx.fill(); }
      else if (f.hit) { ctx.fillStyle = 'rgba(255,60,60,0.6)'; ctx.fillRect(f.x - 6, f.y - 10, 10, 20); }
      else if (f.slash) { ctx.strokeStyle = `rgba(255,255,255,${f.t * 5})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(f.x - 14, f.y - 14); ctx.lineTo(f.x + 14, f.y + 14); ctx.stroke(); }
      else if (f.gem) { ctx.fillStyle = `rgba(190,110,255,${f.t * 1.6})`; ctx.beginPath(); const yy = f.y - (0.6 - f.t) * 40; ctx.moveTo(f.x, yy - 7); ctx.lineTo(f.x + 5, yy); ctx.lineTo(f.x, yy + 7); ctx.lineTo(f.x - 5, yy); ctx.fill(); }
      else { ctx.fillStyle = f.c; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(f.txt, f.x, f.y - (0.6 - f.t) * 30); }
    }
    if (night) { ctx.fillStyle = `rgba(0,0,30,${bl === 'owlSight' ? 0.15 : 0.4})`; ctx.fillRect(0, 0, W, H); }
    ctx.textAlign = 'center'; ctx.font = 'bold 16px sans-serif';
    const banner = t => { ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(W / 2 - 320, 8, 640, 30); ctx.fillStyle = '#fff'; ctx.fillText(t, W / 2, 29); };
    const hints = { barricade: `Klik tanah lapang untuk memasang barikade (${barricades.length}/${fp.barricades})`, tower: 'Klik tanah lapang untuk memasang menara mini',
      golem: 'Klik tanah lapang untuk memanggil Golem Penjaga', pit: 'Klik medan untuk memasang Jebakan Lubang', cannon: 'Klik medan untuk menembakkan Meriam' };
    if (msgT > 0) banner(msg);
    else if (mode) banner(hints[mode]);
    else if (phase === 'prep') banner('FASE PERSIAPAN: pasang barikade, menara & jebakan, lalu tekan "Mulai Gelombang"');
  }

  function hud() {
    ui.querySelector('#wall-bar').style.width = `${Math.max(0, wallHp / wallMax * 100)}%`;
    ui.querySelector('#wall-txt').textContent = `Tembok ${Math.max(0, Math.round(wallHp))} / ${Math.round(wallMax)}`;
    ui.querySelector('#b-info').textContent = stage.tutorial
      ? `Bertahan: ${Math.max(0, Math.ceil(stage.survive - time))} detik lagi`
      : `Musuh: ${totalEnemies - kills} tersisa · Dikalahkan ${kills} · 💎 ${stones.small + stones.large}`;
    const label = (id, t) => { btn(id).querySelector('span').textContent = t; };
    const cdTxt = (cd, l) => cd > 0 ? `${l} (${Math.ceil(cd)})` : l;
    label('#sk-order', cdTxt(orderCd, 'Perintah Agung')); label('#sk-pit', cdTxt(pitCd, 'Jebakan')); label('#sk-cannon', cdTxt(cannonCd, 'Meriam'));
    btn('#sk-order').disabled = phase === 'prep' || orderCd > 0; btn('#sk-cannon').disabled = phase === 'prep' || cannonCd > 0; btn('#sk-pit').disabled = pitCd > 0;
    label('#sk-barricade', `Barikade ${fp.barricades - barricades.length}`); btn('#sk-barricade').disabled = barricades.length >= fp.barricades;
    label('#sk-tower', `Menara ${towerStock.length}`); btn('#sk-tower').disabled = !towerStock.length;
    label('#sk-golem', `Golem ${golemStock}`); btn('#sk-golem').disabled = golemStock <= 0;
    btn('#sk-start').style.display = phase === 'prep' ? '' : 'none';
    btn('#sk-speed').textContent = `${speed}x`;
    for (const m of ['pit', 'cannon', 'barricade', 'tower', 'golem']) btn('#sk-' + m).classList.toggle('active', mode === m);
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

const rarityColor = r => ({ N: '#9aa3ad', R: '#4fa3ff', SR: '#b56cff', SSR: '#ffb431', EX: '#ff4f6d' }[r]);
