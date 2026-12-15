// Town economy: gold, materials, equipment, tavern, blacksmith, church, traveling merchant, fortress upgrades.
import { NAME_POOL } from './data.js';
import { HEROES } from './heroes.js';

export const SLOTS = { weapon: 'Senjata', armor: 'Zirah', acc: 'Aksesori' };
export const ITEM_TIERS = {
  basic:  { name: 'Dasar',     color: '#9aa3ad', mult: 1 },
  medium: { name: 'Menengah',  color: '#4fa3ff', mult: 1 },
  rare:   { name: 'Langka',    color: '#b56cff', mult: 1 },
  epic:   { name: 'Epik',      color: '#ffb431', mult: 1 },
  legend: { name: 'Legenda',   color: '#ff4f6d', mult: 1 },
};
// Stats are fractions: atk 0.1 = +10% attack
export const ITEMS = {
  // Shop: basic + medium
  ironSword:    { name: 'Pedang Besi',        slot: 'weapon', tier: 'basic',  atk: 0.08, price: 120 },
  shortBow:     { name: 'Busur Pendek',       slot: 'weapon', tier: 'basic',  atk: 0.06, rate: 0.04, price: 120 },
  oakStaff:     { name: 'Tongkat Ek',         slot: 'weapon', tier: 'basic',  atk: 0.07, heal: 0.05, price: 120 },
  leatherVest:  { name: 'Rompi Kulit',        slot: 'armor',  tier: 'basic',  def: 0.10, price: 100 },
  copperRing:   { name: 'Cincin Tembaga',     slot: 'acc',    tier: 'basic',  rate: 0.05, price: 110 },
  steelBlade:   { name: 'Bilah Baja',         slot: 'weapon', tier: 'medium', atk: 0.16, price: 380 },
  longBow:      { name: 'Busur Panjang',      slot: 'weapon', tier: 'medium', atk: 0.12, rate: 0.08, price: 380 },
  emberStaff:   { name: 'Tongkat Bara',       slot: 'weapon', tier: 'medium', atk: 0.15, heal: 0.08, price: 380 },
  chainMail:    { name: 'Zirah Rantai',       slot: 'armor',  tier: 'medium', def: 0.22, price: 340 },
  silverAmulet: { name: 'Jimat Perak',        slot: 'acc',    tier: 'medium', rate: 0.08, heal: 0.08, price: 360 },
  // Box / blacksmith only
  runeSword:    { name: 'Pedang Rune',        slot: 'weapon', tier: 'rare',   atk: 0.28 },
  hunterBow:    { name: 'Busur Pemburu Rawa', slot: 'weapon', tier: 'rare',   atk: 0.22, rate: 0.12 },
  knightPlate:  { name: 'Zirah Ksatria',      slot: 'armor',  tier: 'rare',   def: 0.38 },
  moonCharm:    { name: 'Pesona Bulan',       slot: 'acc',    tier: 'rare',   rate: 0.14, heal: 0.12 },
  stormRod:     { name: 'Tongkat Badai',      slot: 'weapon', tier: 'epic',   atk: 0.42, rate: 0.05 },
  wardenPlate:  { name: 'Zirah Penjaga Gerbang', slot: 'armor', tier: 'epic', def: 0.6 },
  dawnRelic:    { name: 'Relik Fajar',        slot: 'acc',    tier: 'epic',   atk: 0.15, def: 0.15, rate: 0.1 },
  // Traveling merchant exclusives
  sunfallBlade: { name: 'Bilah Senja Jatuh',  slot: 'weapon', tier: 'legend', atk: 0.65, rate: 0.1, price: 2200, exclusive: true },
  tidewallAegis:{ name: 'Perisai Penahan Pasang', slot: 'armor', tier: 'legend', def: 0.9, price: 2000, exclusive: true },
  owlEyeCrown:  { name: 'Mahkota Mata Burung Hantu', slot: 'acc', tier: 'legend', atk: 0.2, rate: 0.25, price: 1800, exclusive: true },
  saintLantern: { name: 'Lentera Santa',      slot: 'acc',    tier: 'epic',   heal: 0.5, def: 0.2, price: 1300, exclusive: true },
  wyrmFang:     { name: 'Taring Wyvern',      slot: 'weapon', tier: 'epic',   atk: 0.5, price: 1400, exclusive: true },
  gamblerCoin:  { name: 'Koin Penjudi',       slot: 'acc',    tier: 'epic',   atk: 0.3, rate: 0.15, price: 1500, exclusive: true },
};
export const SHOP_STOCK = Object.keys(ITEMS).filter(k => ['basic', 'medium'].includes(ITEMS[k].tier));
export const BOX_LOOT = { R: ['runeSword', 'hunterBow', 'knightPlate', 'moonCharm', 'steelBlade', 'chainMail'],
  SR: ['runeSword', 'hunterBow', 'knightPlate', 'moonCharm', 'stormRod', 'wardenPlate', 'dawnRelic'],
  SSR: ['stormRod', 'wardenPlate', 'dawnRelic'] };
