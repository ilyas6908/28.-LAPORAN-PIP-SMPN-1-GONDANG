@echo off
title Sinkronisasi File ke FOLDER-KHUSUS-GITHUB
echo Menyiapkan dan memperbarui isi FOLDER-KHUSUS-GITHUB (khusus siap upload GitHub Pages)...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$root = (Get-Location).Path; " ^
  "$dest = Join-Path $root 'FOLDER-KHUSUS-GITHUB'; " ^
  "if (-not (Test-Path -LiteralPath $dest)) { New-Item -ItemType Directory -Path $dest | Out-Null }; " ^
  "$files = @('index.html','manifest.webmanifest','version.json','sw.js','.nojekyll','.gitignore','vercel.json','.vercelignore','README.md','SIM-PIP-SMPN1-.md'); " ^
  "foreach ($f in $files) { " ^
  "  $srcF = Join-Path $root $f; " ^
  "  if (Test-Path -LiteralPath $srcF) { Copy-Item -LiteralPath $srcF -Destination (Join-Path $dest $f) -Force } " ^
  "}; " ^
  "$dirs = @('.github','src','vendor','assets','gas-receiver'); " ^
  "foreach ($d in $dirs) { " ^
  "  $srcD = Join-Path $root $d; " ^
  "  $dstD = Join-Path $dest $d; " ^
  "  if (Test-Path -LiteralPath $dstD) { Remove-Item -LiteralPath $dstD -Recurse -Force }; " ^
  "  if (Test-Path -LiteralPath $srcD) { Copy-Item -LiteralPath $srcD -Destination $dstD -Recurse -Force } " ^
  "}; " ^
  "Write-Host 'Selesai! FOLDER-KHUSUS-GITHUB sudah berisi file terbaru siap upload/push ke GitHub.'"
if errorlevel 1 (
  echo Terjadi kesalahan saat menyinkronkan FOLDER-KHUSUS-GITHUB.
  pause
  exit /b 1
)
echo.
echo Anda tinggal membuka FOLDER-KHUSUS-GITHUB lalu upload seluruh isinya ke GitHub (Add file -^> Upload files)
echo atau jalankan git init / git push dari dalam FOLDER-KHUSUS-GITHUB.
echo.
pause
