import { JOBS, PICKABLE_JOBS, RARITY_COLOR, COMMANDER_TRAITS, computeSynergies, stageDef, floorDef, DUNGEON_FLOORS,
         DARK_EVENTS, BLESSINGS, STORY, MAX_STAGE, CLASS_UP_LEVELS } from './data.js';
import { newGame, save, load, clearSave, heroStats, heroPower, jobTitle, addXp, xpToNext, needsJob, canClassUp,
         mergeBoxes, openBox, MERGE_RULES, makeHero } from './state.js';
import { ITEMS, SLOTS, SHOP_STOCK, RECIPES, makeItem, itemLabel, enhanceCost, maxPlus, STONES, stonePrice, GADGETS, TRAITS,
         MAX_SCROLL_TRAITS, BUILDINGS, arenaXp, tavernPrice, TAVERN_REFRESH, rollTavern, healCost, rollMerchant, FORT, repairCost } from './economy.js';
import { runBattle, preloadArt } from './battle.js';

const $ = s => document.querySelector(s);
const WALL_MAX = 6, EXP_MAX = 5;
let state = null, tab = 'town', currentPanel = null;

function show(id) { document.querySelectorAll('.screen').forEach(s => s.classList.toggle('hidden', s.id !== id)); }
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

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
let toastT;
function toast(msg, ok) { const t = $('#toast'); t.textContent = msg; t.className = ok ? 'ok' : ''; clearTimeout(toastT); toastT = setTimeout(() => t.classList.add('hidden'), 2200); }

