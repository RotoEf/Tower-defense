// Protect the Empire — 25 hero designs (all names original to this project)
//
// Every hero has:
//  - attack:  basic attack (name, desc, fx)
//  - ult:     ultimate attack (name, desc, fx)
//  - ups:     4 class steps: job pick at Lv5, class-ups at Lv20 / 35 / 50.
//             Each step names the new class and ADDS effects: `atk` items are
//             appended to the basic attack, `ult` items to the ultimate.
//  - look:    English art prompt used to generate the sprite (assets/heroes/<id>.png)
//
// fx items are drawn by js/fx.js. Types:
//  proj  { shape, color, size, speed, trail, arc, count, spread, pierce }
//        shapes: arrow, bolt, bullet, orb, bomb, knife, spear, note, rock, star, feather, card, flask, hammer
//  slash { color, size, count }      melee arc on the first target
//  beam  { color, width }            straight beam to the target
//  boom  { color, r }                explosion at the target
//  chain { color, n }                lightning jumps to n more enemies
//  ring  { color, r }                shockwave ring at the target
//  rain  { shape, color, n, r }      projectiles falling on the target area
//  pillar{ color, w }                column of light/fire from the sky
//  meteor{ color, r }                big falling rock + explosion
//  heal  { color, n }                healing sparkles on the wall/allies
//  aura  { color, r }                glow around the hero (buff)
//  burst { color, n }                particle burst at the target
//  dot   { color }                   lingering burn / poison particles
//  freeze{ color }                   ice crystals on the target
//  summon{ shape, color, n }         spirits flying from the hero (wolf, sword, bird, wisp)
//  zone  { color, r }                lingering ground circle (trap, field)

