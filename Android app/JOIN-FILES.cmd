@echo off
rem Rebuilds the large files from their parts (GitHub allows max. 100 MB per file).
cd /d "%~dp0"
copy /b "GrayGuse-Terminal-Lite-26.1.1.apk.part0"+"GrayGuse-Terminal-Lite-26.1.1.apk.part1"+"GrayGuse-Terminal-Lite-26.1.1.apk.part2"+"GrayGuse-Terminal-Lite-26.1.1.apk.part3" "GrayGuse-Terminal-Lite-26.1.1.apk" >nul
echo.
echo Checking (each long number must match SHA256.txt below):
certutil -hashfile "GrayGuse-Terminal-Lite-26.1.1.apk" SHA256 | findstr /v ":"
type "SHA256.txt"
echo.
echo Done. See README.txt.
pause
