import { JOBS, PICKABLE_JOBS, RARITY_COLOR, COMMANDER_TRAITS, computeSynergies, stageDef, floorDef, DUNGEON_FLOORS,
         DARK_EVENTS, BLESSINGS, STORY, MAX_STAGE, CLASS_UP_LEVELS } from './data.js';
import { newGame, save, load, clearSave, heroStats, heroPower, jobTitle, addXp, xpToNext, needsJob, canClassUp,
         mergeBoxes, openBox, MERGE_RULES } from './state.js';
import { runBattle } from './battle.js';

const $ = s => document.querySelector(s);
const WALL_MAX = 6, EXP_MAX = 5;
let state = null;

function show(id) { document.querySelectorAll('.screen').forEach(s => s.classList.toggle('hidden', s.id !== id)); }

function modal(html, buttons) {
  return new Promise(res => {
    const m = $('#modal');
    m.querySelector('.modal-body').innerHTML = html;
    const bar = m.querySelector('.modal-buttons'); bar.innerHTML = '';
    for (const [label, val, cls] of buttons) {
      const b = document.createElement('button'); b.textContent = label; if (cls) b.className = cls;
      b.onclick = () => { m.classList.add('hidden'); res(val); }; bar.appendChild(b);
    }
    m.classList.remove('hidden');
  });
}

async function story(lines, title) {
  show('story');
  $('#story-title').textContent = title || '';
  const box = $('#story-text'); box.innerHTML = '';
  for (const l of lines) {
    const p = document.createElement('p'); p.textContent = l; box.appendChild(p);
    await new Promise(r => { $('#story-next').onclick = r; });
  }
}

// ---------- Title ----------
function title() {
  show('title');
  const saved = load();
  $('#btn-continue').disabled = !saved;
  $('#btn-new').onclick = async () => {
    if (saved && !(await modal('<p>Mulai baru akan menghapus progres yang tersimpan. Lanjutkan?</p>', [['Batal', false], ['Mulai baru', true, 'danger']]))) return;
    clearSave(); state = newGame();
    await story(STORY.intro, 'Prolog');
    startStage();
  };
  $('#btn-continue').onclick = () => { state = saved; hub(); };
}

// ---------- Hub ----------
const party = a => state.heroes.filter(h => h.assign === a && !h.injured);

function hub() {
  show('hub');
  save(state);
  $('#hub-stage').textContent = state.stage === 0 ? 'Stage 0 (Tutorial)' : `Stage ${state.stage} / ${MAX_STAGE}`;
  $('#hub-floor').textContent = state.floor > DUNGEON_FLOORS ? 'Dungeon ditaklukkan!' : floorDef(state.floor).name;
  renderRoster(); renderParties(); renderBoxes();
  const sd = stageDef(state.stage);
  $('#btn-fight').textContent = `⚔ Mulai ${sd.name.split(' — ')[0]}${sd.boss ? ' (BOSS)' : ''}`;
  $('#btn-fight').onclick = prepareStage;
  $('#btn-wall-up').textContent = `Perkuat Tembok Lv.${state.wallUpgrade} → ${state.wallUpgrade + 1} (5 kotak N)`;
  $('#btn-wall-up').disabled = state.boxes.N < 5;
  $('#btn-wall-up').onclick = () => { state.boxes.N -= 5; state.wallUpgrade++; hub(); };
  $('#btn-menu').onclick = () => { save(state); title(); };
}

