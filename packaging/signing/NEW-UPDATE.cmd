@echo off
rem GrayGuse 26.1.1 - make a signed GRAYGUSE-UPDATE folder on a USB drive (new version and/or a user's time zone).
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0GrayGuse-Signing.ps1" -Action NewUpdate
pause
