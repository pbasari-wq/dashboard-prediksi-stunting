# Sumber halaman Kohor Posyandu (Panel 1)

Dibuat 8 Desember 2026.

- `src/kohor.js`: logika (baca CSV, pilih jendela, 26 atribut statis, prediksi lewat mesin.js).
- `src/kohor-templat.html`: tampilan.
- `build/buat_contoh.py`: membuat `contoh_kohor.csv` (40 anak dari cuplikan.csv, seed 7).
- `build/bangun_kohor.py`: menyusun `kohor-posyandu.html` dan `kohor-posyandu-mandiri.html`.
- `build/uji_kohor.js`: 18 uji otomatis (`node build/uji_kohor.js`).
- `build/uji_ui.js`: uji peramban dengan Playwright.

Jalankan dari folder yang berisi `mesin.js`, `lms_who.json`, `cuplikan.csv`, dan
`model_ga.json` (salin `model_ga.json` dari `Claude outputs/`), dengan susunan `src/` dan `build/` seperti di sini.

Aturan jendela sama dengan pembangunan dataset latih (`deret_kelompok_a.py`): penimbangan pada
umur s, s+3, s+6 bulan (s = 0, 3, …, 15), toleransi ±1 bulan, prediksi untuk umur s+9 bulan.

## Perbaikan Panel 1 (8 Des 2026)
`build/perbaiki_panel1.py` menyelaraskan `dashboard-prediksi*.html` dengan dataset latih:
aturan jendela jadwal s, s+3, s+6 (±1 bulan) menggantikan aturan jarak 2–4 bulan; `umur_awal` = bulan
jadwal; umur prediksi ditampilkan s+9; batas kewajaran WHO (HAZ −6..6, WAZ −6..5) di Panel 1 dan kohor.
`build/uji_panel1.js` mengisi formulir Panel 1 untuk 600 jendela cuplikan.csv: versi lama menolak 164,
versi baru menolak 5 (dua anak dengan berat 1,0 dan 1,6 kg); selisih peluang ≤ 0,06 poin persen kecuali
baris wilayah_ada = 0 (atribut yang tidak dapat diisi dari formulir).