function renderRoster() {
  const tb = $('#roster tbody'); tb.innerHTML = '';
  for (const h of state.heroes) {
    const tr = document.createElement('tr');
    const s = heroStats(h);
    const nextCU = h.job === 'recruit' ? `Pilih job di Lv5` : CLASS_UP_LEVELS[h.tier] ? `Naik kelas di Lv${CLASS_UP_LEVELS[h.tier]}` : 'Kelas maksimal';
    tr.innerHTML = `
      <td><span class="rar" style="background:${RARITY_COLOR[h.rarity]}">${h.rarity}</span> <b>${h.name}</b></td>
      <td><span class="dot" style="background:${JOBS[h.job].color}"></span>${jobTitle(h)}<div class="sub">${nextCU}</div></td>
      <td>Lv ${h.level}<div class="xp"><div style="width:${h.xp / xpToNext(h) * 100}%"></div></div></td>
      <td title="ATK ${s.atk.toFixed(0)} · DEF ${s.def.toFixed(0)}${s.heal ? ' · HEAL ' + s.heal.toFixed(1) : ''}">${heroPower(h)}</td>
      <td class="assign"></td><td class="act"></td>`;
    const as = tr.querySelector('.assign');
    if (h.injured) as.innerHTML = `<span class="injured">Terluka (${h.injured} stage)</span>`;
    else for (const [val, label] of [['wall', '🛡 Tembok'], ['exp', '🗝 Ekspedisi'], ['reserve', 'Cadangan']]) {
      const b = document.createElement('button'); b.textContent = label; b.className = 'tog' + (h.assign === val ? ' on' : '');
      b.onclick = () => {
        if (val === 'wall' && h.assign !== 'wall' && party('wall').length >= WALL_MAX) return toast(`Tembok maksimal ${WALL_MAX} hero.`);
        if (val === 'exp' && h.assign !== 'exp' && party('exp').length >= EXP_MAX) return toast(`Party ekspedisi maksimal ${EXP_MAX} hero.`);
        h.assign = val; hub();
      };
      as.appendChild(b);
    }
    const act = tr.querySelector('.act');
    if (needsJob(h)) { const b = document.createElement('button'); b.className = 'gold'; b.textContent = 'Pilih Job!'; b.onclick = () => pickJob(h); act.appendChild(b); }
    if (canClassUp(h)) { const b = document.createElement('button'); b.className = 'gold'; b.textContent = 'Naik Kelas!'; b.onclick = () => classUp(h); act.appendChild(b); }
    if (h.job === 'commander') { const b = document.createElement('button'); b.textContent = 'Trait'; b.onclick = () => modal(`<h3>${h.name} — Trait Komandan</h3>` + COMMANDER_TRAITS.filter(t => h.traits.includes(t.id)).map(t => `<p><b>${t.name}</b>: ${t.desc}</p>`).join(''), [['Tutup']]); act.appendChild(b); }
    tb.appendChild(tr);
  }
}

function synHtml(list) {
  return list.length ? list.map(s => `<div class="syn"><b>${s.name}</b> — ${s.desc}</div>`).join('') : '<div class="sub">Belum ada sinergi aktif</div>';
}
function renderParties() {
  const w = party('wall'), e = party('exp');
  $('#p-wall').innerHTML = `<h3>🛡 Pertahanan Tembok (${w.length}/${WALL_MAX}) · Power ${w.reduce((a, h) => a + heroPower(h), 0)}</h3>${synHtml(computeSynergies(w))}`;
  const fd = state.floor <= DUNGEON_FLOORS ? floorDef(state.floor) : null;
  $('#p-exp').innerHTML = `<h3>🗝 Ekspedisi Dungeon (${e.length}/${EXP_MAX}) · Power ${expPower(e)}${fd ? ` vs ${fd.power}` : ''}</h3>
    <div class="sub">${fd ? `Malam ini: ${fd.name}${fd.boss ? ' (BOS TERAKHIR: Duchess Selvira)' : ''}. Hero ekspedisi tidak ikut menjaga tembok.` : 'Semua lantai sudah ditaklukkan.'}</div>${synHtml(computeSynergies(e))}`;
}
function expPower(list) {
  const syn = computeSynergies(list);
  const bonus = syn.reduce((a, s) => a + (s.atk || 0) + (s.def || 0) + (s.physDef || 0) * 0.5 + (s.rate || 0), 0);
  return Math.round(list.reduce((a, h) => a + heroPower(h), 0) * (1 + bonus));
}

function renderBoxes() {
  const el = $('#boxes'); el.innerHTML = '';
  for (const r of ['N', 'R', 'SR', 'SSR']) {
    const d = document.createElement('div'); d.className = 'box';
    d.innerHTML = `<div class="boxicon" style="border-color:${RARITY_COLOR[r]}">📦<span>${r}</span></div><div>x${state.boxes[r]}</div>`;
    const open = document.createElement('button'); open.textContent = 'Buka'; open.disabled = !state.boxes[r];
    open.onclick = async () => { const msg = openBox(state, r); await modal(`<p>${msg}</p>`, [['OK']]); hub(); };
    d.appendChild(open);
    if (MERGE_RULES[r]) {
      const m = document.createElement('button'); m.textContent = `Gabung ${MERGE_RULES[r].need}→1 ${MERGE_RULES[r].to}`;
      m.disabled = state.boxes[r] < MERGE_RULES[r].need; m.onclick = () => { mergeBoxes(state, r); hub(); };
      d.appendChild(m);
    }
    el.appendChild(d);
  }
}

