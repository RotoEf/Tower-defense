import { JOBS, RARITY_MULT, TIER_MULT, STARTING_HEROES, NAME_POOL, JOB_PICK_LEVEL, CLASS_UP_LEVELS } from './data.js';

const SAVE_KEY = 'protect-the-empire-save-v1';
let nextId = 1;

export function makeHero(o) {
  return {
    id: nextId++, name: o.name, rarity: o.rarity, job: o.job || 'recruit', tier: 0, level: o.level || 1, xp: 0,
    traits: o.traits || [], assign: 'wall', injured: 0,
  };
}

export function newGame() {
  nextId = 1;
  const heroes = STARTING_HEROES.map(makeHero);
  // Default split: everyone defends; the player decides who goes on expeditions.
  return { stage: 0, floor: 1, heroes, boxes: { N: 0, R: 0, SR: 0, SSR: 0 }, wallUpgrade: 0, log: [], seenIntro: false, cleared: false };
}

export function save(state) { localStorage.setItem(SAVE_KEY, JSON.stringify({ ...state, nextId })); }
export function load() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (!s) return null;
    nextId = s.nextId || 100;
    return s;
  } catch { return null; }
}
export function clearSave() { localStorage.removeItem(SAVE_KEY); }

export const xpToNext = h => 20 + h.level * 12;

export function heroStats(h) {
  const j = JOBS[h.job];
  const m = RARITY_MULT[h.rarity] * (1 + (h.level - 1) * 0.09) * TIER_MULT[h.tier];
  return { atk: j.atk * m, def: j.def * m, heal: j.heal * m, range: j.range * (1 + h.tier * 0.06), rate: j.rate * (1 + h.tier * 0.1),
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
export function openBox(state, r) {
  if (state.boxes[r] <= 0) return null;
  state.boxes[r]--;
  const heroChance = { N: 0.3, R: 0.5, SR: 0.6, SSR: 1 }[r];
  if (Math.random() < heroChance) {
    const h = randomHero(r); state.heroes.push(h);
    return `Hero baru bergabung: ${h.name} [${r}]!`;
  }
  const xp = { N: 25, R: 80, SR: 200, SSR: 500 }[r];
  state.heroes.forEach(h => addXp(h, xp));
  return `Gulungan Latihan: semua hero +${xp} XP.`;
}
