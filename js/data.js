// Protect the Empire — game data (all names/story are original to this project)

export const RARITIES = ['N', 'R', 'SR', 'SSR', 'EX'];
export const RARITY_MULT = { N: 1, R: 1.3, SR: 1.7, SSR: 2.2, EX: 3 };
export const RARITY_COLOR = { N: '#9aa3ad', R: '#4fa3ff', SR: '#b56cff', SSR: '#ffb431', EX: '#ff4f6d' };

// Class-up levels: choose a job at Lv5, then class up at Lv20, 35, 50.
export const JOB_PICK_LEVEL = 5;
export const CLASS_UP_LEVELS = [20, 35, 50];

// Base job stats (multiplied by rarity, level and class tier)
export const JOBS = {
  recruit:   { name: 'Recruit',  color: '#8d8d8d', atk: 6,  def: 2,  heal: 0, range: 320, rate: 1.0, dmgType: 'phys', splash: 0,
               tiers: ['Recruit'] },
  knight:    { name: 'Knight',   color: '#c9ced6', atk: 9,  def: 12, heal: 0, range: 110, rate: 0.9, dmgType: 'phys', splash: 0, melee: true,
               tiers: ['Knight', 'Steel Knight', 'Paladin', 'Imperial Shield'] },
  archer:    { name: 'Archer',   color: '#6fcf6a', atk: 10, def: 3,  heal: 0, range: 620, rate: 1.3, dmgType: 'phys', splash: 0,
               tiers: ['Archer', 'Sharpshooter', 'Hawk Hunter', 'Eye of the Empire'] },
  mage:      { name: 'Mage',  color: '#ff7a3d', atk: 14, def: 2,  heal: 0, range: 520, rate: 0.6, dmgType: 'magic', splash: 55,
               tiers: ['Mage', 'Fire-Storm Mage', 'Arcanist', 'Storm Lord'] },
  healer:    { name: 'Healer', color: '#7fe6ff', atk: 4,  def: 4,  heal: 6, range: 400, rate: 0.8, dmgType: 'magic', splash: 0,
               tiers: ['Healer', 'Priest', 'Saint of Light', 'Voice of Solenne'] },
  commander: { name: 'Commander',  color: '#ffd84f', atk: 7,  def: 6,  heal: 0, range: 450, rate: 0.9, dmgType: 'phys', splash: 0,
               tiers: ['Commander', 'Field Commander', 'General', 'Imperial Marshal'] },
};
export const PICKABLE_JOBS = ['knight', 'archer', 'mage', 'healer'];
export const TIER_MULT = [1, 1.4, 1.85, 2.4];

// Commander traits (renamed originals of the concept's totem/buffer skills)
export const COMMANDER_TRAITS = [
  { id: 'warBanner',    name: 'War Banner Lv.1',   desc: '+5% attack for every ally in the party' },
  { id: 'shieldBanner', name: 'Shield Banner Lv.1',  desc: '+5% defense for every ally in the party' },
  { id: 'loudVoice',    name: 'Loud Voice',       desc: 'All Commander banner effects +1 level (+5% more)' },
  { id: 'steadfast',    name: 'Steadfast Presence',     desc: 'Allies are immune to fear (counters Howl of Terror)' },
  { id: 'grandOrder',   name: 'Grand Order',      desc: 'Active skill: all wall troops +50% attack speed for 8 seconds' },
];

// Party synergies: bonus for the whole team based on job mix
export function computeSynergies(heroes) {
  const count = j => heroes.filter(h => h.job === j).length;
  const k = count('knight');
  const out = [];
  if (k >= 5) out.push({ id: 'bulwark', name: 'Living Fortress', desc: '5 Knights: +90% physical defense', physDef: 0.9 });
  else if (k >= 4) out.push({ id: 'ironwall', name: 'Iron Wall', desc: '4 Knights: +50% physical defense', physDef: 0.5 });
  else if (k >= 2) out.push({ id: 'twinShield', name: 'Twin Shields', desc: '2 Knights: +20% physical defense', physDef: 0.2 });
  if (count('commander') >= 1 && k >= 2 && count('healer') >= 1 && count('mage') >= 1)
    out.push({ id: 'guardOath', name: 'Guard\'s Oath', desc: 'Commander + 2 Knights + Healer + Mage: unshakable morale (fear immune), +10% attack', fearImmune: true, atk: 0.1 });
  if (count('archer') >= 3) out.push({ id: 'arrowRain', name: 'Arrow Rain', desc: '3 Archers: +25% attack speed', rate: 0.25 });
  if (count('mage') >= 2) out.push({ id: 'arcaneCircle', name: 'Arcane Circle', desc: '2 Mages: +30% magic blast area', splash: 0.3 });
  const cmd = heroes.find(h => h.job === 'commander');
  if (cmd) {
    const lvl = cmd.traits?.includes('loudVoice') ? 2 : 1;
    out.push({ id: 'banners', name: `Commander's Banner Lv.${lvl}`, desc: `+${5 * lvl}% attack & defense`, atk: 0.05 * lvl, def: 0.05 * lvl, fearImmune: cmd.traits?.includes('steadfast') });
  }
  return out;
}

