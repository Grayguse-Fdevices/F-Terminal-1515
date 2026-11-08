@echo off
rem GrayGuse 26.1.1 - create the administrator's update signing key on THIS PC (once).
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0GrayGuse-Signing.ps1" -Action MakeKey
pause
