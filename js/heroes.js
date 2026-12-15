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
    id: 'valerian', name: 'Valerian Brightmoor', rarity: 'EX', job: 'knight', weapon: 'Pedang besar', element: 'Cahaya',
    title: 'Pedang Fajar Kekaisaran', color: '#ffd76a',
    bio: 'Ksatria legendaris Aurelion yang dikira gugur 10 tahun lalu di Danau Kelam. Kembali ke Thornegate dengan pedang yang menyerap cahaya matahari.',
    look: 'tall heroic knight in ornate white-gold plate armor with a sun emblem, flowing crimson cape, holding a huge glowing golden greatsword, short silver hair',
    attack: { name: 'Tebasan Fajar', desc: 'Tebasan pedang besar yang meninggalkan jejak cahaya keemasan.',
      fx: [{ t: 'slash', color: '#ffe9a0', size: 60, count: 1 }, { t: 'burst', color: '#ffd76a', n: 10 }] },
    ult: { name: 'Matahari Tak Terbenam', desc: 'Valerian menancapkan pedang ke tanah; pilar matahari menghantam seluruh garis depan dan membakar monster kegelapan.',
      fx: [{ t: 'aura', color: '#ffd76a', r: 60 }, { t: 'pillar', color: '#fff1b0', w: 90 }, { t: 'ring', color: '#ffd76a', r: 220 }, { t: 'burst', color: '#ffffff', n: 40 }] },
    ups: [
      { lv: 5, cls: 'Ksatria Fajar', name: 'Pedang Bercahaya', desc: 'Tebasan memancarkan gelombang cahaya pendek yang menembus 1 musuh di belakang.',
        atk: [{ t: 'proj', shape: 'star', color: '#ffe9a0', size: 10, speed: 700, pierce: 1 }] },
      { lv: 20, cls: 'Paladin Matahari', name: 'Tebasan Ganda', desc: 'Setiap serangan menebas dua kali.',
        atk: [{ t: 'slash', color: '#fff6cf', size: 70, count: 2 }] },
      { lv: 35, cls: 'Pengawal Fajar', name: 'Ledakan Surya', desc: 'Serangan ke-3 meledak menjadi bunga api emas (area kecil).',
        atk: [{ t: 'boom', color: '#ffb431', r: 55 }] },
      { lv: 50, cls: 'Pedang Fajar Kekaisaran', name: 'Fajar Abadi', desc: 'Ultimate memanggil 3 pilar matahari sekaligus; tebasan biasa membakar musuh.',
        atk: [{ t: 'dot', color: '#ffb431' }], ult: [{ t: 'pillar', color: '#ffd76a', w: 60 }, { t: 'pillar', color: '#ffd76a', w: 60 }] },
    ],
  },
  {
    id: 'morwen', name: 'Morwen Duskveil', rarity: 'EX', job: 'mage', weapon: 'Tongkat bintang', element: 'Bintang/Hampa',
    title: 'Penyihir Istana Mirefall yang Membelot', color: '#9b8cff',
    bio: 'Mantan penyihir istana Mirefall. Ia tahu rahasia Duchess Selvira, dan memilih berdiri di tembok Thornegate untuk menebus dosanya.',
    look: 'elegant sorceress with long silver-lavender hair, dark navy robe embroidered with constellations, crescent moon circlet, holding a staff topped with a floating star crystal',
    attack: { name: 'Pecahan Bintang', desc: 'Menembakkan pecahan bintang ungu yang meledak kecil saat kena.',
      fx: [{ t: 'proj', shape: 'star', color: '#c7b8ff', size: 9, speed: 520, trail: '#7a5cff' }, { t: 'burst', color: '#9b8cff', n: 12 }] },
    ult: { name: 'Hujan Rasi', desc: 'Langit malam terbuka; puluhan bintang jatuh menghujani area luas.',
      fx: [{ t: 'aura', color: '#7a5cff', r: 70 }, { t: 'rain', shape: 'star', color: '#d9ceff', n: 28, r: 200 }, { t: 'boom', color: '#7a5cff', r: 120 }] },
    ups: [
      { lv: 5, cls: 'Penyihir Bintang', name: 'Bintang Kembar', desc: 'Menembakkan 2 pecahan bintang sekaligus.',
        atk: [{ t: 'proj', shape: 'star', color: '#c7b8ff', size: 7, speed: 560, spread: 18 }] },
      { lv: 20, cls: 'Astromansi', name: 'Gravitasi Hampa', desc: 'Ledakan menyedot musuh ke titik tengah (lingkaran hampa).',
        atk: [{ t: 'zone', color: '#3a2a7a', r: 50 }] },
      { lv: 35, cls: 'Penjaga Rasi', name: 'Lingkar Orbit', desc: '3 bintang kecil mengorbit Morwen dan ikut menembak.',
        atk: [{ t: 'aura', color: '#9b8cff', r: 40 }, { t: 'proj', shape: 'orb', color: '#e6dcff', size: 5, speed: 600, count: 3, spread: 30 }] },
      { lv: 50, cls: 'Ratu Langit Malam', name: 'Supernova', desc: 'Hujan Rasi diakhiri satu meteor bintang raksasa.',
        ult: [{ t: 'meteor', color: '#b6a4ff', r: 160 }] },
    ],
  },

  // ───────────────────────────── SSR ─────────────────────────────
  {
    id: 'rowan', name: 'Rowan Vale', rarity: 'SSR', job: 'commander', weapon: 'Pedang & panji', element: 'Komando',
    title: 'Komandan Thornegate', color: '#ffd84f',
    bio: 'Komandan baru Thornegate. Bukan petarung terkuat, tapi setiap prajurit berdiri lebih tegak saat panjinya berkibar.',
    look: 'young military commander with dark brown hair, blue-and-gold officer coat over steel breastplate, holding a sword and a tall banner with a golden tower emblem',
    attack: { name: 'Perintah Tembak', desc: 'Mengacungkan pedang; satu tembakan senapan pengawal menghantam target.',
      fx: [{ t: 'proj', shape: 'bullet', color: '#fff3a0', size: 4, speed: 900, trail: '#ffd84f' }, { t: 'burst', color: '#ffd84f', n: 6 }] },
    ult: { name: 'Perintah Agung', desc: 'Panji berkibar: seluruh pasukan tembok +50% kecepatan serang, salvo senapan ke semua musuh di depan.',
      fx: [{ t: 'aura', color: '#ffd84f', r: 90 }, { t: 'rain', shape: 'bullet', color: '#fff3a0', n: 20, r: 180 }, { t: 'heal', color: '#ffd84f', n: 16 }] },
    ups: [
      { lv: 5, cls: 'Komandan', name: 'Panji Perang', desc: 'Aura panji emas: sekutu di dekatnya +5% serangan.',
        atk: [{ t: 'aura', color: '#ffd84f', r: 50 }] },
      { lv: 20, cls: 'Komandan Medan', name: 'Salvo Ganda', desc: 'Dua pengawal menembak bersamaan.',
        atk: [{ t: 'proj', shape: 'bullet', color: '#fff3a0', size: 4, speed: 900, spread: 10 }] },
      { lv: 35, cls: 'Jenderal', name: 'Meriam Panggilan', desc: 'Tiap serangan ke-4 memanggil bola meriam dari tembok.',
        atk: [{ t: 'proj', shape: 'bomb', color: '#333', size: 9, speed: 420, arc: true }, { t: 'boom', color: '#ff8a3d', r: 50 }] },
      { lv: 50, cls: 'Marsekal Kekaisaran', name: 'Kehendak Kekaisaran', desc: 'Perintah Agung juga menyembuhkan tembok dan menembakkan meriam beruntun.',
        ult: [{ t: 'rain', shape: 'bomb', color: '#333', n: 8, r: 200 }, { t: 'boom', color: '#ff8a3d', r: 140 }] },
    ],
  },
  {
    id: 'gideon', name: 'Gideon Holt', rarity: 'SSR', job: 'archer', weapon: 'Senapan panjang', element: 'Mesiu',
    title: 'Penembak Jitu Benteng Utara', color: '#ff9b4a',
    bio: 'Veteran penembak jitu dengan senapan rakitan sendiri. Katanya ia tidak pernah meleset, hanya "menunda kena".',
    look: 'grizzled rifleman with eyepatch and stubble, long brown leather coat, tricorne hat, bandolier of bullets, aiming a long ornate flintlock rifle',
    attack: { name: 'Peluru Guntur', desc: 'Tembakan jarak sangat jauh, kilat api di moncong senapan.',
      fx: [{ t: 'burst', color: '#ffcf70', n: 6, at: 'hero' }, { t: 'proj', shape: 'bullet', color: '#fff0c0', size: 4, speed: 1300, trail: '#ff9b4a' }, { t: 'burst', color: '#ff9b4a', n: 8 }] },
    ult: { name: 'Satu Peluru, Satu Raja', desc: 'Membidik 2 detik lalu menembakkan peluru raksasa yang menembus semua musuh dalam satu garis.',
      fx: [{ t: 'aura', color: '#ff6a2a', r: 40 }, { t: 'beam', color: '#ffb36a', width: 14 }, { t: 'proj', shape: 'bullet', color: '#ffffff', size: 10, speed: 1600, pierce: 99 }, { t: 'boom', color: '#ff6a2a', r: 70 }] },
    ups: [
      { lv: 5, cls: 'Penembak', name: 'Peluru Tembus', desc: 'Peluru menembus 1 musuh tambahan.', atk: [{ t: 'proj', shape: 'bullet', color: '#fff0c0', size: 3, speed: 1300, pierce: 1 }] },
      { lv: 20, cls: 'Penembak Jitu', name: 'Titik Lemah', desc: 'Peluang kritikal: tanda bidik merah muncul dan ledakan kecil.', atk: [{ t: 'ring', color: '#ff3a3a', r: 30 }] },
      { lv: 35, cls: 'Pemburu Kepala', name: 'Peluru Api', desc: 'Peluru membakar musuh.', atk: [{ t: 'dot', color: '#ff7a3d' }] },
      { lv: 50, cls: 'Mata Kekaisaran', name: 'Peluru Meriam Tangan', desc: 'Ultimate meledak di setiap musuh yang ditembus.', ult: [{ t: 'chain', color: '#ff9b4a', n: 5 }, { t: 'boom', color: '#ffcf70', r: 110 }] },
    ],
  },
  {
    id: 'liora', name: 'Liora Vey', rarity: 'SSR', job: 'healer', weapon: 'Lonceng suci', element: 'Suci',
    title: 'Santa Lonceng Solenne', color: '#9ff0ff',
    bio: 'Pendeta muda yang mendengar suara Dewi Solenne. Denting loncengnya menenangkan prajurit dan menakuti makhluk Danau Kelam.',
    look: 'gentle young priestess with long pale blonde braid, white and sky-blue vestments with silver trim, holding a large ornate holy bell staff, soft halo glow',
    attack: { name: 'Denting Suci', desc: 'Gelombang suara suci yang melukai monster dan sedikit memulihkan tembok.',
      fx: [{ t: 'ring', color: '#bff6ff', r: 40 }, { t: 'proj', shape: 'note', color: '#dffaff', size: 8, speed: 450 }, { t: 'heal', color: '#9ff0ff', n: 4 }] },
    ult: { name: 'Lagu Fajar Solenne', desc: 'Lonceng berdentang tiga kali: tembok pulih besar, semua sekutu kebal teror 10 detik.',
      fx: [{ t: 'aura', color: '#ffffff', r: 100 }, { t: 'heal', color: '#9ff0ff', n: 40 }, { t: 'ring', color: '#bff6ff', r: 260 }] },
    ups: [
      { lv: 5, cls: 'Penyembuh', name: 'Berkat Ringan', desc: 'Setiap denting menyembuhkan sekutu terlemah.', atk: [{ t: 'heal', color: '#bff6ff', n: 6 }] },
      { lv: 20, cls: 'Pendeta Lonceng', name: 'Gema', desc: 'Gelombang suara memantul ke 2 musuh lain.', atk: [{ t: 'chain', color: '#bff6ff', n: 2 }] },
      { lv: 35, cls: 'Santa Cahaya', name: 'Perisai Doa', desc: 'Sekutu mendapat perisai cahaya tipis.', atk: [{ t: 'aura', color: '#e6fbff', r: 55 }] },
      { lv: 50, cls: 'Suara Solenne', name: 'Lonceng Kebangkitan', desc: 'Ultimate menghidupkan kembali 1 hero yang tumbang dan menurunkan pilar cahaya.', ult: [{ t: 'pillar', color: '#e6fbff', w: 70 }] },
    ],
  },
  {
    id: 'draven', name: 'Draven Kross', rarity: 'SSR', job: 'mage', weapon: 'Bom alkimia', element: 'Api/Ledakan',
    title: 'Alkemis Gila dari Bengkel Bawah', color: '#ff6a2a',
    bio: 'Alkemis yang diusir dari akademi karena meledakkan tiga menara. Thornegate justru membutuhkan orang sepertinya.',
    look: 'wild-haired alchemist with brass goggles, soot-stained leather apron over red coat, belts full of glowing potion bombs, holding a lit round bomb with a big grin',
    attack: { name: 'Bom Lempar', desc: 'Melempar bom alkimia melengkung yang meledak di area kecil.',
      fx: [{ t: 'proj', shape: 'bomb', color: '#2b2b2b', size: 8, speed: 380, arc: true }, { t: 'boom', color: '#ff6a2a', r: 50 }] },
    ult: { name: 'Pesta Kembang Api', desc: 'Melempar seluruh isi tas: belasan bom jatuh beruntun di sepanjang jalur.',
      fx: [{ t: 'rain', shape: 'bomb', color: '#2b2b2b', n: 14, r: 220 }, { t: 'boom', color: '#ff6a2a', r: 150 }, { t: 'burst', color: '#ffe066', n: 50 }] },
    ups: [
      { lv: 5, cls: 'Pelempar Bom', name: 'Sumbu Pendek', desc: 'Ledakan lebih besar.', atk: [{ t: 'boom', color: '#ffb431', r: 70 }] },
      { lv: 20, cls: 'Alkemis Api', name: 'Api Cair', desc: 'Ledakan meninggalkan genangan api.', atk: [{ t: 'zone', color: '#ff4a1a', r: 50 }, { t: 'dot', color: '#ff7a3d' }] },
      { lv: 35, cls: 'Ahli Peledak', name: 'Bom Cluster', desc: 'Bom pecah jadi 3 bom kecil.', atk: [{ t: 'rain', shape: 'bomb', color: '#2b2b2b', n: 3, r: 60 }] },
      { lv: 50, cls: 'Raja Mesiu', name: 'Bom Matahari', desc: 'Pesta Kembang Api diakhiri satu bom raksasa.', ult: [{ t: 'meteor', color: '#ff6a2a', r: 180 }] },
    ],
  },
  {
    id: 'sable', name: 'Sable', rarity: 'SSR', job: 'archer', weapon: 'Pisau lempar', element: 'Bayangan',
    title: 'Pemimpin Cadar Malam', color: '#b06cff',
    bio: 'Pemimpin regu pengintai Cadar Malam. Tidak ada yang tahu nama aslinya; yang terlihat hanya pisaunya.',
    look: 'slim hooded rogue with a black face veil, dark purple leather armor, violet eyes, twin daggers and a fan of throwing knives in hand, tattered scarf',
    attack: { name: 'Pisau Senyap', desc: 'Melempar 2 pisau cepat beruntun.',
      fx: [{ t: 'proj', shape: 'knife', color: '#d9c2ff', size: 7, speed: 900, count: 2, spread: 6 }, { t: 'burst', color: '#6a3fa0', n: 5 }] },
    ult: { name: 'Tarian Seribu Bayangan', desc: 'Sable menghilang; bayangan-bayangannya menyerang semua musuh di layar.',
      fx: [{ t: 'aura', color: '#3a1f5c', r: 60 }, { t: 'summon', shape: 'wisp', color: '#b06cff', n: 8 }, { t: 'slash', color: '#d9c2ff', size: 50, count: 6 }] },
    ups: [
      { lv: 5, cls: 'Pengintai', name: 'Racun Ungu', desc: 'Pisau beracun.', atk: [{ t: 'dot', color: '#8f4fff' }] },
      { lv: 20, cls: 'Pembunuh Senyap', name: 'Kipas Pisau', desc: 'Melempar 4 pisau sekaligus menyebar.', atk: [{ t: 'proj', shape: 'knife', color: '#d9c2ff', size: 6, speed: 900, count: 2, spread: 25 }] },
      { lv: 35, cls: 'Bayangan Malam', name: 'Langkah Bayang', desc: 'Klon bayangan ikut menyerang.', atk: [{ t: 'summon', shape: 'wisp', color: '#6a3fa0', n: 1 }] },
      { lv: 50, cls: 'Cadar Kekaisaran', name: 'Eksekusi', desc: 'Ultimate menebas ulang musuh yang darahnya rendah.', ult: [{ t: 'slash', color: '#ff4f6d', size: 80, count: 2 }] },
    ],
  },

  // ───────────────────────────── SR ─────────────────────────────
  {
    id: 'ilsa', name: 'Ilsa Thorne', rarity: 'SR', job: 'knight', weapon: 'Tombak halberd', element: 'Fisik',
    title: 'Mawar Berduri Thornegate', color: '#ff7a8a',
    bio: 'Putri keluarga penjaga gerbang turun-temurun. Halberd-nya dihiasi ukiran mawar berduri, lambang kotanya.',
    look: 'fierce female knight with red braided hair, steel armor engraved with thorny rose patterns, green cloak, wielding a long halberd',
    attack: { name: 'Tusukan Duri', desc: 'Tusukan halberd jarak dekat.',
      fx: [{ t: 'slash', color: '#ffd0d6', size: 45, count: 1 }, { t: 'burst', color: '#ff7a8a', n: 6 }] },
    ult: { name: 'Pagar Mawar', desc: 'Menancapkan halberd; sulur berduri tumbuh dan menahan musuh di depan tembok.',
      fx: [{ t: 'zone', color: '#5a8a3a', r: 120 }, { t: 'burst', color: '#ff7a8a', n: 30 }, { t: 'ring', color: '#ff7a8a', r: 150 }] },
    ups: [
      { lv: 5, cls: 'Ksatria', name: 'Ayunan Lebar', desc: 'Tebasan mengenai 2 musuh.', atk: [{ t: 'slash', color: '#ffd0d6', size: 60, count: 1 }] },
      { lv: 20, cls: 'Ksatria Baja', name: 'Duri Berdarah', desc: 'Musuh terkena pendarahan.', atk: [{ t: 'dot', color: '#d9304a' }] },
      { lv: 35, cls: 'Paladin Mawar', name: 'Kelopak Badai', desc: 'Kelopak mawar beterbangan melukai musuh sekitar.', atk: [{ t: 'burst', color: '#ffb3c0', n: 16 }, { t: 'ring', color: '#ff7a8a', r: 60 }] },
      { lv: 50, cls: 'Perisai Kekaisaran', name: 'Benteng Mawar', desc: 'Pagar Mawar menjadi dinding duri raksasa.', ult: [{ t: 'zone', color: '#2f5a1f', r: 200 }] },
    ],
  },
  {
    id: 'merrow', name: 'Merrow', rarity: 'SR', job: 'mage', weapon: 'Tongkat petir', element: 'Api/Petir',
    title: 'Penyihir Badai Pelabuhan', color: '#5ad1ff',
    bio: 'Penyihir dari kota pelabuhan yang tenggelam. Ia ingin membalas Mirefall dengan petir di ujung tongkatnya.',
    look: 'young male wizard with messy blue-black hair, storm-grey robe with orange lining, holding a forked staff crackling with lightning and fire',
    attack: { name: 'Bola Api-Petir', desc: 'Bola api yang diselimuti petir, meledak kecil.',
      fx: [{ t: 'proj', shape: 'orb', color: '#ff8a3d', size: 9, speed: 480, trail: '#5ad1ff' }, { t: 'boom', color: '#ff8a3d', r: 40 }] },
    ult: { name: 'Badai Pelabuhan', desc: 'Awan badai menyambar petir berkali-kali ke area musuh.',
      fx: [{ t: 'pillar', color: '#bfefff', w: 20 }, { t: 'chain', color: '#5ad1ff', n: 8 }, { t: 'boom', color: '#5ad1ff', r: 120 }] },
    ups: [
      { lv: 5, cls: 'Penyihir', name: 'Percikan', desc: 'Petir memantul ke 1 musuh lain.', atk: [{ t: 'chain', color: '#5ad1ff', n: 1 }] },
      { lv: 20, cls: 'Penyihir Api-Petir', name: 'Api Biru', desc: 'Ledakan membakar.', atk: [{ t: 'dot', color: '#4fb8ff' }] },
      { lv: 35, cls: 'Arkanis', name: 'Rantai Petir', desc: 'Petir memantul ke 3 musuh.', atk: [{ t: 'chain', color: '#bfefff', n: 3 }] },
      { lv: 50, cls: 'Penguasa Badai', name: 'Mata Badai', desc: 'Badai Pelabuhan berputar menjadi tornado petir.', ult: [{ t: 'ring', color: '#5ad1ff', r: 200 }, { t: 'zone', color: '#1f4f7a', r: 150 }] },
    ],
  },
  {
    id: 'torvald', name: 'Torvald Ironvow', rarity: 'SR', job: 'knight', weapon: 'Palu & perisai menara', element: 'Fisik',
    title: 'Tembok Berjalan', color: '#c9ced6',
    bio: 'Pandai besi raksasa yang bersumpah tidak akan mundur selangkah pun dari tembok. Perisainya setinggi pintu.',
    look: 'huge bearded warrior with braided black beard, heavy dark iron armor, enormous tower shield and a big war hammer, stocky and immovable',
    attack: { name: 'Hantaman Palu', desc: 'Pukulan palu yang menggetarkan tanah.',
      fx: [{ t: 'slash', color: '#e6e9ee', size: 40, count: 1 }, { t: 'ring', color: '#a0a8b5', r: 35 }] },
    ult: { name: 'Sumpah Besi', desc: 'Mengangkat perisai: tembok kebal 4 detik, lalu hentakan palu memukul mundur semua musuh dekat.',
      fx: [{ t: 'aura', color: '#c9ced6', r: 80 }, { t: 'ring', color: '#e6e9ee', r: 220 }, { t: 'burst', color: '#8d8d8d', n: 30 }] },
    ups: [
      { lv: 5, cls: 'Ksatria', name: 'Gempa Kecil', desc: 'Hantaman memperlambat musuh.', atk: [{ t: 'ring', color: '#8d8d8d', r: 55 }] },
      { lv: 20, cls: 'Ksatria Baja', name: 'Hantaman Perisai', desc: 'Dorongan perisai memukul mundur.', atk: [{ t: 'burst', color: '#c9ced6', n: 10 }] },
      { lv: 35, cls: 'Penjaga Gerbang', name: 'Palu Bara', desc: 'Palu dipanaskan, hantaman membakar.', atk: [{ t: 'boom', color: '#ff8a3d', r: 45 }] },
      { lv: 50, cls: 'Tembok Hidup', name: 'Gunung Tak Bergerak', desc: 'Sumpah Besi juga melempar bongkahan batu.', ult: [{ t: 'rain', shape: 'rock', color: '#6b6b6b', n: 8, r: 160 }] },
    ],
  },
  {
    id: 'fenna', name: 'Fenna Larkspur', rarity: 'SR', job: 'archer', weapon: 'Busur panjang', element: 'Angin',
    title: 'Pemanah Angin Bukit Larkspur', color: '#7fe08a',
    bio: 'Pemburu dari perbukitan. Ia bisa mendengar arah angin, dan anak panahnya ikut menunggangi angin itu.',
    look: 'agile female archer with short green hair and feathered headband, light green and brown ranger outfit, hooded short cape, drawing a tall longbow with wind swirling around arrow',
    attack: { name: 'Panah Angin', desc: 'Anak panah cepat dengan pusaran angin.',
      fx: [{ t: 'proj', shape: 'arrow', color: '#e6ffe8', size: 9, speed: 900, trail: '#7fe08a' }] },
    ult: { name: 'Badai Bulu', desc: 'Menembak ke langit; ratusan panah angin jatuh di area luas.',
      fx: [{ t: 'rain', shape: 'arrow', color: '#c8ffd0', n: 30, r: 220 }, { t: 'ring', color: '#7fe08a', r: 160 }] },
    ups: [
      { lv: 5, cls: 'Pemanah', name: 'Panah Kembar', desc: 'Menembak 2 panah.', atk: [{ t: 'proj', shape: 'arrow', color: '#e6ffe8', size: 8, speed: 900, spread: 8 }] },
      { lv: 20, cls: 'Penembak Jitu', name: 'Angin Penembus', desc: 'Panah menembus 2 musuh.', atk: [{ t: 'proj', shape: 'arrow', color: '#c8ffd0', size: 8, speed: 1000, pierce: 2 }] },
      { lv: 35, cls: 'Pemburu Elang', name: 'Elang Angin', desc: 'Elang angin menukik ke target.', atk: [{ t: 'summon', shape: 'bird', color: '#7fe08a', n: 1 }] },
      { lv: 50, cls: 'Mata Kekaisaran', name: 'Topan Hijau', desc: 'Badai Bulu ditutup tornado angin.', ult: [{ t: 'zone', color: '#3f8a4a', r: 140 }, { t: 'ring', color: '#c8ffd0', r: 240 }] },
    ],
  },
  {
    id: 'corvin', name: 'Corvin Graymantle', rarity: 'SR', job: 'mage', weapon: 'Grimoire es', element: 'Es',
    title: 'Pustakawan Musim Dingin', color: '#a8e4ff',
    bio: 'Pustakawan pendiam dari akademi kekaisaran. Setiap halaman grimoire-nya menyimpan satu badai salju.',
    look: 'pale scholarly mage with grey hair and round spectacles, long grey-and-ice-blue mantle with fur collar, floating open grimoire emitting frost',
    attack: { name: 'Jarum Es', desc: 'Tiga jarum es yang memperlambat.',
      fx: [{ t: 'proj', shape: 'spear', color: '#dff6ff', size: 7, speed: 650, count: 3, spread: 10 }, { t: 'freeze', color: '#a8e4ff' }] },
    ult: { name: 'Halaman Musim Dingin', desc: 'Badai salju membekukan semua musuh di area selama 3 detik.',
      fx: [{ t: 'zone', color: '#7fc8ff', r: 180 }, { t: 'rain', shape: 'star', color: '#ffffff', n: 25, r: 200 }, { t: 'freeze', color: '#dff6ff' }] },
    ups: [
      { lv: 5, cls: 'Penyihir', name: 'Dingin Menusuk', desc: 'Efek lambat lebih kuat.', atk: [{ t: 'ring', color: '#a8e4ff', r: 30 }] },
      { lv: 20, cls: 'Penyihir Es', name: 'Pecahan Kristal', desc: 'Musuh beku pecah melukai sekitarnya.', atk: [{ t: 'burst', color: '#dff6ff', n: 14 }] },
      { lv: 35, cls: 'Arkanis Salju', name: 'Tombak Gletser', desc: 'Tombak es besar menembus barisan.', atk: [{ t: 'proj', shape: 'spear', color: '#ffffff', size: 14, speed: 700, pierce: 3 }] },
      { lv: 50, cls: 'Penguasa Musim Dingin', name: 'Zaman Es', desc: 'Halaman Musim Dingin menjatuhkan bongkahan es raksasa.', ult: [{ t: 'meteor', color: '#bfeaff', r: 150 }] },
    ],
  },
  {
    id: 'isadora', name: 'Isadora Wynn', rarity: 'SR', job: 'healer', weapon: 'Kecapi', element: 'Suara',
    title: 'Penyair Medan Perang', color: '#ffb3e6',
    bio: 'Penyair keliling yang terjebak di Thornegate saat pengepungan. Kini lagunya menjadi obat bagi para prajurit.',
    look: 'charming bard woman with wavy pink hair and feathered beret, burgundy and gold doublet, playing a golden lyre with music notes glowing',
    attack: { name: 'Nada Tajam', desc: 'Not musik yang melesat dan melukai.',
      fx: [{ t: 'proj', shape: 'note', color: '#ffd6f2', size: 9, speed: 500, count: 2, spread: 14 }] },
    ult: { name: 'Balada Keberanian', desc: 'Lagu penyemangat: sekutu pulih dan +25% serangan 10 detik.',
      fx: [{ t: 'aura', color: '#ffb3e6', r: 110 }, { t: 'heal', color: '#ffb3e6', n: 30 }, { t: 'summon', shape: 'wisp', color: '#ffd6f2', n: 6 }] },
    ups: [
      { lv: 5, cls: 'Penyembuh', name: 'Lagu Pemulih', desc: 'Nada juga menyembuhkan sedikit.', atk: [{ t: 'heal', color: '#ffd6f2', n: 4 }] },
      { lv: 20, cls: 'Penyair Istana', name: 'Akord', desc: 'Tiga not sekaligus.', atk: [{ t: 'proj', shape: 'note', color: '#ffb3e6', size: 8, speed: 520, spread: 22 }] },
      { lv: 35, cls: 'Maestro', name: 'Resonansi', desc: 'Not meledak jadi gelombang suara.', atk: [{ t: 'ring', color: '#ffb3e6', r: 50 }] },
      { lv: 50, cls: 'Suara Kekaisaran', name: 'Simfoni Terakhir', desc: 'Balada Keberanian juga mengguncang musuh.', ult: [{ t: 'ring', color: '#ff7ad1', r: 260 }] },
    ],
  },
  {
    id: 'odile', name: 'Odile Brack', rarity: 'SR', job: 'commander', weapon: 'Genderang perang & rapier', element: 'Komando',
    title: 'Mayor Genderang', color: '#ffcf6a',
    bio: 'Wakil komandan yang tegas. Ia memimpin barisan dengan genderang, bukan teriakan.',
    look: 'stern female officer with short black bob hair, red military jacket with gold epaulettes, war drum on her hip, holding a slender rapier',
    attack: { name: 'Tusukan Rapier', desc: 'Tusukan cepat beruntun.',
      fx: [{ t: 'slash', color: '#fff1c8', size: 30, count: 3 }] },
    ult: { name: 'Genderang Serbu', desc: 'Ritme genderang: semua sekutu +30% kecepatan serang 8 detik.',
      fx: [{ t: 'aura', color: '#ffcf6a', r: 100 }, { t: 'ring', color: '#ffcf6a', r: 200 }, { t: 'ring', color: '#ff8a3d', r: 140 }] },
    ups: [
      { lv: 5, cls: 'Komandan', name: 'Panji Perisai', desc: 'Aura: sekutu +5% pertahanan.', atk: [{ t: 'aura', color: '#ffcf6a', r: 45 }] },
      { lv: 20, cls: 'Komandan Medan', name: 'Ketukan Perang', desc: 'Tiap tusukan memancarkan gelombang genderang.', atk: [{ t: 'ring', color: '#ffcf6a', r: 35 }] },
      { lv: 35, cls: 'Kolonel', name: 'Barisan Tombak', desc: 'Memanggil 2 prajurit tombak bayangan.', atk: [{ t: 'summon', shape: 'sword', color: '#ffcf6a', n: 2 }] },
      { lv: 50, cls: 'Jenderal Genderang', name: 'Mars Kemenangan', desc: 'Genderang Serbu juga memulihkan tembok.', ult: [{ t: 'heal', color: '#ffcf6a', n: 25 }] },
    ],
  },

  // ───────────────────────────── R ─────────────────────────────
  {
    id: 'brannoc', name: 'Brannoc', rarity: 'R', job: 'knight', weapon: 'Kapak perang', element: 'Fisik',
    title: 'Penebang dari Hutan Selatan', color: '#d8a46a',
    bio: 'Mantan penebang kayu yang kehilangan desanya. Kapaknya kini menebang monster, bukan pohon.',
    look: 'burly red-bearded lumberjack warrior with plaid shirt under leather and chainmail armor, holding a large double-bladed war axe',
    attack: { name: 'Belah Kayu', desc: 'Ayunan kapak berat.',
      fx: [{ t: 'slash', color: '#ffe0b8', size: 50, count: 1 }, { t: 'burst', color: '#a06a3a', n: 6 }] },
    ult: { name: 'Pusaran Kapak', desc: 'Berputar dengan kapak, melukai semua musuh dekat.',
      fx: [{ t: 'ring', color: '#ffe0b8', r: 120 }, { t: 'slash', color: '#ffe0b8', size: 70, count: 4 }] },
    ups: [
      { lv: 5, cls: 'Ksatria', name: 'Kapak Tajam', desc: 'Luka pendarahan.', atk: [{ t: 'dot', color: '#c0392b' }] },
      { lv: 20, cls: 'Ksatria Baja', name: 'Lemparan Kapak', desc: 'Sesekali melempar kapak kecil.', atk: [{ t: 'proj', shape: 'hammer', color: '#a06a3a', size: 8, speed: 600 }] },
      { lv: 35, cls: 'Berserker', name: 'Amukan', desc: 'Tebasan ganda saat HP rendah.', atk: [{ t: 'slash', color: '#ff6a4a', size: 55, count: 1 }] },
      { lv: 50, cls: 'Raja Hutan', name: 'Tumbang!', desc: 'Pusaran Kapak diakhiri batang pohon raksasa jatuh.', ult: [{ t: 'meteor', color: '#7a4a2a', r: 120 }] },
    ],
  },
  {
    id: 'calla', name: 'Suster Calla', rarity: 'R', job: 'healer', weapon: 'Buku doa & lentera', element: 'Suci',
    title: 'Biarawati Lentera', color: '#fff0a8',
    bio: 'Biarawati yang mengurus rumah sakit kota. Lenteranya tidak pernah padam meski di malam tergelap.',
    look: 'kind middle-aged nun in white and grey habit, holding a glowing brass lantern and a prayer book, warm smile',
    attack: { name: 'Cahaya Lentera', desc: 'Bola cahaya kecil yang menyilaukan musuh.',
      fx: [{ t: 'proj', shape: 'orb', color: '#fff6c8', size: 7, speed: 420 }, { t: 'burst', color: '#fff0a8', n: 6 }] },
    ult: { name: 'Malam Tanpa Gelap', desc: 'Lentera bersinar terang: menyembuhkan tembok dan meniadakan penalti malam.',
      fx: [{ t: 'aura', color: '#fff0a8', r: 120 }, { t: 'heal', color: '#fff6c8', n: 28 }] },
    ups: [
      { lv: 5, cls: 'Penyembuh', name: 'Doa Penyembuh', desc: 'Menyembuhkan sekutu tiap serangan.', atk: [{ t: 'heal', color: '#fff6c8', n: 5 }] },
      { lv: 20, cls: 'Pendeta', name: 'Silau', desc: 'Cahaya memperlambat musuh.', atk: [{ t: 'ring', color: '#fff0a8', r: 35 }] },
      { lv: 35, cls: 'Santa Cahaya', name: 'Lentera Kembar', desc: 'Dua bola cahaya.', atk: [{ t: 'proj', shape: 'orb', color: '#fff6c8', size: 6, speed: 440, spread: 15 }] },
      { lv: 50, cls: 'Suara Solenne', name: 'Mercusuar', desc: 'Ultimate memancarkan sinar cahaya yang membakar.', ult: [{ t: 'beam', color: '#fff6c8', width: 18 }] },
    ],
  },
  {
    id: 'hobb', name: 'Hobb Grenwick', rarity: 'R', job: 'mage', weapon: 'Granat & sekop', element: 'Ledakan',
    title: 'Penggali Ranjau', color: '#ffa94d',
    bio: 'Penggali parit yang hobi membuat ranjau. Tukang ledakan paling ceria di Thornegate.',
    look: 'short stocky sapper with big nose, miner helmet with candle, dirty brown overalls, shovel on back, holding a round grenade with fizzing fuse',
    attack: { name: 'Granat Tangan', desc: 'Granat kecil melengkung.',
      fx: [{ t: 'proj', shape: 'bomb', color: '#4a4a2a', size: 6, speed: 360, arc: true }, { t: 'boom', color: '#ffa94d', r: 38 }] },
    ult: { name: 'Ladang Ranjau', desc: 'Menanam 6 ranjau di jalur; meledak saat dilewati.',
      fx: [{ t: 'zone', color: '#6a5a2a', r: 160 }, { t: 'rain', shape: 'bomb', color: '#4a4a2a', n: 6, r: 160 }, { t: 'boom', color: '#ffa94d', r: 90 }] },
    ups: [
      { lv: 5, cls: 'Penyihir Mesiu', name: 'Asap Hitam', desc: 'Ledakan meninggalkan asap yang memperlambat.', atk: [{ t: 'zone', color: '#3a3a3a', r: 40 }] },
      { lv: 20, cls: 'Pembuat Ranjau', name: 'Granat Ganda', desc: '2 granat.', atk: [{ t: 'proj', shape: 'bomb', color: '#4a4a2a', size: 6, speed: 340, arc: true, spread: 20 }] },
      { lv: 35, cls: 'Insinyur Ledakan', name: 'Pecahan Besi', desc: 'Ledakan menyebar pecahan.', atk: [{ t: 'burst', color: '#c9ced6', n: 14 }] },
      { lv: 50, cls: 'Raja Ranjau', name: 'Reaksi Berantai', desc: 'Ranjau meledak beruntun ke semua musuh.', ult: [{ t: 'chain', color: '#ffa94d', n: 6 }] },
    ],
  },
  {
    id: 'nell', name: 'Nell Quarrel', rarity: 'R', job: 'archer', weapon: 'Panah silang (crossbow)', element: 'Fisik',
    title: 'Penjaga Menara Jam', color: '#b8c4d6',
    bio: 'Penjaga menara jam kota. Tepat waktu, tepat sasaran.',
    look: 'freckled young woman with orange ponytail, blue guard uniform with brass buttons, heavy repeating crossbow, clockwork gadgets on belt',
    attack: { name: 'Baut Baja', desc: 'Baut crossbow berat.',
      fx: [{ t: 'proj', shape: 'bolt', color: '#e0e6ee', size: 8, speed: 850 }, { t: 'burst', color: '#b8c4d6', n: 4 }] },
    ult: { name: 'Lonceng Tengah Hari', desc: 'Crossbow berulang: 12 baut beruntun seperti dentang jam.',
      fx: [{ t: 'proj', shape: 'bolt', color: '#e0e6ee', size: 8, speed: 900, count: 12, spread: 20 }, { t: 'ring', color: '#ffd84f', r: 80 }] },
    ups: [
      { lv: 5, cls: 'Pemanah', name: 'Baut Berat', desc: 'Memukul mundur musuh kecil.', atk: [{ t: 'ring', color: '#b8c4d6', r: 25 }] },
      { lv: 20, cls: 'Penembak Jitu', name: 'Baut Tembus', desc: 'Menembus 1 musuh.', atk: [{ t: 'proj', shape: 'bolt', color: '#e0e6ee', size: 7, speed: 900, pierce: 1 }] },
      { lv: 35, cls: 'Penembak Mekanik', name: 'Baut Jaring', desc: 'Baut membawa jaring yang menjerat.', atk: [{ t: 'zone', color: '#8d8d8d', r: 30 }] },
      { lv: 50, cls: 'Mata Kekaisaran', name: 'Jam Berhenti', desc: 'Ultimate menghentikan musuh sesaat.', ult: [{ t: 'freeze', color: '#ffd84f' }] },
    ],
  },
  {
    id: 'dace', name: 'Dace Embry', rarity: 'R', job: 'knight', weapon: 'Tombak kavaleri', element: 'Fisik',
    title: 'Lancer Tanpa Kuda', color: '#8fb4ff',
    bio: 'Kudanya tewas di pertempuran pertama. Ia tetap bertarung dengan tombak kavaleri, berjalan kaki.',
    look: 'young lancer with short blond hair, blue tabard over chainmail, round shield, long cavalry lance with pennant',
    attack: { name: 'Tusukan Lance', desc: 'Tusukan panjang yang menembus 2 musuh.',
      fx: [{ t: 'proj', shape: 'spear', color: '#dbe6ff', size: 10, speed: 900, pierce: 1 }] },
    ult: { name: 'Serbuan Tanpa Kuda', desc: 'Berlari menerjang garis musuh dan menembus semuanya.',
      fx: [{ t: 'beam', color: '#8fb4ff', width: 20 }, { t: 'burst', color: '#dbe6ff', n: 24 }] },
    ups: [
      { lv: 5, cls: 'Ksatria', name: 'Pertahanan Tombak', desc: 'Menahan musuh yang mendekat.', atk: [{ t: 'ring', color: '#8fb4ff', r: 30 }] },
      { lv: 20, cls: 'Ksatria Baja', name: 'Tusukan Kembar', desc: 'Menusuk dua kali.', atk: [{ t: 'slash', color: '#dbe6ff', size: 35, count: 2 }] },
      { lv: 35, cls: 'Lancer Kekaisaran', name: 'Tombak Lempar', desc: 'Sesekali melempar tombak kecil.', atk: [{ t: 'proj', shape: 'spear', color: '#8fb4ff', size: 8, speed: 800, arc: true }] },
      { lv: 50, cls: 'Kavaleri Roh', name: 'Kuda Roh', desc: 'Ultimate memanggil roh kudanya.', ult: [{ t: 'summon', shape: 'wolf', color: '#8fb4ff', n: 3 }] },
    ],
  },
  {
    id: 'lysa', name: 'Lysa Fernhollow', rarity: 'R', job: 'mage', weapon: 'Tongkat akar', element: 'Alam/Racun',
    title: 'Dukun Rawa Hijau', color: '#9be36a',
    bio: 'Gadis dari tepi rawa yang mengenal setiap jamur beracun. Racunnya lebih ditakuti monster daripada pedang.',
    look: 'wild-haired swamp witch girl with mossy green hair and flower crown, patchwork green robe, gnarled root staff with glowing mushroom',
    attack: { name: 'Spora Racun', desc: 'Bola spora yang meracuni.',
      fx: [{ t: 'proj', shape: 'orb', color: '#b8ff8a', size: 7, speed: 400, trail: '#5a8a3a' }, { t: 'dot', color: '#9be36a' }] },
    ult: { name: 'Taman Beracun', desc: 'Jamur raksasa tumbuh dan menyemburkan awan racun.',
      fx: [{ t: 'zone', color: '#4a7a2a', r: 170 }, { t: 'burst', color: '#b8ff8a', n: 40 }] },
    ups: [
      { lv: 5, cls: 'Penyihir', name: 'Sulur', desc: 'Sulur menjerat musuh sesaat.', atk: [{ t: 'zone', color: '#3a6a2a', r: 28 }] },
      { lv: 20, cls: 'Penyihir Rawa', name: 'Racun Pekat', desc: 'Racun lebih lama.', atk: [{ t: 'burst', color: '#9be36a', n: 10 }] },
      { lv: 35, cls: 'Druid', name: 'Duri Tanah', desc: 'Duri muncul dari tanah.', atk: [{ t: 'ring', color: '#5a8a3a', r: 40 }] },
      { lv: 50, cls: 'Ibu Rawa', name: 'Hutan Bangkit', desc: 'Taman Beracun menjadi hutan yang memulihkan sekutu.', ult: [{ t: 'heal', color: '#9be36a', n: 24 }] },
    ],
  },

  // ───────────────────────────── N ─────────────────────────────
  {
    id: 'pip', name: 'Pip', rarity: 'N', job: 'archer', weapon: 'Ketapel → busur pendek', element: 'Fisik',
    title: 'Bocah Ketapel', color: '#c8e06a',
    bio: 'Anak yatim yang tinggal di gudang benteng. Bidikannya dengan ketapel lebih baik dari separuh pemanah kota.',
    look: 'small cheerful boy with messy brown hair and patched tunic, oversized leather cap, slingshot in hand, pouch of stones',
    attack: { name: 'Batu Ketapel', desc: 'Batu kecil yang memantul.',
      fx: [{ t: 'proj', shape: 'rock', color: '#9a8a6a', size: 5, speed: 600 }] },
    ult: { name: 'Hujan Kerikil', desc: 'Pip menembak secepat mungkin ke segala arah.',
      fx: [{ t: 'rain', shape: 'rock', color: '#9a8a6a', n: 18, r: 150 }] },
    ups: [
      { lv: 5, cls: 'Pemanah', name: 'Busur Pertama', desc: 'Berganti ke busur pendek.', atk: [{ t: 'proj', shape: 'arrow', color: '#e6e6c8', size: 7, speed: 750 }] },
      { lv: 20, cls: 'Penembak Jitu', name: 'Panah Pantul', desc: 'Panah memantul ke musuh lain.', atk: [{ t: 'chain', color: '#c8e06a', n: 1 }] },
      { lv: 35, cls: 'Pemburu Elang', name: 'Teman Burung', desc: 'Burung gereja peliharaannya ikut menyerang.', atk: [{ t: 'summon', shape: 'bird', color: '#c8a46a', n: 1 }] },
      { lv: 50, cls: 'Pahlawan Gudang', name: 'Panah Harapan', desc: 'Ultimate jadi hujan panah emas.', ult: [{ t: 'rain', shape: 'arrow', color: '#ffd84f', n: 20, r: 180 }] },
    ],
  },
  {
    id: 'tamsin', name: 'Tamsin', rarity: 'N', job: 'knight', weapon: 'Garpu jerami → tombak', element: 'Fisik',
    title: 'Gadis Ladang', color: '#e0c08a',
    bio: 'Anak petani yang mengungsi ke kota. Garpu jeraminya sudah menusuk lebih banyak laba-laba dari yang mau ia hitung.',
    look: 'sturdy farm girl with blonde pigtails, straw hat on back, simple brown dress with leather vest, holding a pitchfork like a spear',
    attack: { name: 'Tusuk Jerami', desc: 'Tusukan garpu jerami.',
      fx: [{ t: 'slash', color: '#f6e6c0', size: 32, count: 1 }] },
    ult: { name: 'Amuk Ladang', desc: 'Tusukan beruntun penuh amarah.',
      fx: [{ t: 'slash', color: '#f6e6c0', size: 45, count: 5 }, { t: 'burst', color: '#e0c08a', n: 20 }] },
    ups: [
      { lv: 5, cls: 'Milisi (pilih job)', name: 'Tombak Asli', desc: 'Dapat tombak dari gudang senjata.', atk: [{ t: 'proj', shape: 'spear', color: '#e6e6e6', size: 8, speed: 800 }] },
      { lv: 20, cls: 'Penjaga Ladang', name: 'Sapuan', desc: 'Menyapu 2 musuh.', atk: [{ t: 'slash', color: '#f6e6c0', size: 50, count: 1 }] },
      { lv: 35, cls: 'Ksatria Rakyat', name: 'Semangat Desa', desc: 'Aura kecil semangat.', atk: [{ t: 'aura', color: '#e0c08a', r: 40 }] },
      { lv: 50, cls: 'Pahlawan Rakyat', name: 'Panen Raya', desc: 'Ultimate menebas dalam lingkaran besar.', ult: [{ t: 'ring', color: '#ffd84f', r: 150 }] },
    ],
  },
  {
    id: 'oskar', name: 'Oskar', rarity: 'N', job: 'knight', weapon: 'Palu tempa', element: 'Fisik',
    title: 'Murid Pandai Besi', color: '#ff9a6a',
    bio: 'Murid pandai besi yang kabur dari bengkel untuk ikut bertarung. Palu tempanya masih hangat.',
    look: 'lanky teenage blacksmith apprentice with soot on face, short dark hair, leather apron, thick gloves, swinging a forge hammer',
    attack: { name: 'Pukul Tempa', desc: 'Pukulan palu tempa, kadang memercik api.',
      fx: [{ t: 'slash', color: '#ffd0b8', size: 34, count: 1 }, { t: 'burst', color: '#ff9a6a', n: 6 }] },
    ult: { name: 'Bara Tempa', desc: 'Menghantam tanah; percikan bara menyebar.',
      fx: [{ t: 'ring', color: '#ff7a3d', r: 110 }, { t: 'burst', color: '#ffcf70', n: 30 }] },
    ups: [
      { lv: 5, cls: 'Milisi (pilih job)', name: 'Palu Berat', desc: 'Pukulan lebih kuat.', atk: [{ t: 'ring', color: '#ff9a6a', r: 28 }] },
      { lv: 20, cls: 'Penempa Perang', name: 'Palu Terbang', desc: 'Melempar palu kecil.', atk: [{ t: 'proj', shape: 'hammer', color: '#8d8d8d', size: 7, speed: 600 }] },
      { lv: 35, cls: 'Ksatria Bara', name: 'Palu Membara', desc: 'Pukulan membakar.', atk: [{ t: 'dot', color: '#ff7a3d' }] },
      { lv: 50, cls: 'Pandai Besi Kekaisaran', name: 'Landasan Jatuh', desc: 'Ultimate menjatuhkan landasan besi raksasa.', ult: [{ t: 'meteor', color: '#5a5a5a', r: 110 }] },
    ],
  },
  {
    id: 'tobin', name: 'Tobin Reed', rarity: 'N', job: 'archer', weapon: 'Musket tua', element: 'Mesiu',
    title: 'Milisi Musket', color: '#d6b38a',
    bio: 'Penjual roti yang mewarisi musket tua kakeknya. Isi ulangnya lama, tapi suaranya menakutkan.',
    look: 'nervous young militiaman with curly hair, flour-dusted baker apron over padded gambeson, old long musket, powder horn',
    attack: { name: 'Tembakan Tua', desc: 'Tembakan musket lambat tapi keras.',
      fx: [{ t: 'burst', color: '#cfcfcf', n: 8, at: 'hero' }, { t: 'proj', shape: 'bullet', color: '#e6e6e6', size: 4, speed: 1000 }] },
    ult: { name: 'Tembakan Gemetar', desc: 'Menembak 5 kali beruntun dengan panik (tapi kena!).',
      fx: [{ t: 'proj', shape: 'bullet', color: '#e6e6e6', size: 4, speed: 1000, count: 5, spread: 25 }, { t: 'burst', color: '#cfcfcf', n: 20 }] },
    ups: [
      { lv: 5, cls: 'Milisi (pilih job)', name: 'Isi Cepat', desc: 'Isi ulang lebih cepat.', atk: [{ t: 'aura', color: '#d6b38a', r: 25 }] },
      { lv: 20, cls: 'Penembak', name: 'Peluru Tabur', desc: 'Peluru menyebar seperti shotgun.', atk: [{ t: 'proj', shape: 'bullet', color: '#e6e6e6', size: 3, speed: 950, count: 3, spread: 18 }] },
      { lv: 35, cls: 'Penembak Garis', name: 'Bayonet', desc: 'Tusukan bayonet di jarak dekat.', atk: [{ t: 'slash', color: '#e6e6e6', size: 30, count: 1 }] },
      { lv: 50, cls: 'Veteran Musket', name: 'Salvo Roti', desc: 'Ultimate diakhiri ledakan mesiu.', ult: [{ t: 'boom', color: '#ffcf70', r: 100 }] },
    ],
  },
  {
    id: 'mira', name: 'Mira Pell', rarity: 'N', job: 'healer', weapon: 'Botol ramuan', element: 'Herbal',
    title: 'Gadis Tabib', color: '#8ae0c0',
    bio: 'Murid tabib kota yang selalu membawa tas penuh ramuan. Lemparannya kadang meleset, tapi ramuannya manjur.',
    look: 'small shy healer girl with teal hair in a bun, white apron with green cross, satchel of herbs, holding a bubbling green potion flask',
    attack: { name: 'Lempar Botol', desc: 'Melempar botol ramuan pahit ke musuh.',
      fx: [{ t: 'proj', shape: 'flask', color: '#8ae0c0', size: 6, speed: 380, arc: true }, { t: 'burst', color: '#8ae0c0', n: 8 }] },
    ult: { name: 'Hujan Ramuan', desc: 'Melempar ramuan penyembuh ke seluruh tembok.',
      fx: [{ t: 'heal', color: '#8ae0c0', n: 30 }, { t: 'aura', color: '#8ae0c0', r: 80 }] },
    ups: [
      { lv: 5, cls: 'Penyembuh', name: 'Ramuan Hijau', desc: 'Lemparan menyembuhkan sekutu terdekat.', atk: [{ t: 'heal', color: '#8ae0c0', n: 4 }] },
      { lv: 20, cls: 'Tabib', name: 'Ramuan Asam', desc: 'Botol ke musuh jadi asam.', atk: [{ t: 'zone', color: '#5ab88a', r: 35 }] },
      { lv: 35, cls: 'Alkemis Penyembuh', name: 'Dua Botol', desc: 'Melempar 2 botol.', atk: [{ t: 'proj', shape: 'flask', color: '#ffb3e6', size: 6, speed: 380, arc: true, spread: 20 }] },
      { lv: 50, cls: 'Tabib Kekaisaran', name: 'Obat Mujarab', desc: 'Ultimate juga menghapus semua debuff.', ult: [{ t: 'pillar', color: '#b8ffe0', w: 50 }] },
    ],
  },
];

// sanity: 25 heroes
export const HERO_COUNT = HEROES.length;
