@echo off
title Deploy Update SIM-PIP ke GitHub
where git >nul 2>nul
if errorlevel 1 (
  echo Git belum terinstal di komputer ini.
  echo Anda tetap bisa upload file proyek secara langsung di website GitHub.com (tab Add file -^> Upload files).
  pause
  exit /b 1
)

if not exist ".git" (
  echo Folder ini belum terhubung ke repository GitHub.
  echo Jalankan dulu: git init, git remote add origin URL_REPO_ANDA, lalu ulangi skrip ini.
  pause
  exit /b 1
)

echo Menyiapkan sinkronisasi FOLDER-KHUSUS-GITHUB dan file aplikasi untuk GitHub + Vercel...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$root = (Get-Location).Path; $dest = Join-Path $root 'FOLDER-KHUSUS-GITHUB'; if (-not (Test-Path -LiteralPath $dest)) { New-Item -ItemType Directory -Path $dest | Out-Null }; " ^
  "$files = @('index.html','manifest.webmanifest','version.json','sw.js','.nojekyll','.gitignore','vercel.json','.vercelignore','README.md','SIM-PIP-SMPN1-.md'); " ^
  "foreach ($f in $files) { $srcF = Join-Path $root $f; if (Test-Path -LiteralPath $srcF) { Copy-Item -LiteralPath $srcF -Destination (Join-Path $dest $f) -Force } }; " ^
  "$dirs = @('src','vendor','assets','gas-receiver'); " ^
  "foreach ($d in $dirs) { $srcD = Join-Path $root $d; $dstD = Join-Path $dest $d; if (Test-Path -LiteralPath $dstD) { Remove-Item -LiteralPath $dstD -Recurse -Force }; if (Test-Path -LiteralPath $srcD) { Copy-Item -LiteralPath $srcD -Destination $dstD -Recurse -Force } }"
git add index.html manifest.webmanifest version.json sw.js .nojekyll .gitignore vercel.json .vercelignore README.md prd.md ZettBOT.md revisi.md SIM-PIP-SMPN1-.md Buka-Aplikasi-Lokal.bat Deploy-Ke-GitHub.bat Sync-Folder-GitHub.bat src vendor assets gas-receiver FOLDER-KHUSUS-GAS
git status -s
set "MSG=%~1"
if "%MSG%"=="" set /p MSG="Tulis catatan pembaruan (kosongkan untuk default): "
if "%MSG%"=="" set "MSG=Update aplikasi SIM-PIP SMPN 1 Gondang"
git commit -m "%MSG%"
git pull --rebase origin main
git push -u origin main
echo.
echo Selesai! GitHub Pages dan Vercel otomatis memperbarui website production dari branch main dalam ~1 menit.
if "%~1"=="" pause
