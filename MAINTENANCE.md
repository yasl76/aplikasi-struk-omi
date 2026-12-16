# Panduan Maintenance, Branching Git & Rilis (`aplikasi-struk-omi`)

Dokumen ini menjadi panduan standar untuk pengelolaan repository Git, pengembangan fitur baru, perbaikan bug, serta rilis pembaruan ke komputer toko.

---

## 1. Strategi Branch Git (Gitflow Praktis)

Repository menggunakan struktur branch terpisah agar versi produksi di komputer toko selalu stabil:

| Branch | Fungsi & Aturan |
| :--- | :--- |
| `main` | **Branch Produksi Stabil.** Hanya berisi kode yang sudah lulus 100% `npm test` dan siap di-build menjadi `.exe` untuk komputer toko. Setiap rilis diberi tag (`v1.0.0`, `v1.1.0`, dst.). |
| `develop` | **Branch Integrasi Pengembangan.** Tempat menggabungkan semua fitur baru dan perbaikan sebelum masuk ke rilis berikutnya. |
| `release/vX.Y.Z` | **Branch Persiapan Rilis** (contoh: `release/v1.0.0`, `release/v1.1.0`). Dibuat dari `develop` untuk finalisasi versi (`package.json`, `CHANGELOG.md`, uji akhir) lalu di-merge ke `main` dan `develop`. |
| `feature/<nama>` | **Branch Fitur Baru** (contoh: `feature/grafik-per-kasir`, `feature/export-pdf`). Dibuat dari `develop` dan di-merge kembali ke `develop`. |
| `fix/<nama>` | **Branch Perbaikan Bug Non-Darurat** (contoh: `fix/format-diskon-baru`). Dibuat dari `develop` dan di-merge ke `develop`. |
| `hotfix/<nama>` | **Branch Perbaikan Darurat Produksi** (contoh: `hotfix/parser-metode-bayar-baru`). Dibuat langsung dari `main`, setelah selesai di-merge ke `main` (dengan tag patch baru mis. `v1.0.1`) **dan** `develop`. |

### Konvensi Pesan Commit (Bahasa Indonesia)
Gunakan awalan tipe commit agar riwayat mudah dibaca:
- `feat(scope): ...` — Penambahan fitur baru (mis. `feat(ui): tambah preview laporan Excel 4-sheet`)
- `fix(scope): ...` — Perbaikan bug (mis. `fix(parser): perbaiki deteksi kartu EDC masked 16 digit`)
- `perf(scope): ...` — Peningkatan performa (mis. `perf(main): aktifkan incremental history cache 500+ file`)
- `test(scope): ...` — Penambahan/perbaikan pengujian otomatis
- `docs: ...` — Perubahan dokumentasi (`README.md`, `MAINTENANCE.md`, `CHANGELOG.md`)
- `chore: ...` — Perubahan konfigurasi build, versi `package.json`, atau `.gitignore`

---

## 2. Alur Kerja Harian Pengembangan

### A. Menambah Fitur Baru
```powershell
git checkout develop
git checkout -b feature/nama-fitur-baru
# ... lakukan perubahan kode ...
npm run build:css
npm test
git add .
git commit -m "feat(ui): deskripsi singkat fitur baru"
git checkout develop
git merge --no-ff feature/nama-fitur-baru -m "merge: gabungkan feature/nama-fitur-baru ke develop"
git branch -d feature/nama-fitur-baru
```

### B. Melakukan Rilis Versi Baru ke Komputer Toko
```powershell
# 1. Buat branch rilis dari develop
git checkout develop
git checkout -b release/v1.1.0

# 2. Naikkan "version" di package.json (1.0.0 -> 1.1.0)
#    Jika rumus hitung/struktur rekap berubah, naikkan HISTORY_CACHE_VERSION di main.js!
#    Perbarui CHANGELOG.md dengan daftar perubahan versi baru.

# 3. Verifikasi wajib
npm run build:css
npm test
npm run dist

# 4. Commit rilis & gabungkan ke main + buat tag versi
git add package.json package-lock.json CHANGELOG.md src/ui/style.css
git commit -m "chore(release): rilis versi v1.1.0"

git checkout main
git merge --no-ff release/v1.1.0 -m "release: rilis v1.1.0 ke produksi"
git tag -a v1.1.0 -m "Rilis v1.1.0 - ringkasan perubahan"

# 5. Sinkronkan kembali ke develop
git checkout develop
git merge --no-ff main -m "chore: sinkronisasi main v1.1.0 ke develop"

# 6. Push seluruh branch dan tag ke remote (jika sudah terhubung ke GitHub)
git push origin main develop
git push origin --tags
```

---

## 3. SOP Penanganan Format Struk Baru dari Mesin Kasir OMI
1. **Deteksi Otomatis:** Jika tombol audit di pojok kanan atas Dashboard berubah merah (**`Cek Audit`**), klik tombol tersebut untuk melihat pos `SLIP PENJUALAN` mana yang selisih.
2. **Isolasi Masalah:** Salin 1 file `.TXT` tanggal bermasalah ke folder sementara di komputer development (jangan simpan file log asli toko ke repository Git!).
3. **Perbaiki & Kunci dengan Regresi Test:**
   - Sesuaikan regex/logika di `src/core/parser.js` atau `src/core/reconciler.js`.
   - Tambahkan kasus uji sintetis baru (tanpa data pribadi kasir/pelanggan) ke `test-qa.js`.
   - Pastikan `npm test` lulus 100% dan cek ulang file `.TXT` bermasalah tadi hingga status `VERIFIED` (selisih Rp 0).
4. **Rilis Patch:** Naikkan versi patch (`1.0.0` → `1.0.1`), naikkan `HISTORY_CACHE_VERSION` di `main.js`, lalu jalankan `npm run dist`.

---

## 4. Perawatan & Troubleshooting di Komputer Toko
- **Lokasi Data Aplikasi (Terpisah dari Folder Kasir):**
  - `%APPDATA%\omi-pos-analyzer\config.json` (folder terpilih & preferensi tema Light/Dark)
  - `%APPDATA%\omi-pos-analyzer\pos_history_cache.json` (cache riwayat rekap inkremental)
  - `%APPDATA%\omi-pos-analyzer\sim_state.json` (simulasi hitungan kas laci)
- **Reset Bersih:** Tutup aplikasi lalu hapus folder `%APPDATA%\omi-pos-analyzer`. Aplikasi akan memulai ulang dengan bersih tanpa menyentuh file log kasir.
- **Rollback Aman:** Sebelum menimpa file `.exe` di komputer toko dengan versi baru, pindahkan `.exe` lama ke subfolder `backup/`.
- **Privasi Repository Public:** Seluruh file log struk `.TXT` dikecualikan melalui `.gitignore`, sehingga repository **100% aman dipublikasikan (Public)** tanpa risiko kebocoran data transaksi, nomor kartu, maupun data kasir/pelanggan.
- **Distribusi `.exe` via GitHub Releases (1-Klik Download di PC Toko):**
  1. Buka halaman **Releases** pada repository GitHub Anda (`https://github.com/yael23/aplikasi-struk-omi/releases`).
  2. Klik **Draft a new release** → pilih tag versi (misal `v1.0.0`).
  3. Unggah file `dist/OMI-POS-Log-Analyzer-Portable-1.0.0.exe` ke kotak **Attach binaries** lalu klik **Publish release**.
  4. Di komputer toko, cukup buka `https://github.com/yael23/aplikasi-struk-omi/releases/latest` di browser dan klik file `.exe` untuk mengunduh langsung tanpa perlu login atau install Git/Node.js.
