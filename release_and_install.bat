@echo off
cd /d "%~dp0"
echo. | call "%~dp0install.bat"
timeout /t 1 /nobreak >nul
echo. | call "%~dp0release.bat"
timeout /t 240
