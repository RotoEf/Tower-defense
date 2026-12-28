import { JOBS, PICKABLE_JOBS, RARITY_COLOR, COMMANDER_TRAITS, computeSynergies, stageDef, floorDef, DUNGEON_FLOORS, familyOf, FAMILIES, TOWN_FLOOR, TOWN_NAME,
         DARK_EVENTS, BLESSINGS, STORY, MAX_STAGE, CLASS_UP_LEVELS, MISSION_GOLD } from './data.js';
import { newGame, save, load, clearSave, heroStats, heroPower, jobTitle, addXp, xpToNext, needsJob, canClassUp,
         mergeBoxes, openBox, MERGE_RULES, makeHero } from './state.js';
import { ITEMS, SLOTS, SHOP_STOCK, RECIPES, makeItem, itemLabel, enhanceCost, maxPlus, STONES, stonePrice, GADGETS, TRAITS,
         MAX_SCROLL_TRAITS, BUILDINGS, arenaXp, SPELLS, SPELL_LIST, academySlots, spellCostText, tavernPrice, TAVERN_REFRESH, rollTavern, healCost, rollMerchant, FORT, repairCost } from './economy.js';
import { runBattle, preloadArt, artMode } from './battle.js';
import { runDungeon } from './dungeon.js';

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
  if (state.gold < gold) { toast(`Not enough gold (need ${gold})`); return false; }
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
    if (saved && !(await modal('<p>Starting a new game will erase your saved progress. Continue?</p>', [['Cancel', false], ['New game', true, 'danger']]))) return;
    clearSave(); state = newGame();
    await story(STORY.intro, 'Prologue');
    startTutorial();
  };
  $('#btn-continue').onclick = () => { state = saved; hub(); };
  const art = $('#btn-art'), lbl = () => { art.textContent = `Art style: ${artMode() === '2d' ? '2.5D sprites' : '3D models'}`; };
  lbl(); art.onclick = () => { localStorage.setItem('pte-art', artMode() === '2d' ? '3d' : '2d'); lbl(); };
}

// ---------- Hub (Thornegate HQ) ----------
const party = a => state.heroes.filter(h => h.assign === a && !h.injured);

function hub() {
  show('hub');
  save(state);
  const r = $('#res');
  r.innerHTML = '';
  r.append(
    h('span.res', { title: 'Gold' }, '💰 ', h('b', {}, state.gold)),
    h('span.res', { title: 'Small / Large Magic Stones' }, h('img', { src: 'assets/art/icon_stone.png' }), h('b', {}, `${state.stones.small}`), ' / ', h('b', {}, `${state.stones.large}`)),
    h('span.res', { title: 'Iron Ore' }, '⛏ ', h('b', {}, state.materials.ore)),
    h('span.res', { title: 'Rune Crystal' }, '🔷 ', h('b', {}, state.materials.crystal)),
  );
  $('#hub-stage').textContent = state.stage === 0 ? 'Stage 0' : `Stage ${Math.min(state.stage, MAX_STAGE)} / ${MAX_STAGE}`;
  $('#hub-floor').textContent = state.floor > DUNGEON_FLOORS ? 'Dungeon conquered!' : floorDef(state.floor).name;
  document.querySelectorAll('#tabs button').forEach(b => { b.classList.toggle('on', b.dataset.tab === tab); b.onclick = () => { tab = b.dataset.tab; hub(); }; });
  const body = $('#hub-body'); body.innerHTML = '';
  if (tab === 'town') renderTown(body);
  if (tab === 'army') renderArmy(body);
  if (tab === 'storage') renderStorage(body);
  const sd = stageDef(state.stage);
  $('#btn-fight').innerHTML = `⚔ Start ${sd.name.split(' — ')[0]}${sd.boss ? ' <span class="boss">BOSS</span>' : ''}<small>${esc(sd.name.split(' — ')[1] || '')}</small>`;
  $('#btn-fight').onclick = prepareStage;
  $('#btn-menu').onclick = () => { save(state); title(); };
  const alerts = state.heroes.filter(h => needsJob(h) || canClassUp(h)).length;
  $('#tab-army-badge').textContent = alerts || ''; $('#tab-army-badge').style.display = alerts ? '' : 'none';
  if (currentPanel) currentPanel.render();
}

