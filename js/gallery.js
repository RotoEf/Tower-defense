// Hero gallery: browse the 25 heroes and preview their attack effects per class step.
import { HEROES } from './heroes.js';
import { FxEngine, attackFx, ultFx } from './fx.js';

const RARITY_COLOR = { N: '#9aa3ad', R: '#4fa3ff', SR: '#b56cff', SSR: '#ffb431', EX: '#ff4f6d' };
const JOB_NAME = { knight: 'Ksatria', archer: 'Pemanah', mage: 'Penyihir', healer: 'Penyembuh', commander: 'Komandan' };
const STEP_LABEL = ['Dasar', 'Lv 5 (pilih job)', 'Lv 20', 'Lv 35', 'Lv 50'];
const ORDER = ['EX', 'SSR', 'SR', 'R', 'N'];

const imgs = {};
const sprite = id => {
  if (!imgs[id]) { imgs[id] = new Image(); imgs[id].src = `assets/heroes/${id}.png`; }
  return imgs[id];
};

let filter = 'ALL', cur = HEROES[0], step = 4, auto = true;

// ── filters + list ──
const filtersEl = document.getElementById('filters');
['ALL', ...ORDER].forEach(r => {
  const b = document.createElement('button');
  b.textContent = r === 'ALL' ? 'Semua' : r;
  if (r !== 'ALL') b.style.color = RARITY_COLOR[r];
  b.onclick = () => { filter = r; renderFilters(); renderList(); };
  b.dataset.r = r; filtersEl.appendChild(b);
});
function renderFilters() { filtersEl.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.r === filter)); }

function renderList() {
  const el = document.getElementById('list'); el.innerHTML = '';
  HEROES.filter(h => filter === 'ALL' || h.rarity === filter).forEach(h => {
    const c = document.createElement('div');
    c.className = 'card' + (h === cur ? ' sel' : '');
    c.style.borderColor = RARITY_COLOR[h.rarity];
    c.innerHTML = `<span class="rr" style="background:${RARITY_COLOR[h.rarity]}">${h.rarity}</span>
      <img src="assets/heroes/${h.id}.png" alt=""><div class="nm">${h.name}</div>`;
    c.onclick = () => { cur = h; renderList(); renderDetail(); };
    el.appendChild(c);
  });
}

// ── detail ──
function renderDetail() {
  const h = cur, col = RARITY_COLOR[h.rarity];
  const el = document.getElementById('detail');
  el.innerHTML = `
    <div class="top">
      <img class="portrait" style="border-color:${col}" src="assets/heroes/${h.id}.png" alt="${h.name}">
      <div class="meta">
        <div class="tags"><span style="background:${col};color:#111;font-weight:800">${h.rarity}</span><span>${JOB_NAME[h.job]}</span><span>${h.weapon}</span><span>${h.element}</span></div>
        <h2>${h.name}</h2>
        <div class="ttl">${h.title}</div>
        <div class="bio">${h.bio}</div>
      </div>
    </div>
    <div class="stage-wrap">
      <canvas id="stage" width="900" height="300"></canvas>
      <div class="controls">
        <button id="bAtk">▶ Serangan</button>
        <button id="bUlt" class="ult">★ Ultimate</button>
        <button id="bAuto">${auto ? '⏸ Auto' : '▶ Auto'}</button>
        <span class="lbl">Kelas:</span>
        ${STEP_LABEL.map((s, i) => `<button class="st" data-i="${i}">${s}</button>`).join('')}
      </div>
    </div>
    <div class="skills">
      <div class="sk"><h4>⚔ ${h.attack.name} <small style="color:#9d93b3">(serangan biasa)</small></h4><p>${h.attack.desc}</p></div>
      <div class="sk" style="border-color:#7a2b3a"><h4>★ ${h.ult.name} <small style="color:#9d93b3">(ultimate)</small></h4><p>${h.ult.desc}</p></div>
    </div>
    <div class="path">
      ${h.ups.map((u, i) => `<div class="step" data-i="${i + 1}">
        <div class="lv">${STEP_LABEL[i + 1]}</div><div class="cls">${u.cls}</div>
        <div class="nm">+ ${u.name}</div><p>${u.desc}</p>
        <div class="tag">${[u.atk ? 'efek serangan' : '', u.ult ? 'efek ultimate' : ''].filter(Boolean).join(' · ')}</div></div>`).join('')}
    </div>`;
  el.querySelector('#bAtk').onclick = () => fire(false);
  el.querySelector('#bUlt').onclick = () => fire(true);
  el.querySelector('#bAuto').onclick = e => { auto = !auto; e.target.textContent = auto ? '⏸ Auto' : '▶ Auto'; };
  el.querySelectorAll('.st, .step').forEach(b => b.onclick = () => { step = +b.dataset.i; markStep(); fire(false); });
  canvas = el.querySelector('#stage'); ctx = canvas.getContext('2d');
  markStep();
  fx.clear(); timer = 0.3;
}
function markStep() {
  document.querySelectorAll('.st').forEach(b => b.classList.toggle('on', +b.dataset.i === step));
  document.querySelectorAll('.step').forEach(b => b.classList.toggle('on', +b.dataset.i <= step));
}