export const HEROES = [
  // ───────────────────────────── EX ─────────────────────────────
  {
    id: 'valerian', name: 'Valerian Brightmoor', rarity: 'EX', job: 'knight', weapon: 'Greatsword', element: 'Light',
    title: 'Dawn Blade of the Empire', color: '#ffd76a',
    bio: 'A legendary Aurelion knight thought dead for 10 years at the Dark Lake. He returns to Thornegate with a sword that drinks the sunlight.',
    look: 'tall heroic knight in ornate white-gold plate armor with a sun emblem, flowing crimson cape, holding a huge glowing golden greatsword, short silver hair',
    attack: { name: 'Dawn Slash', desc: 'A greatsword slash that leaves a golden trail of light.',
      fx: [{ t: 'slash', color: '#ffe9a0', size: 60, count: 1 }, { t: 'burst', color: '#ffd76a', n: 10 }] },
    ult: { name: 'Unsetting Sun', desc: 'Valerian plants his sword in the ground; a pillar of sunlight strikes the whole front line and burns creatures of darkness.',
      fx: [{ t: 'aura', color: '#ffd76a', r: 60 }, { t: 'pillar', color: '#fff1b0', w: 90 }, { t: 'ring', color: '#ffd76a', r: 220 }, { t: 'burst', color: '#ffffff', n: 40 }] },
    ups: [
      { lv: 5, cls: 'Dawn Knight', name: 'Radiant Blade', desc: 'Each slash sends out a short wave of light that pierces 1 enemy behind.',
        atk: [{ t: 'proj', shape: 'star', color: '#ffe9a0', size: 10, speed: 700, pierce: 1 }] },
      { lv: 20, cls: 'Sun Paladin', name: 'Double Slash', desc: 'Every attack slashes twice.',
        atk: [{ t: 'slash', color: '#fff6cf', size: 70, count: 2 }] },
      { lv: 35, cls: 'Dawn Guardian', name: 'Solar Burst', desc: 'Every 3rd attack bursts into golden sparks (small area).',
        atk: [{ t: 'boom', color: '#ffb431', r: 55 }] },
      { lv: 50, cls: 'Dawn Blade of the Empire', name: 'Eternal Dawn', desc: 'The ultimate calls down 3 sun pillars at once; basic slashes set enemies ablaze.',
        atk: [{ t: 'dot', color: '#ffb431' }], ult: [{ t: 'pillar', color: '#ffd76a', w: 60 }, { t: 'pillar', color: '#ffd76a', w: 60 }] },
    ],
  },
  {
    id: 'morwen', name: 'Morwen Duskveil', rarity: 'EX', job: 'mage', weapon: 'Star staff', element: 'Star/Void',
    title: 'Defector Mage of Mirefall Palace', color: '#9b8cff',
    bio: 'A former court mage of Mirefall. She knows Duchess Selvira\'s secrets and chose to stand on Thornegate\'s wall to atone.',
    look: 'elegant sorceress with long silver-lavender hair, dark navy robe embroidered with constellations, crescent moon circlet, holding a staff topped with a floating star crystal',
    attack: { name: 'Star Shard', desc: 'Fires a purple star shard that bursts on impact.',
      fx: [{ t: 'proj', shape: 'star', color: '#c7b8ff', size: 9, speed: 520, trail: '#7a5cff' }, { t: 'burst', color: '#9b8cff', n: 12 }] },
    ult: { name: 'Constellation Rain', desc: 'The night sky opens; dozens of stars rain down over a wide area.',
      fx: [{ t: 'aura', color: '#7a5cff', r: 70 }, { t: 'rain', shape: 'star', color: '#d9ceff', n: 28, r: 200 }, { t: 'boom', color: '#7a5cff', r: 120 }] },
    ups: [
      { lv: 5, cls: 'Star Mage', name: 'Twin Stars', desc: 'Fires 2 star shards at once.',
        atk: [{ t: 'proj', shape: 'star', color: '#c7b8ff', size: 7, speed: 560, spread: 18 }] },
      { lv: 20, cls: 'Astromancy', name: 'Void Gravity', desc: 'The blast pulls enemies into its center (void circle).',
        atk: [{ t: 'zone', color: '#3a2a7a', r: 50 }] },
      { lv: 35, cls: 'Keeper of Constellations', name: 'Orbit Ring', desc: '3 small stars orbit Morwen and shoot with her.',
        atk: [{ t: 'aura', color: '#9b8cff', r: 40 }, { t: 'proj', shape: 'orb', color: '#e6dcff', size: 5, speed: 600, count: 3, spread: 30 }] },
      { lv: 50, cls: 'Queen of the Night Sky', name: 'Supernova', desc: 'Constellation Rain ends with one giant star meteor.',
        ult: [{ t: 'meteor', color: '#b6a4ff', r: 160 }] },
    ],
  },

  // ───────────────────────────── SSR ─────────────────────────────
  {
    id: 'rowan', name: 'Rowan Vale', rarity: 'SSR', job: 'commander', weapon: 'Sword & banner', element: 'Command',
    title: 'Commander of Thornegate', color: '#ffd84f',
    bio: 'Grandchild of the hero-king Elden and Thornegate\'s new commander. Not the strongest fighter, but every soldier stands taller when his banner flies.',
    look: 'young military commander with dark brown hair, blue-and-gold officer coat over steel breastplate, holding a sword and a tall banner with a golden tower emblem',
    attack: { name: 'Fire Order', desc: 'Raises his sword; a guard\'s musket shot strikes the target.',
      fx: [{ t: 'proj', shape: 'bullet', color: '#fff3a0', size: 4, speed: 900, trail: '#ffd84f' }, { t: 'burst', color: '#ffd84f', n: 6 }] },
    ult: { name: 'Grand Order', desc: 'The banner flies: all wall troops +50% attack speed, and a musket volley hits every enemy in front.',
      fx: [{ t: 'aura', color: '#ffd84f', r: 90 }, { t: 'rain', shape: 'bullet', color: '#fff3a0', n: 20, r: 180 }, { t: 'heal', color: '#ffd84f', n: 16 }] },
    ups: [
      { lv: 5, cls: 'Commander', name: 'War Banner', desc: 'Golden banner aura: nearby allies +5% attack.',
        atk: [{ t: 'aura', color: '#ffd84f', r: 50 }] },
      { lv: 20, cls: 'Field Commander', name: 'Double Volley', desc: 'Two guards fire together.',
        atk: [{ t: 'proj', shape: 'bullet', color: '#fff3a0', size: 4, speed: 900, spread: 10 }] },
      { lv: 35, cls: 'General', name: 'Called Cannon', desc: 'Every 4th attack calls a cannonball from the wall.',
        atk: [{ t: 'proj', shape: 'bomb', color: '#333', size: 9, speed: 420, arc: true }, { t: 'boom', color: '#ff8a3d', r: 50 }] },
      { lv: 50, cls: 'Imperial Marshal', name: 'Will of the Empire', desc: 'Grand Order also heals the wall and fires a cannon barrage.',
        ult: [{ t: 'rain', shape: 'bomb', color: '#333', n: 8, r: 200 }, { t: 'boom', color: '#ff8a3d', r: 140 }] },
    ],
  },
  {
    id: 'gideon', name: 'Gideon Holt', rarity: 'SSR', job: 'archer', weapon: 'Long rifle', element: 'Gunpowder',
    title: 'Sharpshooter of the North Fort', color: '#ff9b4a',
    bio: 'A veteran sharpshooter with a home-built rifle. He says he never misses, he just "delays the hit".',
    look: 'grizzled rifleman with eyepatch and stubble, long brown leather coat, tricorne hat, bandolier of bullets, aiming a long ornate flintlock rifle',
    attack: { name: 'Thunder Round', desc: 'Very long-range shots with a fiery muzzle flash.',
      fx: [{ t: 'burst', color: '#ffcf70', n: 6, at: 'hero' }, { t: 'proj', shape: 'bullet', color: '#fff0c0', size: 4, speed: 1300, trail: '#ff9b4a' }, { t: 'burst', color: '#ff9b4a', n: 8 }] },
    ult: { name: 'One Bullet, One King', desc: 'Aims for 2 seconds, then fires a giant round that pierces every enemy in a line.',
      fx: [{ t: 'aura', color: '#ff6a2a', r: 40 }, { t: 'beam', color: '#ffb36a', width: 14 }, { t: 'proj', shape: 'bullet', color: '#ffffff', size: 10, speed: 1600, pierce: 99 }, { t: 'boom', color: '#ff6a2a', r: 70 }] },
    ups: [
      { lv: 5, cls: 'Gunner', name: 'Piercing Round', desc: 'Bullets pierce 1 extra enemy.', atk: [{ t: 'proj', shape: 'bullet', color: '#fff0c0', size: 3, speed: 1300, pierce: 1 }] },
      { lv: 20, cls: 'Sharpshooter', name: 'Weak Spot', desc: 'Critical chance: a red aim mark appears with a small blast.', atk: [{ t: 'ring', color: '#ff3a3a', r: 30 }] },
      { lv: 35, cls: 'Headhunter', name: 'Fire Round', desc: 'Bullets set enemies on fire.', atk: [{ t: 'dot', color: '#ff7a3d' }] },
      { lv: 50, cls: 'Eye of the Empire', name: 'Hand Cannon Round', desc: 'The ultimate explodes on every enemy it pierces.', ult: [{ t: 'chain', color: '#ff9b4a', n: 5 }, { t: 'boom', color: '#ffcf70', r: 110 }] },
    ],
  },
  {
    id: 'liora', name: 'Liora Vey', rarity: 'SSR', job: 'healer', weapon: 'Holy bell', element: 'Holy',
    title: 'Bell Saint of Solenne', color: '#9ff0ff',
    bio: 'A young priestess who hears the goddess Solenne. Her bell calms soldiers and frightens the creatures of the Dark Lake.',
    look: 'gentle young priestess with long pale blonde braid, white and sky-blue vestments with silver trim, holding a large ornate holy bell staff, soft halo glow',
    attack: { name: 'Holy Chime', desc: 'A holy sound wave that hurts monsters and slightly restores the wall.',
      fx: [{ t: 'ring', color: '#bff6ff', r: 40 }, { t: 'proj', shape: 'note', color: '#dffaff', size: 8, speed: 450 }, { t: 'heal', color: '#9ff0ff', n: 4 }] },
    ult: { name: 'Solenne\'s Dawn Song', desc: 'The bell rings three times: the wall heals greatly and all allies are fear-immune for 10 seconds.',
      fx: [{ t: 'aura', color: '#ffffff', r: 100 }, { t: 'heal', color: '#9ff0ff', n: 40 }, { t: 'ring', color: '#bff6ff', r: 260 }] },
    ups: [
      { lv: 5, cls: 'Healer', name: 'Light Blessing', desc: 'Each chime heals the weakest ally.', atk: [{ t: 'heal', color: '#bff6ff', n: 6 }] },
      { lv: 20, cls: 'Bell Priestess', name: 'Echo', desc: 'The sound wave bounces to 2 more enemies.', atk: [{ t: 'chain', color: '#bff6ff', n: 2 }] },
      { lv: 35, cls: 'Saint of Light', name: 'Prayer Shield', desc: 'Allies gain a thin shield of light.', atk: [{ t: 'aura', color: '#e6fbff', r: 55 }] },
      { lv: 50, cls: 'Voice of Solenne', name: 'Bell of Revival', desc: 'The ultimate revives 1 fallen hero and calls down a pillar of light.', ult: [{ t: 'pillar', color: '#e6fbff', w: 70 }] },
    ],
  },
  {
    id: 'draven', name: 'Draven Kross', rarity: 'SSR', job: 'mage', weapon: 'Alchemy bombs', element: 'Fire/Explosion',
    title: 'Mad Alchemist of the Lower Workshop', color: '#ff6a2a',
    bio: 'An alchemist expelled from the academy for blowing up three towers. Thornegate needs exactly people like him.',
    look: 'wild-haired alchemist with brass goggles, soot-stained leather apron over red coat, belts full of glowing potion bombs, holding a lit round bomb with a big grin',
    attack: { name: 'Bomb Toss', desc: 'Lobs an arcing alchemy bomb that explodes in a small area.',
      fx: [{ t: 'proj', shape: 'bomb', color: '#2b2b2b', size: 8, speed: 380, arc: true }, { t: 'boom', color: '#ff6a2a', r: 50 }] },
    ult: { name: 'Fireworks Party', desc: 'Throws the whole bag: a dozen bombs fall in a row along the lane.',
      fx: [{ t: 'rain', shape: 'bomb', color: '#2b2b2b', n: 14, r: 220 }, { t: 'boom', color: '#ff6a2a', r: 150 }, { t: 'burst', color: '#ffe066', n: 50 }] },
    ups: [
      { lv: 5, cls: 'Bomber', name: 'Short Fuse', desc: 'Bigger explosions.', atk: [{ t: 'boom', color: '#ffb431', r: 70 }] },
      { lv: 20, cls: 'Fire Alchemist', name: 'Liquid Fire', desc: 'Explosions leave pools of fire.', atk: [{ t: 'zone', color: '#ff4a1a', r: 50 }, { t: 'dot', color: '#ff7a3d' }] },
      { lv: 35, cls: 'Demolition Expert', name: 'Cluster Bomb', desc: 'Bombs split into 3 small bombs.', atk: [{ t: 'rain', shape: 'bomb', color: '#2b2b2b', n: 3, r: 60 }] },
      { lv: 50, cls: 'Gunpowder King', name: 'Sun Bomb', desc: 'Fireworks Party ends with one giant bomb.', ult: [{ t: 'meteor', color: '#ff6a2a', r: 180 }] },
    ],
  },
  {
    id: 'sable', name: 'Sable', rarity: 'SSR', job: 'archer', weapon: 'Throwing knives', element: 'Shadow',
    title: 'Leader of the Night Veil', color: '#b06cff',
    bio: 'Leader of the Night Veil scout squad. Nobody knows her real name; all anyone sees are her knives.',
    look: 'slim hooded rogue with a black face veil, dark purple leather armor, violet eyes, twin daggers and a fan of throwing knives in hand, tattered scarf',
    attack: { name: 'Silent Knives', desc: 'Throws 2 fast knives in a row.',
      fx: [{ t: 'proj', shape: 'knife', color: '#d9c2ff', size: 7, speed: 900, count: 2, spread: 6 }, { t: 'burst', color: '#6a3fa0', n: 5 }] },
    ult: { name: 'Dance of a Thousand Shadows', desc: 'Sable vanishes; her shadows strike every enemy on screen.',
      fx: [{ t: 'aura', color: '#3a1f5c', r: 60 }, { t: 'summon', shape: 'wisp', color: '#b06cff', n: 8 }, { t: 'slash', color: '#d9c2ff', size: 50, count: 6 }] },
    ups: [
      { lv: 5, cls: 'Scout', name: 'Purple Poison', desc: 'Poisoned knives.', atk: [{ t: 'dot', color: '#8f4fff' }] },
      { lv: 20, cls: 'Silent Assassin', name: 'Knife Fan', desc: 'Throws 4 knives at once in a spread.', atk: [{ t: 'proj', shape: 'knife', color: '#d9c2ff', size: 6, speed: 900, count: 2, spread: 25 }] },
      { lv: 35, cls: 'Night Shadow', name: 'Shadow Step', desc: 'A shadow clone attacks too.', atk: [{ t: 'summon', shape: 'wisp', color: '#6a3fa0', n: 1 }] },
      { lv: 50, cls: 'Imperial Veil', name: 'Execution', desc: 'The ultimate slashes again at low-health enemies.', ult: [{ t: 'slash', color: '#ff4f6d', size: 80, count: 2 }] },
    ],
  },

  // ───────────────────────────── SR ─────────────────────────────
  {
    id: 'ilsa', name: 'Ilsa Thorne', rarity: 'SR', job: 'knight', weapon: 'Halberd', element: 'Physical',
    title: 'Thorned Rose of Thornegate', color: '#ff7a8a',
    bio: 'Daughter of a family of hereditary gatekeepers. Her halberd is carved with thorned roses, the emblem of her city.',
    look: 'fierce female knight with red braided hair, steel armor engraved with thorny rose patterns, green cloak, wielding a long halberd',
    attack: { name: 'Thorn Thrust', desc: 'A close-range halberd thrust.',
      fx: [{ t: 'slash', color: '#ffd0d6', size: 45, count: 1 }, { t: 'burst', color: '#ff7a8a', n: 6 }] },
    ult: { name: 'Rose Hedge', desc: 'Plants the halberd; thorny vines grow and hold enemies in front of the wall.',
      fx: [{ t: 'zone', color: '#5a8a3a', r: 120 }, { t: 'burst', color: '#ff7a8a', n: 30 }, { t: 'ring', color: '#ff7a8a', r: 150 }] },
    ups: [
      { lv: 5, cls: 'Knight', name: 'Wide Swing', desc: 'Slashes hit 2 enemies.', atk: [{ t: 'slash', color: '#ffd0d6', size: 60, count: 1 }] },
      { lv: 20, cls: 'Steel Knight', name: 'Bleeding Thorns', desc: 'Enemies start bleeding.', atk: [{ t: 'dot', color: '#d9304a' }] },
      { lv: 35, cls: 'Rose Paladin', name: 'Storm of Petals', desc: 'Rose petals fly out and hurt nearby enemies.', atk: [{ t: 'burst', color: '#ffb3c0', n: 16 }, { t: 'ring', color: '#ff7a8a', r: 60 }] },
      { lv: 50, cls: 'Imperial Shield', name: 'Rose Bastion', desc: 'Rose Hedge becomes a giant wall of thorns.', ult: [{ t: 'zone', color: '#2f5a1f', r: 200 }] },
    ],
  },
  {
    id: 'merrow', name: 'Merrow', rarity: 'SR', job: 'mage', weapon: 'Lightning staff', element: 'Fire/Lightning',
    title: 'Harbor Storm Mage', color: '#5ad1ff',
    bio: 'A mage whose family lost their harbor town when the Dark Lake rose. He blames Mirefall, and the lightning at the tip of his staff agrees.',
    look: 'young male wizard with messy blue-black hair, storm-grey robe with orange lining, holding a forked staff crackling with lightning and fire',
    attack: { name: 'Storm Fireball', desc: 'A fireball wrapped in lightning that bursts on impact.',
      fx: [{ t: 'proj', shape: 'orb', color: '#ff8a3d', size: 9, speed: 480, trail: '#5ad1ff' }, { t: 'boom', color: '#ff8a3d', r: 40 }] },
    ult: { name: 'Harbor Storm', desc: 'A storm cloud strikes the enemy area with lightning again and again.',
      fx: [{ t: 'pillar', color: '#bfefff', w: 20 }, { t: 'chain', color: '#5ad1ff', n: 8 }, { t: 'boom', color: '#5ad1ff', r: 120 }] },
    ups: [
      { lv: 5, cls: 'Mage', name: 'Spark', desc: 'Lightning bounces to 1 more enemy.', atk: [{ t: 'chain', color: '#5ad1ff', n: 1 }] },
      { lv: 20, cls: 'Fire-Storm Mage', name: 'Blue Fire', desc: 'Explosions burn.', atk: [{ t: 'dot', color: '#4fb8ff' }] },
      { lv: 35, cls: 'Arcanist', name: 'Chain Lightning', desc: 'Lightning bounces to 3 enemies.', atk: [{ t: 'chain', color: '#bfefff', n: 3 }] },
      { lv: 50, cls: 'Storm Lord', name: 'Eye of the Storm', desc: 'Harbor Storm spins into a lightning tornado.', ult: [{ t: 'ring', color: '#5ad1ff', r: 200 }, { t: 'zone', color: '#1f4f7a', r: 150 }] },
    ],
  },
  {
    id: 'torvald', name: 'Torvald Ironvow', rarity: 'SR', job: 'knight', weapon: 'Hammer & tower shield', element: 'Physical',
    title: 'Walking Wall', color: '#c9ced6',
    bio: 'A giant blacksmith who swore never to retreat a single step from the wall. His shield is as tall as a door.',
    look: 'huge bearded warrior with braided black beard, heavy dark iron armor, enormous tower shield and a big war hammer, stocky and immovable',
    attack: { name: 'Hammer Blow', desc: 'A hammer strike that shakes the ground.',
      fx: [{ t: 'slash', color: '#e6e9ee', size: 40, count: 1 }, { t: 'ring', color: '#a0a8b5', r: 35 }] },
    ult: { name: 'Iron Oath', desc: 'Raises his shield: the wall is invulnerable for 4 seconds, then a hammer stomp knocks back all nearby enemies.',
      fx: [{ t: 'aura', color: '#c9ced6', r: 80 }, { t: 'ring', color: '#e6e9ee', r: 220 }, { t: 'burst', color: '#8d8d8d', n: 30 }] },
    ups: [
      { lv: 5, cls: 'Knight', name: 'Small Quake', desc: 'Blows slow enemies.', atk: [{ t: 'ring', color: '#8d8d8d', r: 55 }] },
      { lv: 20, cls: 'Steel Knight', name: 'Shield Bash', desc: 'A shield shove knocks enemies back.', atk: [{ t: 'burst', color: '#c9ced6', n: 10 }] },
      { lv: 35, cls: 'Gatekeeper', name: 'Ember Hammer', desc: 'The heated hammer burns on impact.', atk: [{ t: 'boom', color: '#ff8a3d', r: 45 }] },
      { lv: 50, cls: 'Living Wall', name: 'Unmoving Mountain', desc: 'Iron Oath also hurls boulders.', ult: [{ t: 'rain', shape: 'rock', color: '#6b6b6b', n: 8, r: 160 }] },
    ],
  },
  {
    id: 'fenna', name: 'Fenna Larkspur', rarity: 'SR', job: 'archer', weapon: 'Longbow', element: 'Wind',
    title: 'Wind Archer of Larkspur Hill', color: '#7fe08a',
    bio: 'A hunter from the hills. She can hear where the wind is going, and her arrows ride it.',
    look: 'agile female archer with short green hair and feathered headband, light green and brown ranger outfit, hooded short cape, drawing a tall longbow with wind swirling around arrow',
    attack: { name: 'Wind Arrow', desc: 'A fast arrow wrapped in a whirl of wind.',
      fx: [{ t: 'proj', shape: 'arrow', color: '#e6ffe8', size: 9, speed: 900, trail: '#7fe08a' }] },
    ult: { name: 'Feather Storm', desc: 'Shoots into the sky; hundreds of wind arrows fall over a wide area.',
      fx: [{ t: 'rain', shape: 'arrow', color: '#c8ffd0', n: 30, r: 220 }, { t: 'ring', color: '#7fe08a', r: 160 }] },
    ups: [
      { lv: 5, cls: 'Archer', name: 'Twin Arrows', desc: 'Shoots 2 arrows.', atk: [{ t: 'proj', shape: 'arrow', color: '#e6ffe8', size: 8, speed: 900, spread: 8 }] },
      { lv: 20, cls: 'Sharpshooter', name: 'Piercing Wind', desc: 'Arrows pierce 2 enemies.', atk: [{ t: 'proj', shape: 'arrow', color: '#c8ffd0', size: 8, speed: 1000, pierce: 2 }] },
      { lv: 35, cls: 'Hawk Hunter', name: 'Wind Hawk', desc: 'A hawk of wind dives onto the target.', atk: [{ t: 'summon', shape: 'bird', color: '#7fe08a', n: 1 }] },
      { lv: 50, cls: 'Eye of the Empire', name: 'Green Typhoon', desc: 'Feather Storm ends with a wind tornado.', ult: [{ t: 'zone', color: '#3f8a4a', r: 140 }, { t: 'ring', color: '#c8ffd0', r: 240 }] },
    ],
  },
  {
    id: 'corvin', name: 'Corvin Graymantle', rarity: 'SR', job: 'mage', weapon: 'Ice grimoire', element: 'Ice',
    title: 'Winter Librarian', color: '#a8e4ff',
    bio: 'A quiet librarian from the imperial academy. Every page of his grimoire holds a blizzard.',
    look: 'pale scholarly mage with grey hair and round spectacles, long grey-and-ice-blue mantle with fur collar, floating open grimoire emitting frost',
    attack: { name: 'Ice Needles', desc: 'Three slowing ice needles.',
      fx: [{ t: 'proj', shape: 'spear', color: '#dff6ff', size: 7, speed: 650, count: 3, spread: 10 }, { t: 'freeze', color: '#a8e4ff' }] },
    ult: { name: 'Winter Page', desc: 'A blizzard freezes every enemy in the area for 3 seconds.',
      fx: [{ t: 'zone', color: '#7fc8ff', r: 180 }, { t: 'rain', shape: 'star', color: '#ffffff', n: 25, r: 200 }, { t: 'freeze', color: '#dff6ff' }] },
    ups: [
      { lv: 5, cls: 'Mage', name: 'Biting Cold', desc: 'Stronger slow.', atk: [{ t: 'ring', color: '#a8e4ff', r: 30 }] },
      { lv: 20, cls: 'Ice Mage', name: 'Crystal Shatter', desc: 'Frozen enemies shatter and hurt those nearby.', atk: [{ t: 'burst', color: '#dff6ff', n: 14 }] },
      { lv: 35, cls: 'Snow Arcanist', name: 'Glacier Spear', desc: 'A huge ice spear pierces the line.', atk: [{ t: 'proj', shape: 'spear', color: '#ffffff', size: 14, speed: 700, pierce: 3 }] },
      { lv: 50, cls: 'Lord of Winter', name: 'Ice Age', desc: 'Winter Page drops giant blocks of ice.', ult: [{ t: 'meteor', color: '#bfeaff', r: 150 }] },
    ],
  },
  {
    id: 'isadora', name: 'Isadora Wynn', rarity: 'SR', job: 'healer', weapon: 'Lute', element: 'Sound',
    title: 'Battlefield Bard', color: '#ffb3e6',
    bio: 'A wandering bard trapped in Thornegate by the siege. Now her songs are medicine for the soldiers.',
    look: 'charming bard woman with wavy pink hair and feathered beret, burgundy and gold doublet, playing a golden lyre with music notes glowing',
    attack: { name: 'Sharp Note', desc: 'A music note that darts out and wounds.',
      fx: [{ t: 'proj', shape: 'note', color: '#ffd6f2', size: 9, speed: 500, count: 2, spread: 14 }] },
    ult: { name: 'Ballad of Courage', desc: 'A rousing song: allies heal and get +25% attack for 10 seconds.',
      fx: [{ t: 'aura', color: '#ffb3e6', r: 110 }, { t: 'heal', color: '#ffb3e6', n: 30 }, { t: 'summon', shape: 'wisp', color: '#ffd6f2', n: 6 }] },
    ups: [
      { lv: 5, cls: 'Healer', name: 'Healing Song', desc: 'Notes also heal a little.', atk: [{ t: 'heal', color: '#ffd6f2', n: 4 }] },
      { lv: 20, cls: 'Court Bard', name: 'Chord', desc: 'Three notes at once.', atk: [{ t: 'proj', shape: 'note', color: '#ffb3e6', size: 8, speed: 520, spread: 22 }] },
      { lv: 35, cls: 'Maestro', name: 'Resonance', desc: 'Notes burst into sound waves.', atk: [{ t: 'ring', color: '#ffb3e6', r: 50 }] },
      { lv: 50, cls: 'Voice of the Empire', name: 'Final Symphony', desc: 'Ballad of Courage also stuns enemies.', ult: [{ t: 'ring', color: '#ff7ad1', r: 260 }] },
    ],
  },
  {
    id: 'odile', name: 'Odile Brack', rarity: 'SR', job: 'commander', weapon: 'War drum & rapier', element: 'Command',
    title: 'Drum Major', color: '#ffcf6a',
    bio: 'A strict vice-commander. She leads the ranks with drums, not shouting.',
    look: 'stern female officer with short black bob hair, red military jacket with gold epaulettes, war drum on her hip, holding a slender rapier',
    attack: { name: 'Rapier Thrust', desc: 'Quick thrusts in a row.',
      fx: [{ t: 'slash', color: '#fff1c8', size: 30, count: 3 }] },
    ult: { name: 'Charge Drums', desc: 'Drum rhythm: all allies +30% attack speed for 8 seconds.',
      fx: [{ t: 'aura', color: '#ffcf6a', r: 100 }, { t: 'ring', color: '#ffcf6a', r: 200 }, { t: 'ring', color: '#ff8a3d', r: 140 }] },
    ups: [
      { lv: 5, cls: 'Commander', name: 'Shield Banner', desc: 'Aura: allies +5% defense.', atk: [{ t: 'aura', color: '#ffcf6a', r: 45 }] },
      { lv: 20, cls: 'Field Commander', name: 'War Beat', desc: 'Every thrust sends out a drum wave.', atk: [{ t: 'ring', color: '#ffcf6a', r: 35 }] },
      { lv: 35, cls: 'Colonel', name: 'Spear Line', desc: 'Summons 2 shadow spearmen.', atk: [{ t: 'summon', shape: 'sword', color: '#ffcf6a', n: 2 }] },
      { lv: 50, cls: 'Drum General', name: 'Victory March', desc: 'Charge Drums also restore the wall.', ult: [{ t: 'heal', color: '#ffcf6a', n: 25 }] },
    ],
  },

  // ───────────────────────────── R ─────────────────────────────
  {
    id: 'brannoc', name: 'Brannoc', rarity: 'R', job: 'knight', weapon: 'War axe', element: 'Physical',
    title: 'Woodcutter of the Southern Forest', color: '#d8a46a',
    bio: 'A former woodcutter who lost his village. His axe now chops monsters, not trees.',
    look: 'burly red-bearded lumberjack warrior with plaid shirt under leather and chainmail armor, holding a large double-bladed war axe',
    attack: { name: 'Wood Splitter', desc: 'A heavy axe swing.',
      fx: [{ t: 'slash', color: '#ffe0b8', size: 50, count: 1 }, { t: 'burst', color: '#a06a3a', n: 6 }] },
    ult: { name: 'Axe Whirl', desc: 'Spins with his axe, hurting every nearby enemy.',
      fx: [{ t: 'ring', color: '#ffe0b8', r: 120 }, { t: 'slash', color: '#ffe0b8', size: 70, count: 4 }] },
    ups: [
      { lv: 5, cls: 'Knight', name: 'Sharp Axe', desc: 'Bleeding wounds.', atk: [{ t: 'dot', color: '#c0392b' }] },
      { lv: 20, cls: 'Steel Knight', name: 'Axe Throw', desc: 'Sometimes throws a small axe.', atk: [{ t: 'proj', shape: 'hammer', color: '#a06a3a', size: 8, speed: 600 }] },
      { lv: 35, cls: 'Berserker', name: 'Rampage', desc: 'Double slashes at low HP.', atk: [{ t: 'slash', color: '#ff6a4a', size: 55, count: 1 }] },
      { lv: 50, cls: 'King of the Forest', name: 'Timber!', desc: 'Axe Whirl ends with a giant tree trunk crashing down.', ult: [{ t: 'meteor', color: '#7a4a2a', r: 120 }] },
    ],
  },
  {
    id: 'calla', name: 'Sister Calla', rarity: 'R', job: 'healer', weapon: 'Prayer book & lantern', element: 'Holy',
    title: 'Lantern Nun', color: '#fff0a8',
    bio: 'A nun who runs the city hospital. Her lantern never goes out, even on the darkest night.',
    look: 'kind middle-aged nun in white and grey habit, holding a glowing brass lantern and a prayer book, warm smile',
    attack: { name: 'Lantern Light', desc: 'A small orb of light that dazzles enemies.',
      fx: [{ t: 'proj', shape: 'orb', color: '#fff6c8', size: 7, speed: 420 }, { t: 'burst', color: '#fff0a8', n: 6 }] },
    ult: { name: 'Night Without Darkness', desc: 'The lantern shines bright: heals the wall and removes the night penalty.',
      fx: [{ t: 'aura', color: '#fff0a8', r: 120 }, { t: 'heal', color: '#fff6c8', n: 28 }] },
    ups: [
      { lv: 5, cls: 'Healer', name: 'Healing Prayer', desc: 'Heals allies with every attack.', atk: [{ t: 'heal', color: '#fff6c8', n: 5 }] },
      { lv: 20, cls: 'Priest', name: 'Dazzle', desc: 'Light slows enemies.', atk: [{ t: 'ring', color: '#fff0a8', r: 35 }] },
      { lv: 35, cls: 'Saint of Light', name: 'Twin Lanterns', desc: 'Two orbs of light.', atk: [{ t: 'proj', shape: 'orb', color: '#fff6c8', size: 6, speed: 440, spread: 15 }] },
      { lv: 50, cls: 'Voice of Solenne', name: 'Lighthouse', desc: 'The ultimate sends out a burning beam of light.', ult: [{ t: 'beam', color: '#fff6c8', width: 18 }] },
    ],
  },
  {
    id: 'hobb', name: 'Hobb Grenwick', rarity: 'R', job: 'mage', weapon: 'Grenades & shovel', element: 'Explosion',
    title: 'Mine Digger', color: '#ffa94d',
    bio: 'A trench digger who loves building mines. The cheeriest demolition man in Thornegate.',
    look: 'short stocky sapper with big nose, miner helmet with candle, dirty brown overalls, shovel on back, holding a round grenade with fizzing fuse',
    attack: { name: 'Hand Grenade', desc: 'A small lobbed grenade.',
      fx: [{ t: 'proj', shape: 'bomb', color: '#4a4a2a', size: 6, speed: 360, arc: true }, { t: 'boom', color: '#ffa94d', r: 38 }] },
    ult: { name: 'Minefield', desc: 'Plants 6 mines in the lane; they explode when walked over.',
      fx: [{ t: 'zone', color: '#6a5a2a', r: 160 }, { t: 'rain', shape: 'bomb', color: '#4a4a2a', n: 6, r: 160 }, { t: 'boom', color: '#ffa94d', r: 90 }] },
    ups: [
      { lv: 5, cls: 'Powder Mage', name: 'Black Smoke', desc: 'Explosions leave slowing smoke.', atk: [{ t: 'zone', color: '#3a3a3a', r: 40 }] },
      { lv: 20, cls: 'Mine Maker', name: 'Double Grenade', desc: '2 grenades.', atk: [{ t: 'proj', shape: 'bomb', color: '#4a4a2a', size: 6, speed: 340, arc: true, spread: 20 }] },
      { lv: 35, cls: 'Blast Engineer', name: 'Iron Shrapnel', desc: 'Explosions scatter shrapnel.', atk: [{ t: 'burst', color: '#c9ced6', n: 14 }] },
      { lv: 50, cls: 'Mine King', name: 'Chain Reaction', desc: 'Mines explode in a chain across all enemies.', ult: [{ t: 'chain', color: '#ffa94d', n: 6 }] },
    ],
  },
  {
    id: 'nell', name: 'Nell Quarrel', rarity: 'R', job: 'archer', weapon: 'Crossbow', element: 'Physical',
    title: 'Clock Tower Keeper', color: '#b8c4d6',
    bio: 'Keeper of the city clock tower. Right on time, right on target.',
    look: 'freckled young woman with orange ponytail, blue guard uniform with brass buttons, heavy repeating crossbow, clockwork gadgets on belt',
    attack: { name: 'Steel Bolt', desc: 'A heavy crossbow bolt.',
      fx: [{ t: 'proj', shape: 'bolt', color: '#e0e6ee', size: 8, speed: 850 }, { t: 'burst', color: '#b8c4d6', n: 4 }] },
    ult: { name: 'Noon Bell', desc: 'Repeating crossbow: 12 bolts in a row like the chimes of a clock.',
      fx: [{ t: 'proj', shape: 'bolt', color: '#e0e6ee', size: 8, speed: 900, count: 12, spread: 20 }, { t: 'ring', color: '#ffd84f', r: 80 }] },
    ups: [
      { lv: 5, cls: 'Archer', name: 'Heavy Bolt', desc: 'Knocks back small enemies.', atk: [{ t: 'ring', color: '#b8c4d6', r: 25 }] },
      { lv: 20, cls: 'Sharpshooter', name: 'Piercing Bolt', desc: 'Pierces 1 enemy.', atk: [{ t: 'proj', shape: 'bolt', color: '#e0e6ee', size: 7, speed: 900, pierce: 1 }] },
      { lv: 35, cls: 'Mechanical Gunner', name: 'Net Bolt', desc: 'Bolts carry an entangling net.', atk: [{ t: 'zone', color: '#8d8d8d', r: 30 }] },
      { lv: 50, cls: 'Eye of the Empire', name: 'Stopped Clock', desc: 'The ultimate freezes enemies in time for a moment.', ult: [{ t: 'freeze', color: '#ffd84f' }] },
    ],
  },
  {
    id: 'dace', name: 'Dace Embry', rarity: 'R', job: 'knight', weapon: 'Cavalry lance', element: 'Physical',
    title: 'Horseless Lancer', color: '#8fb4ff',
    bio: 'His horse died in the first battle. He still fights with his cavalry lance, on foot.',
    look: 'young lancer with short blond hair, blue tabard over chainmail, round shield, long cavalry lance with pennant',
    attack: { name: 'Lance Thrust', desc: 'A long thrust that pierces 2 enemies.',
      fx: [{ t: 'proj', shape: 'spear', color: '#dbe6ff', size: 10, speed: 900, pierce: 1 }] },
    ult: { name: 'Horseless Charge', desc: 'Dashes through the enemy line, piercing all of them.',
      fx: [{ t: 'beam', color: '#8fb4ff', width: 20 }, { t: 'burst', color: '#dbe6ff', n: 24 }] },
    ups: [
      { lv: 5, cls: 'Knight', name: 'Spear Guard', desc: 'Holds back approaching enemies.', atk: [{ t: 'ring', color: '#8fb4ff', r: 30 }] },
      { lv: 20, cls: 'Steel Knight', name: 'Twin Thrust', desc: 'Thrusts twice.', atk: [{ t: 'slash', color: '#dbe6ff', size: 35, count: 2 }] },
      { lv: 35, cls: 'Imperial Lancer', name: 'Javelin', desc: 'Sometimes throws a small javelin.', atk: [{ t: 'proj', shape: 'spear', color: '#8fb4ff', size: 8, speed: 800, arc: true }] },
      { lv: 50, cls: 'Spirit Cavalry', name: 'Spirit Steed', desc: 'The ultimate summons the spirit of his horse.', ult: [{ t: 'summon', shape: 'wolf', color: '#8fb4ff', n: 3 }] },
    ],
  },
  {
    id: 'lysa', name: 'Lysa Fernhollow', rarity: 'R', job: 'mage', weapon: 'Root staff', element: 'Nature/Poison',
    title: 'Green Bog Witch', color: '#9be36a',
    bio: 'A girl from the bog\'s edge who knows every poisonous mushroom. Monsters fear her poison more than swords.',
    look: 'wild-haired swamp witch girl with mossy green hair and flower crown, patchwork green robe, gnarled root staff with glowing mushroom',
    attack: { name: 'Poison Spore', desc: 'A poisoning ball of spores.',
      fx: [{ t: 'proj', shape: 'orb', color: '#b8ff8a', size: 7, speed: 400, trail: '#5a8a3a' }, { t: 'dot', color: '#9be36a' }] },
    ult: { name: 'Toxic Garden', desc: 'Giant mushrooms sprout and spew clouds of poison.',
      fx: [{ t: 'zone', color: '#4a7a2a', r: 170 }, { t: 'burst', color: '#b8ff8a', n: 40 }] },
    ups: [
      { lv: 5, cls: 'Mage', name: 'Vines', desc: 'Vines snare enemies briefly.', atk: [{ t: 'zone', color: '#3a6a2a', r: 28 }] },
      { lv: 20, cls: 'Bog Mage', name: 'Thick Poison', desc: 'Poison lasts longer.', atk: [{ t: 'burst', color: '#9be36a', n: 10 }] },
      { lv: 35, cls: 'Druid', name: 'Earth Thorns', desc: 'Thorns burst from the ground.', atk: [{ t: 'ring', color: '#5a8a3a', r: 40 }] },
      { lv: 50, cls: 'Bog Mother', name: 'Forest Rising', desc: 'Toxic Garden becomes a forest that heals allies.', ult: [{ t: 'heal', color: '#9be36a', n: 24 }] },
    ],
  },

  // ───────────────────────────── N ─────────────────────────────
  {
    id: 'pip', name: 'Pip', rarity: 'N', job: 'archer', weapon: 'Slingshot → short bow', element: 'Physical',
    title: 'Slingshot Kid', color: '#c8e06a',
    bio: 'An orphan who lives in the fortress storehouse. His slingshot aim beats half the city\'s archers.',
    look: 'small cheerful boy with messy brown hair and patched tunic, oversized leather cap, slingshot in hand, pouch of stones',
    attack: { name: 'Sling Stone', desc: 'A small bouncing stone.',
      fx: [{ t: 'proj', shape: 'rock', color: '#9a8a6a', size: 5, speed: 600 }] },
    ult: { name: 'Pebble Storm', desc: 'Pip shoots as fast as he can in every direction.',
      fx: [{ t: 'rain', shape: 'rock', color: '#9a8a6a', n: 18, r: 150 }] },
    ups: [
      { lv: 5, cls: 'Archer', name: 'First Bow', desc: 'Switches to a short bow.', atk: [{ t: 'proj', shape: 'arrow', color: '#e6e6c8', size: 7, speed: 750 }] },
      { lv: 20, cls: 'Sharpshooter', name: 'Ricochet Arrow', desc: 'Arrows bounce to another enemy.', atk: [{ t: 'chain', color: '#c8e06a', n: 1 }] },
      { lv: 35, cls: 'Hawk Hunter', name: 'Bird Buddy', desc: 'His pet sparrow joins the attack.', atk: [{ t: 'summon', shape: 'bird', color: '#c8a46a', n: 1 }] },
      { lv: 50, cls: 'Hero of the Storehouse', name: 'Arrow of Hope', desc: 'The ultimate becomes a rain of golden arrows.', ult: [{ t: 'rain', shape: 'arrow', color: '#ffd84f', n: 20, r: 180 }] },
    ],
  },
  {
    id: 'tamsin', name: 'Tamsin', rarity: 'N', job: 'knight', weapon: 'Pitchfork → spear', element: 'Physical',
    title: 'Farm Girl', color: '#e0c08a',
    bio: 'A farmer\'s daughter who fled to the city. Her pitchfork has stabbed more spiders than she cares to count.',
    look: 'sturdy farm girl with blonde pigtails, straw hat on back, simple brown dress with leather vest, holding a pitchfork like a spear',
    attack: { name: 'Pitchfork Jab', desc: 'A pitchfork thrust.',
      fx: [{ t: 'slash', color: '#f6e6c0', size: 32, count: 1 }] },
    ult: { name: 'Field Fury', desc: 'A furious flurry of thrusts.',
      fx: [{ t: 'slash', color: '#f6e6c0', size: 45, count: 5 }, { t: 'burst', color: '#e0c08a', n: 20 }] },
    ups: [
      { lv: 5, cls: 'Militia (job pick)', name: 'Real Spear', desc: 'Gets a spear from the armory.', atk: [{ t: 'proj', shape: 'spear', color: '#e6e6e6', size: 8, speed: 800 }] },
      { lv: 20, cls: 'Field Guard', name: 'Sweep', desc: 'Sweeps 2 enemies.', atk: [{ t: 'slash', color: '#f6e6c0', size: 50, count: 1 }] },
      { lv: 35, cls: 'People\'s Knight', name: 'Village Spirit', desc: 'A small aura of morale.', atk: [{ t: 'aura', color: '#e0c08a', r: 40 }] },
      { lv: 50, cls: 'People\'s Hero', name: 'Great Harvest', desc: 'The ultimate slashes in a big circle.', ult: [{ t: 'ring', color: '#ffd84f', r: 150 }] },
    ],
  },
  {
    id: 'oskar', name: 'Oskar', rarity: 'N', job: 'knight', weapon: 'Forge hammer', element: 'Physical',
    title: 'Blacksmith\'s Apprentice', color: '#ff9a6a',
    bio: 'A blacksmith\'s apprentice who ran away from the forge to fight. His hammer is still warm.',
    look: 'lanky teenage blacksmith apprentice with soot on face, short dark hair, leather apron, thick gloves, swinging a forge hammer',
    attack: { name: 'Forge Strike', desc: 'A forge-hammer blow that sometimes throws sparks.',
      fx: [{ t: 'slash', color: '#ffd0b8', size: 34, count: 1 }, { t: 'burst', color: '#ff9a6a', n: 6 }] },
    ult: { name: 'Forge Embers', desc: 'Smashes the ground; embers scatter everywhere.',
      fx: [{ t: 'ring', color: '#ff7a3d', r: 110 }, { t: 'burst', color: '#ffcf70', n: 30 }] },
    ups: [
      { lv: 5, cls: 'Militia (job pick)', name: 'Heavy Hammer', desc: 'Stronger blows.', atk: [{ t: 'ring', color: '#ff9a6a', r: 28 }] },
      { lv: 20, cls: 'War Smith', name: 'Flying Hammer', desc: 'Throws a small hammer.', atk: [{ t: 'proj', shape: 'hammer', color: '#8d8d8d', size: 7, speed: 600 }] },
      { lv: 35, cls: 'Ember Knight', name: 'Blazing Hammer', desc: 'Blows set enemies on fire.', atk: [{ t: 'dot', color: '#ff7a3d' }] },
      { lv: 50, cls: 'Imperial Blacksmith', name: 'Falling Anvil', desc: 'The ultimate drops a giant iron anvil.', ult: [{ t: 'meteor', color: '#5a5a5a', r: 110 }] },
    ],
  },
  {
    id: 'tobin', name: 'Tobin Reed', rarity: 'N', job: 'archer', weapon: 'Old musket', element: 'Gunpowder',
    title: 'Musket Militia', color: '#d6b38a',
    bio: 'A baker who inherited his grandfather\'s old musket. Reloading is slow, but the bang is terrifying.',
    look: 'nervous young militiaman with curly hair, flour-dusted baker apron over padded gambeson, old long musket, powder horn',
    attack: { name: 'Old Shot', desc: 'A slow but loud musket shot.',
      fx: [{ t: 'burst', color: '#cfcfcf', n: 8, at: 'hero' }, { t: 'proj', shape: 'bullet', color: '#e6e6e6', size: 4, speed: 1000 }] },
    ult: { name: 'Shaky Volley', desc: 'Fires 5 times in a panic (but hits!).',
      fx: [{ t: 'proj', shape: 'bullet', color: '#e6e6e6', size: 4, speed: 1000, count: 5, spread: 25 }, { t: 'burst', color: '#cfcfcf', n: 20 }] },
    ups: [
      { lv: 5, cls: 'Militia (job pick)', name: 'Quick Reload', desc: 'Faster reload.', atk: [{ t: 'aura', color: '#d6b38a', r: 25 }] },
      { lv: 20, cls: 'Gunner', name: 'Scatter Shot', desc: 'Shots spread like a shotgun.', atk: [{ t: 'proj', shape: 'bullet', color: '#e6e6e6', size: 3, speed: 950, count: 3, spread: 18 }] },
      { lv: 35, cls: 'Line Gunner', name: 'Bayonet', desc: 'A bayonet thrust at close range.', atk: [{ t: 'slash', color: '#e6e6e6', size: 30, count: 1 }] },
      { lv: 50, cls: 'Musket Veteran', name: 'Bread Volley', desc: 'The ultimate ends with a gunpowder blast.', ult: [{ t: 'boom', color: '#ffcf70', r: 100 }] },
    ],
  },
  {
    id: 'mira', name: 'Mira Pell', rarity: 'N', job: 'healer', weapon: 'Potion bottles', element: 'Herbal',
    title: 'Healer Girl', color: '#8ae0c0',
    bio: 'An apprentice of the city healer who always carries a bag full of potions. Her throws sometimes miss, but her potions work.',
    look: 'small shy healer girl with teal hair in a bun, white apron with green cross, satchel of herbs, holding a bubbling green potion flask',
    attack: { name: 'Bottle Toss', desc: 'Throws a bitter potion bottle at enemies.',
      fx: [{ t: 'proj', shape: 'flask', color: '#8ae0c0', size: 6, speed: 380, arc: true }, { t: 'burst', color: '#8ae0c0', n: 8 }] },
    ult: { name: 'Potion Rain', desc: 'Throws healing potions over the whole wall.',
      fx: [{ t: 'heal', color: '#8ae0c0', n: 30 }, { t: 'aura', color: '#8ae0c0', r: 80 }] },
    ups: [
      { lv: 5, cls: 'Healer', name: 'Green Potion', desc: 'Throws heal the nearest ally.', atk: [{ t: 'heal', color: '#8ae0c0', n: 4 }] },
      { lv: 20, cls: 'Medic', name: 'Acid Potion', desc: 'Bottles thrown at enemies turn to acid.', atk: [{ t: 'zone', color: '#5ab88a', r: 35 }] },
      { lv: 35, cls: 'Healing Alchemist', name: 'Two Bottles', desc: 'Throws 2 bottles.', atk: [{ t: 'proj', shape: 'flask', color: '#ffb3e6', size: 6, speed: 380, arc: true, spread: 20 }] },
      { lv: 50, cls: 'Imperial Medic', name: 'Miracle Cure', desc: 'The ultimate also removes every debuff.', ult: [{ t: 'pillar', color: '#b8ffe0', w: 50 }] },
    ],
  },
];

// sanity: 25 heroes
export const HERO_COUNT = HEROES.length;
