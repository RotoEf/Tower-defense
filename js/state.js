import { BOX_LOOT, makeItem, itemStats, ITEMS, rollTavern, BUILDINGS, TRAITS, GADGETS } from './economy.js';
import { HEROES } from './heroes.js';
import { JOBS, RARITY_MULT, TIER_MULT, STARTING_HEROES, NAME_POOL, JOB_PICK_LEVEL, CLASS_UP_LEVELS } from './data.js';

const SAVE_KEY = 'protect-the-empire-save-v1';
let nextId = 1;

export function makeHero(o) {
  return {
    id: nextId++, heroId: o.heroId || null, name: o.name, rarity: o.rarity, job: o.job || 'recruit', tier: 0, level: o.level || 1, xp: 0,
    traits: o.traits || [], assign: 'wall', injured: 0, equip: { weapon: null, armor: null, acc: null },
  };
}

export function newGame() {
  nextId = 1;
  const heroes = STARTING_HEROES.map(makeHero);
  // Default split: everyone defends; the player decides who goes on expeditions.
  return migrate({ stage: 0, floor: 1, heroes, boxes: { N: 0, R: 0, SR: 0, SSR: 0 }, cleared: false });
}

// Fill fields added in later versions (keeps old saves working)
function migrate(s) {
  s.gold ??= 300;
  s.materials ??= { ore: 0, crystal: 0 };
  s.inventory ??= [makeItem('ironSword'), makeItem('leatherVest')];
  s.fort ??= { wall: s.wallUpgrade || 0, cannon: 0, trap: 0, barricade: 0 };
  s.merchant ??= null;
  s.buildings ??= Object.fromEntries(Object.entries(BUILDINGS).map(([k, b]) => [k, b.start]));
  s.stones ??= { small: 0, large: 0 };
  s.scrolls ??= [];
  s.towers ??= [];
  s.golems ??= 0;
  s.wallDamage ??= 0;
  s.buildings.academy ??= 0;
  s.spells ??= [];
  s.seen ??= [];
  if (!s.tavern) rollTavern(s);
  for (const h of s.heroes) { h.equip ??= { weapon: null, armor: null, acc: null }; if (h.name === 'Suster Calla') h.name = 'Sister Calla'; h.heroId ??= HEROES.find(d => d.name === h.name)?.id || null; }
  return s;
}

export function save(state) { localStorage.setItem(SAVE_KEY, JSON.stringify({ ...state, nextId })); }
export function load() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (!s) return null;
    nextId = s.nextId || 100;
    return migrate(s);
  } catch { return null; }
}
export function clearSave() { localStorage.removeItem(SAVE_KEY); }

export const xpToNext = h => 20 + h.level * 12;

export function equipBonus(h) {
  const b = { atk: 0, def: 0, rate: 0, heal: 0, range: 0 };
  for (const it of Object.values(h.equip || {})) if (it) { const s = itemStats(it); for (const k in s) b[k] += s[k]; }
  for (const t of h.traits || []) if (TRAITS[t]) for (const k in b) b[k] += TRAITS[t][k] || 0;
  return b;
}
export function heroStats(h) {
  const j = JOBS[h.job], e = equipBonus(h);
  const m = RARITY_MULT[h.rarity] * (1 + (h.level - 1) * 0.09) * TIER_MULT[h.tier];
  // Healers also get their heal from equipment; give every hero a small flat def from armor so armor matters to all
  return { atk: j.atk * m * (1 + e.atk), def: (j.def * m + (e.def ? 4 : 0)) * (1 + e.def), heal: j.heal * m * (1 + e.heal),
           range: j.range * (1 + h.tier * 0.06) * (1 + e.range), rate: j.rate * (1 + h.tier * 0.1) * (1 + e.rate),
           dmgType: j.dmgType, splash: j.splash, melee: !!j.melee };
}
export function heroPower(h) { const s = heroStats(h); return Math.round(s.atk * s.rate * 3 + s.def * 1.5 + s.heal * 3); }
export function jobTitle(h) { return JOBS[h.job].tiers[Math.min(h.tier, JOBS[h.job].tiers.length - 1)]; }