export const ENEMIES = {
  webRunner:   { name: 'Web Runner',   hp: 30,  atk: 6,  speed: 52, physRes: 0,    magRes: 0,   r: 13, xp: 2, gold: 2 },
  webBreaker:  { name: 'Web Breaker',  hp: 70,  atk: 16, speed: 34, physRes: 0.1,  magRes: 0,   r: 17, xp: 4, gold: 4, breaker: true },
  hollowMail:  { name: 'Hollow Mail',       hp: 90,  atk: 12, speed: 28, physRes: 0.7,  magRes: 0,   r: 18, xp: 6, gold: 6 },
  bogBat:      { name: 'Bog Bat',    hp: 22,  atk: 5,  speed: 80, physRes: 0,    magRes: 0.2, r: 13, xp: 3, gold: 2, flying: true },
  bogGhoul:    { name: 'Bog Ghoul',        hp: 60,  atk: 10, speed: 30, physRes: 0.2,  magRes: 0,   r: 16, xp: 4, gold: 3 },
  shadowWolf:  { name: 'Shadow Wolf', hp: 45,  atk: 12, speed: 95, physRes: 0,    magRes: 0.1, r: 16, xp: 5, gold: 4 },
  mistWraith:  { name: 'Mist Wraith',       hp: 50,  atk: 9,  speed: 45, physRes: 0.6,  magRes: 0,   r: 16, xp: 6, gold: 5, flying: true },
  // Bosses
  ashwebQueen: { name: 'Ashweb Queen',   hp: 2400, atk: 45, speed: 18, physRes: 0.3, magRes: 0.3, r: 38, xp: 120, gold: 150, boss: true },
  boneBishop:  { name: 'Bone Bishop',      hp: 2600, atk: 50, speed: 16, physRes: 0.2, magRes: 0.5, r: 38, xp: 150, gold: 200, boss: true },
  runeGolem:   { name: 'Rune Golem',        hp: 4200, atk: 60, speed: 12, physRes: 0.8, magRes: 0,   r: 42, xp: 170, gold: 250, boss: true },
  mireWyvern:  { name: 'Mire Wyvern',       hp: 3000, atk: 50, speed: 30, physRes: 0.2, magRes: 0.3, r: 40, xp: 160, gold: 250, boss: true, flying: true },
};

// Dark events and blessings of the goddess Solenne
export const DARK_EVENTS = [
  { id: 'brood', name: 'Brood Nest', desc: 'Monsters breed: enemy count +40%.' },
  { id: 'nightRaid', name: 'Night Raid', desc: 'Attack at night: troop range -35%.' },
  { id: 'terror', name: 'Howl of Terror', desc: 'Troops are afraid: attack speed -30% (unless fear immune).' },
];
export const BLESSINGS = [
  { id: 'narrowFront', name: 'Narrow Front', desc: 'Enemies come only through one narrow lane, and 25% fewer of them.' },
  { id: 'owlSight', name: 'Owl Eye', desc: 'Night vision: +20% range and no night penalty.' },
  { id: 'solenneGrace', name: 'Solenne\'s Grace', desc: 'The wall gets +30% HP and slow regeneration.' },
];

