@echo off
rem Builds the GrayGuse NSW + QLD offline map pack and terrain. Requires internet. Safe to re-run (resumes).
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0BUILD-MAP-PACK.ps1" %*
pause