// --- Town tab ---
function renderTown(body) {
  const order = ['tavern', 'market', 'workshop', 'shop', 'blacksmith', 'church', 'arena', 'academy'];
  const wrap = h('div.town', {},
    h('div.town-banner', {}, h('div', {}, h('h2', {}, 'Fortress City of Thornegate'), h('p', {}, 'The northern front line of the Aurelion Empire. Build the city, recruit heroes and strengthen the wall before the next wave.'))));
  if (state.wallDamage > 0.01) wrap.append(h('div.alert', { onclick: () => openBuilding('workshop') }, `🧱 Wall damaged ${Math.round(state.wallDamage * 100)}%! The next battle starts with ${Math.round((1 - state.wallDamage) * 100)}% wall HP. Repair it at the Fort Workshop.`));
  if (state.spells.length) wrap.append(h('div.alert.magic', { onclick: () => openBuilding('academy') }, `🔮 Ready for the next battle: ${state.spells.map(id => SPELLS[id].icon + ' ' + SPELLS[id].name).join(', ')}`));
  const grid = h('div.bgrid');
  if (state.merchant) grid.append(buildingCard('merchant', { name: 'Traveling Merchant', img: 'merchant' }, 1, true));
  for (const k of order) grid.append(buildingCard(k, BUILDINGS[k], state.buildings[k]));
  wrap.append(grid);
  body.append(wrap);
}
function buildingCard(key, b, lvl, special) {
  const built = lvl > 0;
  const card = h('div.bcard' + (built ? '' : '.unbuilt') + (special ? '.special' : ''), { onclick: () => built ? openBuilding(key) : buildBuilding(key) },
    h('img', { src: `assets/art/${b.img}.jpg` }),
    h('div.bname', {}, b.name, built && !special ? h('span.lv', {}, `Lv ${lvl}`) : null),
    special ? h('div.bdesc', {}, 'Here today only! Exclusive equipment.') :
      built ? h('div.bdesc', {}, b.desc(lvl)) : h('div.bdesc', {}, h('button.gold', {}, `🔨 Build · ${b.cost(0)} gold`)));
  return card;
}
function buildBuilding(key) {
  const b = BUILDINGS[key];
  if (!spend(b.cost(0))) return;
  state.buildings[key] = 1; toast(`${b.name} has been built!`, true); hub();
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
  if (l >= b.max) return h('div.uprow', {}, `${b.name} is already at max level.`);
  return h('div.uprow', {}, h('span', {}, `Lv ${l + 1}: ${b.desc(l + 1)}`),
    h('button.gold', { onclick: () => { if (spend(b.cost(l))) { state.buildings[key]++; if (key === 'tavern') rollTavern(state); toast(`${b.name} upgraded to Lv ${l + 1}!`, true); refresh(); } } }, `⬆ Upgrade · ${b.cost(l)} gold`));
}

