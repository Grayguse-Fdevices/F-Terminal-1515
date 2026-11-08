@echo off
rem Rebuilds the large files from their parts (GitHub allows max. 100 MB per file).
cd /d "%~dp0"
copy /b "GRAYGUSE-INSTALL-26.1.1.zip.part0"+"GRAYGUSE-INSTALL-26.1.1.zip.part1"+"GRAYGUSE-INSTALL-26.1.1.zip.part2"+"GRAYGUSE-INSTALL-26.1.1.zip.part3" "GRAYGUSE-INSTALL-26.1.1.zip" >nul
echo.
echo Checking (each long number must match SHA256.txt below):
certutil -hashfile "GRAYGUSE-INSTALL-26.1.1.zip" SHA256 | findstr /v ":"
type "SHA256.txt"
echo.
echo Done. See README.txt.
pause
