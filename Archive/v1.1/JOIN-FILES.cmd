@echo off
rem Rebuilds the large GrayGuse 1.1 files from their parts (GitHub allows max. 100 MB per file).
cd /d "%~dp0"
copy /b "GrayGuse-F-TERMINAL-1.1.0-beta.5-Setup-x64.exe.part0"+"GrayGuse-F-TERMINAL-1.1.0-beta.5-Setup-x64.exe.part1"+"GrayGuse-F-TERMINAL-1.1.0-beta.5-Setup-x64.exe.part2" "GrayGuse-F-TERMINAL-1.1.0-beta.5-Setup-x64.exe" >nul
copy /b "GRAYGUSE-1.1-INSTALL-1.1.0.zip.part0"+"GRAYGUSE-1.1-INSTALL-1.1.0.zip.part1"+"GRAYGUSE-1.1-INSTALL-1.1.0.zip.part2"+"GRAYGUSE-1.1-INSTALL-1.1.0.zip.part3" "GRAYGUSE-1.1-INSTALL-1.1.0.zip" >nul
copy /b "GrayGuse-Terminal-Lite-1.1.0.apk.part0"+"GrayGuse-Terminal-Lite-1.1.0.apk.part1"+"GrayGuse-Terminal-Lite-1.1.0.apk.part2"+"GrayGuse-Terminal-Lite-1.1.0.apk.part3" "GrayGuse-Terminal-Lite-1.1.0.apk" >nul
echo.
echo Checking the files (each long number must match the list below):
certutil -hashfile "GrayGuse-F-TERMINAL-1.1.0-beta.5-Setup-x64.exe" SHA256 | findstr /v ":"
certutil -hashfile "GRAYGUSE-1.1-INSTALL-1.1.0.zip" SHA256 | findstr /v ":"
certutil -hashfile "GrayGuse-Terminal-Lite-1.1.0.apk" SHA256 | findstr /v ":"
type "SHA256.txt"
echo.
echo Done. Read README-1.1.txt for what each file is.
pause