function openBuilding(key) {
  const B = BUILDINGS[key];
  const T = () => key === 'merchant' ? 'Traveling Merchant' : `${B.name} · Lv ${state.buildings[key]}`;
  const img = key === 'merchant' ? 'merchant' : B.img;
  const panels = {
    tavern: c => {
      c.append(h('p.sub', {}, 'The only place to recruit heroes. Candidates change every stage.'));
      const g = h('div.cards');
      for (const cand of state.tavern) {
        const price = tavernPrice(state, cand.rarity);
        g.append(h('div.card', { style: `border-color:${RARITY_COLOR[cand.rarity]}` },
          h('div', {}, h('span.rar', { style: `background:${RARITY_COLOR[cand.rarity]}` }, cand.rarity), ' ', h('b', {}, cand.name)),
          cand.heroId ? h('img.portrait', { src: `assets/heroes/${cand.heroId}.png` }) : null,
          h('div.sub', {}, `${JOBS[cand.job].name} · Lv ${cand.level}`), cand.title ? h('div.sub', {}, cand.title) : null,
          cand.sold ? h('div.sub', {}, '✔ Joined') :
            h('button.gold', { onclick: () => { if (spend(price)) { cand.sold = true; const nh = makeHero(cand); nh.assign = 'reserve'; state.heroes.push(nh); toast(`${cand.name} joined!`, true); refresh(); } } }, `Recruit · ${price} gold`)));
      }
      c.append(g, h('button', { onclick: () => { if (spend(TAVERN_REFRESH)) { rollTavern(state); refresh(); } } }, `🔄 New candidates · ${TAVERN_REFRESH} gold`), upgradeRow('tavern'));
    },
    market: c => {
      c.append(h('p.sub', {}, 'Defeated monsters drop Magic Stones. Sell them here for gold.'));
      for (const k of ['small', 'large']) {
        const n = state.stones[k], p = stonePrice(state, k);
        c.append(h('div.row', {}, h('img.icon', { src: 'assets/art/icon_stone.png', style: k === 'large' ? 'width:40px' : '' }),
          h('span', {}, `${STONES[k].name}: `, h('b', {}, n), ` · ${p} gold each`),
          h('button', { disabled: n < 10, onclick: () => { state.stones[k] -= 10; state.gold += 10 * p; refresh(); } }, 'Sell 10'),
          h('button.gold', { disabled: !n, onclick: () => { state.gold += n * p; state.stones[k] = 0; toast(`+${n * p} gold`, true); refresh(); } }, `Sell all (+${n * p})`)));
      }
      c.append(upgradeRow('market'));
    },
    workshop: c => {
      const cap = state.buildings.workshop * 2;
      if (state.wallDamage > 0.01) {
        const cost = repairCost(state);
        c.append(h('div.alert', {}, `🧱 Wall damaged ${Math.round(state.wallDamage * 100)}%. `,
          h('button.gold', { onclick: () => { if (spend(cost)) { state.wallDamage = 0; toast('Wall rebuilt!', true); refresh(); } } }, `Rebuild · ${cost} gold`)));
      } else c.append(h('p.sub', {}, '🧱 The wall is fully intact.'));
      for (const [k, f] of Object.entries(FORT)) {
        const l = state.fort[k], max = Math.min(f.max, cap);
        c.append(h('div.row.fort', {},
          h('div', {}, h('b', {}, `${f.name} Lv ${l}`), h('div.sub', {}, f.desc(l)), l < f.max ? h('div.sub.next', {}, `→ Lv ${l + 1}: ${f.desc(l + 1)}`) : null),
          l >= f.max ? h('span.sub', {}, 'Max') : l >= max ? h('span.sub', {}, `Upgrade the Workshop to Lv ${Math.ceil((l + 1) / 2)}`) :
            h('button.gold', { onclick: () => { if (spend(f.cost(l))) { state.fort[k]++; refresh(); } } }, `⬆ ${f.cost(l)} gold`)));
      }
      c.append(upgradeRow('workshop'));
    },
    shop: c => {
      c.append(h('p.sub', {}, 'Basic & Medium equipment. Rare and better equipment only comes from reward boxes, the Blacksmith, or the Traveling Merchant.'));
      const g = h('div.cards');
      for (const id of SHOP_STOCK.filter(id => ITEMS[id].tier === 'basic' || state.buildings.shop >= 2)) g.append(itemCard(makeItemPreview(id), h('button.gold', { onclick: () => { if (spend(ITEMS[id].price)) { state.inventory.push(makeItem(id)); toast(`Bought ${ITEMS[id].name}`, true); refresh(); } } }, `Buy · ${ITEMS[id].price}`)));
      c.append(g, upgradeRow('shop'));
    },
    blacksmith: c => {
      const lv = state.buildings.blacksmith, mp = maxPlus(lv);
      c.append(h('h4', {}, `Enhance equipment (max +${mp})`));
      const g = h('div.cards');
      for (const { it, who } of allItems()) {
        const cost = enhanceCost(it);
        const ok = it.plus < mp;
        g.append(itemCard(it, who ? h('div.sub', {}, `Worn by ${who.name}`) : null,
          ok ? h('button.gold', { onclick: () => {
            if (state.materials.ore < cost.ore || state.materials.crystal < cost.crystal) return toast('Not enough materials');
            if (!spend(cost.gold)) return;
            state.materials.ore -= cost.ore; state.materials.crystal -= cost.crystal; it.plus++; toast(`${ITEMS[it.id].name} +${it.plus}!`, true); refresh();
          } }, `+1 · ${cost.gold}g ⛏${cost.ore}${cost.crystal ? ' 🔷' + cost.crystal : ''}`) : h('div.sub', {}, 'Max')));
      }
      c.append(g);
      c.append(h('h4', {}, 'Forge weapons (needs materials from reward boxes)'));
      if (lv < 2) c.append(h('p.sub', {}, 'Upgrade the Blacksmith to Lv 2 to forge.'));
      else {
        const g2 = h('div.cards');
        for (const r of RECIPES.filter(r => ITEMS[r.item].tier === 'rare' || lv >= 3)) {
          g2.append(itemCard(makeItemPreview(r.item), h('button.gold', { onclick: () => {
            if (state.materials.ore < r.ore || state.materials.crystal < r.crystal) return toast('Not enough materials');
            if (!spend(r.gold)) return;
            state.materials.ore -= r.ore; state.materials.crystal -= r.crystal; state.inventory.push(makeItem(r.item)); toast(`${ITEMS[r.item].name} forged!`, true); refresh();
          } }, `Forge · ${r.gold}g ⛏${r.ore} 🔷${r.crystal}`)));
        }
        c.append(g2);
      }
      c.append(upgradeRow('blacksmith'));
    },
    church: c => {
      c.append(h('p.sub', {}, 'Heroes injured on expeditions usually sit out 2 stages. Here they can heal right away.'));
      const hurt = state.heroes.filter(x => x.injured);
      if (!hurt.length) c.append(h('p', {}, '🕊 No injured heroes.'));
      for (const x of hurt) { const cost = healCost(state, x); c.append(h('div.row', {}, h('span', {}, `${x.name} (Lv ${x.level}) · injured ${x.injured} stage(s)`), h('button.gold', { onclick: () => { if (spend(cost)) { x.injured = 0; toast(`${x.name} healed!`, true); refresh(); } } }, `Heal · ${cost} gold`))); }
      c.append(upgradeRow('church'));
    },
    arena: c => {
      const lv = state.buildings.arena;
      c.append(h('p', {}, `Heroes assigned as `, h('b', {}, 'Reserve'), ` (not on the wall or expedition) train here and gain `, h('b', {}, `${arenaXp(lv, state.stage)} XP`), ` after every stage.`));
      const res = party('reserve');
      c.append(h('div.sub', {}, res.length ? 'Training now: ' + res.map(x => x.name).join(', ') : 'No reserve heroes yet. Assign them in the Army tab.'));
      c.append(upgradeRow('arena'));
    },
    academy: c => {
      const lv = state.buildings.academy, slots = academySlots(lv), q = state.spells;
      c.append(h('p.sub', {}, 'The mages of Thornegate weave support spells over the wall. Pay with Magic Stones; prepared spells last for the next battle only (not the tutorial).'));
      c.append(h('div.row', {}, h('b', {}, `Prepared ${q.length}/${slots}`), h('span.sub', {}, `You have ${state.stones.small} small / ${state.stones.large} large stones`)));
      const has = cst => (state.stones.small >= (cst.small || 0)) && (state.stones.large >= (cst.large || 0));
      const pay = (cst, k) => { state.stones.small += k * (cst.small || 0); state.stones.large += k * (cst.large || 0); };
      const g = h('div.cards.spells');
      for (const sp of SPELL_LIST) {
        const on = q.includes(sp.id), locked = sp.lv > lv;
        g.append(h('div.card.spell' + (on ? '.on' : '') + (locked ? '.locked' : ''), { style: `--sc:${sp.color}` },
          h('div.spell-ic', {}, sp.icon), h('b', {}, sp.name), h('div.sub', {}, sp.desc),
          locked ? h('div.sub', {}, `🔒 Academy Lv ${sp.lv}`) :
            on ? h('button', { onclick: () => { state.spells = q.filter(x => x !== sp.id); pay(sp.cost, 1); refresh(); } }, `✖ Cancel (refund)`) :
              h('button.gold', { disabled: q.length >= slots || !has(sp.cost), onclick: () => { pay(sp.cost, -1); state.spells.push(sp.id); toast(`${sp.name} prepared!`, true); refresh(); } }, `Prepare · ${spellCostText(sp.cost)}`)));
      }
      c.append(g, upgradeRow('academy'));
    },
    merchant: c => {
      c.append(h('p.sub', {}, 'This mysterious merchant only stops by briefly. These goods are sold nowhere else.'));
      const g = h('div.cards');
      for (const m of state.merchant.items) {
        const d = ITEMS[m.id];
        g.append(itemCard(makeItemPreview(m.id), m.sold ? h('div.sub', {}, '✔ Sold') :
          h('button.gold', { onclick: () => { if (spend(d.price)) { m.sold = true; state.inventory.push(makeItem(m.id)); toast(`Bought ${d.name}!`, true); refresh(); } } }, `Buy · ${d.price} gold`)));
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
    h('div.ppanel', {}, h('h3', {}, `🛡 Wall (${w.length}/${WALL_MAX}) · Power ${w.reduce((a, x) => a + heroPower(x), 0)}`), synList(computeSynergies(w))),
    h('div.ppanel', {}, h('h3', {}, `🗝 Expedition (${e.length}/${EXP_MAX}) · Power ${expPower(e)}${fd ? ` vs ${fd.power}` : ''}`),
      h('div.sub', {}, fd ? `Tonight: ${fd.name}${fd.boss ? ' (BOSS: Duchess Selvira)' : ''}. Expedition heroes do not guard the wall.` : 'All floors conquered.'), synList(computeSynergies(e))),
    h('div.ppanel', {}, h('h3', {}, `🏟 Reserve (${party('reserve').length})`), h('div.sub', {}, state.buildings.arena ? `Training at the Arena: +${arenaXp(state.buildings.arena, state.stage)} XP per stage` : 'Build the Training Arena so reserves still gain XP.'))));
  const g = h('div.herogrid');
  for (const x of state.heroes) g.append(heroCard(x));
  body.append(g);
}
function synList(list) { return h('div', {}, list.length ? list.map(s => h('div.syn', {}, h('b', {}, s.name), ` — ${s.desc}`)) : h('div.sub', {}, 'No active synergies yet')); }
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
    h('div.eq', {}, Object.keys(SLOTS).map(s => h('span.eqslot' + (x.equip[s] ? '.has' : ''), { title: x.equip[s] ? itemLabel(x.equip[s]).name : `${SLOTS[s]} empty` }, { weapon: '⚔', armor: '🛡', acc: '💍' }[s]))));
  const as = h('div.assign');
  if (x.injured) as.append(h('span.injured', {}, `🤕 Injured (${x.injured} stage(s))`));
  else for (const [val, label] of [['wall', '🛡 Wall'], ['exp', '🗝 Expedition'], ['reserve', '🏟 Reserve']]) {
    as.append(h('button.tog' + (x.assign === val ? '.on' : ''), { onclick: () => {
      if (val === 'wall' && x.assign !== 'wall' && party('wall').length >= WALL_MAX) return toast(`The wall holds at most ${WALL_MAX} heroes.`);
      if (val === 'exp' && x.assign !== 'exp' && party('exp').length >= EXP_MAX) return toast(`The expedition party holds at most ${EXP_MAX} heroes.`);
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
        h('div.sub', {}, `ATK ${s.atk.toFixed(0)} · DEF ${s.def.toFixed(0)} · SPD ${s.rate.toFixed(2)}/s · Range ${s.range.toFixed(0)}${s.heal ? ` · Heal ${s.heal.toFixed(1)}/dtk` : ''}`),
        h('div.sub', {}, x.job === 'recruit' ? 'Choose a job at Lv5' : CLASS_UP_LEVELS[x.tier] ? `Next class-up at Lv${CLASS_UP_LEVELS[x.tier]}` : 'Max class'))));
    const acts = h('div.row');
    if (needsJob(x)) acts.append(h('button.gold', { onclick: () => pickJob(x) }, 'Choose a Job!'));
    if (canClassUp(x)) acts.append(h('button.gold', { onclick: () => classUp(x) }, `Class Up → ${JOBS[x.job].tiers[x.tier + 1]}`));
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
      } }, h('option', { value: '' }, cur ? '— Unequip —' : '— Empty —'), options.map(it => h('option', { value: it.uid }, `${itemLabel(it).name} (${itemLabel(it).stats})`)));
      c.append(h('div.row.slot', {}, h('b', {}, `${SLOTS[slot]}:`), cur ? itemCard(cur) : h('span.sub', {}, 'empty'), options.length || cur ? sel : h('span.sub', {}, '(no items in storage)')));
    }
    c.append(h('h4', {}, 'Trait'));
    const cmd = COMMANDER_TRAITS.filter(t => x.traits.includes(t.id));
    const scrollTraits = x.traits.filter(t => TRAITS[t]);
    for (const t of cmd) c.append(h('div.syn', {}, h('b', {}, t.name), ` — ${t.desc}`));
    for (const t of scrollTraits) c.append(h('div.syn', {}, h('b', {}, TRAITS[t].name), ` — ${TRAITS[t].desc}`));
    if (!cmd.length && !scrollTraits.length) c.append(h('div.sub', {}, 'No traits yet.'));
    if (scrollTraits.length < MAX_SCROLL_TRAITS && state.scrolls.length) {
      c.append(h('div.row', {}, h('img.icon', { src: 'assets/art/icon_scroll.png' }), 'Use Trait Scroll: ',
        [...new Set(state.scrolls)].filter(t => !x.traits.includes(t)).map(t => h('button', { onclick: () => {
          state.scrolls.splice(state.scrolls.indexOf(t), 1); x.traits.push(t); toast(`${x.name} learned ${TRAITS[t].name}!`, true); refresh();
        } }, TRAITS[t].name))));
    }
  };
  openPanel(() => `${x.name}`, 'tavern', panelRender);
}

