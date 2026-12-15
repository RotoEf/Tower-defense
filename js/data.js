// Protect the Empire — game data (all names/story are original to this project)

export const RARITIES = ['N', 'R', 'SR', 'SSR', 'EX'];
export const RARITY_MULT = { N: 1, R: 1.3, SR: 1.7, SSR: 2.2, EX: 3 };
export const RARITY_COLOR = { N: '#9aa3ad', R: '#4fa3ff', SR: '#b56cff', SSR: '#ffb431', EX: '#ff4f6d' };

// Class-up levels: choose a job at Lv5, then class up at Lv20, 35, 50.
export const JOB_PICK_LEVEL = 5;
export const CLASS_UP_LEVELS = [20, 35, 50];

// Base job stats (multiplied by rarity, level and class tier)
export const JOBS = {
  recruit:   { name: 'Rekrutan',  color: '#8d8d8d', atk: 6,  def: 2,  heal: 0, range: 320, rate: 1.0, dmgType: 'phys', splash: 0,
               tiers: ['Rekrutan'] },
  knight:    { name: 'Ksatria',   color: '#c9ced6', atk: 9,  def: 12, heal: 0, range: 110, rate: 0.9, dmgType: 'phys', splash: 0, melee: true,
               tiers: ['Ksatria', 'Ksatria Baja', 'Paladin', 'Perisai Kekaisaran'] },
  archer:    { name: 'Pemanah',   color: '#6fcf6a', atk: 10, def: 3,  heal: 0, range: 620, rate: 1.3, dmgType: 'phys', splash: 0,
               tiers: ['Pemanah', 'Penembak Jitu', 'Pemburu Elang', 'Mata Kekaisaran'] },
  mage:      { name: 'Penyihir',  color: '#ff7a3d', atk: 14, def: 2,  heal: 0, range: 520, rate: 0.6, dmgType: 'magic', splash: 55,
               tiers: ['Penyihir', 'Penyihir Api-Petir', 'Arkanis', 'Penguasa Badai'] },
  healer:    { name: 'Penyembuh', color: '#7fe6ff', atk: 4,  def: 4,  heal: 6, range: 400, rate: 0.8, dmgType: 'magic', splash: 0,
               tiers: ['Penyembuh', 'Pendeta', 'Santa Cahaya', 'Suara Solenne'] },
  commander: { name: 'Komandan',  color: '#ffd84f', atk: 7,  def: 6,  heal: 0, range: 450, rate: 0.9, dmgType: 'phys', splash: 0,
               tiers: ['Komandan', 'Komandan Medan', 'Jenderal', 'Marsekal Kekaisaran'] },
};
export const PICKABLE_JOBS = ['knight', 'archer', 'mage', 'healer'];
export const TIER_MULT = [1, 1.4, 1.85, 2.4];

// Commander traits (renamed originals of the concept's totem/buffer skills)
export const COMMANDER_TRAITS = [
  { id: 'warBanner',    name: 'Panji Perang Lv.1',   desc: '+5% serangan semua sekutu di party' },
  { id: 'shieldBanner', name: 'Panji Perisai Lv.1',  desc: '+5% pertahanan semua sekutu di party' },
  { id: 'loudVoice',    name: 'Suara Lantang',       desc: 'Semua efek panji Komandan naik 1 level (+5% lagi)' },
  { id: 'steadfast',    name: 'Kehadiran Teguh',     desc: 'Sekutu kebal rasa takut (menangkal Lolongan Teror)' },
  { id: 'grandOrder',   name: 'Perintah Agung',      desc: 'Skill aktif: semua pasukan tembok +50% kecepatan serang selama 8 detik' },
];

// Party synergies: bonus for the whole team based on job mix
export function computeSynergies(heroes) {
  const count = j => heroes.filter(h => h.job === j).length;
  const k = count('knight');
  const out = [];
  if (k >= 5) out.push({ id: 'bulwark', name: 'Benteng Hidup', desc: '5 Ksatria: +90% pertahanan fisik', physDef: 0.9 });
  else if (k >= 4) out.push({ id: 'ironwall', name: 'Tembok Besi', desc: '4 Ksatria: +50% pertahanan fisik', physDef: 0.5 });
  else if (k >= 2) out.push({ id: 'twinShield', name: 'Perisai Kembar', desc: '2 Ksatria: +20% pertahanan fisik', physDef: 0.2 });
  if (count('commander') >= 1 && k >= 2 && count('healer') >= 1 && count('mage') >= 1)
    out.push({ id: 'guardOath', name: 'Sumpah Garda', desc: 'Komandan + 2 Ksatria + Penyembuh + Penyihir: moral tidak goyah (kebal teror), +10% serangan', fearImmune: true, atk: 0.1 });
  if (count('archer') >= 3) out.push({ id: 'arrowRain', name: 'Hujan Anak Panah', desc: '3 Pemanah: +25% kecepatan serang', rate: 0.25 });
  if (count('mage') >= 2) out.push({ id: 'arcaneCircle', name: 'Lingkar Arkana', desc: '2 Penyihir: +30% area ledakan sihir', splash: 0.3 });
  const cmd = heroes.find(h => h.job === 'commander');
  if (cmd) {
    const lvl = cmd.traits?.includes('loudVoice') ? 2 : 1;
    out.push({ id: 'banners', name: `Panji Komandan Lv.${lvl}`, desc: `+${5 * lvl}% serangan & pertahanan`, atk: 0.05 * lvl, def: 0.05 * lvl, fearImmune: cmd.traits?.includes('steadfast') });
  }
  return out;
}