async function pickJob(h) {
  const job = await modal(`<h3>${h.name} mencapai Lv5 — pilih job awal</h3>` +
    PICKABLE_JOBS.map(j => `<p><span class="dot" style="background:${JOBS[j].color}"></span><b>${JOBS[j].name}</b>: ${jobDesc(j)}</p>`).join(''),
    [...PICKABLE_JOBS.map(j => [JOBS[j].name, j]), ['Nanti', null]]);
  if (job) { h.job = job; h.tier = 0; } hub();
}
function jobDesc(j) {
  return { knight: 'Garis depan, pertahanan tinggi, pukulan jarak dekat (tidak bisa memukul musuh terbang).',
    archer: 'Serangan fisik jarak jauh dan cepat.', mage: 'Sihir api/petir dengan ledakan area. Tembus Zirah Hampa.',
    healer: 'Memulihkan HP tembok terus-menerus.' }[j];
}
async function classUp(h) {
  const next = JOBS[h.job].tiers[h.tier + 1];
  if (await modal(`<p>Naikkan kelas <b>${h.name}</b>: ${jobTitle(h)} → <b>${next}</b>?<br>Semua stat naik besar.</p>`, [['Batal', false], ['Naik Kelas', true, 'gold']])) h.tier++;
  hub();
}

let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.remove('hidden'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.add('hidden'), 2000); }

// ---------- Stage flow ----------
async function prepareStage() {
  if (!party('wall').length) return toast('Tempatkan minimal 1 hero di tembok!');
  const sd = stageDef(state.stage);
  let event = null, blessing = null;
  if (state.stage >= 2 && Math.random() < 0.6) {
    event = DARK_EVENTS[Math.floor(Math.random() * DARK_EVENTS.length)];
    const id = await modal(`<h3>⚠ Dark Event: ${event.name}</h3><p>${event.desc}</p><p>Dewi Solenne menawarkan satu berkah:</p>` +
      BLESSINGS.map(b => `<p><b>${b.name}</b>: ${b.desc}</p>`).join(''), BLESSINGS.map(b => [b.name, b.id]));
    blessing = BLESSINGS.find(b => b.id === id);
  }
  await modal(`<h3>${sd.name}</h3><p>${sd.intro}</p>`, [['Bertempur!', true, 'gold']]);
  battle(sd, event, blessing);
}

function startStage() {
  // Tutorial: everyone on the wall
  const sd = stageDef(0);
  state.heroes.forEach(h => h.assign = 'wall');
  modal(`<h3>${sd.name}</h3><p>${sd.intro}</p><p class="sub">Tip: tombol di bawah medan adalah skill. Jebakan Lubang memperlambat musuh darat, Meriam memberi ledakan area, Perintah Agung mempercepat serangan.</p>`, [['Bertempur!', true, 'gold']])
    .then(() => battle(sd, null, null));
}

function battle(sd, event, blessing) {
  show('battle');
  const wall = party('wall').slice(0, WALL_MAX);
  $('#b-title').textContent = sd.name;
  $('#b-mods').textContent = [event && `⚠ ${event.name}`, blessing && `✦ ${blessing.name}`].filter(Boolean).join('  ·  ');
  const r = runBattle({ canvas: $('#field'), ui: $('#battle'), stage: sd, heroes: wall, event, blessing, wallUpgrade: state.wallUpgrade,
    onEnd: res => afterBattle(sd, wall, res) });
  $('#b-syn').innerHTML = r.synergies.map(s => `<span class="chip">${s.name}</span>`).join('') + `<span class="chip">Reduksi dmg tembok ${(r.defRed * 100).toFixed(0)}%</span>`;
}

