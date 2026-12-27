# Petunjuk Deploy & Akses Aplikasi SIM-PIP SMPN 1 Gondang (`v1.12.0`)

Dokumen ini adalah panduan lengkap untuk menjalankan, mempublikasikan (**Deploy**), menghubungkan penyimpanan online **Google Apps Script (GAS)**, serta mengakses aplikasi **SIM-PIP SMPN 1 Gondang** di laptop operator maupun HP siswa/orang tua.

---

## 1. Struktur File & Folder Penting
- `index.html`, `manifest.webmanifest`, `version.json`, `sw.js`, `.nojekyll`, `vercel.json`, `.vercelignore` — Halaman utama, metadata versi aplikasi PWA (*offline-ready*, cache `simpip-smpn1-v1.12.0`), & konfigurasi hosting Vercel.
- `src/`, `vendor/`, `assets/` — Kode sumber aplikasi, library ekspor offline (PDF, DOCX, Excel, ZIP), logo, dan stempel.
- `FOLDER-KHUSUS-GAS/` — **Folder khusus yang mudah diakses** berisi file Google Apps Script siap pakai:
  - `Code.gs` — Kode server penerima Google Apps Script
  - `Code-Siap-Copy.txt` — Versi `.txt` untuk dibuka dengan Notepad di Windows
  - `Salin-Kode-GAS-Ke-Clipboard.bat` — Klik 2x untuk langsung menyalin seluruh kode ke clipboard Windows
  - `PETUNJUK-DEPLOY-GAS.md` — Panduan cepat deploy GAS
- `gas-receiver/Code.gs` — Salinan kode GAS yang di-cache oleh aplikasi web untuk fitur *Salin / Unduh Code.gs* di dalam menu **Petunjuk**.
- `FOLDER-KHUSUS-GITHUB/` — **Folder khusus siap upload/push ke GitHub** yang hanya berisi file aplikasi web (tanpa file `.xlsb`, PDF arsip, maupun dokumen kerja lokal).
- `Buka-Aplikasi-Lokal.bat` — Menjalankan aplikasi secara lokal di Windows pada `http://127.0.0.1:4173/`.
- `Sync-Folder-GitHub.bat` — Menyalin pembaruan kode terbaru ke dalam `FOLDER-KHUSUS-GITHUB/` (jaga tetap bersih).
- `Deploy-Ke-GitHub.bat` — Mengunggah perubahan aplikasi ke GitHub dalam 1 klik.
- `.github/workflows/deploy-pages.yml` — Workflow otomatis GitHub Pages setiap ada *push* ke branch `main` / `master`.

> **Catatan:** File `#2026 05MEI 30-00-APLIKASI LAPORAN PIP.xlsb`, PDF arsip lama, serta file sementara Excel (`~$*`) tetap disimpan aman secara lokal di komputer dan **tidak perlu di-upload** ke GitHub.

---

## 2. Cara Menjalankan Secara Lokal di Windows (Tanpa Internet)
1. Buka folder aplikasi `28. LAPORAN PIP` di Windows Explorer.
2. Klik dua kali file **`Buka-Aplikasi-Lokal.bat`**.
3. Server lokal PowerShell akan aktif di alamat `http://127.0.0.1:4173/` dan browser otomatis terbuka.
4. Biarkan jendela hitam (*Command Prompt*) tetap terbuka selama aplikasi sedang digunakan di komputer.

---

## 3. Cara Deploy Aplikasi ke GitHub Pages (Gratis & Multi-Device)

### Cara A — Upload Langsung via Browser dari `FOLDER-KHUSUS-GITHUB` (Termudah)
1. Login ke GitHub dan buat repository baru di `https://github.com/new` (misalnya nama: `sim-pip-smpn1-gondang`, visibilitas **Public**).
2. Di halaman repository, klik **uploading an existing file**.
3. Buka folder **`FOLDER-KHUSUS-GITHUB/`** di Windows Explorer -> tekan **`Ctrl+A`** untuk memilih **seluruh isinya** (`index.html`, `manifest.webmanifest`, `sw.js`, `.nojekyll`, `.gitignore`, `README.md`, `SIM-PIP-SMPN1-.md`, `src/`, `vendor/`, `assets/`, `gas-receiver/`, `.github/`) -> seret (*drag & drop*) langsung ke GitHub.
   *(Jika Anda mengubah kode di folder utama, klik 2x **`Sync-Folder-GitHub.bat`** terlebih dahulu agar isi `FOLDER-KHUSUS-GITHUB/` ikut terbarui).*
4. Klik **Commit changes** pada branch `main`.
5. Buka tab **Settings -> Pages** di repository GitHub:
   - Pada bagian **Build and deployment -> Source**, pilih **GitHub Actions** *(workflow `.github/workflows/deploy-pages.yml` sudah siap pakai)*, atau pilih **Deploy from a branch** -> `main` -> `/ (root)`.
6. Tunggu sekitar 1–2 menit; link aplikasi online siap diakses di:
   `https://<username-github>.github.io/<nama-repository>/`