async function pickJob(x) {
  const job = await modal(`<h3>${esc(x.name)} reached Lv5 — choose a starting job</h3>` +
    PICKABLE_JOBS.map(j => `<p><span class="dot" style="background:${JOBS[j].color}"></span><b>${JOBS[j].name}</b>: ${jobDesc(j)}</p>`).join(''),
    [...PICKABLE_JOBS.map(j => [JOBS[j].name, j]), ['Later', null]]);
  if (job) { x.job = job; x.tier = 0; } refresh();
}
function jobDesc(j) {
  return { knight: 'Front line, high defense, close-range hits (cannot hit flying enemies).',
    archer: 'Fast long-range physical attacks.', mage: 'Fire/lightning magic with area blasts. Pierces Hollow Mail & Mist Wraiths.',
    healer: 'Restores wall HP continuously.' }[j];
}
async function classUp(x) {
  const next = JOBS[x.job].tiers[x.tier + 1];
  if (await modal(`<p>Class up <b>${esc(x.name)}</b>: ${jobTitle(x)} → <b>${next}</b>?<br>All stats rise sharply.</p>`, [['Cancel', false], ['Class Up', true, 'gold']])) x.tier++;
  refresh();
}

// --- Storage tab ---
function renderStorage(body) {
  const boxes = h('div.ppanel', {}, h('h3', {}, '📦 Reward Boxes'), h('p.sub', {}, 'Contents: Magic Stones, forging materials, unique equipment, Trait Scrolls, Guardian Golems and Mini Towers. Heroes can only be recruited at the Tavern.'));
  const bx = h('div.boxes');
  for (const r of ['N', 'R', 'SR', 'SSR']) {
    bx.append(h('div.box', {},
      h('div.boxicon', { style: `border-color:${RARITY_COLOR[r]}` }, '📦', h('span', {}, r)), h('div', {}, `x${state.boxes[r]}`),
      h('button', { disabled: !state.boxes[r], onclick: async () => { const msg = openBox(state, r); await modal(`<h3>${r} Box</h3><p>${esc(msg)}</p>`, [['OK']]); refresh(); } }, 'Open'),
      MERGE_RULES[r] ? h('button', { disabled: state.boxes[r] < MERGE_RULES[r].need, onclick: () => { mergeBoxes(state, r); refresh(); } }, `Merge ${MERGE_RULES[r].need}→1 ${MERGE_RULES[r].to}`) : null));
  }
  boxes.append(bx);
  const gadgets = h('div.ppanel', {}, h('h3', {}, '🗼 Battle Gadgets'),
    h('div.row', {}, h('img.icon', { src: 'assets/art/tower_archer.png' }), `${GADGETS.archerTower.name}: ${state.towers.filter(t => t === 'archerTower').length}`),
    h('div.row', {}, h('img.icon', { src: 'assets/art/tower_mage.png' }), `${GADGETS.mageTower.name}: ${state.towers.filter(t => t === 'mageTower').length}`),
    h('div.row', {}, h('img.icon', { src: 'assets/art/golem.png' }), `${GADGETS.golem.name}: ${state.golems} (single use)`),
    h('div.row', {}, h('img.icon', { src: 'assets/art/icon_scroll.png' }), `Trait Scrolls: ${state.scrolls.length ? state.scrolls.map(t => TRAITS[t].name).join(', ') : '-'}`),
    h('p.sub', {}, 'Towers & golems are placed in the Prep Phase before a wave. Trait Scrolls are used from the hero page.'));
  const items = h('div.ppanel', {}, h('h3', {}, `🎒 Equipment in storage (${state.inventory.length})`));
  const g = h('div.cards'); for (const it of state.inventory) g.append(itemCard(it)); items.append(g);
  body.append(h('div.storage', {}, boxes, gadgets, items));
}