// ── stage canvas ──
const fx = new FxEngine();
let canvas, ctx, timer = 0, shots = 0, shake = 0;
const HERO = { x: 150, y: 190 };
const WALL = { x: 70, y: 180, h: 160 };
const enemies = [
  { x: 560, y: 200 }, { x: 640, y: 170 }, { x: 700, y: 225 }, { x: 780, y: 185 }, { x: 840, y: 215 }, { x: 610, y: 240 },
];

function fire(ult) {
  const items = ult ? ultFx(cur, step) : attackFx(cur, step);
  fx.play(items, HERO, enemies, WALL);
  if (ult) shake = 0.35;
}

function drawStage(t) {
  const w = canvas.width, hgt = canvas.height;
  // sky + ground
  const g = ctx.createLinearGradient(0, 0, 0, hgt);
  g.addColorStop(0, '#1a1230'); g.addColorStop(0.55, '#2a1d3f'); g.addColorStop(0.56, '#1d1a22'); g.addColorStop(1, '#121016');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, hgt);
  ctx.fillStyle = 'rgba(180,150,255,0.5)';
  for (let i = 0; i < 30; i++) ctx.fillRect((i * 137) % w, (i * 53) % 140, 2, 2);
  // wall
  ctx.fillStyle = '#3a3446'; ctx.fillRect(0, 110, 100, hgt - 110);
  ctx.fillStyle = '#4b4459';
  for (let y = 110; y < hgt; y += 18) for (let x = (y / 18) % 2 ? 0 : 12; x < 100; x += 24) ctx.fillRect(x, y, 22, 16);
  for (let x = 0; x < 100; x += 25) ctx.fillRect(x, 96, 16, 16);
  // enemies: shadow silhouettes with purple eyes (training targets)
  enemies.forEach((e, i) => {
    const bob = Math.sin(t * 3 + i) * 2;
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(e.x, e.y + 26, 18, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2a2236'; ctx.beginPath(); ctx.ellipse(e.x, e.y + bob, 16, 22, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3b2f4d'; ctx.beginPath(); ctx.arc(e.x - 4, e.y - 18 + bob, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#d56bff'; ctx.shadowColor = '#d56bff'; ctx.shadowBlur = 8;
    ctx.fillRect(e.x - 10, e.y - 20 + bob, 3, 3); ctx.fillRect(e.x - 4, e.y - 20 + bob, 3, 3); ctx.shadowBlur = 0;
  });
  // hero sprite
  const img = sprite(cur.id);
  ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.beginPath(); ctx.ellipse(HERO.x, HERO.y + 48, 30, 7, 0, 0, Math.PI * 2); ctx.fill();
  if (img.complete && img.naturalWidth) {
    const s = 120 / img.naturalHeight;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, HERO.x - img.naturalWidth * s / 2, HERO.y + 52 - img.naturalHeight * s, img.naturalWidth * s, img.naturalHeight * s);
  }
}

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (canvas) {
    if (auto) {
      timer -= dt;
      if (timer <= 0) { shots++; fire(shots % 5 === 0); timer = shots % 5 === 0 ? 2.6 : 1.1; }
    }
    fx.update(dt);
    ctx.save();
    if (shake > 0) { shake -= dt; ctx.translate(Math.random() * 6 - 3, Math.random() * 6 - 3); }
    drawStage(now / 1000);
    fx.draw(ctx);
    ctx.restore();
  }
  requestAnimationFrame(loop);
}

const q = new URLSearchParams(location.search).get('hero');
if (q) cur = HEROES.find(h => h.id === q) || cur;
renderFilters(); renderList(); renderDetail();
requestAnimationFrame(loop);