### Cara B — Menggunakan Git CLI / `Deploy-Ke-GitHub.bat`
1. Hubungkan folder lokal ke GitHub pertama kali melalui terminal:
   ```bat
   git init
   git branch -M main
   git remote add origin https://github.com/<USERNAME>/<NAMA-REPO>.git
   ```
2. Setelah terhubung, setiap ada pembaruan (misalnya setelah mengisi `gasWebhookUrl` di `src/seed-data.js`), cukup klik dua kali **`Deploy-Ke-GitHub.bat`** -> tulis catatan pembaruan (atau tekan `Enter`) -> aplikasi otomatis ter-push dan terbit di GitHub Pages.

---

## 4. Cara Deploy Google Apps Script (GAS) untuk Terima Laporan Online Siswa

Jika ingin tombol **"Kirim Langsung Online ke Sekolah"** aktif untuk seluruh siswa (selain jalur kirim file `.json` via WhatsApp):

1. Buka Google Drive dengan akun Google tim PIP / sekolah -> buat **Google Spreadsheet** baru (misal: `Laporan PIP SMPN 1 Gondang`).
2. Di Spreadsheet, klik menu **Ekstensi -> Apps Script**.
3. Buka folder **`FOLDER-KHUSUS-GAS/`** di komputer Anda:
   - Klik 2x **`Salin-Kode-GAS-Ke-Clipboard.bat`** untuk menyalin kode otomatis ke clipboard, **atau**
   - Buka **`Code-Siap-Copy.txt`** -> tekan `Ctrl+A` lalu `Ctrl+C`.
4. Di editor Apps Script, hapus kode bawaan (`function myFunction() {}`), tempel (`Ctrl+V`), lalu klik **Simpan** (`Ctrl+S`).
5. **Token Keamanan:** Bawaan kode menggunakan `DEFAULT_TOKEN = 'PIP-SMPN1-2026'` (cocok dengan aplikasi). Jika ingin mengganti token, ubah `DEFAULT_TOKEN` di `Code.gs` atau tambahkan *Script Property* `SIMPIP_TOKEN` di pengaturan proyek Apps Script.
6. Klik **Terapkan (Deploy) -> Deployment baru (New deployment)**:
   - Jenis: **Aplikasi Web (Web App)**
   - **Jalankan sebagai (*Execute as*):** **Saya (*Me*)**
   - **Yang memiliki akses (*Who has access*):** **Siapa saja (*Anyone*)**
7. Klik **Terapkan (Deploy)** -> **Izinkan akses (Authorize access)**. Jika muncul peringatan *"Google hasn't verified this app"*, klik **Lanjutan (Advanced)** -> **Buka ... (tidak aman)** -> **Izinkan**.
8. Salin **URL Web App** (berakhiran `.../exec`).
9. **Hubungkan URL Web App ke Aplikasi:**
   - **Uji di Laptop Operator:** Buka menu **Pengaturan**, tempel URL `/exec` di kolom *URL Web App Google Apps Script*, klik **Uji Koneksi Cloud**, lalu klik **Simpan Pengaturan Portal & Cloud**.
   - **Aktifkan untuk Semua HP Siswa di GitHub Pages:** Buka `src/seed-data.js`, tempel URL `/exec` tadi ke kolom `gasWebhookUrl: 'https://script.google.com/macros/s/.../exec'`, simpan file, lalu jalankan **`Deploy-Ke-GitHub.bat`**.
10. **Jika Suatu Saat Mengubah Kode GAS:** Jangan buat *Deployment baru* agar URL `/exec` tidak berubah; gunakan **Terapkan -> Kelola deployment -> Edit (ikon pensil) -> Versi baru -> Terapkan**.

**Hasil di Google Akun Sekolah:**
- **Sheets `LaporanSiswa` & `AgendaPIP`** dibuat otomatis berisi ringkasan laporan siswa sekaligus jadwal agenda PIP yang otomatis dibaca perangkat siswa & Tim Pengelola.
- **Folder Drive `SIM-PIP-SMPN1-Lampiran`** dibuat otomatis berisi sub-folder per siswa lengkap dengan foto laporan & berkas pendukungnya.

---

## 5. Cara Akses & Penggunaan Aplikasi (Multi-Device)

### A. Untuk Operator / Tim PIP Sekolah
- **Alamat Akses:** `https://<username-github>.github.io/<nama-repository>/` (atau `http://127.0.0.1:4173/` secara lokal).
- **Login Tim Pengelola (PIN):** Secara default aplikasi terkunci aman ke **Portal Siswa** agar siswa tidak bisa membuka menu administrasi. Untuk membuka menu `Dashboard`, `Data & Foto`, `Pusat Cetak`, `SK Nominasi`, dan `Pengaturan`, klik tombol **`Login Tim PIP (PIN)`** di pojok kanan atas lalu masukkan PIN bawaan **`PIP2026`** *(segera ubah PIN di tab **Pengaturan -> Keamanan Akses & Ubah PIN** setelah login)*. Klik **`Kunci Admin`** di header kapan saja untuk mengunci kembali.
- **Instal Sebagai Aplikasi (PWA):**
  - *Windows/Mac (Chrome/Edge):* klik tombol **Install App** di pojok kanan atas header aplikasi atau ikon install di address bar browser.
  - *Android (Chrome):* menu `⋮` -> **Tambahkan ke Layar Utama / Install App**.
  - *iPhone/iPad (Safari):* ikon **Bagikan (Share)** -> **Tambahkan ke Layar Utama**.
