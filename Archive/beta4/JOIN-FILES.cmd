@echo off
rem Rebuilds the GrayGuse installer and the Imagery Downloader from their parts (GitHub allows max. 100 MB per file).
cd /d "%~dp0"
copy /b "GrayGuse-F-TERMINAL-0.4.0-beta.4-Setup-x64.exe.part0"+"GrayGuse-F-TERMINAL-0.4.0-beta.4-Setup-x64.exe.part1"+"GrayGuse-F-TERMINAL-0.4.0-beta.4-Setup-x64.exe.part2" "GrayGuse-F-TERMINAL-0.4.0-beta.4-Setup-x64.exe" >nul
copy /b "GrayGuse-Imagery-Downloader-0.4.0-beta.4-x64.exe.part0"+"GrayGuse-Imagery-Downloader-0.4.0-beta.4-x64.exe.part1"+"GrayGuse-Imagery-Downloader-0.4.0-beta.4-x64.exe.part2" "GrayGuse-Imagery-Downloader-0.4.0-beta.4-x64.exe" >nul
echo.
echo Checking the files (the two long numbers must match the ones below):
certutil -hashfile "GrayGuse-F-TERMINAL-0.4.0-beta.4-Setup-x64.exe" SHA256 | findstr /v ":"
type "SHA256.txt"
echo.
echo Done. Run GrayGuse-F-TERMINAL-0.4.0-beta.4-Setup-x64.exe to install.
pause
