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

// Every monster has a unique trait (see MONSTER_TRAITS). `model` reuses another 3D model (optionally tinted).
export const ENEMIES = {
  // Spiders
  webRunner:   { name: 'Web Runner',   hp: 30,  atk: 6,  speed: 52, physRes: 0,    magRes: 0,   r: 13, xp: 2, gold: 2, trait: 'swarm', family: 'spider' },
  webBreaker:  { name: 'Web Breaker',  hp: 70,  atk: 16, speed: 34, physRes: 0.1,  magRes: 0,   r: 17, xp: 4, gold: 4, breaker: true, trait: 'web', family: 'spider' },
  venomSpider: { name: 'Venom Spider', hp: 40,  atk: 9,  speed: 50, physRes: 0,    magRes: 0.1, r: 14, xp: 3, gold: 3, trait: 'venom', family: 'spider', model: 'webRunner', tint: '#8dff6a' },
  // Goblins
  goblin:      { name: 'Goblin Raider',  hp: 45, atk: 9,  speed: 60, physRes: 0.1, magRes: 0,   r: 14, xp: 3, gold: 4, trait: 'ambush', family: 'goblin' },
  goblinBomber:{ name: 'Goblin Bomber',  hp: 35, atk: 10, speed: 70, physRes: 0,   magRes: 0,   r: 14, xp: 4, gold: 4, trait: 'explode', family: 'goblin', model: 'goblin', tint: '#ff8a5a' },
  goblinShaman:{ name: 'Goblin Shaman',  hp: 50, atk: 6,  speed: 38, physRes: 0,   magRes: 0.3, r: 15, xp: 5, gold: 5, trait: 'mender', family: 'goblin', model: 'goblin', tint: '#b98aff' },
  // Beasts
  shadowWolf:  { name: 'Shadow Wolf', hp: 45,  atk: 12, speed: 95, physRes: 0,    magRes: 0.1, r: 16, xp: 5, gold: 4, trait: 'pack', family: 'beast' },
  werewolf:    { name: 'Werewolf',    hp: 110, atk: 18, speed: 55, physRes: 0.2,  magRes: 0,   r: 19, xp: 7, gold: 6, trait: 'rage', family: 'beast' },
  bogBat:      { name: 'Bog Bat',    hp: 22,  atk: 5,  speed: 80, physRes: 0,    magRes: 0.2, r: 13, xp: 3, gold: 2, flying: true, trait: 'flying', family: 'beast' },
  // Undead & haunted
  mistWraith:  { name: 'Mist Ghost',       hp: 50,  atk: 9,  speed: 45, physRes: 0.3,  magRes: 0,   r: 16, xp: 6, gold: 5, flying: true, trait: 'ethereal', family: 'undead' },
  hollowMail:  { name: 'Living Armor',     hp: 90,  atk: 12, speed: 28, physRes: 0.7,  magRes: 0,   r: 18, xp: 6, gold: 6, trait: 'ironShell', family: 'undead' },
  bogGhoul:    { name: 'Bog Ghoul',        hp: 60,  atk: 10, speed: 30, physRes: 0.2,  magRes: 0,   r: 16, xp: 4, gold: 3, trait: 'regen', family: 'undead' },
  // Night court
  vampire:     { name: 'Vampire',   hp: 90,  atk: 15, speed: 45, physRes: 0.2, magRes: 0.3, r: 17, xp: 8, gold: 7, trait: 'lifesteal', family: 'night' },
  gargoyle:    { name: 'Gargoyle',  hp: 100, atk: 14, speed: 40, physRes: 0.4, magRes: 0.2, r: 18, xp: 8, gold: 7, flying: true, trait: 'stoneSkin', family: 'night' },
  // Dragons
  dragonkin:   { name: 'Dragonkin Warrior', hp: 140, atk: 20, speed: 32, physRes: 0.35, magRes: 0.2, r: 19, xp: 10, gold: 9, trait: 'breath', family: 'dragon' },
  wyvern:      { name: 'Wyvern',     hp: 90,  atk: 18, speed: 85, physRes: 0.1, magRes: 0.2, r: 18, xp: 9, gold: 8, flying: true, trait: 'dive', family: 'dragon', model: 'mireWyvern', tint: '#c8ffb0' },
  // Bosses
  ashwebQueen: { name: 'Ashweb Queen',   hp: 2400, atk: 45, speed: 18, physRes: 0.3, magRes: 0.3, r: 38, xp: 120, gold: 150, boss: true, trait: 'brood', family: 'spider' },
  goblinWarlord:{ name: 'Warchief Gnashgut', hp: 2600, atk: 48, speed: 20, physRes: 0.3, magRes: 0.2, r: 38, xp: 140, gold: 180, boss: true, trait: 'warcry', family: 'goblin', model: 'goblin', tint: '#ffd06a' },
  werewolfAlpha:{ name: 'Greymane the Alpha', hp: 3200, atk: 55, speed: 26, physRes: 0.3, magRes: 0.2, r: 40, xp: 160, gold: 220, boss: true, trait: 'bloodMoon', family: 'beast', model: 'werewolf', tint: '#c9c9d6' },
  boneBishop:  { name: 'Bone Bishop',      hp: 2600, atk: 50, speed: 16, physRes: 0.2, magRes: 0.5, r: 38, xp: 150, gold: 200, boss: true, trait: 'necro', family: 'undead' },
  vampireCount:{ name: 'Lord Corvane, the Crimson Count', hp: 3600, atk: 60, speed: 20, physRes: 0.3, magRes: 0.5, r: 40, xp: 180, gold: 250, boss: true, trait: 'bloodLord', family: 'night', model: 'vampire', tint: '#ff9a9a' },
  mireWyvern:  { name: 'Mire Wyvern',       hp: 3000, atk: 50, speed: 30, physRes: 0.2, magRes: 0.3, r: 40, xp: 160, gold: 250, boss: true, flying: true, trait: 'skyTyrant', family: 'dragon' },
  runeGolem:   { name: 'Rune Golem',        hp: 4200, atk: 60, speed: 12, physRes: 0.8, magRes: 0,   r: 42, xp: 170, gold: 250, boss: true, trait: 'unstoppable', family: 'construct' },
};