async function afterBattle(sd, wall, res) {
  const lines = [];
  const xpEach = Math.round(res.xpPool / Math.max(1, wall.length)) + (res.win ? 10 + sd.n * 3 : 5);
  wall.forEach(h => addXp(h, xpEach));
  if (sd.tutorial) {
    lines.push('Kalian berhasil mundur dari pos depan!', `Hero di tembok +${xpEach} XP.`);
    state.boxes.N += 3;
    lines.push('Hadiah: 3 kotak N.');
    await modal(`<h3>Mundur berhasil</h3>${lines.map(l => `<p>${l}</p>`).join('')}`, [['Lanjut']]);
    await story(STORY.afterTutorial, 'Thornegate');
    state.stage = 1;
    // Suggest an initial split for the player
    state.heroes.forEach(h => h.assign = 'wall');
    hub();
    await modal(`<h3>Markas Thornegate</h3><p>Di sini kamu membagi pasukan: <b>Tembok</b> (bertahan siang hari) atau <b>Ekspedisi</b> (menembus dungeon Danau Kelam di malam hari).</p>
      <p>Coba susun party yang memicu sinergi, misalnya Komandan + 2 Ksatria + Penyembuh + Penyihir = <b>Sumpah Garda</b>.</p>
      <p>Buka atau gabungkan kotak hadiah untuk hero baru dan XP.</p>`, [['Mengerti']]);
    return;
  }
  if (res.win) {
    const nBox = 3 + Math.floor(sd.n / 2), rBox = sd.boss ? 2 : 0, srBox = sd.boss && sd.n % 10 === 0 ? 1 : 0;
    state.boxes.N += nBox; state.boxes.R += rBox; state.boxes.SR += srBox;
    lines.push(`<b>Menang!</b> ${res.kills} monster dikalahkan. Tembok tersisa ${Math.round(res.wallHp)}/${Math.round(res.wallMax)}.`,
      `Hero di tembok +${xpEach} XP.`, `Hadiah: ${nBox} kotak N${rBox ? `, ${rBox} kotak R` : ''}${srBox ? `, ${srBox} kotak SR` : ''}.`);
    state.stage = Math.min(MAX_STAGE + 1, state.stage + 1);
  } else {
    lines.push(`<b>Tembok jebol!</b> Pasukan mundur ke dalam kota. Stage harus diulang.`, `Hero di tembok +${xpEach} XP.`);
  }
  state.heroes.forEach(h => { if (h.injured) h.injured--; });
  lines.push('<hr>', ...expedition());
  await modal(lines.map(l => l.startsWith('<') ? l : `<p>${l}</p>`).join(''), [['Kembali ke markas']]);
  if (state.floor > DUNGEON_FLOORS && !state.cleared) { state.cleared = true; await story(STORY.ending, 'Tamat'); }
  if (state.stage > MAX_STAGE) await modal('<h3>Semua 50 stage selesai!</h3>', [['OK']]);
  hub();
}

function expedition() {
  const e = party('exp');
  if (state.floor > DUNGEON_FLOORS) return ['Malam tenang. Dungeon sudah ditaklukkan.'];
  if (!e.length) return ['🌙 Malam ini tidak ada ekspedisi ke dungeon.'];
  const fd = floorDef(state.floor), pp = expPower(e);
  const chance = Math.max(0.05, Math.min(0.95, 0.5 + (pp - fd.power) / fd.power));
  const out = [`🌙 <b>Ekspedisi malam: ${fd.name}</b> — power party ${pp} vs ${fd.power} (peluang ${Math.round(chance * 100)}%).`];
  if (Math.random() < chance) {
    state.floor++;
    const xp = 30 + fd.f * 15; e.forEach(h => addXp(h, xp));
    state.boxes.R += 1; if (fd.f % 3 === 0) state.boxes.SR += 1;
    out.push(`Lantai ditembus! Party +${xp} XP, hadiah 1 kotak R${fd.f % 3 === 0 ? ' + 1 kotak SR' : ''}.`);
    if (fd.boss) out.push('<b>Duchess Selvira dikalahkan!</b>');
  } else {
    e.forEach(h => { h.injured = 1; addXp(h, 10); });
    out.push('Ekspedisi gagal. Party mundur dan terluka: tidak bisa bertugas 1 stage.');
  }
  return out;
}

title();