// Small DOM helper: h('button.gold', {onclick}, 'text', child...)
function h(tag, props = {}, ...kids) {
  const [t, ...cls] = tag.split('.');
  const el = document.createElement(t || 'div');
  if (cls.length) el.className = cls.join(' ');
  for (const [k, v] of Object.entries(props || {})) {
    if (k === 'style') el.style.cssText = v; else if (k === 'html') el.innerHTML = v; else if (k.startsWith('on')) el[k] = v; else if (v !== undefined && v !== false) el.setAttribute(k, v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(c));
  return el;
}
function spend(gold) {
  if (state.gold < gold) { toast(`Gold tidak cukup (butuh ${gold})`); return false; }
  state.gold -= gold; return true;
}

async function story(lines, title) {
  show('story');
  $('#story-title').textContent = title || '';
  const box = $('#story-text'); box.innerHTML = '';
  for (const l of lines) {
    box.appendChild(h('p', {}, l));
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
    startTutorial();
  };
  $('#btn-continue').onclick = () => { state = saved; hub(); };
}

// ---------- Hub (Markas Thornegate) ----------
const party = a => state.heroes.filter(h => h.assign === a && !h.injured);

function hub() {
  show('hub');
  save(state);
  const r = $('#res');
  r.innerHTML = '';
  r.append(
    h('span.res', { title: 'Gold' }, '💰 ', h('b', {}, state.gold)),
    h('span.res', { title: 'Batu Sihir Kecil / Besar' }, h('img', { src: 'assets/art/icon_stone.png' }), h('b', {}, `${state.stones.small}`), ' / ', h('b', {}, `${state.stones.large}`)),
    h('span.res', { title: 'Bijih Besi' }, '⛏ ', h('b', {}, state.materials.ore)),
    h('span.res', { title: 'Kristal Rune' }, '🔷 ', h('b', {}, state.materials.crystal)),
  );
  $('#hub-stage').textContent = state.stage === 0 ? 'Stage 0' : `Stage ${Math.min(state.stage, MAX_STAGE)} / ${MAX_STAGE}`;
  $('#hub-floor').textContent = state.floor > DUNGEON_FLOORS ? 'Dungeon ditaklukkan!' : floorDef(state.floor).name;
  document.querySelectorAll('#tabs button').forEach(b => { b.classList.toggle('on', b.dataset.tab === tab); b.onclick = () => { tab = b.dataset.tab; hub(); }; });
  const body = $('#hub-body'); body.innerHTML = '';
  if (tab === 'town') renderTown(body);
  if (tab === 'army') renderArmy(body);
  if (tab === 'storage') renderStorage(body);
  const sd = stageDef(state.stage);
  $('#btn-fight').innerHTML = `⚔ Mulai ${sd.name.split(' — ')[0]}${sd.boss ? ' <span class="boss">BOSS</span>' : ''}<small>${esc(sd.name.split(' — ')[1] || '')}</small>`;
  $('#btn-fight').onclick = prepareStage;
  $('#btn-menu').onclick = () => { save(state); title(); };
  const alerts = state.heroes.filter(h => needsJob(h) || canClassUp(h)).length;
  $('#tab-army-badge').textContent = alerts || ''; $('#tab-army-badge').style.display = alerts ? '' : 'none';
  if (currentPanel) currentPanel.render();
}

// --- Town tab ---
function renderTown(body) {
  const order = ['tavern', 'market', 'workshop', 'shop', 'blacksmith', 'church', 'arena'];
  const wrap = h('div.town', {},
    h('div.town-banner', {}, h('div', {}, h('h2', {}, 'Kota Benteng Thornegate'), h('p', {}, 'Garis depan selatan Kekaisaran Aurelion. Bangun kota, rekrut hero, dan perkuat tembok sebelum gelombang berikutnya.'))));
  if (state.wallDamage > 0.01) wrap.append(h('div.alert', { onclick: () => openBuilding('workshop') }, `🧱 Tembok rusak ${Math.round(state.wallDamage * 100)}%! Pertempuran berikutnya dimulai dengan HP tembok ${Math.round((1 - state.wallDamage) * 100)}%. Perbaiki di Bengkel Benteng.`));
  const grid = h('div.bgrid');
  if (state.merchant) grid.append(buildingCard('merchant', { name: 'Penjual Keliling', img: 'merchant' }, 1, true));
  for (const k of order) grid.append(buildingCard(k, BUILDINGS[k], state.buildings[k]));
  wrap.append(grid);
  body.append(wrap);
}
function buildingCard(key, b, lvl, special) {
  const built = lvl > 0;
  const card = h('div.bcard' + (built ? '' : '.unbuilt') + (special ? '.special' : ''), { onclick: () => built ? openBuilding(key) : buildBuilding(key) },
    h('img', { src: `assets/art/${b.img}.jpg` }),
    h('div.bname', {}, b.name, built && !special ? h('span.lv', {}, `Lv ${lvl}`) : null),
    special ? h('div.bdesc', {}, 'Datang hari ini saja! Equipment eksklusif.') :
      built ? h('div.bdesc', {}, b.desc(lvl)) : h('div.bdesc', {}, h('button.gold', {}, `🔨 Bangun · ${b.cost(0)} gold`)));
  return card;
}
function buildBuilding(key) {
  const b = BUILDINGS[key];
  if (!spend(b.cost(0))) return;
  state.buildings[key] = 1; toast(`${b.name} selesai dibangun!`, true); hub();
}

// --- Building panels ---
function openPanel(titleText, imgName, renderFn) {
  const p = $('#panel');
  currentPanel = {
    render() {
      p.querySelector('.panel-title').textContent = titleText();
      p.querySelector('.panel-img').src = `assets/art/${imgName}.jpg`;
      const c = p.querySelector('.panel-content'); const scroll = c.scrollTop; c.innerHTML = ''; renderFn(c); c.scrollTop = scroll;
    },
  };
  p.querySelector('.panel-close').onclick = () => { p.classList.add('hidden'); currentPanel = null; hub(); };
  p.classList.remove('hidden');
  currentPanel.render();
}
const refresh = () => { save(state); hub(); };

function upgradeRow(key) {
  const b = BUILDINGS[key], l = state.buildings[key];
  if (l >= b.max) return h('div.uprow', {}, `${b.name} sudah level maksimal.`);
  return h('div.uprow', {}, h('span', {}, `Lv ${l + 1}: ${b.desc(l + 1)}`),
    h('button.gold', { onclick: () => { if (spend(b.cost(l))) { state.buildings[key]++; if (key === 'tavern') rollTavern(state); toast(`${b.name} naik ke Lv ${l + 1}!`, true); refresh(); } } }, `⬆ Upgrade · ${b.cost(l)} gold`));
}

function openBuilding(key) {
  const B = BUILDINGS[key];
  const T = () => key === 'merchant' ? 'Penjual Keliling' : `${B.name} · Lv ${state.buildings[key]}`;
  const img = key === 'merchant' ? 'merchant' : B.img;
  const panels = {
    tavern: c => {
      c.append(h('p.sub', {}, 'Satu-satunya tempat merekrut hero. Kandidat berganti setiap stage.'));
      const g = h('div.cards');
      for (const cand of state.tavern) {
        const price = tavernPrice(state, cand.rarity);
        g.append(h('div.card', { style: `border-color:${RARITY_COLOR[cand.rarity]}` },
          h('div', {}, h('span.rar', { style: `background:${RARITY_COLOR[cand.rarity]}` }, cand.rarity), ' ', h('b', {}, cand.name)),
          cand.heroId ? h('img.portrait', { src: `assets/heroes/${cand.heroId}.png` }) : null,
          h('div.sub', {}, `${JOBS[cand.job].name} · Lv ${cand.level}`), cand.title ? h('div.sub', {}, cand.title) : null,
          cand.sold ? h('div.sub', {}, '✔ Sudah bergabung') :
            h('button.gold', { onclick: () => { if (spend(price)) { cand.sold = true; const nh = makeHero(cand); nh.assign = 'reserve'; state.heroes.push(nh); toast(`${cand.name} bergabung!`, true); refresh(); } } }, `Rekrut · ${price} gold`)));
      }
      c.append(g, h('button', { onclick: () => { if (spend(TAVERN_REFRESH)) { rollTavern(state); refresh(); } } }, `🔄 Cari kandidat lain · ${TAVERN_REFRESH} gold`), upgradeRow('tavern'));
    },
    market: c => {
      c.append(h('p.sub', {}, 'Monster yang kalah meninggalkan Batu Sihir. Jual di sini untuk mendapat gold.'));
      for (const k of ['small', 'large']) {
        const n = state.stones[k], p = stonePrice(state, k);
        c.append(h('div.row', {}, h('img.icon', { src: 'assets/art/icon_stone.png', style: k === 'large' ? 'width:40px' : '' }),
          h('span', {}, `${STONES[k].name}: `, h('b', {}, n), ` · ${p} gold/buah`),
          h('button', { disabled: n < 10, onclick: () => { state.stones[k] -= 10; state.gold += 10 * p; refresh(); } }, 'Jual 10'),
          h('button.gold', { disabled: !n, onclick: () => { state.gold += n * p; state.stones[k] = 0; toast(`+${n * p} gold`, true); refresh(); } }, `Jual semua (+${n * p})`)));
      }
      c.append(upgradeRow('market'));
    },
    workshop: c => {
      const cap = state.buildings.workshop * 2;
      if (state.wallDamage > 0.01) {
        const cost = repairCost(state);
        c.append(h('div.alert', {}, `🧱 Tembok rusak ${Math.round(state.wallDamage * 100)}%. `,
          h('button.gold', { onclick: () => { if (spend(cost)) { state.wallDamage = 0; toast('Tembok dibangun ulang!', true); refresh(); } } }, `Bangun ulang · ${cost} gold`)));
      } else c.append(h('p.sub', {}, '🧱 Tembok dalam kondisi utuh.'));
      for (const [k, f] of Object.entries(FORT)) {
        const l = state.fort[k], max = Math.min(f.max, cap);
        c.append(h('div.row.fort', {},
          h('div', {}, h('b', {}, `${f.name} Lv ${l}`), h('div.sub', {}, f.desc(l)), l < f.max ? h('div.sub.next', {}, `→ Lv ${l + 1}: ${f.desc(l + 1)}`) : null),
          l >= f.max ? h('span.sub', {}, 'Maks') : l >= max ? h('span.sub', {}, `Upgrade Bengkel ke Lv ${Math.ceil((l + 1) / 2)}`) :
            h('button.gold', { onclick: () => { if (spend(f.cost(l))) { state.fort[k]++; refresh(); } } }, `⬆ ${f.cost(l)} gold`)));
      }
      c.append(upgradeRow('workshop'));
    },
    shop: c => {
      c.append(h('p.sub', {}, 'Equipment Dasar & Menengah. Equipment Langka ke atas hanya dari kotak hadiah, Blacksmith, atau Penjual Keliling.'));
      const g = h('div.cards');
      for (const id of SHOP_STOCK.filter(id => ITEMS[id].tier === 'basic' || state.buildings.shop >= 2)) g.append(itemCard(makeItemPreview(id), h('button.gold', { onclick: () => { if (spend(ITEMS[id].price)) { state.inventory.push(makeItem(id)); toast(`${ITEMS[id].name} dibeli`, true); refresh(); } } }, `Beli · ${ITEMS[id].price}`)));
      c.append(g, upgradeRow('shop'));
    },
    blacksmith: c => {
      const lv = state.buildings.blacksmith, mp = maxPlus(lv);
      c.append(h('h4', {}, `Enchance equipment (maks +${mp})`));
      const g = h('div.cards');
      for (const { it, who } of allItems()) {
        const cost = enhanceCost(it);
        const ok = it.plus < mp;
        g.append(itemCard(it, who ? h('div.sub', {}, `Dipakai ${who.name}`) : null,
          ok ? h('button.gold', { onclick: () => {
            if (state.materials.ore < cost.ore || state.materials.crystal < cost.crystal) return toast('Bahan tidak cukup');
            if (!spend(cost.gold)) return;
            state.materials.ore -= cost.ore; state.materials.crystal -= cost.crystal; it.plus++; toast(`${ITEMS[it.id].name} +${it.plus}!`, true); refresh();
          } }, `+1 · ${cost.gold}g ⛏${cost.ore}${cost.crystal ? ' 🔷' + cost.crystal : ''}`) : h('div.sub', {}, 'Maks')));
      }
      c.append(g);
      c.append(h('h4', {}, 'Tempa senjata (butuh bahan dari kotak hadiah)'));
      if (lv < 2) c.append(h('p.sub', {}, 'Upgrade Blacksmith ke Lv 2 untuk menempa.'));
      else {
        const g2 = h('div.cards');
        for (const r of RECIPES.filter(r => ITEMS[r.item].tier === 'rare' || lv >= 3)) {
          g2.append(itemCard(makeItemPreview(r.item), h('button.gold', { onclick: () => {
            if (state.materials.ore < r.ore || state.materials.crystal < r.crystal) return toast('Bahan tidak cukup');
            if (!spend(r.gold)) return;
            state.materials.ore -= r.ore; state.materials.crystal -= r.crystal; state.inventory.push(makeItem(r.item)); toast(`${ITEMS[r.item].name} selesai ditempa!`, true); refresh();
          } }, `Tempa · ${r.gold}g ⛏${r.ore} 🔷${r.crystal}`)));
        }
        c.append(g2);
      }
      c.append(upgradeRow('blacksmith'));
    },
    church: c => {
      c.append(h('p.sub', {}, 'Hero yang terluka di ekspedisi biasanya absen 2 stage. Di sini mereka bisa langsung sembuh.'));
      const hurt = state.heroes.filter(x => x.injured);
      if (!hurt.length) c.append(h('p', {}, '🕊 Tidak ada hero yang terluka.'));
      for (const x of hurt) { const cost = healCost(state, x); c.append(h('div.row', {}, h('span', {}, `${x.name} (Lv ${x.level}) · terluka ${x.injured} stage`), h('button.gold', { onclick: () => { if (spend(cost)) { x.injured = 0; toast(`${x.name} sembuh!`, true); refresh(); } } }, `Sembuhkan · ${cost} gold`))); }
      c.append(upgradeRow('church'));
    },
    arena: c => {
      const lv = state.buildings.arena;
      c.append(h('p', {}, `Hero yang bertugas sebagai `, h('b', {}, 'Cadangan'), ` (tidak ikut tembok/ekspedisi) berlatih di sini dan mendapat `, h('b', {}, `${arenaXp(lv, state.stage)} XP`), ` setiap stage selesai.`));
      const res = party('reserve');
      c.append(h('div.sub', {}, res.length ? 'Sedang berlatih: ' + res.map(x => x.name).join(', ') : 'Belum ada hero cadangan. Atur di tab Pasukan.'));
      c.append(upgradeRow('arena'));
    },
    merchant: c => {
      c.append(h('p.sub', {}, 'Penjual misterius ini hanya mampir sebentar. Barangnya tidak dijual di tempat lain.'));
      const g = h('div.cards');
      for (const m of state.merchant.items) {
        const d = ITEMS[m.id];
        g.append(itemCard(makeItemPreview(m.id), m.sold ? h('div.sub', {}, '✔ Terjual') :
          h('button.gold', { onclick: () => { if (spend(d.price)) { m.sold = true; state.inventory.push(makeItem(m.id)); toast(`${d.name} dibeli!`, true); refresh(); } } }, `Beli · ${d.price} gold`)));
      }
      c.append(g);
    },
  };
  openPanel(T, img, panels[key]);
}
const makeItemPreview = id => ({ id, plus: 0 });
function allItems() {
  const out = state.inventory.map(it => ({ it, who: null }));
  for (const x of state.heroes) for (const it of Object.values(x.equip)) if (it) out.push({ it, who: x });
  return out;
}
function itemCard(it, ...extra) {
  const L = itemLabel(it);
  return h('div.card.item', { style: `border-color:${L.tier.color}` }, h('div', {}, h('b', { style: `color:${L.tier.color}` }, L.name)),
    h('div.sub', {}, `${L.slot} · ${L.tier.name}`), h('div.stats', {}, L.stats), ...extra);
}

// --- Army tab ---
function renderArmy(body) {
  const w = party('wall'), e = party('exp');
  const fd = state.floor <= DUNGEON_FLOORS ? floorDef(state.floor) : null;
  body.append(h('div.parties', {},
    h('div.ppanel', {}, h('h3', {}, `🛡 Tembok (${w.length}/${WALL_MAX}) · Power ${w.reduce((a, x) => a + heroPower(x), 0)}`), synList(computeSynergies(w))),
    h('div.ppanel', {}, h('h3', {}, `🗝 Ekspedisi (${e.length}/${EXP_MAX}) · Power ${expPower(e)}${fd ? ` vs ${fd.power}` : ''}`),
      h('div.sub', {}, fd ? `Malam ini: ${fd.name}${fd.boss ? ' (BOS: Duchess Selvira)' : ''}. Hero ekspedisi tidak menjaga tembok.` : 'Semua lantai sudah ditaklukkan.'), synList(computeSynergies(e))),
    h('div.ppanel', {}, h('h3', {}, `🏟 Cadangan (${party('reserve').length})`), h('div.sub', {}, state.buildings.arena ? `Berlatih di Arena: +${arenaXp(state.buildings.arena, state.stage)} XP per stage` : 'Bangun Arena Latihan agar cadangan tetap dapat XP.'))));
  const g = h('div.herogrid');
  for (const x of state.heroes) g.append(heroCard(x));
  body.append(g);
}
function synList(list) { return h('div', {}, list.length ? list.map(s => h('div.syn', {}, h('b', {}, s.name), ` — ${s.desc}`)) : h('div.sub', {}, 'Belum ada sinergi aktif')); }
function expPower(list) {
  const syn = computeSynergies(list);
  const bonus = syn.reduce((a, s) => a + (s.atk || 0) + (s.def || 0) + (s.physDef || 0) * 0.5 + (s.rate || 0), 0);
  return Math.round(list.reduce((a, x) => a + heroPower(x), 0) * (1 + bonus));
}
function avatar(x, big) {
  return x.heroId ? h('div.avatar.sprite' + (big ? '.big' : ''), { style: `--rc:${RARITY_COLOR[x.rarity]}` }, h('img', { src: `assets/heroes/${x.heroId}.png` }))
    : h('div.avatar' + (big ? '.big' : ''), { style: `background:${JOBS[x.job].color};--rc:${RARITY_COLOR[x.rarity]}` }, x.name[0]);
}
function heroCard(x) {
  const alert = needsJob(x) || canClassUp(x);
  const card = h('div.hcard', { style: `--rc:${RARITY_COLOR[x.rarity]}` },
    h('div.hhead', { onclick: () => openHero(x) },
      avatar(x),
      h('div', {}, h('div', {}, h('span.rar', { style: `background:${RARITY_COLOR[x.rarity]}` }, x.rarity), ' ', h('b', {}, x.name), alert ? h('span.dotalert', {}, '!') : null),
        h('div.sub', {}, `${jobTitle(x)} · Lv ${x.level} · Power ${heroPower(x)}`),
        h('div.xp', {}, h('div', { style: `width:${x.xp / xpToNext(x) * 100}%` })))),
    h('div.eq', {}, Object.keys(SLOTS).map(s => h('span.eqslot' + (x.equip[s] ? '.has' : ''), { title: x.equip[s] ? itemLabel(x.equip[s]).name : `${SLOTS[s]} kosong` }, { weapon: '⚔', armor: '🛡', acc: '💍' }[s]))));
  const as = h('div.assign');
  if (x.injured) as.append(h('span.injured', {}, `🤕 Terluka (${x.injured} stage)`));
  else for (const [val, label] of [['wall', '🛡 Tembok'], ['exp', '🗝 Ekspedisi'], ['reserve', '🏟 Cadangan']]) {
    as.append(h('button.tog' + (x.assign === val ? '.on' : ''), { onclick: () => {
      if (val === 'wall' && x.assign !== 'wall' && party('wall').length >= WALL_MAX) return toast(`Tembok maksimal ${WALL_MAX} hero.`);
      if (val === 'exp' && x.assign !== 'exp' && party('exp').length >= EXP_MAX) return toast(`Party ekspedisi maksimal ${EXP_MAX} hero.`);
      x.assign = val; hub();
    } }, label));
  }
  card.append(as);
  return card;
}

function openHero(x) {
  const panelRender = c => {
    const s = heroStats(x);
    c.append(h('div.hero-top', {},
      avatar(x, true),
      h('div', {}, h('h3', {}, h('span.rar', { style: `background:${RARITY_COLOR[x.rarity]}` }, x.rarity), ' ', x.name),
        h('div', {}, `${jobTitle(x)} · Lv ${x.level} (${x.xp}/${xpToNext(x)} XP)`),
        h('div.sub', {}, `ATK ${s.atk.toFixed(0)} · DEF ${s.def.toFixed(0)} · Kec ${s.rate.toFixed(2)}/dtk · Jangkauan ${s.range.toFixed(0)}${s.heal ? ` · Heal ${s.heal.toFixed(1)}/dtk` : ''}`),
        h('div.sub', {}, x.job === 'recruit' ? 'Pilih job di Lv5' : CLASS_UP_LEVELS[x.tier] ? `Naik kelas berikutnya di Lv${CLASS_UP_LEVELS[x.tier]}` : 'Kelas maksimal'))));
    const acts = h('div.row');
    if (needsJob(x)) acts.append(h('button.gold', { onclick: () => pickJob(x) }, 'Pilih Job!'));
    if (canClassUp(x)) acts.append(h('button.gold', { onclick: () => classUp(x) }, `Naik Kelas → ${JOBS[x.job].tiers[x.tier + 1]}`));
    if (acts.childNodes.length) c.append(acts);
    c.append(h('h4', {}, 'Equipment'));
    for (const slot of Object.keys(SLOTS)) {
      const cur = x.equip[slot];
      const options = state.inventory.filter(it => ITEMS[it.id].slot === slot);
      const sel = h('select', { onchange: ev => {
        const uid = ev.target.value;
        if (cur) state.inventory.push(cur);
        x.equip[slot] = null;
        if (uid) { const i = state.inventory.findIndex(it => it.uid === uid); x.equip[slot] = state.inventory.splice(i, 1)[0]; }
        refresh();
      } }, h('option', { value: '' }, cur ? '— Lepas —' : '— Kosong —'), options.map(it => h('option', { value: it.uid }, `${itemLabel(it).name} (${itemLabel(it).stats})`)));
      c.append(h('div.row.slot', {}, h('b', {}, `${SLOTS[slot]}:`), cur ? itemCard(cur) : h('span.sub', {}, 'kosong'), options.length || cur ? sel : h('span.sub', {}, '(tidak ada item di gudang)')));
    }
    c.append(h('h4', {}, 'Trait'));
    const cmd = COMMANDER_TRAITS.filter(t => x.traits.includes(t.id));
    const scrollTraits = x.traits.filter(t => TRAITS[t]);
    for (const t of cmd) c.append(h('div.syn', {}, h('b', {}, t.name), ` — ${t.desc}`));
    for (const t of scrollTraits) c.append(h('div.syn', {}, h('b', {}, TRAITS[t].name), ` — ${TRAITS[t].desc}`));
    if (!cmd.length && !scrollTraits.length) c.append(h('div.sub', {}, 'Belum punya trait.'));
    if (scrollTraits.length < MAX_SCROLL_TRAITS && state.scrolls.length) {
      c.append(h('div.row', {}, h('img.icon', { src: 'assets/art/icon_scroll.png' }), 'Pakai Kitab Trait: ',
        [...new Set(state.scrolls)].filter(t => !x.traits.includes(t)).map(t => h('button', { onclick: () => {
          state.scrolls.splice(state.scrolls.indexOf(t), 1); x.traits.push(t); toast(`${x.name} mempelajari ${TRAITS[t].name}!`, true); refresh();
        } }, TRAITS[t].name))));
    }
  };
  openPanel(() => `${x.name}`, 'tavern', panelRender);
}

async function pickJob(x) {
  const job = await modal(`<h3>${esc(x.name)} mencapai Lv5 — pilih job awal</h3>` +
    PICKABLE_JOBS.map(j => `<p><span class="dot" style="background:${JOBS[j].color}"></span><b>${JOBS[j].name}</b>: ${jobDesc(j)}</p>`).join(''),
    [...PICKABLE_JOBS.map(j => [JOBS[j].name, j]), ['Nanti', null]]);
  if (job) { x.job = job; x.tier = 0; } refresh();
}
function jobDesc(j) {
  return { knight: 'Garis depan, pertahanan tinggi, pukulan jarak dekat (tidak bisa memukul musuh terbang).',
    archer: 'Serangan fisik jarak jauh dan cepat.', mage: 'Sihir api/petir dengan ledakan area. Tembus Zirah Hampa & Hantu Kabut.',
    healer: 'Memulihkan HP tembok terus-menerus.' }[j];
}
async function classUp(x) {
  const next = JOBS[x.job].tiers[x.tier + 1];
  if (await modal(`<p>Naikkan kelas <b>${esc(x.name)}</b>: ${jobTitle(x)} → <b>${next}</b>?<br>Semua stat naik besar.</p>`, [['Batal', false], ['Naik Kelas', true, 'gold']])) x.tier++;
  refresh();
}

// --- Storage tab ---
function renderStorage(body) {
  const boxes = h('div.ppanel', {}, h('h3', {}, '📦 Kotak Hadiah'), h('p.sub', {}, 'Isi: Batu Sihir, bahan tempa, equipment unik, Kitab Trait, Golem Penjaga, dan Menara Mini. Hero hanya bisa direkrut di Tavern.'));
  const bx = h('div.boxes');
  for (const r of ['N', 'R', 'SR', 'SSR']) {
    bx.append(h('div.box', {},
      h('div.boxicon', { style: `border-color:${RARITY_COLOR[r]}` }, '📦', h('span', {}, r)), h('div', {}, `x${state.boxes[r]}`),
      h('button', { disabled: !state.boxes[r], onclick: async () => { const msg = openBox(state, r); await modal(`<h3>Kotak ${r}</h3><p>${esc(msg)}</p>`, [['OK']]); refresh(); } }, 'Buka'),
      MERGE_RULES[r] ? h('button', { disabled: state.boxes[r] < MERGE_RULES[r].need, onclick: () => { mergeBoxes(state, r); refresh(); } }, `Gabung ${MERGE_RULES[r].need}→1 ${MERGE_RULES[r].to}`) : null));
  }
  boxes.append(bx);
  const gadgets = h('div.ppanel', {}, h('h3', {}, '🗼 Alat Tempur'),
    h('div.row', {}, h('img.icon', { src: 'assets/art/tower_archer.png' }), `${GADGETS.archerTower.name}: ${state.towers.filter(t => t === 'archerTower').length}`),
    h('div.row', {}, h('img.icon', { src: 'assets/art/tower_mage.png' }), `${GADGETS.mageTower.name}: ${state.towers.filter(t => t === 'mageTower').length}`),
    h('div.row', {}, h('img.icon', { src: 'assets/art/golem.png' }), `${GADGETS.golem.name}: ${state.golems} (sekali pakai)`),
    h('div.row', {}, h('img.icon', { src: 'assets/art/icon_scroll.png' }), `Kitab Trait: ${state.scrolls.length ? state.scrolls.map(t => TRAITS[t].name).join(', ') : '-'}`),
    h('p.sub', {}, 'Menara & golem dipasang di Fase Persiapan sebelum gelombang. Kitab Trait dipakai dari halaman hero.'));
  const items = h('div.ppanel', {}, h('h3', {}, `🎒 Equipment di gudang (${state.inventory.length})`));
  const g = h('div.cards'); for (const it of state.inventory) g.append(itemCard(it)); items.append(g);
  body.append(h('div.storage', {}, boxes, gadgets, items));
}

// ---------- Stage flow ----------
async function prepareStage() {
  if (!party('wall').length) return toast('Tempatkan minimal 1 hero di tembok! (tab Pasukan)');
  const sd = stageDef(state.stage);
  let event = null, blessing = null;
  if (state.stage >= 2 && Math.random() < 0.6) {
    event = DARK_EVENTS[Math.floor(Math.random() * DARK_EVENTS.length)];
    const id = await modal(`<h3>⚠ Dark Event: ${event.name}</h3><p>${event.desc}</p><p>Dewi Solenne menawarkan satu berkah:</p>` +
      BLESSINGS.map(b => `<p><b>${b.name}</b>: ${b.desc}</p>`).join(''), BLESSINGS.map(b => [b.name, b.id]));
    blessing = BLESSINGS.find(b => b.id === id);
  }
  await modal(`<h3>${sd.name}</h3><p>${sd.intro}</p>${state.wallDamage > 0.01 ? `<p class="warn">Tembok masih rusak: mulai dengan HP ${Math.round((1 - state.wallDamage) * 100)}%.</p>` : ''}`, [['Bertempur!', true, 'gold']]);
  battle(sd, event, blessing);
}

function startTutorial() {
  const sd = stageDef(0);
  state.heroes.forEach(x => x.assign = 'wall');
  modal(`<h3>${sd.name}</h3><p>${sd.intro}</p><p class="sub">Tombol di bawah medan adalah skill: Jebakan Lubang memperlambat musuh darat, Meriam memberi ledakan area, Perintah Agung mempercepat serangan.</p>`, [['Bertempur!', true, 'gold']])
    .then(() => battle(sd, null, null));
}

function battle(sd, event, blessing) {
  show('battle');
  const wall = party('wall').slice(0, WALL_MAX);
  $('#b-title').textContent = sd.name;
  $('#b-mods').textContent = [event && `⚠ ${event.name}`, blessing && `✦ ${blessing.name}`].filter(Boolean).join('  ·  ');
  const r = runBattle({ canvas: $('#field'), ui: $('#battle'), stage: sd, heroes: wall, event, blessing, fort: state.fort,
    gadgets: sd.tutorial ? null : { towers: state.towers, golems: state.golems }, wallStartFrac: sd.tutorial ? 1 : 1 - state.wallDamage,
    onEnd: res => afterBattle(sd, wall, res) });
  $('#b-syn').innerHTML = r.synergies.map(s => `<span class="chip">${s.name}</span>`).join('') + `<span class="chip">Reduksi dmg tembok ${(r.defRed * 100).toFixed(0)}%</span>`;
}

async function afterBattle(sd, wall, res) {
  const lines = [];
  const xpEach = Math.round(res.xpPool / Math.max(1, wall.length)) + (res.win ? 10 + sd.n * 3 : 5);
  wall.forEach(x => addXp(x, xpEach));
  state.stones.small += res.stones.small; state.stones.large += res.stones.large;
  const stoneTxt = `💎 Batu Sihir: +${res.stones.small} kecil${res.stones.large ? `, +${res.stones.large} besar` : ''} (jual di Balai Dagang).`;
  if (sd.tutorial) {
    state.boxes.N += 3; state.gold += 200;
    await modal(`<h3>Mundur berhasil</h3><p>Kalian berhasil mundur dari pos depan!</p><p>Hero di tembok +${xpEach} XP.</p><p>${stoneTxt}</p><p>Hadiah: 3 kotak N, 200 gold.</p>`, [['Lanjut']]);
    await story(STORY.afterTutorial, 'Thornegate');
    state.stage = 1; rollTavern(state);
    state.heroes.forEach((x, i) => x.assign = i < WALL_MAX ? 'wall' : 'reserve');
    tab = 'town'; hub();
    await modal(`<h3>Markas Thornegate</h3>
      <p><b>Kota</b>: bangun & upgrade gedung. Tavern adalah satu-satunya tempat merekrut hero. Jual Batu Sihir di Balai Dagang untuk mendapat gold.</p>
      <p><b>Pasukan</b>: bagi hero ke Tembok (bertahan), Ekspedisi (dungeon di malam hari), atau Cadangan (latihan di Arena).</p>
      <p><b>Gudang</b>: buka & gabungkan kotak hadiah.</p>
      <p>Sebelum gelombang datang ada <b>Fase Persiapan</b>: pasang barikade kayu untuk menggiring monster ke killzone!</p>`, [['Mengerti']]);
    return;
  }
  state.golems -= res.golemsUsed || 0;
  const hpFrac = res.wallHp / res.wallMax;
  if (res.win) {
    const nBox = 3 + Math.floor(sd.n / 2), rBox = sd.boss ? 2 : 0, srBox = sd.boss && sd.n % 10 === 0 ? 1 : 0;
    state.boxes.N += nBox; state.boxes.R += rBox; state.boxes.SR += srBox;
    if (sd.boss) state.stones.large += 2;
    lines.push(`<b>Menang!</b> ${res.kills} monster dikalahkan. Tembok tersisa ${Math.round(res.wallHp)}/${Math.round(res.wallMax)}.`,
      `Hero di tembok +${xpEach} XP.`, stoneTxt, `Hadiah: ${nBox} kotak N${rBox ? `, ${rBox} kotak R` : ''}${srBox ? `, ${srBox} kotak SR` : ''}${sd.boss ? ', 2 Batu Sihir Besar' : ''}.`);
    state.stage = Math.min(MAX_STAGE + 1, state.stage + 1);
    state.wallDamage = Math.round(Math.max(0, 1 - hpFrac) * 0.5 * 100) / 100;
  } else {
    lines.push(`<b>Tembok jebol!</b> Pasukan mundur ke dalam kota. Stage harus diulang.`, `Hero di tembok +${xpEach} XP.`, stoneTxt);
    state.wallDamage = 0.6;
  }
  if (state.wallDamage > 0.01) lines.push(`🧱 Tembok rusak ${Math.round(state.wallDamage * 100)}% — bangun ulang di Bengkel Benteng.`);
  state.heroes.forEach(x => { if (x.injured) x.injured--; });
  // Training arena: reserve heroes gain XP
  const trainees = party('reserve');
  if (state.buildings.arena && trainees.length) { const xp = arenaXp(state.buildings.arena, sd.n); trainees.forEach(x => addXp(x, xp)); lines.push(`🏟 ${trainees.length} hero berlatih di Arena: +${xp} XP.`); }
  lines.push('<hr>', ...expedition());
  rollTavern(state); rollMerchant(state);
  if (state.merchant) lines.push('<hr>🛒 <b>Penjual Keliling</b> datang ke kota membawa equipment eksklusif!');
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
    const xp = 30 + fd.f * 15; e.forEach(x => addXp(x, xp));
    const small = 15 + fd.f * 8, large = 1 + Math.floor(fd.f / 2);
    state.stones.small += small; state.stones.large += large;
    state.boxes.R += 1; if (fd.f % 3 === 0) state.boxes.SR += 1;
    out.push(`Lantai ditembus! Party +${xp} XP, 💎 ${small} Batu Sihir Kecil + ${large} Besar, 1 kotak R${fd.f % 3 === 0 ? ' + 1 kotak SR' : ''}.`);
    if (fd.boss) out.push('<b>Duchess Selvira dikalahkan!</b>');
  } else {
    const small = 5 + fd.f * 2; state.stones.small += small;
    e.forEach(x => { x.injured = 2; addXp(x, 10); });
    out.push(`Ekspedisi gagal. Party mundur membawa ${small} Batu Sihir Kecil, tapi terluka: absen 2 stage (bisa disembuhkan di Gereja).`);
  }
  return out;
}

preloadArt();
title();