export const MONSTER_TRAITS = {
  swarm:      { name: 'Swarm',        desc: 'Stronger in numbers: +8% attack for every other spider on the field (max +50%).' },
  web:        { name: 'Sticky Web',   desc: 'Breaks barricades. In the dungeon its web delays the target\'s next turn.' },
  venom:      { name: 'Venom',        desc: 'Poisoned bites: wall hits deal +40%; heroes are poisoned for 3 turns.' },
  ambush:     { name: 'Ambush',       desc: '25% chance to strike twice.' },
  explode:    { name: 'Kamikaze',     desc: 'Blows itself up on contact for huge damage.' },
  mender:     { name: 'Mender',       desc: 'Heals nearby monsters.' },
  pack:       { name: 'Pack Hunter',  desc: '+25% speed and attack while 3+ wolves are alive.' },
  rage:       { name: 'Blood Rage',   desc: 'Below half HP: +50% attack and speed.' },
  flying:     { name: 'Flying',       desc: 'Knights cannot reach it; ignores barricades and traps.' },
  ethereal:   { name: 'Ethereal',     desc: 'Flies; 35% of physical attacks pass straight through it.' },
  ironShell:  { name: 'Iron Shell',   desc: 'Takes 70% less physical damage. Use magic!' },
  regen:      { name: 'Rotting Regen', desc: 'Regenerates HP over time.' },
  lifesteal:  { name: 'Lifesteal',    desc: 'Heals for 60% of the damage it deals.' },
  stoneSkin:  { name: 'Stone Skin',   desc: 'Flies; turns to stone every few seconds and takes 85% less damage.' },
  breath:     { name: 'Fire Breath',  desc: 'Attacks from range. In the dungeon it scorches two heroes at once.' },
  dive:       { name: 'Dive Bomb',    desc: 'Flies very fast; its first strike deals double damage.' },
  brood:      { name: 'Brood Mother', desc: 'BOSS: keeps hatching Web Runners.' },
  warcry:     { name: 'War Cry',      desc: 'BOSS: every monster is +20% faster and stronger while it lives.' },
  bloodMoon:  { name: 'Blood Moon',   desc: 'BOSS: regenerates, and goes into Blood Rage below half HP.' },
  necro:      { name: 'Necromancy',   desc: 'BOSS: heals all monsters; in the dungeon it raises fallen ones.' },
  bloodLord:  { name: 'Blood Lord',   desc: 'BOSS: lifesteal, and calls bats to its side.' },
  skyTyrant:  { name: 'Sky Tyrant',   desc: 'BOSS: flies; fire breath scorches an area.' },
  unstoppable:{ name: 'Unstoppable',  desc: 'BOSS: ignores slows, traps and barricades; -80% physical damage.' },
};

