@echo off
title Installer - Stanser Export Manager
echo ============================================
echo   Stanser Export Manager - Premiere Pro
echo ============================================
echo.

set "SRC=%~dp0extension"
set "DST=%APPDATA%\Adobe\CEP\extensions\QuickExportManager"

powershell -NoProfile -Command ^
  "$srcXml = [xml](Get-Content '%SRC%\CSXS\manifest.xml'); " ^
  "$newVer = [version]$srcXml.ExtensionManifest.ExtensionBundleVersion; " ^
  "$dstManifest = '%DST%\CSXS\manifest.xml'; " ^
  "if (Test-Path $dstManifest) { " ^
  "  $dstXml = [xml](Get-Content $dstManifest); " ^
  "  $oldVer = [version]$dstXml.ExtensionManifest.ExtensionBundleVersion; " ^
  "  if ($newVer -gt $oldVer) { Write-Host ('[STATUS] UPDATE: v' + $oldVer + ' -> v' + $newVer) -ForegroundColor Green; exit 0 } " ^
  "  elseif ($newVer -eq $oldVer) { Write-Host ('[STATUS] REINSTALL: v' + $newVer) -ForegroundColor Cyan; exit 0 } " ^
  "  else { " ^
  "    Write-Host ('[PERINGATAN] DOWNGRADE terdeteksi: v' + $oldVer + ' -> v' + $newVer) -ForegroundColor Yellow; " ^
  "    $ans = Read-Host 'Tetap lanjutkan downgrade? (Y/N)'; " ^
  "    if ($ans -match '^[Yy]') { exit 0 } else { exit 2 } " ^
  "  } " ^
  "} else { " ^
  "  Write-Host ('[STATUS] INSTALL BARU: v' + $newVer) -ForegroundColor Green; exit 0 " ^
  "}"

if %errorlevel% equ 2 (
    echo.
    echo Instalasi dibatalkan oleh pengguna.
    pause
    exit /b 0
)

echo.
echo [1/2] Menyalin file extension ke Premiere Pro...
if not exist "%DST%" mkdir "%DST%"
xcopy "%SRC%\*" "%DST%\" /E /I /Y /Q >nul
if %errorlevel% neq 0 (
    echo [ERROR] Gagal menyalin file extension.
    pause
    exit /b 1
)

echo [2/2] Mengaktifkan CEP PlayerDebugMode di Windows Registry...
reg add "HKCU\Software\Adobe\CSXS.9" /v PlayerDebugMode /t REG_SZ /d 1 /f >nul
reg add "HKCU\Software\Adobe\CSXS.10" /v PlayerDebugMode /t REG_SZ /d 1 /f >nul
reg add "HKCU\Software\Adobe\CSXS.11" /v PlayerDebugMode /t REG_SZ /d 1 /f >nul
reg add "HKCU\Software\Adobe\CSXS.12" /v PlayerDebugMode /t REG_SZ /d 1 /f >nul
reg add "HKCU\Software\Adobe\CSXS.13" /v PlayerDebugMode /t REG_SZ /d 1 /f >nul

echo.
echo [SELESAI] Stanser Export Manager berhasil dipasang!
echo Silakan restart Adobe Premiere Pro, lalu buka:
echo   Window -^> Extensions -^> Stanser Export Manager
echo.
pause
