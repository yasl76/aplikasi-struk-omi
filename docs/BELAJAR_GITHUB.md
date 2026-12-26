# Panduan Belajar GitHub — Studi Kasus `aplikasi-struk-omi`

Panduan ini disusun khusus agar Anda bisa belajar **Git & GitHub dari nol sampai paham alur profesionalnya**, menggunakan proyek nyata Anda sendiri (**`yasl76/aplikasi-struk-omi`**) sebagai contoh langsung—bukan teori abstrak.

---

## Bab 1: Apa Bedanya Git dan GitHub?

Banyak pemula mengira Git dan GitHub itu sama. Padahal keduanya punya peran yang berbeda namun saling melengkapi:

| Aspek | **Git** (Di Komputer Anda) | **GitHub** (Di Cloud / Browser) |
| :--- | :--- | :--- |
| **Analogi** | **Mesin waktu / buku catatan revisi** di laptop Anda. | **Brankas online + ruang kerja + etalase rilis** di internet. |
| **Fungsi Utama** | Mencatat setiap perubahan kode (*commit*), membuat cabang percobaan (*branch*), dan bisa mundur ke versi lama kapan saja. | Menyimpan cadangan repository (*remote*), menampilkan dokumentasi (`README.md`), review perubahan (*Pull Request*), menjalankan tes otomatis (*Actions*), dan membagikan file `.exe` (*Releases*). |
| **Contoh di Proyek Ini** | Folder `.git` di `C:\aplikasi struk` dan perintah `git commit`. | Halaman https://github.com/yasl76/aplikasi-struk-omi. |

---

## Bab 2: 10 Istilah Wajib GitHub (Dengan Contoh Nyata Proyek Ini)

### 1. Repository (*Repo*)
**Repository** adalah "folder proyek pintar" yang menyimpan seluruh kode, dokumentasi, dan riwayat perubahannya sejak hari pertama.
- Repo proyek Anda: **`yasl76/aplikasi-struk-omi`** (`yasl76` = pemilik akun, `aplikasi-struk-omi` = nama repo).

### 2. Local vs Remote (`origin`)
- **Local:** Salinan repo yang ada di laptop/PC Anda (`C:\aplikasi struk`).
- **Remote (`origin`):** Salinan repo yang ada di server GitHub (`https://github.com/yasl76/aplikasi-struk-omi.git`).
- Mengirim perubahan dari Local → GitHub disebut **`git push`**.
- Mengambil perubahan terbaru dari GitHub → Local disebut **`git pull`**.

### 3. Commit (Titik Simpan)
**Commit** adalah "save point" seperti di game. Setiap commit memiliki:
- **Kode unik (SHA)**, misal `b71ba3b` atau `9aaee69`.
- **Pesan commit** yang menjelaskan *apa* dan *mengapa* berubah.

Di proyek ini kita memakai gaya pesan rapi (**Conventional Commits** Bahasa Indonesia):
- `feat(scope): ...` → menambah fitur baru
- `fix(scope): ...` → memperbaiki bug
- `docs: ...` → mengubah dokumentasi (`README.md`, `docs/`, `CHANGELOG.md`)
- `test(scope): ...` → menambah/memperbaiki tes otomatis (`test-qa.js`)
- `chore: ...` → pekerjaan pendukung (naikkan versi `package.json`, `.gitignore`, CI)

### 4. Branch (Cabang Kerja)
Bayangkan Anda sedang memperbaiki buku catatan kasir, tapi tidak mau merusak buku asli yang sedang dipakai. Anda memfotokopi halamannya dulu untuk corat-coret—itulah **Branch**.

Di proyek ini kita memakai pola **Gitflow praktis** dengan 2 branch permanen di GitHub:

```mermaid
gitGraph
  commit id: "v1.0.0" tag: "v1.0.0"
  branch develop
  checkout develop
  branch feature/titan
  commit id: "feat: TITAN PLU 74*"
  checkout develop
  merge feature/titan
  checkout main
  merge develop id: "v1.1.0" tag: "v1.1.0"
  checkout develop
  merge main
  branch feature/omi-target
  commit id: "feat: Bulanan OMI & SPD"
  checkout main
  merge feature/omi-target id: "v1.2.0" tag: "v1.2.0"
  checkout develop
  merge main id: "sync develop v1.2.0"
```

- **`main`** → Versi **produksi stabil** (siap di-build menjadi `.exe` untuk komputer toko). Tidak boleh berisi kode setengah jadi.
- **`develop`** → Jalur **integrasi pengembangan**. Tempat menggabungkan fitur baru sebelum siap dirilis ke `main`.
- **`feature/<nama>` / `docs/<nama>` / `fix/<nama>`** → Branch **sementara** untuk mengerjakan 1 tugas spesifik. Setelah selesai dan digabungkan (*merge*), branch sementara ini **dihapus** agar daftar branch di GitHub tetap bersih (hanya `main` & `develop`).

### 5. Merge (Menggabungkan Cabang)
**Merge** menyatukan perubahan dari branch sementara (mis. `docs/rapihkan-github-dokumentasi`) kembali ke `main` atau `develop`. Riwayat lengkapnya tetap tercatat rapi, tidak ada pekerjaan yang hilang.