export const MATERIALS = { ore: 'Bijih Besi', crystal: 'Kristal Rune' };

export const RECIPES = [
  { item: 'runeSword',   ore: 6,  crystal: 1, gold: 300 },
  { item: 'knightPlate', ore: 8,  crystal: 1, gold: 300 },
  { item: 'moonCharm',   ore: 3,  crystal: 2, gold: 300 },
  { item: 'stormRod',    ore: 10, crystal: 4, gold: 900 },
  { item: 'wardenPlate', ore: 14, crystal: 3, gold: 900 },
  { item: 'dawnRelic',   ore: 6,  crystal: 5, gold: 900 },
];
export const enhanceCost = it => ({ gold: 60 * (it.plus + 1) * (1 + Object.keys(ITEM_TIERS).indexOf(ITEMS[it.id].tier)), ore: it.plus + 1, crystal: it.plus >= 3 ? 1 : 0 });

let uidSeq = Date.now() % 100000;
export function makeItem(id) { return { uid: ++uidSeq + '-' + Math.floor(Math.random() * 1e4), id, plus: 0 }; }
export function itemStats(it) {
  const d = ITEMS[it.id], m = 1 + it.plus * 0.15;
  return { atk: (d.atk || 0) * m, def: (d.def || 0) * m, rate: (d.rate || 0) * m, heal: (d.heal || 0) * m };
}
export function itemLabel(it) {
  const s = itemStats(it), d = ITEMS[it.id];
  const parts = [];
  if (s.atk) parts.push(`ATK +${Math.round(s.atk * 100)}%`);
  if (s.def) parts.push(`DEF +${Math.round(s.def * 100)}%`);
  if (s.rate) parts.push(`Kec. +${Math.round(s.rate * 100)}%`);
  if (s.heal) parts.push(`Heal +${Math.round(s.heal * 100)}%`);
  return { name: `${d.name}${it.plus ? ' +' + it.plus : ''}`, tier: ITEM_TIERS[d.tier], stats: parts.join(' · '), slot: SLOTS[d.slot] };
}

// ---- Magic stones: dropped by every monster and found on expeditions, sold for gold at the Trading Hall ----
export const STONES = { small: { name: 'Batu Sihir Kecil', price: 6 }, large: { name: 'Batu Sihir Besar', price: 120 } };
export const stonePrice = (state, k) => Math.round(STONES[k].price * (1 + 0.1 * (state.buildings.market - 1)));

// ---- Gadgets from reward boxes ----
export const GADGETS = {
  archerTower: { name: 'Menara Panah Mini', sprite: 'tower_archer', range: 270, atk: 14, rate: 1.2, dmgType: 'phys', desc: 'Dipasang di medan. Menembak panah cepat. Permanen.' },
  mageTower:   { name: 'Menara Sihir Mini', sprite: 'tower_mage', range: 230, atk: 22, rate: 0.55, dmgType: 'magic', splash: 45, desc: 'Dipasang di medan. Ledakan sihir area. Permanen.' },
  golem:       { name: 'Golem Penjaga', hp: 500, atk: 18, desc: 'Dipanggil ke medan untuk menahan & memukul monster. Sekali pakai.' },
};
// ---- Trait scrolls: give a hero an extra trait (max 2 per hero) ----
export const TRAITS = {
  ironHand:     { name: 'Tangan Besi',        desc: '+12% serangan', atk: 0.12 },
  stoneSkin:    { name: 'Kulit Batu',         desc: '+18% pertahanan', def: 0.18 },
  swiftStep:    { name: 'Langkah Kilat',      desc: '+12% kecepatan serang', rate: 0.12 },
  blessedHands: { name: 'Tangan Terberkati',  desc: '+30% penyembuhan', heal: 0.3 },
  eagleEye:     { name: 'Mata Elang',         desc: '+15% jangkauan', range: 0.15 },
  giantSlayer:  { name: 'Pembunuh Raksasa',   desc: '+25% damage ke Boss' },
};
export const MAX_SCROLL_TRAITS = 2;

