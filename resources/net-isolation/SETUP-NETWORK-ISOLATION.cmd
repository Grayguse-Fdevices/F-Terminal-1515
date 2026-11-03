@echo off
rem One-time: allows GrayGuse F3 to cut every network adapter. Asks for administrator permission.
powershell.exe -NoProfile -Command "Start-Process powershell.exe -Verb RunAs -ArgumentList '-NoProfile -ExecutionPolicy Bypass -File \"%~dp0SETUP-NETWORK-ISOLATION.ps1\"'"
