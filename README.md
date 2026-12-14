# SIM-PIP SMPN 1 Gondang — Aplikasi Laporan & Administrasi PIP

Aplikasi Web Modern (**PWA Multi-Device & Offline-Ready**) yang dirancang untuk menggantikan workbook `#2026 05MEI 30-00-APLIKASI LAPORAN PIP.xlsb` menjadi sistem siap cetak **A4 / F4 (Portrait & Landscape)** dengan ekspor **Word (`.docx`)**, **PDF**, dan **Excel (`.xlsx`)** serta dukungan unggah foto dari HP dan Laptop.

---

## Fitur Utama
1. **Data Terintegrasi Tanpa Error `#REF!` & CRUD Lengkap:** Sudah terisi awal dengan **55 Penerima PIP 2026**, **21 Data SK Nominasi**, dan **12 Data Alih Wali**. Tersedia tombol langsung **Import Excel/CSV** (mode Gabung/Update atau Ganti Semua) serta aksi **Tambah, Ubah, dan Hapus** di seluruh tabel data.
2. **Dokumen Resmi Lengkap:**
   - **Surat Keterangan Penerima PIP**
   - **Surat Pemberitahuan kepada Orang Tua/Wali** (+ infografik Pemanfaatan Dana PIP & slip potong bawah)
   - **Form Isian Penggunaan Dana PIP** (otomatis hitung total, saldo, & **Validasi Anti-Temuan Monev**)
   - **Foto Laporan Otomatis Menempel** (4 slot: Pegang Uang + ATM/Tabungan, Struk Penarikan, Nota Pembelian, Foto Barang)
   - **Berkas Pendukung Melekat di Bawah Form:**
     - 1. Fotokopi KTP Bapak dan/atau Ibu (otomatis tersusun **Atas–Bawah**)
     - 2. Fotokopi Kartu Keluarga (KK)
     - 3. Fotokopi Akta Lahir
     - Dapat disetel menjadi **1 Halaman Gabung** maupun **Terpisah Per Halaman**
   - **SK Nominasi:** Surat Keterangan Aktivasi Rekening SimPel PIP, Surat Tanda Terima Bank, dan Daftar Kolektif Nominasi
   - **Dokumen Pelengkap:** Surat Pernyataan Orang Tua, Surat Pindah/Alih Wali, Rekap Nota & Saldo, SK Tim Pengelola PIP, Cover & Label Map, serta Instrumen Monev.
3. **Cetak Presisi A4 & F4 (Portrait & Landscape) + Saran Otomatis:**
   - **A4:** `210 × 297 mm` | **F4 / Folio:** `215 × 330 mm`
   - Tersedia cetak **1 Siswa**, **Per Rombel/Tahap**, hingga **Batch 55 Siswa Sekaligus**.
4. **Ekspor 3 Format Offline:**
   - **PDF** (langsung unduh per halaman presisi, Print-to-PDF browser, **Kirim PDF ke Ortu via WhatsApp**, serta **Unduh ZIP PDF Per Anak**)
   - **Microsoft Word (`.docx`)** (editable, lengkap logo kop, tabel, stempel, foto & berkas)
   - **Microsoft Excel (`.xlsx`)** (bersih tanpa link rusak, lengkap rumus `SUM` & Saldo)
5. **Bisa Diinstal Multi-Device (PWA) & Sinkronisasi HP ↔ PC:**
   - Dapat diinstal di **Windows, Mac, Android, dan iPhone/iPad** langsung dari browser setelah di-deploy ke GitHub Pages.
   - Mendukung fitur **Kirim Paket Siswa (`.json`)** dan **Gabung Cerdas (*Smart Merge*)** untuk menggabungkan foto yang diambil lewat HP ke Laptop Operator.

---

## Cara Deploy ke GitHub Pages (Gratis & Otomatis)