- **Alur Kerja Harian Operator:**
  1. **Import / Kelola Data:** Buka tab **Data & Foto** atau **SK Nominasi** -> gunakan **Import Excel / CSV**, **+ Tambah Siswa**, **Ubah**, atau **Hapus**.
  2. **Bagikan Tautan Lapor ke Siswa:**
     - Link global Portal Siswa: tombol **Salin Link Portal Siswa Global** di tab **Pengaturan** atau **Petunjuk**.
     - Link khusus per anak: buka tab **Data & Foto** -> **Ubah / Upload Foto** -> klik **Salin Link Lapor**, atau klik **Kirim PDF ke Ortu (WA)** (tautan portal otomatis ikut tertulis di pesan WA).
  3. **Terima Laporan Siswa:**
     - **Via WhatsApp (`.json`):** tab **Data & Foto** -> klik **Terima Paket Siswa (.json)** -> pilih file kiriman siswa.
     - **Via Cloud GAS:** tab **Data & Foto** -> klik **Tarik Laporan Cloud**.
  4. **Cetak & Ekspor:** Buka tab **Pusat Cetak** -> pilih jenis dokumen (Surat Keterangan, Pemberitahuan Ortu, Form Dana + Foto + Berkas, SK Nominasi, dll.), atur kertas **F4 (`215 × 330 mm`)** atau **A4** (*Portrait/Landscape*), lalu cetak atau ekspor **PDF**, **DOCX**, **XLSX**, maupun **ZIP Batch**.

### B. Untuk Siswa & Orang Tua (Portal Lapor Mandiri)
- **Alamat Akses:** Buka link yang dibagikan sekolah (`https://<username>.github.io/<repo>/?mode=lapor` atau tautan per anak `?mode=lapor&nisn=<NISN>`), atau klik tab **Portal Siswa** lalu klik **Petunjuk** bila butuh panduan visual di layar.
- **4 Langkah Lapor Siswa:**
  1. **Verifikasi:** Masukkan **NISN (10 digit)** dan **Tanggal Lahir** siswa. *(Data siswa lain tetap tersembunyi untuk menjaga privasi).*
  2. **Rincian Penggunaan Dana:** Isi tanggal cair, uang saku (maksimal Rp 200.000), nama & no. WA wali, status struk bank, serta rincian pembelian kebutuhan sekolah. Sistem memeriksa kesesuaian aturan *Anti-Temuan Monev* secara otomatis.
  3. **Foto & Berkas:** Jepret langsung lewat kamera HP atau pilih dari galeri:
     - 4 Foto Laporan: anak pegang uang + ATM/tabungan, struk penarikan, nota belanja, dan foto barang.
     - Berkas Pendukung: KTP Bapak, KTP Ibu, Kartu Keluarga (KK), dan Akta Lahir (opsi 1 halaman gabung atau terpisah).
  4. **Kirim Laporan & Unduh PDF:**
     - Klik **Kirim Langsung Online ke Sekolah** *(bila Cloud GAS aktif)*, atau
     - Klik **Kirim ke Pak Ilyas / Bu Auliya / Bu Rika** untuk mengirimkan file `Paket-Lapor-PIP-*.json` lewat WhatsApp, lalu klik **Unduh PDF Form Laporan + Foto + Berkas (F4)** untuk simpanan cetak orang tua.

---

## 6. Pemecahan Masalah Umum (*Troubleshooting*)
- **Tampilan di browser/HP masih versi lama setelah deploy ke GitHub:** Saat versi baru (`version.json` / `sw.js`) terbit, aplikasi memunculkan **Banner & Toast Notifikasi Pembaruan** dengan tombol **Perbarui Sekarang**; Anda juga bisa klik tombol **Cek Pembaruan** di Footer bawah atau tab **Pengaturan**. Data di perangkat (IndexedDB) tetap aman saat memperbarui.
- **Port `4173` gagal dibuka di `Buka-Aplikasi-Lokal.bat`:** Tutup jendela Command Prompt `SIM-PIP` sebelumnya yang masih berjalan agar tidak bentrok port.
- **Error `"Token keamanan tidak valid"` saat mengirim/menarik laporan Cloud:** Pastikan `gasToken` di menu **Pengaturan** (dan `src/seed-data.js`) sama persis dengan `DEFAULT_TOKEN` / `SIMPIP_TOKEN` di Google Apps Script (`PIP-SMPN1-2026`).
- **Error izin saat siswa klik Kirim Online di GAS:** Pastikan saat *Deploy Web App* opsi **Who has access** dipilih **Siapa saja (*Anyone*)** dan **Execute as** dipilih **Saya (*Me*)**.

---
*SIM-PIP SMPN 1 Gondang by Ilyas Auliya Alqarany*