// ---------- Stage flow ----------
async function prepareStage() {
  if (!party('wall').length) return toast('Put at least 1 hero on the wall! (Army tab)');
  const sd = stageDef(state.stage);
  let event = null, blessing = null;
  if (state.stage >= 2 && Math.random() < 0.6) {
    event = DARK_EVENTS[Math.floor(Math.random() * DARK_EVENTS.length)];
    const id = await modal(`<h3>⚠ Dark Event: ${event.name}</h3><p>${event.desc}</p><p>The goddess Solenne offers one blessing:</p>` +
      BLESSINGS.map(b => `<p><b>${b.name}</b>: ${b.desc}</p>`).join(''), BLESSINGS.map(b => [b.name, b.id]));
    blessing = BLESSINGS.find(b => b.id === id);
  }
  const mis = sd.mission ? `<p class="mission">★ Optional mission: <b>${sd.mission.text}</b> (+${MISSION_GOLD} gold on victory)<br><small>${sd.mission.hint}</small></p>` : '';
  await modal(`<h3>${sd.name}</h3><p>${sd.intro}</p>${mis}${state.wallDamage > 0.01 ? `<p class="warn">The wall is still damaged: starting at ${Math.round((1 - state.wallDamage) * 100)}% HP.</p>` : ''}`, [['Fight!', true, 'gold']]);
  battle(sd, event, blessing);
}