// Monster families. Each chapter of 5 stages belongs to one family, and the night expedition
// fights the same family as the current stage (stage 1-5 = spiders, so the dungeon has spiders too).
export const FAMILIES = {
  spider:    { name: 'Ashweb Spiders', units: ['webRunner', 'webBreaker', 'venomSpider'], boss: 'ashwebQueen' },
  goblin:    { name: 'Goblin Raiders', units: ['goblin', 'goblinBomber', 'goblinShaman'], boss: 'goblinWarlord' },
  beast:     { name: 'Night Beasts',   units: ['shadowWolf', 'werewolf', 'bogBat'], boss: 'werewolfAlpha' },
  undead:    { name: 'Restless Dead',  units: ['mistWraith', 'hollowMail', 'bogGhoul'], boss: 'boneBishop' },
  night:     { name: 'Crimson Court',  units: ['vampire', 'gargoyle', 'bogBat'], boss: 'vampireCount' },
  dragon:    { name: 'Dragon Brood',   units: ['dragonkin', 'wyvern'], boss: 'mireWyvern' },
  construct: { name: 'Rune Vault',     units: ['gargoyle', 'hollowMail', 'dragonkin'], boss: 'runeGolem' },
};
const CHAPTERS = ['spider', 'goblin', 'beast', 'undead', 'night', 'dragon', 'construct'];
export function familyOf(stage) {
  const ch = Math.floor((Math.max(1, stage) - 1) / 5);
  return CHAPTERS[ch % CHAPTERS.length];
}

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

// Enemy scale per stage: geometric interpolation between chapter anchors (review v0.4).
// Old curve was 1.16^(n-1): 35x at stage 25 and 1440x at stage 50, far beyond what hero levels can follow.
const SCALE_ANCHORS = [[1, 1], [4, 1.56], [5, 1.6], [10, 2.45], [25, 6.25], [50, 19.6]];
export function stageScale(n) {
  if (n <= 1) return 1;
  for (let i = 1; i < SCALE_ANCHORS.length; i++) {
    const [a, va] = SCALE_ANCHORS[i - 1], [b, vb] = SCALE_ANCHORS[i];
    if (n <= b) return va * Math.pow(vb / va, (n - a) / (b - a));
  }
  return 19.6 * Math.pow(1.05, n - 50);
}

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
  const scale = stageScale(n);
  const spawns = [];
  const base = 14 + n * 3;
  // tougher monsters come in smaller numbers
  const add = (type, count, every, delay = 0) => { const f = Math.pow(30 / ENEMIES[type].hp, 0.6); spawns.push({ type, count: Math.max(1, Math.round(count * Math.min(1, f))), every: every / Math.min(1, Math.sqrt(f)), delay }); };
  const fam = familyOf(n), F = FAMILIES[fam], ch = Math.floor((n - 1) / 5), k = (n - 1) % 5;
  // From chapter 8 on, a second family joins the first one
  const fam2 = ch >= 7 ? CHAPTERS[(ch + 3) % CHAPTERS.length] : null;
  const units = [...F.units];
  const main = units[0];
  if (n === 1) spawns.push({ type: 'webRunner', count: base, every: 1.0 }, { type: 'webBreaker', count: 4, every: 5 });
  else {
    add(main, base * (k === 2 ? 1.6 : 1), k === 2 ? 0.55 : 0.9);
    units.slice(1).forEach((t, i) => { if (k >= i) add(t, base / (3 + i), 2.2 + i * 0.6, 4 + i * 3); });
    if (fam2) FAMILIES[fam2].units.forEach(t => add(t, base / 5, 2.8, 6));
  }
  let bossName = null;
  if (boss) {
    const b = F.boss;
    bossName = ENEMIES[b].name;
    // The first queen arrives a little later and a little weaker so stage 5 is a lesson, not a wall.
    spawns.push(n === 5 ? { type: b, count: 1, delay: 16, scale: 0.83 } : { type: b, count: 1, delay: 12 });
  }
  const names = { 1: 'First Wave', 2: 'Webs in the Grass', 3: 'Sea of Spiders', 4: 'Venom Fangs', 5: 'Tidal Surge: Return of the Queen',
    6: 'Goblin Raiders', 7: 'Fire in the Fields', 8: 'Shamans in the Dark', 9: 'Goblin Horde', 10: 'Tidal Surge: Warchief Gnashgut',
    11: 'Howls in the Mist', 12: 'The Full Moon', 13: 'Wolf Pack', 14: 'Bat Swarm', 16: 'Restless Dead', 17: 'The Walking Armor',
    18: 'Ghosts and Steel', 21: 'Crimson Night', 22: 'Stone Wings', 26: 'Dragon Smoke', 27: 'Wyvern Raid' };
  const intro = units.map(t => `${ENEMIES[t].name} — ${MONSTER_TRAITS[ENEMIES[t].trait].name}: ${MONSTER_TRAITS[ENEMIES[t].trait].desc}`);
  return {
    n, boss, scale, spawns, bossName, family: fam, mission: MISSIONS[n] || null,
    name: `Stage ${n} — ${names[n] || (boss ? 'Tidal Surge: ' + bossName : `${F.name} at Thornegate`)}`,
    intro: (boss ? `BOSS STAGE (Tidal Surge)! ${bossName} (${MONSTER_TRAITS[ENEMIES[F.boss].trait].desc.replace('BOSS: ', '')}) leads the ${F.name}.` : `Enemy: ${F.name}.`)
      + `<br><small>${intro.join('<br>')}</small>`,
  };
}
export const MAX_STAGE = 50;

