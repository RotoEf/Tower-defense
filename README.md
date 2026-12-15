# Protect the Empire

Game tower defense PvE berbasis web (HTML5 + JavaScript, tanpa build step).
Pertahankan kota benteng **Thornegate** dari gelombang monster, sambil mengirim party terbaik menembus dungeon di bawah **Danau Kelam** untuk mengalahkan **Duchess Selvira**.

## Cara main (lokal)
```
python3 -m http.server 8000
```
Lalu buka http://localhost:8000. (Harus lewat server karena memakai ES modules.)
Bisa juga di-hosting gratis lewat GitHub Pages (Settings → Pages → branch `main`, folder root).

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
- `js/battle.js` — pertempuran di canvas
- `js/main.js` — layar dan alur game