// Stage definitions. Stage 0 = tutorial. Every 5th stage is a boss stage ("Tidal Surge").
export function stageDef(n) {
  if (n === 0) {
    return {
      n, name: 'Stage 0 — Thornegate Outpost', tutorial: true, survive: 40,
      intro: 'The Ashweb Queen (Lv. 77) leads hundreds of spiders. We cannot win here. Hold for 40 seconds, then fall back to the main fortress!',
      spawns: [{ type: 'webRunner', count: 140, every: 0.28 }, { type: 'webBreaker', count: 30, every: 1.3 }, { type: 'ashwebQueen', count: 1, delay: 6, scale: 3 }],
      scale: 1.4,
    };
  }
  const boss = n % 5 === 0;
  const scale = Math.pow(1.16, n - 1);
  const spawns = [];
  const base = 14 + n * 3;
  const add = (type, count, every) => spawns.push({ type, count: Math.round(count), every });
  if (n === 1) { add('webRunner', base, 1.0); add('webBreaker', 4, 5); }
  else if (n === 2) { add('webRunner', base, 0.9); add('hollowMail', 8, 3.5); }
  else if (n === 3) { add('webRunner', base * 2, 0.45); add('webBreaker', 8, 3); }
  else if (n === 4) { add('webRunner', base, 0.9); add('bogBat', 16, 1.6); }
  else if (n === 5) { add('webRunner', base, 0.8); add('webBreaker', 6, 3); }
  else if (n === 6) { add('bogGhoul', base, 0.9); add('webRunner', base / 2, 1.2); }
  else if (n === 7) { add('shadowWolf', base / 1.5, 1.0); add('bogGhoul', base / 2, 1.5); }
  else if (n === 8) { add('mistWraith', base / 2, 1.4); add('hollowMail', base / 3, 2.5); add('webRunner', base / 2, 1); }
  else if (n === 9) { add('shadowWolf', base / 2, 1.1); add('bogBat', base / 2, 1.1); add('webBreaker', base / 4, 2.5); }
  else {
    const pool = ['webRunner', 'webBreaker', 'hollowMail', 'bogBat', 'bogGhoul', 'shadowWolf', 'mistWraith'];
    for (const t of pool) add(t, base / (t === 'webRunner' ? 1.5 : 4), t === 'webRunner' ? 0.8 : 2.6);
  }
  let bossName = null;
  if (boss) {
    const bosses = ['ashwebQueen', 'boneBishop', 'runeGolem', 'mireWyvern'];
    const b = bosses[(n / 5 - 1) % bosses.length];
    bossName = ENEMIES[b].name;
    spawns.push({ type: b, count: 1, delay: 12 });
  }
  const names = { 1: 'First Wave', 2: 'The Walking Armor', 3: 'Sea of Spiders', 4: 'Wings over the Bog', 5: 'Tidal Surge: Return of the Queen',
    6: 'Rise of the Bog Ghouls', 7: 'Howls in the Mist', 8: 'Ghosts and Steel', 9: 'Lightning Raid', 10: 'Tidal Surge: The Bone Bishop' };
  const tips = { 2: 'Hollow Mail is immune to physical attacks. Use Mages (magic) or the Pit Trap!',
    3: 'A huge horde. Place wooden barricades to funnel them into a killzone!',
    4: 'Bog Bats fly: Knights cannot hit them, and traps and barricades do nothing.',
    7: 'Shadow Wolves are very fast. Slow them with the Pit Trap.',
    8: 'Mist Wraiths fly and resist physical attacks. You need Mages.' };
  return {
    n, boss, scale, spawns, bossName,
    name: `Stage ${n} — ${names[n] || (boss ? 'Tidal Surge: ' + bossName : 'Defense of Thornegate')}`,
    intro: boss ? `BOSS STAGE (Tidal Surge)! ${bossName} leads the legion.` : tips[n] || 'Hold off every wave.',
  };
}
export const MAX_STAGE = 50;

// Dungeon under the Gloomwater Lake (expedition at night between waves)
export const DUNGEON_FLOORS = 10;
export function floorDef(f) {
  const names = ['Mossy Gate', 'Root Tunnel', 'Sunken Hall', 'Ghost Market', 'Upside-down Tower',
                 'Rusted Chapel', 'Coral Garden', 'Current Prison', 'Mirefall Palace', 'Selvira\'s Throne'];
  return { f, name: `Floor B${f} — ${names[f - 1]}`, power: Math.round(70 * Math.pow(1.3, f - 1)), boss: f === DUNGEON_FLOORS };
}

// Starting roster
export const STARTING_HEROES = [
  { heroId: 'rowan', name: 'Rowan Vale', rarity: 'SSR', job: 'commander', level: 1, traits: ['warBanner', 'shieldBanner', 'loudVoice', 'steadfast', 'grandOrder'] },
  { heroId: 'brannoc', name: 'Brannoc', rarity: 'R', job: 'knight', level: 3 },
  { heroId: 'ilsa', name: 'Ilsa Thorne', rarity: 'SR', job: 'knight', level: 2 },
  { heroId: 'merrow', name: 'Merrow', rarity: 'SR', job: 'mage', level: 2 },
  { heroId: 'calla', name: 'Sister Calla', rarity: 'R', job: 'healer', level: 2 },
  { heroId: 'pip', name: 'Pip', rarity: 'N', job: 'archer', level: 4 },
  { heroId: 'tamsin', name: 'Tamsin', rarity: 'N', job: 'recruit', level: 3 },
  { heroId: 'oskar', name: 'Oskar', rarity: 'N', job: 'recruit', level: 2 },
];
export const NAME_POOL = ['Edda', 'Corvin', 'Lysa', 'Hobb', 'Nell', 'Garrick', 'Wren', 'Dace', 'Mira', 'Tobin', 'Yara', 'Fenn',
  'Bastian', 'Rook', 'Isolde', 'Kestrel', 'Marek', 'Saffi', 'Torva', 'Aldo', 'Briar', 'Juno', 'Cass', 'Odile'];

export const STORY = {
  intro: [
    'Year 412 of the Sun Calendar, third month.',
    'Thornegate — a fortress city on the southern border of the Aurelion Empire — is the only wall between humanity and the monster hordes of the southern bog.',
    'Beneath the Dark Lake sleeps Mirefall, the drowned kingdom. From there Duchess Selvira, the Drowned Queen, sends monsters without end.',
    'You are Commander Rowan Vale, newly arrived at the Thornegate outpost... just as the Ashweb Horde attacks.',
  ],
  afterTutorial: [
    'The outpost has fallen, but your troops made it safely to Thornegate\'s main wall.',
    'While the Tidal Surge keeps coming, the wall must be held. But as long as Selvira lives, the waves will never stop.',
    'Every night, send your best party through the dungeon beneath the Dark Lake — but never leave the wall empty.',
  ],
  ending: [
    'Selvira\'s throne crumbles to the bottom of the lake. The waters of the Dark Lake slowly turn clear.',
    'The monster waves stop. Thornegate — and the Empire — are saved.',
  ],
};
