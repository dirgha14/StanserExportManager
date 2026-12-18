@echo off
cd /d "%~dp0"
echo. | call "%~dp0release.bat"
echo. | call "%~dp0install.bat"
timeout /t 240
