@echo off
title Release Manager - Stanser Export Manager
echo ============================================
echo   Stanser Export Manager - Auto Release
echo ============================================
echo.

set "ROOT=%~dp0"

powershell -NoProfile -Command ^
  "$root = '%ROOT%'.TrimEnd('\'); " ^
  "$vFile = Join-Path $root 'version.json'; " ^
  "$vObj = Get-Content $vFile -Raw | ConvertFrom-Json; " ^
  "$parts = $vObj.version.Split('.'); " ^
  "$newVer = $parts[0] + '.' + $parts[1] + '.' + ([int]$parts[2] + 1); " ^
  "Write-Host ('Versi sekarang: v' + $vObj.version + ' -> Versi baru: v' + $newVer) -ForegroundColor Cyan; " ^
  "$zipName = 'StanserExportManager_v' + $newVer + '.zip'; " ^
  "$vObj.version = $newVer; " ^
  "$vObj.zipUrl = 'https://raw.githubusercontent.com/dirgha14/StanserExportManager/main/dist/' + $zipName; " ^
  "$vObj | ConvertTo-Json -Depth 5 | Set-Content $vFile -Encoding UTF8; " ^
  "$mFile = Join-Path $root 'extension\CSXS\manifest.xml'; " ^
  "(Get-Content $mFile -Raw) -replace 'ExtensionBundleVersion=\"[^\"]+\"', ('ExtensionBundleVersion=\"' + $newVer + '\"') | Set-Content $mFile -Encoding UTF8; " ^
  "$hFile = Join-Path $root 'extension\index.html'; " ^
  "(Get-Content $hFile -Raw) -replace 'v\d+\.\d+\.\d+', ('v' + $newVer) | Set-Content $hFile -Encoding UTF8; " ^
  "$jFile = Join-Path $root 'extension\js\app.js'; " ^
  "(Get-Content $jFile -Raw) -replace 'CURRENT_VERSION = \"[^\"]+\"', ('CURRENT_VERSION = \"' + $newVer + '\"') | Set-Content $jFile -Encoding UTF8; " ^
  "$distZip = Join-Path $root ('dist\' + $zipName); " ^
  "Compress-Archive -Path (Join-Path $root 'extension'), (Join-Path $root 'install.bat'), (Join-Path $root 'README.md') -DestinationPath $distZip -Force; " ^
  "$extDst = Join-Path $env:APPDATA 'Adobe\CEP\extensions\QuickExportManager'; " ^
  "Copy-Item -Path (Join-Path $root 'extension\*') -Destination $extDst -Recurse -Force; " ^
  "Set-Location $root; " ^
  "git add .; " ^
  "git commit -m ('Release v' + $newVer); " ^
  "git push origin main; " ^
  "Write-Host ('[SELESAI] v' + $newVer + ' berhasil dirilis ke GitHub & Premiere Pro!') -ForegroundColor Green"

echo.
pause
