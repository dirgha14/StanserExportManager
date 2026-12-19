@echo off
title Uninstaller - Stanser Export Manager
echo ============================================
echo   Uninstall Stanser Export Manager
echo ============================================
echo.

set "EXT_DIR=%APPDATA%\Adobe\CEP\extensions\QuickExportManager"
set "DATA_DIR=%APPDATA%\QuickExportManager"

set /p "DEL_DATA=Hapus juga data preset & pengaturan tersimpan? (Y/N): "

powershell -NoProfile -Command ^
  "if ((Get-Process -Name 'Adobe Premiere Pro' -ErrorAction SilentlyContinue) -or (Get-Process -Name 'AfterFX' -ErrorAction SilentlyContinue)) { " ^
  "  Write-Host '[MENUNGGU] Tutup Adobe Premiere Pro / After Effects terlebih dahulu...' -ForegroundColor Yellow; " ^
  "  while ((Get-Process -Name 'Adobe Premiere Pro' -ErrorAction SilentlyContinue) -or (Get-Process -Name 'AfterFX' -ErrorAction SilentlyContinue)) { Start-Sleep -Seconds 1 } " ^
  "  Start-Sleep -Milliseconds 800 " ^
  "}"

echo.
if exist "%EXT_DIR%" (
    rmdir /s /q "%EXT_DIR%"
    if exist "%EXT_DIR%" (
        echo [PERINGATAN] Gagal menghapus sebagian file di: %EXT_DIR%
    ) else (
        echo [OK] Extension berhasil dihapus dari Adobe CEP.
    )
) else (
    echo [INFO] Folder extension tidak ditemukan (sudah terhapus).
)

if /I "%DEL_DATA%"=="Y" (
    if exist "%DATA_DIR%" (
        rmdir /s /q "%DATA_DIR%"
        echo [OK] Data preset & pengaturan berhasil dihapus.
    )
) else (
    echo [INFO] Data preset & pengaturan Anda tetap disimpan aman.
)

echo.
echo [SELESAI] Proses uninstall selesai.
echo.
pause