// ---- Town buildings (build with gold, then upgrade) ----
export const BUILDINGS = {
  tavern:     { name: 'Tavern',            img: 'tavern',     start: 1, max: 5, cost: l => 300 * l,       desc: l => `Rekrut hero N–SSR. Harga -${(l - 1) * 8}%, hero baru +${l - 1} level.` },
  market:     { name: 'Balai Dagang',      img: 'market',     start: 1, max: 5, cost: l => 250 * l,       desc: l => `Jual Batu Sihir. Harga jual +${(l - 1) * 10}%.` },
  workshop:   { name: 'Bengkel Benteng',   img: 'workshop',   start: 1, max: 5, cost: l => 350 * l,       desc: l => `Perbaiki & upgrade tembok, meriam, jebakan, barikade (maks Lv ${l * 2}).` },
  shop:       { name: 'Toko Equipment',    img: 'shop',       start: 0, max: 2, cost: l => l ? 500 : 250, desc: l => l >= 2 ? 'Menjual equipment Dasar & Menengah.' : 'Menjual equipment Dasar. Lv2: Menengah.' },
  blacksmith: { name: 'Blacksmith',        img: 'blacksmith', start: 0, max: 3, cost: l => 400 * (l + 1), desc: l => `Enchance sampai +${maxPlus(l)}. ${l >= 2 ? 'Tempa senjata Langka' + (l >= 3 ? ' & Epik.' : '.') : 'Lv2: tempa senjata.'}` },
  church:     { name: 'Gereja Solenne',    img: 'church',     start: 0, max: 3, cost: l => 300 * (l + 1), desc: l => `Sembuhkan hero terluka. Biaya -${(l - 1) * 20}%.` },
  arena:      { name: 'Arena Latihan',     img: 'arena',      start: 0, max: 5, cost: l => 350 * (l + 1), desc: l => `Hero cadangan dapat +${arenaXp(l, 1)} XP (+ bonus per stage) setiap stage.` },
};
export const maxPlus = l => [0, 3, 5, 7][l] || 0;
export const arenaXp = (l, stage) => l ? 15 * l + stage * 3 * l : 0;

// Tavern: the ONLY way to recruit heroes. One candidate of every rarity, refreshed each stage.
export const TAVERN_PRICE = { N: 200, R: 600, SR: 1500, SSR: 4000 };
export const TAVERN_REFRESH = 100;
export const tavernPrice = (state, r) => Math.round(TAVERN_PRICE[r] * (1 - 0.08 * (state.buildings.tavern - 1)));
export function rollTavern(state) {
  const jobs = ['knight', 'archer', 'mage', 'healer'];
  const bonus = (state.buildings?.tavern || 1) - 1;
  const owned = new Set((state.heroes || []).map(h => h.heroId).filter(Boolean));
  state.tavern = ['SSR', 'SR', 'R', 'N'].map(r => {
    // Prefer one of the designed heroes of this rarity that the player doesn't own yet
    const pool = HEROES.filter(d => d.rarity === r && !owned.has(d.id));
    const level = { N: 1, R: 3, SR: 5, SSR: 8 }[r] + bonus;
    if (pool.length) {
      const d = pool[Math.floor(Math.random() * pool.length)]; owned.add(d.id);
      return { heroId: d.id, rarity: r, name: d.name, job: d.job, title: d.title, level, sold: false };
    }
    const name = NAME_POOL[Math.floor(Math.random() * NAME_POOL.length)];
    return { rarity: r, name, job: r === 'N' ? 'recruit' : jobs[Math.floor(Math.random() * jobs.length)], level, sold: false };
  });
}

// Church
export const healCost = (state, h) => Math.round((60 + h.level * 8) * (1 - 0.2 * (state.buildings.church - 1)));

// Traveling merchant: appears at random from stage 3
export const MERCHANT_FIRST_STAGE = 3, MERCHANT_CHANCE = 0.4;
export function rollMerchant(state) {
  if (state.stage < MERCHANT_FIRST_STAGE || Math.random() > MERCHANT_CHANCE) { state.merchant = null; return; }
  const pool = Object.keys(ITEMS).filter(k => ITEMS[k].exclusive).sort(() => Math.random() - 0.5);
  state.merchant = { items: pool.slice(0, 3).map(id => ({ id, sold: false })) };
}

// Fortress workshop upgrades
export const FORT = {
  wall:      { name: 'Tembok Batu',    max: 10, cost: l => 200 * (l + 1), desc: l => `HP tembok +${l * 15}% · pertahanan +${l * 3}` },
  cannon:    { name: 'Meriam',         max: 8,  cost: l => 180 * (l + 1), desc: l => `Damage ${Math.round(90 * (1 + l * 0.3))} · jeda ${Math.max(5, 12 - l)} dtk · radius ${90 + l * 8}` },
  trap:      { name: 'Jebakan Lubang', max: 8,  cost: l => 150 * (l + 1), desc: l => `Durasi ${10 + l * 2} dtk · perlambat ${Math.round(Math.min(0.8, 0.65 + l * 0.02) * 100)}% · damage ${4 + l * 3}/dtk` },
  barricade: { name: 'Barikade Kayu',  max: 6,  cost: l => 160 * (l + 1), desc: l => `${2 + l} barikade per pertempuran · HP ${Math.round(250 * (1 + l * 0.25))}` },
};
export const fortParams = f => ({
  wallHpMult: 1 + f.wall * 0.15, wallDef: f.wall * 3,
  cannonDmg: 90 * (1 + f.cannon * 0.3), cannonCd: Math.max(5, 12 - f.cannon), cannonR: 90 + f.cannon * 8,
  trapDur: 10 + f.trap * 2, trapSlow: Math.min(0.8, 0.65 + f.trap * 0.02), trapDps: 4 + f.trap * 3,
  barricades: 2 + f.barricade, barricadeHp: 250 * (1 + f.barricade * 0.25),
});
// Rebuilding a damaged wall
export const repairCost = (state) => Math.round(state.wallDamage * (300 + state.stage * 40));
