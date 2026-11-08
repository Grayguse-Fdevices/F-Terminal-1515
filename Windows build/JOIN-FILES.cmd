@echo off
rem Rebuilds the large files from their parts (GitHub allows max. 100 MB per file).
cd /d "%~dp0"
copy /b "GrayGuse-Windows-Test-Environment-26.1.1-beta.6-Setup-x64.exe.part0"+"GrayGuse-Windows-Test-Environment-26.1.1-beta.6-Setup-x64.exe.part1"+"GrayGuse-Windows-Test-Environment-26.1.1-beta.6-Setup-x64.exe.part2" "GrayGuse-Windows-Test-Environment-26.1.1-beta.6-Setup-x64.exe" >nul
echo.
echo Checking (each long number must match SHA256.txt below):
certutil -hashfile "GrayGuse-Windows-Test-Environment-26.1.1-beta.6-Setup-x64.exe" SHA256 | findstr /v ":"
type "SHA256.txt"
echo.
echo Done. See README.txt.
pause