export const ENEMIES = {
  webRunner:   { name: 'Penyerbu Jaring',   hp: 30,  atk: 6,  speed: 52, physRes: 0,    magRes: 0,   r: 11, color: '#3b3b44', xp: 2 },
  webBreaker:  { name: 'Pendobrak Jaring',  hp: 70,  atk: 16, speed: 34, physRes: 0.1,  magRes: 0,   r: 15, color: '#5a2a2a', xp: 4 },
  hollowMail:  { name: 'Zirah Hampa',       hp: 90,  atk: 12, speed: 28, physRes: 0.7,  magRes: 0,   r: 15, color: '#7b8794', xp: 6 },
  bogBat:      { name: 'Kelelawar Rawa',    hp: 22,  atk: 5,  speed: 80, physRes: 0,    magRes: 0.2, r: 9,  color: '#6b3fa0', xp: 3, flying: true },
  // Elites / bosses
  ashwebQueen: { name: 'Ratu Jaring Abu',   hp: 2400, atk: 45, speed: 18, physRes: 0.3, magRes: 0.3, r: 34, color: '#1b1b1b', xp: 120, boss: true },
  hollowKing:  { name: 'Raja Zirah Hampa',  hp: 3200, atk: 55, speed: 16, physRes: 0.8, magRes: 0,   r: 34, color: '#9aa6b5', xp: 150, boss: true },
  mireWyvern:  { name: 'Wyvern Rawa',       hp: 3000, atk: 50, speed: 30, physRes: 0.2, magRes: 0.3, r: 32, color: '#3e7a5c', xp: 160, boss: true, flying: true },
};

// Dark events and blessings of the goddess Solenne
export const DARK_EVENTS = [
  { id: 'brood', name: 'Sarang Bertelur', desc: 'Monster berkembang biak: jumlah musuh +40%.' },
  { id: 'nightRaid', name: 'Serbuan Malam', desc: 'Serangan di malam hari: jangkauan pasukan -35%.' },
  { id: 'terror', name: 'Lolongan Teror', desc: 'Pasukan ketakutan: kecepatan serang -30% (kecuali kebal teror).' },
];
export const BLESSINGS = [
  { id: 'narrowFront', name: 'Front Sempit', desc: 'Musuh hanya datang dari satu jalur sempit dan jumlahnya -25%.' },
  { id: 'owlSight', name: 'Mata Burung Hantu', desc: 'Penglihatan malam: jangkauan +20% dan meniadakan penalti malam.' },
  { id: 'solenneGrace', name: 'Restu Solenne', desc: 'Tembok mendapat +30% HP dan regenerasi kecil.' },
];