// Optional lesson missions for the first chapter. Each trains one decision; +60 gold, only on a win.
export const MISSION_GOLD = 60;
export const MISSIONS = {
  1: { id: 'pit3', goal: 3, text: 'Catch 3 different enemies in a Pit Trap', hint: 'Dig a pit where the spiders will walk.' },
  2: { id: 'markBreaker', goal: 1, text: 'Mark a Web Breaker (tap it) and keep it marked until it falls', hint: 'Tap a monster to focus your heroes on it.' },
  3: { id: 'cannon3', goal: 1, text: 'Hit 3 enemies with a single Cannon shot', hint: 'Wait for the spiders to bunch up.' },
  4: { id: 'rootCombo', goal: 1, text: 'Strike a target still bound by Ilsa\'s roots', hint: 'Rose Hedge first, then Merrow\'s Harbor Storm.' },
  5: { id: 'cancelHatch', goal: 1, text: 'Cancel one HATCH with Rose Hedge', hint: 'Watch the countdown over the queen. Root her when about 1.4s are left.' },
};

// Dungeon under the Dark Lake (expedition at night between waves). 20 floors:
// an elite every 5 floors (stronger each time), the hidden town of Lanternrest on B10, Duchess Selvira on B20.
export const DUNGEON_FLOORS = 20;
export const TOWN_FLOOR = 10;
export const TOWN_NAME = 'Lanternrest';
export function floorDef(f) {
  const names = ['Mossy Gate', 'Root Tunnel', 'Sunken Hall', 'Ghost Market', 'Upside-down Tower',
                 'Rusted Chapel', 'Coral Garden', 'Current Prison', 'Drowned Library', 'Lanternrest',
                 'Glowworm Caves', 'Bone Bridge', 'Flooded Barracks', 'Crystal Throat', 'Hall of Statues',
                 'Weeping Stair', 'Mirror Lake', 'Mirefall Gate', 'Mirefall Palace', 'Selvira\'s Throne'];
  const town = f === TOWN_FLOOR, boss = f === DUNGEON_FLOORS, elite = !boss && !town && f % 5 === 0;
  return { f, name: `Floor B${f} — ${names[f - 1]}`, power: Math.round(70 * Math.pow(1.22, f - 1)), boss, elite, town, eliteRank: Math.floor(f / 5) };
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

// Story scenes. The wall (stages) and the dungeon (floors) advance separately, so every scene must make
// sense whichever side the player finished first. `when` is checked after each stage and night.
export const STORY = {
  intro: [
    'Sixty years ago, a village boy named Elden saved the world. To do it, he drowned a kingdom.',
    'They made him king. Before he died, he asked his son for only one thing: "Guard this world." He never spoke of Mirefall, the kingdom asleep beneath the Dark Lake.',
    'Year 412 of the Sun Calendar. In Thornegate, the northern fortress, a bell has begun to ring from under the water. Monsters follow the sound.',
    'You are Rowan Vale, grandchild of Elden. Your father, the King, sends you north to hold the fortress. Its oldest standing order is one line long: when the bell rings, close the gates. No one remembers why.',
    'You have barely reached the outpost when the bell rings, and the Ashweb Horde attacks.',
  ],
  afterTutorial: [
    'The outpost has fallen, but your troops made it safely to Thornegate\'s main wall.',
    'You follow the order and close the gates. The water behind them rises. By morning, more monsters are coming.',
    'The soldiers blame Duchess Selvira, the Drowned Queen of Mirefall. They say the waves will stop when she falls.',
    'Hold the wall by day. By night, send your best party beneath the Dark Lake to learn who is ringing that bell.',
  ],
  scenes: [
    { id: 'stage5', title: 'The Bell Below', when: s => s.stage > 5, lines: [
      'The Ashweb Queen falls. Tangled in her silk is a length of old bell rope, still wet.',
      'Ilsa checks the watch log twice. "Commander, look at the hours. The bell never rings before we close the gates. It rings after."',
      'You write to your father and ask him why. He answers: "My father told me to guard this world. He never told me from what. If you find out, tell me."',
    ] },
    { id: 'floor5', title: 'The Family Crest', when: s => s.floor > 5, lines: [
      'Past the Upside-down Tower stands an iron wheel, taller than a house. Its chains run up through the rock, toward Thornegate.',
      'Merrow wipes the silt from the hub. There is a crest underneath: a single oak above a village gate.',
      'You know it. It is on your ring. It is the crest of the house of Vale.',
    ] },
    { id: 'floor10', title: 'Lanternrest', when: s => s.floor > 10, lines: [
      'Lanterns burn in windows under the lake. In a small schoolhouse, children recite the morning lesson.',
      'Sister Calla knows the book. Her grandmother carried the same one out of Mirefall, sixty years ago.',
      '"Is it still raining outside?" a girl asks. "Teacher says we can go home when it stops." She has been eight years old for sixty years.',
      'An old lamplighter speaks quietly. "Time stopped here the day the water came. We do not age. But those who lose hope change, and then they climb."',
    ] },
    { id: 'stage25', title: 'What the King Did', when: s => s.stage > 25, lines: [
      'After the battle, Valerian Brightmoor finds you alone on the wall. For ten years the Empire believed him dead.',
      '"The Crown sent me down to mend the gates," he says. "I saw who was living behind them, and I could not go home and be called a hero."',
      '"They told me what your grandfather took to his grave. Elden came back from a ruined future to stop the monsters. He drowned Mirefall before the first one was ever born."',
      '"But there were no monsters in Mirefall, Rowan. Not until he drowned it."',
    ] },
    { id: 'floor20', title: 'The Duchess of Mirefall', when: s => s.floor > 20, lines: [
      'Selvira lowers her blade. Behind her throne turns a second wheel, and her hands are scarred from holding it.',
      '"You have his face," she says. "Elden is dead, and still I thought he had come to drown us again."',
      '"Someone always comes back to save the world. They sink us, the drowned become monsters, the monsters ruin the world, and someone goes back again."',
      '"I never sent the monsters. I held back the water so the rest of us could stay human. One wheel is here. The other is yours."',
    ] },
    { id: 'waitWall', title: 'Two Wheels', when: s => s.floor > 20 && s.stage <= 50, lines: [
      'Both wheels must turn together, and Thornegate\'s will take time to free. Until then, the lost will keep climbing toward the wall.',
      'Selvira stays at the lower wheel. "Hold until the last wave, Commander. I will listen for your bell."',
    ] },
    { id: 'waitFloor', title: 'The Quiet Wall', when: s => s.stage > 50 && s.floor <= 20, lines: [
      'The last wave breaks. For the first time in months, no one on the wall is shouting.',
      'Then the bell rings again, far below. Whoever is ringing it is still down there. The answer is at the bottom of the Dark Lake.',
    ] },
    { id: 'ending', title: 'The End', when: s => s.stage > 50 && s.floor > 20, lines: [
      'The lake goes still, and a door of pale light opens on the water. Beyond it is a green valley, sixty years ago, and a village boy with a sword.',
      'You could step through and save everyone. That is what Elden thought. That is what they all thought.',
      'You turn your back on the door and put your hands on the wheel. Far below, Selvira takes hold of hers.',
      'Two bells ring. The gates open. The Dark Lake pours into the old channels, and the roofs of Mirefall rise into the sun.',
      'In a small schoolhouse the rain stops. The children go outside.',
      'Your father rides north without his crown. He kneels in the mud of Mirefall and asks its people what they need.',
      'The door of light closes. This time, no one goes back. Elden asked his family to guard this world. Now it means all of it.',
    ] },
  ],
};
