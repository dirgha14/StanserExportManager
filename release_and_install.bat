@echo off
cd /d "%~dp0"
echo. | call "%~dp0release.bat"
call "%~dp0install.bat"