// Returns list of notable events ("needs job", "can class up")
export function addXp(h, amount) {
  if (h.level >= 60) return;
  h.xp += amount;
  while (h.xp >= xpToNext(h) && h.level < 60) { h.xp -= xpToNext(h); h.level++; }
}
export const needsJob = h => h.job === 'recruit' && h.level >= JOB_PICK_LEVEL;
export function canClassUp(h) {
  if (h.job === 'recruit') return false;
  const next = CLASS_UP_LEVELS[h.tier];
  return next !== undefined && h.level >= next && h.tier < JOBS[h.job].tiers.length - 1;
}

export function randomHero(rarity) {
  const name = NAME_POOL[Math.floor(Math.random() * NAME_POOL.length)];
  const jobs = ['knight', 'archer', 'mage', 'healer'];
  // N and R arrive as recruits (they pick a job at Lv5); SR+ arrive with a job.
  const job = rarity === 'N' || rarity === 'R' ? 'recruit' : jobs[Math.floor(Math.random() * jobs.length)];
  return makeHero({ name, rarity, job, level: rarity === 'N' ? 1 : 3 });
}

// Box merging: 10 N -> 1 R, 10 R -> 1 SR, 5 SR -> 1 SSR
export const MERGE_RULES = { N: { need: 10, to: 'R' }, R: { need: 10, to: 'SR' }, SR: { need: 5, to: 'SSR' } };
export function mergeBoxes(state, r) {
  const rule = MERGE_RULES[r];
  if (!rule || state.boxes[r] < rule.need) return false;
  state.boxes[r] -= rule.need; state.boxes[rule.to]++;
  return true;
}
// Reward boxes never contain heroes (heroes come only from the Tavern).
// They hold magic stones, materials, equipment, trait scrolls, golems and mini towers.
const pick = a => a[Math.floor(Math.random() * a.length)];
export function openBox(state, r) {
  if (state.boxes[r] <= 0) return null;
  state.boxes[r]--;
  const out = [];
  const small = { N: 4, R: 10, SR: 20, SSR: 40 }[r] + Math.floor(Math.random() * 5);
  const ore = { N: 1, R: 3, SR: 6, SSR: 10 }[r] + Math.floor(Math.random() * 2);
  const crystal = { N: Math.random() < 0.25 ? 1 : 0, R: 1, SR: 2, SSR: 4 }[r];
  state.stones.small += small; state.materials.ore += ore; state.materials.crystal += crystal;
  out.push(`${small} Small Magic Stones`, `${ore} Iron Ore`); if (crystal) out.push(`${crystal} Rune Crystal`);
  const roll = Math.random();
  const odds = { N: [0, 0.05, 0.1, 0.35], R: [0.05, 0.2, 0.35, 0.75], SR: [0.2, 0.45, 0.65, 1], SSR: [0.45, 0.7, 0.85, 1] }[r];
  // odds = cumulative thresholds for [mini tower, golem, trait scroll, equipment]
  if (roll < odds[0]) { const g = pick(['archerTower', 'mageTower']); state.towers.push(g); out.push(`🗼 ${GADGETS[g].name}!`); }
  else if (roll < odds[1]) { const n = r === 'SSR' ? 2 : 1; state.golems += n; out.push(`🗿 ${n} Guardian Golem`); }
  else if (roll < odds[2]) { const t = pick(Object.keys(TRAITS)); state.scrolls.push(t); out.push(`📜 Trait Scroll: ${TRAITS[t].name}`); }
  else if (roll < odds[3]) {
    const pool = r === 'N' ? ['ironSword', 'shortBow', 'oakStaff', 'leatherVest', 'copperRing'] : BOX_LOOT[r];
    const it = makeItem(pick(pool)); state.inventory.push(it); out.push(`⚔ ${ITEMS[it.id].name}`);
  }
  if (r === 'SSR' || r === 'SR') { const large = r === 'SSR' ? 3 : 1; state.stones.large += large; out.push(`${large} Large Magic Stones`); }
  return out.join(', ');
}