### 6. Pull Request (PR) — Meja Review Sebelum Merge
Di GitHub, daripada langsung mendorong perubahan ke `main`, praktik terbaiknya adalah:
1. Push branch baru ke GitHub.
2. Buka **Pull Request (PR)** ke `main` (atau `develop`).
3. Di halaman PR, Anda bisa melihat:
   - Daftar seluruh baris yang ditambah (hijau) & dihapus (merah) di tab **Files changed**.
   - Checklist template dari [`.github/PULL_REQUEST_TEMPLATE.md`](../.github/PULL_REQUEST_TEMPLATE.md).
   - Hasil otomatis tes **GitHub Actions CI** (tanda centang hijau ✅ atau silang merah ❌).
4. Setelah yakin semuanya hijau & rapi, klik **Merge pull request** dan hapus branch sementara tersebut.

> **Tips Belajar:** Buka tab **Pull requests** → klik **Closed** di repository Anda untuk melihat **PR #1** yang menjadi contoh nyata pertama lengkap dengan checklist dan hasil tes CI hijau!

### 7. `.gitignore` — Penjaga Privasi & Kebersihan Repo
File [`.gitignore`](../.gitignore) memberi tahu Git file mana yang **TIDAK BOLEH** ikut ter-commit. Di proyek ini `.gitignore` sangat krusial karena memblokir:
- **Semua file log struk `.TXT`** → menjaga kerahasiaan data penjualan, kasir, pelanggan, dan kartu EDC toko (karena repo bersifat *Public*).
- **`node_modules/`** → ribuan file pustaka yang bisa dipasang ulang kapan saja lewat `npm install`.
- **`dist/` dan `*.exe`** → file binary besar (~72 MB) yang tidak cocok ditaruh di riwayat Git karena membuat ukuran repo membengkak permanen setiap rilis.

### 8. Tag vs GitHub Release
Keduanya sering tertukar—ini bedanya:
- **Git Tag (`v1.0.0`, `v1.1.0`, `v1.2.0`):** Penanda permanen (seperti *bookmark*) pada satu commit tertentu di riwayat Git.
- **GitHub Release:** Halaman "etalase produk" yang dibangun di atas sebuah Tag, berisi **catatan pembaruan rapi** dan **lampiran file siap unduh (`Assets`)** seperti `OMI-POS-Log-Analyzer-Portable-1.2.0.exe`.
- Tautan spesial `/releases/latest` selalu otomatis mengarah ke rilis terbaru, sehingga staf toko cukup menyimpan 1 link saja selamanya.

### 9. GitHub Issues & Labels
Tab **Issues** adalah papan daftar tugas (*to-do list*) untuk melacak:
- Laporan bug (otomatis memakai formulir [`.github/ISSUE_TEMPLATE/bug_report.md`](../.github/ISSUE_TEMPLATE/bug_report.md)).
- Ide fitur baru (otomatis memakai formulir [`.github/ISSUE_TEMPLATE/feature_request.md`](../.github/ISSUE_TEMPLATE/feature_request.md)).
- Setiap Issue bisa diberi **Label** berwarna seperti `bug`, `enhancement`, `parser-pos`, `excel-export`, `kasir-ui`, `documentation`, atau `release`.

### 10. GitHub Actions (CI — *Continuous Integration*)
Tab **Actions** menjalankan "robot penguji" di server GitHub (gratis untuk repository Public!).
Pada proyek ini, file [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) otomatis bekerja setiap kali ada `push` atau `Pull Request` ke `main` / `develop`:
1. Menyewa mesin Windows virtual bersih di GitHub (`windows-latest`).
2. Memasang dependensi (`npm ci`) dan mengompilasi CSS (`npm run build:css`).
3. Menjalankan seluruh **96 pengujian otomatis QA (`npm test`)**.
4. Menampilkan tanda **centang hijau ✅** (jika 96/96 lulus) atau **silang merah ❌** (jika ada yang rusak), serta memperbarui badge status di halaman depan `README.md`!

---

## Bab 3: Studi Kasus Nyata Perjalanan Proyek Ini

Lihat bagaimana seluruh konsep di atas sudah benar-benar berjalan di proyek `aplikasi-struk-omi`:

| Versi | Tag & Release | Apa yang Terjadi? |
| :--- | :--- | :--- |
| **v1.0.0** | Tag `v1.0.0` | Rilis perdana: Parser OMI, Rekonsiliasi Multi-Shift, Auto-Audit Slip POS, Simulator Kas, Rekap Periode & Grafik SVG, 81 QA Tests. |
| **v1.1.0** | Tag & Release `v1.1.0` | Penambahan fitur **Rekap Barang TITAN (`PLU 74*`)**, perbaikan audit bug menyeluruh, 88 QA Tests, `.exe` v1.1.0 diunggah ke Releases. |
| **v1.2.0** | Tag & Release `v1.2.0` (`Latest`) | Penggantian ekspor Excel ke **Format Laporan Sales Bulanan OMI** (1 sheet per bulan Senin–Minggu, kolom `LPP` kosong, palet lembut) + **Reach Target Harian `Rp 4.725.000` & Performa SPD**, 96 QA Tests, `.exe` v1.2.0 diunggah otomatis via `gh` CLI. |
| **Perapihan Repo** | **PR #1** + CI Hijau | Penataan `README.md`, `docs/`, `.github/` (Issue/PR template & GitHub Actions CI), sinkronisasi `develop` ke `main`, dan pembersihan branch lama. |

