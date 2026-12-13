# Last Line Tower Defense (prototipe)

Game tower defense untuk HP Android, dibuat dengan **Godot 4**. Jaga kristal
**Jantung Lumen** di kiri layar dari **Gerombolan Kabut** yang datang dari kanan.
Semua gambar masih berupa kotak berwarna; seni asli menyusul setelah gameplay terasa seru.

![Screenshot prototipe](docs/screenshot.png)

## Isi prototipe ini

- 1 layar pertempuran (landscape): benteng + HP di kiri, grid hero 3 x 5, monster dari kanan.
- 3 hero yang menyerang otomatis, masing-masing dengan 1 ultimate:
  - **Kael** (pedang): menebas musuh di barisnya dan memperlambat mereka 20%. Ultimate *Pedang Fajar* menyapu satu baris.
  - **Bram** (senapan): tembakan jarak jauh. Ultimate *Tembakan Terakhir* ke musuh dengan HP tertinggi.
  - **Pipa** (bom): ledakan area. Ultimate *Tong Mesiu Raksasa* meledakkan tengah medan.
- 2 monster: **Tikus Kabut** (kecil, cepat) dan **Prajurit Kerangka** (lambat, pukulan keras).
- 3 stage, masing-masing 5 gelombang. Menang memberi 1 sampai 3 bintang sesuai sisa HP benteng.
- Energi **Semangat** terisi pelan dan dipakai untuk menurunkan hero.
- Tombol kecepatan x1 / x2.

## Cara main

1. Ketuk kartu hero di bawah (butuh Semangat).
2. Ketuk petak kosong di grid depan benteng. Hero langsung menyerang sendiri.
3. Setiap serangan mengisi meteran hero. Kalau kartunya bertuliskan **SIAP!**, ketuk untuk memakai ultimate.
4. Bertahan sampai gelombang 5 selesai. HP benteng habis = kalah.

## Cara membuka dan menjalankan di komputer

1. Download **Godot 4.6** (versi standar, bukan .NET) dari <https://godotengine.org/download>.
   Ekstrak lalu jalankan, tidak perlu install.
2. Download project ini: di halaman GitHub klik tombol hijau **Code** > **Download ZIP**, lalu ekstrak.
   (Kalau sudah pakai Git: `git clone https://github.com/RotoEf/Tower-defense.git`.)
3. Di Godot, klik **Import**, pilih file `project.godot` di folder project, lalu klik **Import & Edit**.
4. Tekan **F5** (atau tombol ▶ di kanan atas) untuk main. Klik mouse = ketukan jari.

## Cara memasang di HP Android (nanti)

Ringkasnya: install Android SDK dan JDK 17, buka **Editor > Editor Settings > Export > Android**
untuk mengisi lokasinya, lalu **Project > Export > Add... > Android** dan klik **Export Project** untuk
membuat file APK. Panduan resmi langkah demi langkah:
<https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_android.html>.
Kita bisa siapkan bersama di langkah berikutnya.

## Mengubah angka tanpa memprogram

Semua angka permainan ada di folder `data/` dan bisa diubah dengan editor teks biasa:

| File | Isinya |
| --- | --- |
| `data/heroes.json` | Biaya, damage, jangkauan, kecepatan serang, dan ultimate tiap hero |
| `data/monsters.json` | HP, kecepatan, dan damage tiap monster |
| `data/stages/stage_1.json` dst. | HP benteng, Semangat awal, dan isi tiap gelombang |

Contoh satu kelompok monster di file stage:
`{ "monster": "tikus", "count": 8, "lane": 0, "interval": 1.0 }` artinya 8 Tikus Kabut,
muncul tiap 1 detik. `lane` 0 = baris acak, 1 sampai 5 = baris tertentu (1 paling atas).

## Isi folder

| Folder / file | Fungsi |
| --- | --- |
| `scenes/battle.tscn` | Scene utama (layar pertempuran) |
| `scripts/battle.gd` | Aturan pertempuran: gelombang, grid, energi, UI, menang/kalah |
| `scripts/hero.gd` | Perilaku hero dan ultimate |
| `scripts/monster.gd` | Perilaku monster |
| `scripts/projectile.gd` | Peluru dan bom |
| `scripts/effect.gd` | Efek ledakan, sinar, dan angka damage |
| `scripts/game.gd` | Data yang dibawa antar stage (stage aktif) |
| `tests/smoke_test.tscn` | Tes otomatis: memainkan ketiga stage tanpa layar |

Tes otomatis bisa dijalankan dari terminal: `godot --headless res://tests/smoke_test.tscn`.

## Membuat APK Android

Preset export Android sudah ada di `export_presets.cfg` (landscape, arm64 + armv7, tanpa folder `tests/`).
Di Godot: pasang export templates 4.6.1 dan Android SDK, lalu **Project > Export > Android > Export Project**.
Dari terminal (kunci tanda tangan diberikan lewat variabel lingkungan, jangan di-commit):

```
GODOT_ANDROID_KEYSTORE_RELEASE_PATH=/path/ke/kunci.keystore \
GODOT_ANDROID_KEYSTORE_RELEASE_USER=alias \
GODOT_ANDROID_KEYSTORE_RELEASE_PASSWORD=sandi \
godot --headless --export-release Android build/last-line-tower-defense.apk
```

## Belum ada (menyusul)

Dialog cerita pembuka, XP dan naik level, Meriam Dinding, menu utama, suara, dan seni asli.
Detail rencananya ada di dokumen desain game.