function startTutorial() {
  const sd = stageDef(0);
  state.heroes.forEach(x => x.assign = 'wall');
  modal(`<h3>${sd.name}</h3><p>${sd.intro}</p><p class="sub">TUTORIAL: every fortress feature is unlocked and maxed for this battle only (strong wall, fast cannon reload, barricades, towers, golems). Place them in the Prep Phase, tap a glowing hero to fire their ULTIMATE, and tap a reserve hero below the field to swap them in.</p>`, [['Fight!', true, 'gold']])
    .then(() => battle(sd, null, null));
}

function battle(sd, event, blessing) {
  show('battle');
  const wall = party('wall').slice(0, WALL_MAX);
  const bench = state.heroes.filter(x => !x.injured && x.assign !== 'exp' && !wall.includes(x));
  const tut = sd.tutorial;
  $('#b-title').textContent = sd.name;
  $('#b-mods').textContent = [event && `⚠ ${event.name}`, blessing && `✦ ${blessing.name}`].filter(Boolean).join('  ·  ');
  // Tutorial: every fortress feature unlocked and maxed for this battle only (state.fort is untouched)
  const fort = tut ? { wall: FORT.wall.max, cannon: FORT.cannon.max, trap: FORT.trap.max, barricade: FORT.barricade.max } : state.fort;
  const gadgets = tut ? { towers: ['archerTower', 'mageTower', 'archerTower', 'mageTower'], golems: 2 } : { towers: state.towers, golems: state.golems };
  const spells = tut ? [] : state.spells.map(id => ({ id, ...SPELLS[id] }));
  if (!tut && spells.length) { state.spells = []; save(state); }
  if (spells.length) $('#b-mods').textContent = [$('#b-mods').textContent, spells.map(x => `${x.icon} ${x.name}`).join(' ')].filter(Boolean).join('  ·  ');
  const r = runBattle({ container: $('#stage3d'), ui: $('#battle'), stage: sd, heroes: wall, bench, event, blessing, fort, gadgets, spells,
    wallStartFrac: tut ? 1 : 1 - state.wallDamage,
    onEnd: res => afterBattle(sd, res.fought?.length ? res.fought : wall, res) });
  $('#b-syn').innerHTML = r.synergies.map(s => `<span class="chip">${s.name}</span>`).join('') + `<span class="chip">Wall damage reduction ${(r.defRed * 100).toFixed(0)}%</span>`;
}