---

## Bab 4: Alur Kerja Harian (Dari Ide Fitur Sampai `.exe` di Toko)

```mermaid
flowchart TD
  S1["1. Ambil update terbaru (git checkout develop && git pull)"] --> S2["2. Buat branch baru (git checkout -b feature/nama-fitur)"]
  S2 --> S3["3. Edit kode & tes lokal (npm run build:css && npm test)"]
  S3 --> S4["4. Commit rapi (git add ... && git commit -m 'feat: ...')"]
  S4 --> S5["5. Push & buka Pull Request ke main/develop"]
  S5 --> S6["6. Cek GitHub Actions CI hijau (96/96 PASS)"]
  S6 --> S7["7. Merge PR & hapus branch sementara"]
  S7 --> S8["8. Jika siap rilis: naikkan versi, npm run dist, buat Tag & GitHub Release + upload .exe"]
```

---

## Bab 5: Kamus Cepat Perintah Git & `gh` CLI

### A. Perintah "Cek Kondisi" (100% Aman, Hanya Membaca)
```powershell
git status                          # Lihat branch aktif & file apa saja yang berubah
git diff                            # Lihat baris kode yang diubah sebelum di-commit
git log --oneline --graph -n 10     # Lihat 10 riwayat commit terakhir beserta cabangnya
git branch -a                       # Lihat daftar branch lokal & remote (origin)
```

### B. Perintah Kerja Sehari-hari
```powershell
# 1. Tarik update terbaru dari GitHub ke laptop
git checkout develop
git pull origin develop

# 2. Buat cabang baru untuk fitur / perbaikan
git checkout -b feature/nama-fitur

# 3. Simpan perubahan (staging & commit)
git add file1.js file2.md
git commit -m "feat(ui): jelaskan perubahan singkat"

# 4. Kirim cabang ke GitHub
git push -u origin feature/nama-fitur
```

### C. Perintah GitHub CLI (`gh`) untuk Berinteraksi Langsung dengan GitHub
```powershell
gh repo view                                    # Lihat ringkasan repository
gh pr list                                      # Lihat daftar Pull Request terbuka
gh pr create --base main --title "..." --body "..."   # Buka Pull Request baru
gh pr checks                                    # Cek status tes CI (GitHub Actions) pada PR
gh issue list                                   # Lihat daftar Issue / catatan bug terbuka
gh release list                                 # Lihat daftar semua rilis .exe
gh run list --limit 5                           # Lihat 5 riwayat jalan GitHub Actions terakhir
```

### D. Tombol "Anti-Panik" Jika Salah Langkah
- **Salah edit 1 file sebelum commit dan ingin kembalikan seperti semula:**
  ```powershell
  git checkout -- nama_file.js
  ```
- **Terlanjur `git add` file yang salah (belum di-commit):**
  ```powershell
  git reset HEAD nama_file.js
  ```
- **Ingin cek apakah ada file `.TXT` atau `.exe` tidak sengaja ikut masuk sebelum commit:**
  Selalu jalankan `git status` sebelum `git commit`! Jika tidak muncul di daftar hijau (*Changes to be committed*), berarti aman.

---

## Bab 6: Latihan Mandiri 10 Menit di Halaman GitHub Anda

Agar langsung hafal di luar kepala, buka https://github.com/yasl76/aplikasi-struk-omi di browser dan klik 6 bagian ini secara berurutan:

1. **Halaman Depan (`Code`) & Kotak `About` (kanan):** Perhatikan deskripsi baru, link `releases/latest`, 8 *topics*, dan badge CI hijau di `README.md`.
2. **Dropdown Branch (kiri atas, tulisan `main`):** Lihat sekarang hanya ada 2 branch utama yang rapi: `main` dan `develop`.
3. **Tab `Pull requests` → klik `Closed` → buka PR `#1`:** Klik sub-tab **`Files changed`** untuk melihat bagaimana GitHub menampilkan perbandingan baris lama vs baru, serta bagian **`Checks`** untuk melihat bukti tes otomatis hijau.
4. **Tab `Actions`:** Klik riwayat workflow **`CI — Build CSS & QA Tests`** → klik job **`Build CSS & 96 QA Tests (Windows)`** untuk melihat log nyata 96 pengujian berjalan otomatis di server Windows GitHub!
5. **Tab `Issues` → klik `New issue`:** Coba lihat dua pilihan formulir otomatis (*Laporan Bug* dan *Usulan Fitur Baru*) yang berasal dari folder `.github/ISSUE_TEMPLATE/`.
6. **Bagian `Releases` (kanan):** Bandingkan tampilan rapi `v1.2.0` (`Latest`) dan `v1.1.0`, lengkap dengan file `.exe` portable di bagian **Assets**.
