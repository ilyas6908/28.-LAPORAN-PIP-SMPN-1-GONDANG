@echo off
title Salin Kode GAS SIM-PIP ke Clipboard
powershell -NoProfile -ExecutionPolicy Bypass -Command "$code = Get-Content -LiteralPath '%~dp0Code.gs' -Raw -Encoding UTF8; Set-Clipboard -Value $code"
if errorlevel 1 (
  echo Gagal menyalin ke clipboard. Silakan buka file Code-Siap-Copy.txt lalu tekan Ctrl+A dan Ctrl+C.
  pause
  exit /b 1
)
echo.
echo [BERHASIL] Seluruh kode Google Apps Script (Code.gs) sudah disalin ke Clipboard!
echo Langkah berikutnya:
echo   1. Buka Google Spreadsheet sekolah -^> Ekstensi -^> Apps Script
echo   2. Hapus isi lama (Ctrl+A, Delete), lalu Tempel (Ctrl+V) dan Simpan (Ctrl+S)
echo   3. Klik Terapkan -^> Deployment baru -^> Aplikasi Web (Execute as: Me, Access: Anyone)
echo.
pause