### Opsi A — Upload Lewat Web GitHub dari `FOLDER-KHUSUS-GITHUB` (Tanpa Terminal)
1. Buat repository baru di [github.com/new](https://github.com/new) (misal nama: `laporan-pip-smpn1-gondang`, pilih **Public**).
2. Klik **uploading an existing file**, lalu buka folder **`FOLDER-KHUSUS-GITHUB/`**, pilih semua isinya (`Ctrl+A`), dan seret (*drag & drop*) ke GitHub:
   - Sudah tersusun bersih tanpa file `.xlsb` lama maupun `~$*` (`index.html`, `manifest.webmanifest`, `sw.js`, `.nojekyll`, `.gitignore`, `README.md`, `SIM-PIP-SMPN1-.md`, `src/`, `vendor/`, `assets/`, `gas-receiver/`, dan `.github/`).
   *(Setiap ada pembaruan aplikasi, jalankan **`Sync-Folder-GitHub.bat`** agar isi `FOLDER-KHUSUS-GITHUB/` selalu mutakhir).*
3. Commit ke branch `main`.
4. Buka tab **Settings → Pages** di repository GitHub Anda:
   - Pada **Source**, pilih **GitHub Actions** *(workflow `.github/workflows/deploy-pages.yml` sudah tersedia otomatis!)* — atau pilih **Deploy from a branch** → branch `main` → folder `/ (root)`.
5. Tunggu 1–2 menit hingga muncul alamat web aktif, misalnya:
   `https://username-anda.github.io/laporan-pip-smpn1-gondang/`

### Opsi B — Push via Git CLI / 1-Klik `Deploy-Ke-GitHub.bat`
Setelah repository terhubung pertama kali, setiap ada perubahan kode Anda cukup klik dua kali **`Deploy-Ke-GitHub.bat`** (atau jalankan perintah berikut):
```bash
git init
git add index.html manifest.webmanifest sw.js .nojekyll .gitignore README.md prd.md ZettBOT.md revisi.md SIM-PIP-SMPN1-.md Buka-Aplikasi-Lokal.bat Deploy-Ke-GitHub.bat src vendor assets gas-receiver FOLDER-KHUSUS-GAS .github
git commit -m "Deploy SIM-PIP SMPN 1 Gondang PWA"
git branch -M main
git remote add origin https://github.com/USERNAME/REPO-NAME.git
git push -u origin main
```

---

*SIM-PIP SMPN 1 Gondang by Ilyas Auliya Alqarany*

---

## Cara Install di Banyak Perangkat (Setelah Link GitHub Pages Aktif)
- **Laptop/PC (Chrome / Edge):** Buka link GitHub Pages → klik tombol **Install App** di kanan atas aplikasi (atau ikon komputer panah di address bar).
- **HP Android (Chrome):** Buka link → ketuk menu titik tiga `⋮` → **Tambahkan ke Layar Utama / Install App**.
- **iPhone / iPad (Safari):** Buka link → ketuk ikon **Bagikan (Share)** → **Tambahkan ke Layar Utama**.

---

## Cara Menjalankan Langsung di Komputer Windows (Tanpa Internet / Tanpa Instal Python & Node)
Cukup klik dua kali file **`Buka-Aplikasi-Lokal.bat`** di folder ini. Skrip akan menyalakan server lokal ringan menggunakan PowerShell bawaan Windows di `http://127.0.0.1:4173` dan otomatis membuka browser.


---

## Fitur Portal Lapor Siswa & Menu Petunjuk (v1.2.0)

1. **Menu `Portal Siswa` (Self-Service Siswa / Orang Tua):**
   - Dapat diakses melalui tab **Portal Siswa** atau tautan langsung `?mode=lapor&nisn=<NISN>` (mode fokus siswa menyembunyikan menu administrasi operator).
   - Verifikasi aman menggunakan **NISN + Tanggal Lahir** agar siswa hanya mengakses formulir laporannya sendiri.
   - Mendukung **Jalur A (Static GitHub Pages — Tanpa Server):** Mengisi belanja kebutuhan sekolah (validasi Anti-Monev), mengunggah 4 foto laporan + berkas KTP Bapak/Ibu, KK, dan Akta Lahir lewat kamera HP, mengunduh PDF Form + Foto + Berkas (F4), serta mengirim paket `.json` via WhatsApp ke petugas PIP sekolah (**Pak Ilyas**, **Bu Auliya**, **Bu Rika**). Operator cukup klik **Terima Paket Siswa (.json)** di tab **Data & Foto**.
   - Mendukung **Jalur B Opsional (Cloud Online Gratis via Google Apps Script):** Template server penerima tersedia di `gas-receiver/Code.gs`. Setelah di-deploy sebagai Web App dan URL dimasukkan di menu **Pengaturan**, siswa dapat menekan **Kirim Langsung Online ke Sekolah** dan operator menarik seluruh laporan via tombol **Tarik Laporan Cloud**.
2. **Menu `Petunjuk`:**
   - Berisi panduan langkah demi langkah untuk **Siswa & Orang Tua**, **Operator / Tim PIP Sekolah**, dan **Setup Server Cloud Google Apps Script** (lengkap dengan pratinjau, tombol salin, dan unduh `Code.gs`).
