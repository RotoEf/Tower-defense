# Protect the Empire

Game tower defense PvE berbasis web (HTML5 + JavaScript, tanpa build step).
Pertahankan kota benteng **Thornegate** dari gelombang monster, sambil mengirim party terbaik menembus dungeon di bawah **Danau Kelam** untuk mengalahkan **Duchess Selvira**.

## Cara main (lokal)
```
python3 -m http.server 8000
```
Lalu buka http://localhost:8000. (Harus lewat server karena memakai ES modules.)
Bisa juga di-hosting gratis lewat GitHub Pages (Settings → Pages → branch `main`, folder root).

## Isi prototipe v0.1
- Prolog + **Stage 0** (tutorial): bertahan 40 detik melawan Ratu Jaring Abu lalu mundur.
- **Stage 1–50**, setiap kelipatan 5 = Boss Stage (Gelombang Pasang). Konten khusus di stage 1–5, sisanya generator.
- **Pembagian pasukan**: Tembok (maks 6) vs Ekspedisi dungeon (maks 5) vs Cadangan. Ekspedisi berjalan di malam hari setelah tiap stage; gagal = hero terluka 1 stage.
- **Komandan** dengan trait Panji Perang, Panji Perisai, Suara Lantang, Kehadiran Teguh, Perintah Agung.
- **Sinergi party**: Perisai Kembar (2 Ksatria), Tembok Besi (4), Benteng Hidup (5), Sumpah Garda, Hujan Anak Panah, Lingkar Arkana.
- **Rarity** N/R/SR/SSR/EX, pilih job di Lv5, naik kelas di Lv20/35/50.
- **Dark Events** (Sarang Bertelur, Serbuan Malam, Lolongan Teror) + **Berkah Solenne** (Front Sempit, Mata Burung Hantu, Restu Solenne).
- **Kotak hadiah**: 10 N → 1 R, 10 R → 1 SR, 5 SR → 1 SSR.
- Skill aktif di pertempuran: Perintah Agung, Jebakan Lubang, Meriam. Progres tersimpan otomatis (localStorage).

Debug: tambahkan `?speed=10` di URL untuk mempercepat pertempuran.

## Struktur
- `index.html`, `style.css`
- `js/data.js` — semua data game (job, musuh, stage, sinergi, cerita)
- `js/state.js` — hero, level, save/load, kotak hadiah
- `js/battle.js` — pertempuran di canvas
- `js/main.js` — layar dan alur game