// Stage definitions. Stage 0 = tutorial. Every 5th stage is a boss stage ("Gelombang Pasang").
export function stageDef(n) {
  if (n === 0) {
    return {
      n, name: 'Stage 0 — Pos Depan Thornegate', tutorial: true, survive: 40,
      intro: 'Ratu Jaring Abu (Lv. 77) memimpin ratusan laba-laba. Kita tidak bisa menang di sini. Tahan 40 detik lalu mundur ke benteng utama!',
      spawns: [{ type: 'webRunner', count: 140, every: 0.28 }, { type: 'webBreaker', count: 30, every: 1.3 }, { type: 'ashwebQueen', count: 1, delay: 6, scale: 3 }],
      scale: 1.4,
    };
  }
  const boss = n % 5 === 0;
  const scale = Math.pow(1.16, n - 1);
  const spawns = [];
  const base = 14 + n * 3;
  if (n === 1) spawns.push({ type: 'webRunner', count: base, every: 1.0 }, { type: 'webBreaker', count: 4, every: 5 });
  else if (n === 2) spawns.push({ type: 'webRunner', count: base, every: 0.9 }, { type: 'hollowMail', count: 8, every: 3.5 });
  else if (n === 3) spawns.push({ type: 'webRunner', count: base * 2, every: 0.45 }, { type: 'webBreaker', count: 8, every: 3 });
  else if (n === 4) spawns.push({ type: 'webRunner', count: base, every: 0.9 }, { type: 'bogBat', count: 16, every: 1.6 });
  else {
    const pool = ['webRunner', 'webBreaker', 'hollowMail', 'bogBat'];
    for (const t of pool) spawns.push({ type: t, count: Math.round(base / (t === 'webRunner' ? 1 : 3)), every: t === 'webRunner' ? 0.8 : 2.6 });
  }
  let bossName = null;
  if (boss) {
    const bosses = ['ashwebQueen', 'hollowKing', 'mireWyvern'];
    const b = bosses[(n / 5 - 1) % bosses.length];
    bossName = ENEMIES[b].name;
    spawns.push({ type: b, count: 1, delay: 12 });
  }
  const names = { 1: 'Gelombang Pertama', 2: 'Zirah yang Berjalan', 3: 'Lautan Laba-laba', 4: 'Sayap di Atas Rawa', 5: 'Gelombang Pasang: Kembalinya Sang Ratu' };
  return {
    n, boss, scale, spawns, bossName,
    name: `Stage ${n} — ${names[n] || (boss ? 'Gelombang Pasang: ' + bossName : 'Pertahanan Thornegate')}`,
    intro: boss ? `BOSS STAGE (Gelombang Pasang)! ${bossName} memimpin legiun.` :
      n === 2 ? 'Zirah Hampa kebal serangan fisik. Pakai Penyihir (sihir) atau Jebakan Lubang!' :
      n === 4 ? 'Kelelawar Rawa terbang: Ksatria tidak bisa memukulnya, Jebakan tidak berefek.' : 'Tahan semua gelombang.',
  };
}
export const MAX_STAGE = 50;

// Dungeon under the Gloomwater Lake (expedition at night between waves)
export const DUNGEON_FLOORS = 10;
export function floorDef(f) {
  const names = ['Gerbang Berlumut', 'Lorong Akar', 'Aula Tenggelam', 'Pasar Hantu', 'Menara Terbalik',
                 'Kapel Berkarat', 'Taman Karang', 'Penjara Arus', 'Istana Mirefall', 'Singgasana Selvira'];
  return { f, name: `Lantai B${f} — ${names[f - 1]}`, power: Math.round(70 * Math.pow(1.3, f - 1)), boss: f === DUNGEON_FLOORS };
}

// Starting roster
export const STARTING_HEROES = [
  { name: 'Rowan Vale', rarity: 'SSR', job: 'commander', level: 1, traits: ['warBanner', 'shieldBanner', 'loudVoice', 'steadfast', 'grandOrder'] },
  { name: 'Brannoc', rarity: 'R', job: 'knight', level: 3 },
  { name: 'Ilsa Thorne', rarity: 'SR', job: 'knight', level: 2 },
  { name: 'Merrow', rarity: 'SR', job: 'mage', level: 2 },
  { name: 'Suster Calla', rarity: 'R', job: 'healer', level: 2 },
  { name: 'Pip', rarity: 'N', job: 'archer', level: 4 },
  { name: 'Tamsin', rarity: 'N', job: 'recruit', level: 3 },
  { name: 'Oskar', rarity: 'N', job: 'recruit', level: 2 },
];
export const NAME_POOL = ['Edda', 'Corvin', 'Lysa', 'Hobb', 'Nell', 'Garrick', 'Wren', 'Dace', 'Mira', 'Tobin', 'Yara', 'Fenn',
  'Bastian', 'Rook', 'Isolde', 'Kestrel', 'Marek', 'Saffi', 'Torva', 'Aldo', 'Briar', 'Juno', 'Cass', 'Odile'];

export const STORY = {
  intro: [
    'Tahun 412 Kalender Matahari, bulan ketiga.',
    'Thornegate — kota benteng di perbatasan selatan Kekaisaran Aurelion — adalah satu-satunya tembok antara manusia dan gerombolan monster dari rawa selatan.',
    'Di bawah Danau Kelam tertidur Mirefall, kerajaan yang tenggelam. Dari sanalah Duchess Selvira, Sang Ratu Tenggelam, mengirim monster tanpa henti.',
    'Kamu adalah Komandan Rowan Vale, baru tiba di pos depan Thornegate... tepat saat Gerombolan Jaring Abu menyerang.',
  ],
  afterTutorial: [
    'Pos depan jatuh, tapi pasukanmu selamat sampai ke tembok utama Thornegate.',
    'Selama Gelombang Pasang terus datang, tembok harus dijaga. Tapi selama Selvira hidup, gelombang tak akan berhenti.',
    'Setiap malam, kirim party terbaikmu menembus dungeon di bawah Danau Kelam — tapi jangan sampai tembok kosong.',
  ],
  ending: [
    'Singgasana Selvira runtuh ke dasar danau. Air Danau Kelam perlahan menjadi jernih.',
    'Gelombang monster berhenti. Thornegate — dan Kekaisaran — terselamatkan.',
  ],
};