async function afterBattle(sd, wall, res) {
  const lines = [];
  const xpEach = Math.round(res.xpPool / Math.max(1, wall.length)) + (res.win ? 10 + sd.n * 3 : 5);
  wall.forEach(x => addXp(x, xpEach));
  state.stones.small += res.stones.small; state.stones.large += res.stones.large;
  const stoneTxt = `💎 Magic Stones: +${res.stones.small} small${res.stones.large ? `, +${res.stones.large} large` : ''} (sell at the Trading Hall).`;
  if (sd.tutorial) {
    state.boxes.N += 3; state.gold += 200;
    await modal(`<h3>Retreat successful</h3><p>You escaped from the outpost!</p><p>Heroes who fought +${xpEach} XP.</p><p>${stoneTxt}</p><p>Rewards: 3 N boxes, 200 gold.</p><p class="sub">The tutorial power-ups are gone now: build up your own fortress in town.</p>`, [['Continue']]);
    await story(STORY.afterTutorial, 'Thornegate');
    state.stage = 1; rollTavern(state);
    state.heroes.forEach((x, i) => x.assign = i < WALL_MAX ? 'wall' : 'reserve');
    tab = 'town'; hub();
    await modal(`<h3>Thornegate HQ</h3>
      <p><b>Town</b>: build & upgrade buildings. The Tavern is the only place to recruit heroes. Sell Magic Stones at the Trading Hall for gold.</p>
      <p><b>Army</b>: assign heroes to the Wall (ranged on top, melee in front), the Expedition (night dungeon), or the Reserve (Arena training, and swap-ins during battle).</p>
      <p><b>Storage</b>: open & merge reward boxes.</p>
      <p>Before each wave there is a <b>Prep Phase</b>: place wooden barricades to funnel monsters into a killzone!</p>`, [['Got it']]);
    return;
  }
  state.golems -= res.golemsUsed || 0;
  const hpFrac = res.wallHp / res.wallMax;
  if (res.win) {
    const nBox = 3 + Math.floor(sd.n / 2), rBox = sd.boss ? 2 : 0, srBox = sd.boss && sd.n % 10 === 0 ? 1 : 0;
    state.boxes.N += nBox; state.boxes.R += rBox; state.boxes.SR += srBox;
    if (sd.boss) state.stones.large += 2;
    lines.push(`<b>Victory!</b> ${res.kills} monsters defeated. Wall left ${Math.round(res.wallHp)}/${Math.round(res.wallMax)}.`,
      `Heroes who fought +${xpEach} XP.`, stoneTxt, `Rewards: ${nBox} N boxes${rBox ? `, ${rBox} R boxes` : ''}${srBox ? `, ${srBox} SR boxes` : ''}${sd.boss ? ', 2 Large Magic Stones' : ''}.`);
    if (res.mission?.done) { state.gold += MISSION_GOLD; lines.push(`★ Mission complete: ${res.mission.text}. +${MISSION_GOLD} gold!`); }
    else if (res.mission) lines.push(`<p class="sub">Mission missed: ${res.mission.text}. You can still move on.</p>`);
    state.stage = Math.min(MAX_STAGE + 1, state.stage + 1);
    state.wallDamage = Math.round(Math.max(0, 1 - hpFrac) * 0.5 * 100) / 100;
  } else {
    lines.push(`<b>The wall fell!</b> The troops retreat into the city. The stage must be replayed.`, `Heroes who fought +${xpEach} XP.`, stoneTxt);
    state.wallDamage = 0.6;
  }
  if (state.wallDamage > 0.01) lines.push(`🧱 Wall damaged ${Math.round(state.wallDamage * 100)}% — rebuild it at the Fort Workshop.`);
  state.heroes.forEach(x => { if (x.injured) x.injured--; });
  // Training arena: reserve heroes gain XP
  const trainees = party('reserve');
  if (state.buildings.arena && trainees.length) { const xp = arenaXp(state.buildings.arena, sd.n); trainees.forEach(x => addXp(x, xp)); lines.push(`🏟 ${trainees.length} heroes trained at the Arena: +${xp} XP.`); }
  rollTavern(state); rollMerchant(state);
  if (state.merchant) lines.push('<hr>🛒 A <b>Traveling Merchant</b> has come to town with exclusive equipment!');
  await modal(lines.map(l => l.startsWith('<') ? l : `<p>${l}</p>`).join(''), [['Continue']]);
  await nightExpedition();
  await playScenes();
  if (state.stage > MAX_STAGE) await modal('<h3>All 50 stages cleared!</h3>', [['OK']]);
  hub();
}

// Play every story scene the player has reached but not seen yet, in order
async function playScenes() {
  for (const sc of STORY.scenes) {
    if (state.seen.includes(sc.id) || !sc.when(state)) continue;
    await story(sc.lines, sc.title);
    state.seen.push(sc.id);
    if (sc.id === 'ending') state.cleared = true;
    save(state);
  }
}

