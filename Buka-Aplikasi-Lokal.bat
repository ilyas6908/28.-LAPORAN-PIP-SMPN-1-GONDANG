@echo off
title SIM-PIP SMPN 1 Gondang - Server Lokal
echo Menyalakan server lokal SIM-PIP pada http://127.0.0.1:4173/ ...
echo Jangan tutup jendela ini selama aplikasi sedang dipakai.
start "" "http://127.0.0.1:4173/"
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$root = (Get-Location).Path; " ^
  "$listener = New-Object System.Net.HttpListener; " ^
  "$listener.Prefixes.Add('http://127.0.0.1:4173/'); " ^
  "$listener.Start(); " ^
  "$mime = @{ '.html'='text/html; charset=utf-8'; '.js'='application/javascript; charset=utf-8'; '.css'='text/css; charset=utf-8'; '.json'='application/json; charset=utf-8'; '.webmanifest'='application/manifest+json; charset=utf-8'; '.png'='image/png'; '.jpg'='image/jpeg'; '.jpeg'='image/jpeg'; '.svg'='image/svg+xml'; '.ico'='image/x-icon' }; " ^
  "Write-Host 'Server siap! Buka http://127.0.0.1:4173/'; " ^
  "while ($listener.IsListening) { " ^
  "  $ctx = $listener.GetContext(); " ^
  "  $rel = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath.TrimStart('/')); " ^
  "  if ([string]::IsNullOrWhiteSpace($rel)) { $rel = 'index.html' }; " ^
  "  $full = [System.IO.Path]::GetFullPath((Join-Path $root ($rel -replace '/','\'))); " ^
  "  if (-not $full.StartsWith($root) -or -not (Test-Path -LiteralPath $full -PathType Leaf)) { " ^
  "    $ctx.Response.StatusCode = 404; $ctx.Response.Close(); continue " ^
  "  }; " ^
  "  $ext = [System.IO.Path]::GetExtension($full).ToLowerInvariant(); " ^
  "  $ctx.Response.ContentType = if ($mime.ContainsKey($ext)) { $mime[$ext] } else { 'application/octet-stream' }; " ^
  "  $bytes = [System.IO.File]::ReadAllBytes($full); " ^
  "  $ctx.Response.ContentLength64 = $bytes.Length; " ^
  "  $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length); " ^
  "  $ctx.Response.Close(); " ^
  "}"
