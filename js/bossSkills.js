// Boss skills (review "PTE-Skill-Bos" spec 1.0): every boss gets three telegraphed actions on top of its old trait.
//  A and B run on timers (first cast from `openers`, then the cooldown counts from the end of the cast).
//  C is queued once when the boss first drops to 40% HP or less.
// Every action shows a warning (HUD text + marks + countdown) and can be answered by the player.
// "Break points" while the warning runs: basic hit / tower / golem = 1, hero ultimate = 2 per cast, cannon = 3.

export const BREAK_PTS = { basic: 1, tower: 1, golem: 1, ult: 2, cannon: 3 };

export const BOSS_SKILLS = {
  ashwebQueen: {
    accent: '#cf82ff', line: 'Who rang the bell above my nest?', openers: { 5: { A: 9, B: 18 }, 40: { A: 18, B: 9 } },
    A: { name: 'Silk Spindle', hud: 'CUT THE SILK', warn: 3.5, cd: 24, pts: 2, tip: 'Hit the queen twice (a cannon shot is enough) or the fastest archer loses 40% attack speed for 4s.' },
    B: { name: 'Venom Loom', hud: 'TRAP THE VENOM', warn: 3.2, cd: 26, tip: 'Dig a Pit Trap over a green mark to soak it, or freeze the queen.' },
    C: { name: 'Royal Molt', hud: 'BREAK THE SHELL', warn: 4, pts: 4, tip: '4 hits on the queen before the shell closes, or she gets an 8% HP shield.' },
    exp: {
      A: { name: 'Silk Spindle', hud: 'GUARD THE MARKED', tip: 'Guard with the marked hero, or its next turn is delayed.' },
      B: { name: 'Venom Loom', hud: 'GUARD THE MARKED', tip: 'Guard with the marked heroes, or they are poisoned.' },
      C: { name: 'Royal Molt', hud: 'ATTACK x2', tip: '2 Attacks on the queen stop her shell.' },
    },
  },
  goblinWarlord: {
    accent: '#ffb347', line: 'Bring me the gate. Hinges and all.', openers: { 10: { A: 6, B: 15 }, 45: { A: 15, B: 6 } },
    A: { name: 'Powder Cart', hud: 'STOP THE CART', warn: 4, cd: 22, pts: 3, tip: '3 hits on the Warchief stop the cart. Otherwise it blows up a barricade (or the wall).' },
    B: { name: 'Shield Parade', hud: 'DROP THE FLAG', warn: 3, cd: 21, tip: 'Kill the flag bearer: the goblins behind it take half damage while it lives.' },
    C: { name: 'Last Salvo', hud: 'THIN THEIR RANKS', warn: 4.5, tip: 'Every goblin you kill during the warning removes one cannonball.' },
    exp: {
      A: { name: 'Powder Cart', hud: 'GUARD THE MARKED', tip: 'The sturdiest hero is the target. Guard to soften it.' },
      B: { name: 'Shield Parade', hud: 'KILL THE BEARER', tip: 'Kill the marked guard or the Warchief takes 35% less damage.' },
      C: { name: 'Last Salvo', hud: 'THIN THEIR RANKS', tip: 'Every guard you kill removes one cannonball.' },
    },
  },
  werewolfAlpha: {
    accent: '#c9c9d6', line: 'Only one of us casts a shadow.', openers: { 15: { A: 6, B: 14 }, 50: { A: 14, B: 6 } },
    A: { name: 'Scent of Prey', hud: 'STOP THE HUNT', warn: 3, cd: 18, tip: 'Root Greymane or catch him in a Pit Trap, or he pounces on your weakest knight.' },
    B: { name: 'Pack Relay', hud: 'SPLIT THE PACK', warn: 3.5, cd: 23, tip: 'Kill one of the two marked wolves.' },
    C: { name: 'False Moon', hud: 'MARK THE CRESCENT', warn: 4, tip: 'Tap the real Greymane (the one with the crescent) and keep him marked for 1s.' },
    exp: {
      A: { name: 'Scent of Prey', hud: 'GUARD THE MARKED', tip: 'He hunts the weakest hero. Guard to soften it.' },
      B: { name: 'Pack Relay', hud: 'SPLIT THE PACK', tip: 'Kill one marked wolf or both act early.' },
      C: { name: 'False Moon', hud: 'HIT THE REAL ONE', tip: 'One Attack on Greymane breaks the illusion.' },
    },
  },
  boneBishop: {
    accent: '#b06bff', line: 'What the lake keeps, I can recall.', openers: { 20: { A: 7, B: 17 } },
    A: { name: 'Soul Tithe', hud: 'SPEND OR DEFEND', warn: 3.4, cd: 24, pts: 2, tip: 'Fire the marked heroes\' ultimates, or hit the Bishop twice.' },
    B: { name: 'Ossuary Mark', hud: 'WATCH THE SKULLS', warn: 3, cd: 23, tip: 'Kill the marked undead now, or wait: for 4s their death hurts the wall.' },
    C: { name: 'Silent Cathedral', hud: 'BREAK THE ORGAN', warn: 4, pts: 4, tip: '4 hits on the Bishop, or healing is halved for 6s.' },
    exp: {
      A: { name: 'Soul Tithe', hud: 'SPEND OR DEFEND', tip: 'The marked heroes lose ultimate charge unless they use it or Guard.' },
      B: { name: 'Ossuary Mark', hud: 'WATCH THE SKULLS', tip: 'Kill the marked minions first, or wait until the mark fades.' },
      C: { name: 'Silent Cathedral', hud: 'ATTACK x2', tip: '2 Attacks on the Bishop stop the curse.' },
    },
  },
  vampireCount: {
    accent: '#ff4060', line: 'A debt survives its debtor.', openers: { 25: { A: 7, B: 16 } },
    A: { name: 'Blood Pact', hud: 'SEVER THE PACT', warn: 4, cd: 23, tip: 'Kill the servant tied to Corvane before he sacrifices it for a shield.' },
    B: { name: 'Velvet Mist', hud: 'LIGHT THE MIST', warn: 3.5, cd: 21, pts: 2, tip: 'A magic hit, Calla\'s ultimate or 2 hits clear the mist. Otherwise physical damage drops to 45%.' },
    C: { name: 'Crimson Chalice', hud: 'SHATTER THE CUP', warn: 4, pts: 4, tip: '4 hits shatter the cup, or it drains the wall to heal him.' },
    exp: {
      A: { name: 'Blood Pact', hud: 'SEVER THE PACT', tip: 'Kill the marked servant first.' },
      B: { name: 'Velvet Mist', hud: 'MAGIC OR ATTACK x2', tip: 'One magic hit or 2 Attacks on Corvane clear the mist.' },
      C: { name: 'Crimson Chalice', hud: 'GUARD THE MARKED', tip: 'The two healthiest heroes are drained. Guard to soften it.' },
    },
  },
  mireWyvern: {
    accent: '#ff7a2a', line: 'This was our nesting ground.', openers: { 30: { A: 6, B: 15 } },
    A: { name: 'Crosswind', hud: 'CUT THE GUST', warn: 3, cd: 20, pts: 3, tip: '3 hits on the Wyvern, or ranged heroes lose 20% range for 4s.' },
    B: { name: 'Cinder Trail', hud: 'COVER THE LANE', warn: 3.6, cd: 23, tip: 'A barricade or golem in the burning lane halves the fire. A freeze cancels it.' },
    C: { name: 'Skyfall Dive', hud: 'BREAK THE DIVE', warn: 4.2, pts: 4, tip: '4 hits stop the dive: it lands for 4s and takes 15% more damage.' },
    exp: {
      A: { name: 'Crosswind', hud: 'GUARD THE MARKED', tip: 'The two fastest heroes are pushed back unless they Guard.' },
      B: { name: 'Cinder Trail', hud: 'GUARD THE MARKED', tip: 'The two sturdiest heroes are burned unless they Guard.' },
      C: { name: 'Skyfall Dive', hud: 'ATTACK x2', tip: '2 Attacks force it to land and take more damage.' },
    },
  },
  runeGolem: {
    accent: '#5ad1ff', line: 'The chains turn. The water rises.', openers: { 35: { A: 6, B: 15 } },
    A: { name: 'Fault Line', hud: 'BREAK THE FAULT', warn: 3.5, cd: 22, pts: 3, tip: '3 hits on the Golem stop the crack before it reaches the gate.' },
    B: { name: 'Prism Shift', hud: 'USE PHYSICAL', warn: 2.8, cd: 22, tip: 'For 6s it resists magic and is weak to arrows, cannon and blades.' },
    C: { name: 'Core Rupture', hud: 'HIT THE CORE', warn: 5, pts: 5, tip: 'The core is open (no magic resist). 5 hits overload it.' },
    exp: {
      A: { name: 'Fault Line', hud: 'GUARD THE MARKED', tip: 'The sturdiest hero is the target. Guard to soften it.' },
      B: { name: 'Prism Shift', hud: 'USE PHYSICAL', tip: 'Magic resist up, physical resist down for 2 turns.' },
      C: { name: 'Core Rupture', hud: 'ATTACK x2', tip: '2 Attacks overload the core.' },
    },
  },
  selvira: {
    accent: '#4fe0ff', line: 'Two bells. Let the children cross.',
    exp: {
      A: { name: 'Salt Debt', hud: 'SPEND MP OR GUARD', tip: 'The marked heroes lose 8 MP unless they use a skill or Guard.' },
      B: { name: 'Mirror Court', hud: 'ATTACK x2', tip: '2 Attacks on Selvira break the mirror. Each ultimate you fire makes it hurt more.' },
      C: { name: 'Bells of Two Shores', hud: 'ATTACK + GUARD', tip: 'One Attack on Selvira and one Guard answer both bells.' },
    },
  },
};

// Expedition schedule by the boss's own turn number: 2/5/8 = new actions, 3/6/9 = old Rage / Drowning Tide.
export function expSlot(turn, hpRatio) {
  const low = hpRatio <= 0.4;
  if (turn % 3 === 0) return 'rage';
  if (turn <= 9) {
    if (turn === 2) return 'A';
    if (turn === 5) return low ? 'C' : 'B';
    if (turn === 8) return low ? 'B' : 'C';
    return null;
  }
  const k = (turn - 9) % 6;
  return k === 2 ? 'A' : k === 5 ? 'B' : null;
}