// Night expedition: the party explores one dungeon floor as a JRPG (js/dungeon.js)
async function nightExpedition(test) {
  const e = party('exp').slice(0, EXP_MAX);
  if (state.floor > DUNGEON_FLOORS || !e.length) return;
  const fd = floorDef(state.floor), family = familyOf(state.stage);
  if (!test) {
    const what = fd.boss ? ' — Duchess Selvira waits on her throne!' : fd.town ? ` — the hidden town of ${TOWN_NAME} lies beyond. Your heroes can rest there.` : fd.elite ? ' — an ELITE monster guards this floor!' : '';
    const go = await modal(`<h3>🌙 Night falls</h3><p>The expedition party (${e.map(x => esc(x.name)).join(', ')}) can descend into <b>${fd.name}</b>${what}</p>
      <p>Monsters tonight: <b>${FAMILIES[family].name}</b> (the same kind attacking the wall).</p>
      <p class="sub">Party power ${expPower(e)} · recommended ${fd.power}. Turn-based battles room by room; every fight drops a supply crate with a lucky box. You can retreat after any room.</p>`,
      [['🗝 Enter the dungeon', 'go', 'gold'], ['Rest tonight', 'skip']]);
    if (go !== 'go') return;
  }
  show('dungeon');
  const res = await new Promise(r => runDungeon({ container: $('#dstage'), ui: $('#dungeon'), party: e, floor: fd, family, onEnd: r }));
  const f = fd.f, out = [], L = res.loot || { items: [], ore: 0, crystal: 0, boxes: [] };
  state.gold += res.gold;
  // Lucky boxes are always kept (equipment and materials too)
  L.items.forEach(id => state.inventory.push(makeItem(id)));
  state.materials.ore += L.ore; state.materials.crystal += L.crystal;
  const boxLine = L.boxes.length ? `🎁 Lucky boxes (${L.boxes.length}): ${L.boxes.join(', ')}.` : '';
  if (res.result === 'clear') {
    state.floor++;
    const xp = 30 + f * 15; e.forEach(x => addXp(x, xp));
    const small = res.stones.small + 10 + f * 5, large = res.stones.large + 1;
    state.stones.small += small; state.stones.large += large;
    state.boxes.R += 1; if (f % 3 === 0) state.boxes.SR += 1;
    out.push(`<h3>🗝 ${fd.name} cleared!</h3>`, `Party +${xp} XP. 💎 ${small} Small + ${large} Large Magic Stones, 💰 ${res.gold} gold, 1 R box${f % 3 === 0 ? ' + 1 SR box' : ''}.`);
    if (fd.boss) out.push('<b>Duchess Selvira yields!</b>');
    if (fd.town) { state.heroes.forEach(x => x.injured = 0); out.push(`🏮 <b>${TOWN_NAME}</b> found! The survivors there shelter your party: every injured hero in Thornegate is healed too. From now on, a failed expedition deeper than B${TOWN_FLOOR} only injures heroes for 1 stage.`); }
  } else if (res.result === 'retreat') {
    const xp = 10 + f * 5; e.forEach(x => addXp(x, xp));
    state.stones.small += res.stones.small; state.stones.large += res.stones.large;
    out.push('<h3>↩ The party retreats safely</h3>', `Party +${xp} XP. Loot kept: 💎 ${res.stones.small} Small + ${res.stones.large} Large Magic Stones, 💰 ${res.gold} gold. The floor must be tried again.`);
  } else {
    const small = Math.ceil(res.stones.small / 2); state.stones.small += small;
    const inj = f > TOWN_FLOOR ? 1 : 2;
    e.forEach(x => { x.injured = inj; addXp(x, 10); });
    out.push('<h3>☠ The expedition failed</h3>', `The party escapes with ${small} Small Magic Stones, but everyone is injured: out for ${inj} stage${inj > 1 ? 's' : ''}${f > TOWN_FLOOR ? ` (patched up in ${TOWN_NAME})` : ''} (heal them at the Church).`);
  }
  if (boxLine) out.splice(2, 0, boxLine);
  await modal(out.map(l => l.startsWith('<') ? l : `<p>${l}</p>`).join(''), [['Back to HQ']]);
}

// Dev shortcut: ?dungeon=3 starts a test expedition on that floor with the starting party
async function testDungeon(f) {
  state = newGame(); state.floor = Math.min(DUNGEON_FLOORS, Math.max(1, f));
  const q = new URLSearchParams(location.search), lv = Math.min(60, Number(q.get('lv')) || 1 + (f - 1) * 3);
  state.stage = Number(q.get('stage')) || 1;
  state.heroes.forEach((x, i) => { x.level = Math.max(x.level, lv); x.assign = i < EXP_MAX ? 'exp' : 'wall'; if (x.job === 'recruit' && lv >= 5) x.job = 'knight';
    if (x.job !== 'recruit') x.tier = lv >= 50 ? 3 : lv >= 35 ? 2 : lv >= 20 ? 1 : 0; });
  await nightExpedition(true); title();
}

preloadArt();
const dq = new URLSearchParams(location.search).get('dungeon');
const tq = new URLSearchParams(location.search).get('td');
// Dev shortcut: ?td=12 jumps straight into the wall battle of that stage
if (dq) testDungeon(Number(dq)); else if (tq) { state = newGame(); state.stage = Number(tq); state.heroes.forEach(x => { x.level = Math.min(60, 1 + state.stage); if (x.job === 'recruit') x.job = 'knight'; }); battle(stageDef(state.stage), null, null); } else title();
