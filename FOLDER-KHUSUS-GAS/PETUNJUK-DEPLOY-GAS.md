# Petunjuk Cepat Deploy Google Apps Script (GAS) — SIM-PIP SMPN 1 Gondang

Folder ini (`FOLDER-KHUSUS-GAS`) disiapkan agar Anda mudah mengambil dan men-deploy script penerima laporan online ke Google Drive & Google Sheets sekolah.

## Isi Folder Ini
- `Code.gs` — File script utama Google Apps Script (identik dengan [Code.gs](../gas-receiver/Code.gs) yang dibaca aplikasi web).
- `Code-Siap-Copy.txt` — Salinan kode yang sama dalam format `.txt` agar bisa dibuka langsung dengan **Notepad** di Windows (`Ctrl+A` -> `Ctrl+C`).
- `Salin-Kode-GAS-Ke-Clipboard.bat` — Klik 2x di Windows untuk menyalin seluruh kode `Code.gs` ke clipboard secara otomatis tanpa perlu membuka editor teks.
- `PETUNJUK-DEPLOY-GAS.md` — Panduan ringkas ini.

---

## Langkah Deploy di Google Apps Script
1. Buka Google Drive dengan akun Google sekolah/operator -> buat **Google Spreadsheet** baru (misal: `Laporan PIP SMPN 1 Gondang`).
2. Di Spreadsheet, klik menu **Ekstensi -> Apps Script**.
3. Klik 2x **`Salin-Kode-GAS-Ke-Clipboard.bat`** di folder ini (atau buka `Code-Siap-Copy.txt` -> `Ctrl+A` -> `Ctrl+C`).
4. Di editor Apps Script, hapus kode bawaan (`function myFunction() {}`), tempel (`Ctrl+V`), lalu klik ikon **Simpan** (`Ctrl+S`).
   - Token keamanan default adalah `PIP-SMPN1-2026` (`DEFAULT_TOKEN`). Jika ingin mengubah token tanpa mengedit kode, tambahkan *Script Property* bernama `SIMPIP_TOKEN` dan samakan dengan kolom **Token Keamanan Cloud GAS** di aplikasi.
   - PIN Login Tim Pengelola bawaan adalah `PIP2026` (`DEFAULT_ADMIN_PIN`), tersimpan di *Script Property* `ADMIN_PIN` dan otomatis ikut diperbarui saat Tim Pengelola mengubah PIN melalui tab **Pengaturan**.
5. Klik **Terapkan (Deploy) -> Deployment baru (New deployment)**.
6. Klik ikon roda gigi -> pilih **Aplikasi Web (Web App)**:
   - **Jalankan sebagai (*Execute as*):** **Saya (*Me*)**
   - **Yang memiliki akses (*Who has access*):** **Siapa saja (*Anyone*)**
7. Klik **Terapkan**, pilih akun Google Anda, dan jika muncul layar *"Google hasn't verified this app"*, klik **Lanjutan (Advanced)** -> **Buka ... (tidak aman)** -> **Izinkan (Allow)**.
8. Salin **URL Aplikasi Web** yang berakhiran `/exec`.
9. Pasang URL tersebut ke:
   - Tab **Pengaturan** aplikasi (untuk uji koneksi & pemakaian di laptop operator), **dan**
   - Nilai `gasWebhookUrl` pada [seed-data.js](../src/seed-data.js) lalu jalankan [Deploy-Ke-GitHub.bat](../Deploy-Ke-GitHub.bat) agar seluruh HP siswa otomatis terhubung melalui GitHub Pages.

## Output Otomatis di Google Akun Sekolah
- **Jika memperbarui `Code.gs` dari versi lama:** Pilih **Terapkan -> Kelola deployment -> ikon pensil (Edit) -> Versi: Versi baru -> Terapkan** agar URL `/exec` tetap sama.
- **Google Sheets:**
  - Sheet `LaporanSiswa` (13 kolom indeks A–M) untuk laporan, foto & `ttdWali` siswa,
  - Sheet `AgendaPIP` (9 kolom indeks A–I) untuk agenda/jadwal kegiatan PIP lintas perangkat, dan
  - Sheet `PengaturanPublik` (11 kolom indeks A–K) untuk identitas sekolah, nomor WA Tim PIP, konfigurasi SK Tim PIP, serta aset logo & stempel/TTD Kepala Sekolah lintas perangkat.
- **Google Drive:** Folder induk `SIM-PIP-SMPN1-Lampiran` berisi sub-folder per siswa (`<NoUrut>_<NamaSiswa>`) untuk 9 berkas foto (`fotoPegangUang`, `fotoStruk`, `fotoNota`, `fotoBarang`, `ktpBapak`, `ktpIbu`, `kartuKeluarga`, `aktaLahir`, `ttdWali`) serta sub-folder `AsetSekolahPublik` untuk logo & stempel/TTD Kepala Sekolah.
