# Protect the Empire

Game tower defense PvE berbasis web (HTML5 + JavaScript, tanpa build step).
Pertahankan kota benteng **Thornegate** dari gelombang monster, sambil mengirim party terbaik menembus dungeon di bawah **Danau Kelam** untuk menemui **Duchess Selvira**.

Cerita: Elden menenggelamkan kerajaan **Mirefall** 60 tahun lalu demi menyelamatkan manusia (kisah game pertama). Kini cucunya, **Rowan Vale**, menjaga benteng utara dari monster yang keluar dari sana. Adegan cerita ada di `STORY` dalam `js/data.js`.

## Cara main (lokal)
```
python3 -m http.server 8000
```
Lalu buka http://localhost:8000. (Harus lewat server karena memakai ES modules.)
Bisa juga di-hosting gratis lewat GitHub Pages (Settings → Pages → branch `main`, folder root).

## Baru di v0.3 — pertempuran 3D
- Pertempuran sekarang **3D** (Three.js, gaya low-poly indie): tembok batu dengan menara, kota di belakang, hutan, bayangan & kabut.
- **Hero jarak jauh di atas tembok, hero melee di depan tembok** (melee punya HP dan menahan monster). Hero **cadangan** bisa ditukar masuk kapan saja; melee yang tumbang keluar ke cadangan.
- 8 hero awal punya **model 3D ber-rig + animasi** (ayun kapak/pedang, tusuk tombak, panah, sihir, idle, ultimate). 12 monster punya model 3D.
- **Ultimate**: bar ULT terisi tiap serangan; ketuk hero yang menyala. Efek: meteor (penyihir), hujan panah (pemanah/komandan), pilar cahaya + gelombang kejut (melee), kubah penyembuh (healer), guncangan layar.
- **Tutorial (Stage 0)**: semua fitur benteng dibuka & maksimal sementara (tembok kuat, meriam reload cepat, 8 barikade, menara, golem).
- Seluruh teks game sekarang **bahasa Inggris**.
- Model 3D dibuat dengan Higgsfield (Rodin Gen-2.5 image-to-3D dari sprite, rigging + animasi Meshy), dikompres dengan gltf-transform. Three.js r170 di `vendor/` (lisensi MIT).

## Isi prototipe v0.2
- Prolog + **Stage 0** (tutorial), **Stage 1–50** dengan Boss Stage tiap kelipatan 5. Konten khusus stage 1–10.
- **Medan bergambar** + 12 sprite monster (Ratu Jaring Abu, Uskup Tulang, Golem Rune, Wyvern Rawa, Duchess Selvira, dll.).
- **Fase Persiapan** sebelum gelombang: pasang **barikade kayu** (monster memutar → killzone; Pendobrak & Boss menghancurkannya), **menara mini**, **golem**, jebakan.
- **Ekonomi**: monster & ekspedisi menjatuhkan **Batu Sihir** → dijual di **Balai Dagang** jadi gold.
- **Kota Thornegate** (bangun & upgrade gedung): Tavern (satu-satunya tempat rekrut N–SSR), Balai Dagang, Bengkel Benteng (bangun ulang & upgrade tembok/meriam/jebakan/barikade), Toko Equipment (Dasar & Menengah), Blacksmith (enchance & tempa), Gereja (sembuhkan hero terluka), Arena Latihan (XP untuk hero cadangan), **Penjual Keliling** acak mulai stage 3.
- **Equipment** 3 slot per hero, **Kitab Trait**, kotak hadiah (menara mini, golem, item unik, kitab trait, bahan; tidak ada hero).
- Pembagian pasukan Tembok / Ekspedisi / Cadangan, Komandan + sinergi party, rarity N–EX, job Lv5, naik kelas Lv20/35/50, Dark Events + Berkah Solenne, gabung kotak.

Gambar gedung/medan/ikon dibuat dengan nano banana; sprite monster dari desain Edward (`assets/monsters`).

Debug: tambahkan `?speed=10` di URL untuk mempercepat pertempuran.

## Struktur
- `index.html`, `style.css`
- `js/data.js` — semua data game (job, musuh, stage, sinergi, cerita)
- `js/state.js` — hero, level, save/load, kotak hadiah
- `js/economy.js` — gold, Batu Sihir, gedung kota, equipment, tavern, benteng
- `js/battle.js` — pertempuran 3D (Three.js)
- `assets/models/` — model GLB monster, hero ber-rig (`<id>_rig.glb`), animasi bersama (`anim_shared.glb`)
- `vendor/` — Three.js + GLTFLoader + SkeletonUtils
- `js/main.js` — layar dan alur game
