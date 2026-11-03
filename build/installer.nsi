; GrayGuse F-TERMINAL 1515 – per-user installer (no administrator rights required).
; Built with makensis directly so it can be produced on Linux without Wine.
Unicode true
SetCompressor /SOLID lzma
!include "MUI2.nsh"
!include "FileFunc.nsh"

!ifndef VERSION
  !define VERSION "0.0.0"
!endif
!ifndef SRC
  !define SRC "..\release\win-unpacked"
!endif
!ifndef OUTFILE
  !define OUTFILE "..\release\GrayGuse-Setup.exe"
!endif

Name "GrayGuse F-TERMINAL 1515"
OutFile "${OUTFILE}"
InstallDir "$LOCALAPPDATA\Programs\GrayGuse"
InstallDirRegKey HKCU "Software\GrayGuse" "InstallDir"
RequestExecutionLevel user
BrandingText "GrayGuse beta ${VERSION}"
!ifndef VPVERSION
  !define VPVERSION "0.0.0.0"
!endif
VIProductVersion "${VPVERSION}"
VIAddVersionKey "ProductName" "GrayGuse"
VIAddVersionKey "FileDescription" "GrayGuse F-TERMINAL 1515 installer"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "CompanyName" "GrayGuse"
VIAddVersionKey "LegalCopyright" "GrayGuse beta"

!define MUI_ICON "icon.ico"
!define MUI_UNICON "icon.ico"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\GrayGuse.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Start GrayGuse"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

!define UNINST_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\GrayGuse"

Section "GrayGuse" SecMain
  SectionIn RO
  ; Close a running copy before replacing files.
  nsExec::Exec 'taskkill /IM GrayGuse.exe /F'
  SetOutPath "$INSTDIR"
  File /r "${SRC}\*.*"
  WriteUninstaller "$INSTDIR\Uninstall GrayGuse.exe"

  ; GRAYGUSE PC folder structure (kept on uninstall – it holds your data).
  CreateDirectory "C:\GRAYGUSE PC"
  CreateDirectory "C:\GRAYGUSE PC\downloads"
  CreateDirectory "C:\GRAYGUSE PC\use grayguse"
  CreateDirectory "C:\GRAYGUSE PC\RATEL"
  CreateDirectory "C:\GRAYGUSE PC\NAV\maps"
  CreateDirectory "C:\GRAYGUSE PC\NAV\elevation"
  CreateDirectory "C:\GRAYGUSE PC\NAV\routes"
  CreateDirectory "C:\GRAYGUSE PC\medical\Med Info"
  CreateDirectory "C:\GRAYGUSE PC\medical\logs"
  CreateDirectory "C:\GRAYGUSE PC\medical\exports"
  CreateDirectory "C:\GRAYGUSE PC\photos\edited"
  CreateDirectory "C:\GRAYGUSE PC\videos"
  CreateDirectory "C:\GRAYGUSE PC\procedures"
  CreateDirectory "C:\GRAYGUSE PC\survival"
  CreateDirectory "C:\GRAYGUSE PC\office\notes"
  CreateDirectory "C:\GRAYGUSE PC\articles"
  IfFileExists "C:\GRAYGUSE PC\NAV\maps\BUILD-MAP-PACK.cmd" +4 0
    CopyFiles /SILENT "$INSTDIR\resources\map-pack\BUILD-MAP-PACK.cmd" "C:\GRAYGUSE PC\NAV\maps"
    CopyFiles /SILENT "$INSTDIR\resources\map-pack\BUILD-MAP-PACK.ps1" "C:\GRAYGUSE PC\NAV\maps"
    CopyFiles /SILENT "$INSTDIR\resources\map-pack\README.txt" "C:\GRAYGUSE PC\NAV\maps"

  CreateShortCut "$DESKTOP\GrayGuse.lnk" "$INSTDIR\GrayGuse.exe" "" "$INSTDIR\GrayGuse.exe" 0
  CreateDirectory "$SMPROGRAMS\GrayGuse"
  CreateShortCut "$SMPROGRAMS\GrayGuse\GrayGuse.lnk" "$INSTDIR\GrayGuse.exe" "" "$INSTDIR\GrayGuse.exe" 0
  CreateShortCut "$SMPROGRAMS\GrayGuse\GrayGuse (windowed).lnk" "$INSTDIR\GrayGuse.exe" "--windowed" "$INSTDIR\GrayGuse.exe" 0
  CreateShortCut "$SMPROGRAMS\GrayGuse\GrayGuse (safe graphics).lnk" "$INSTDIR\GrayGuse.exe" "--windowed --safe-graphics" "$INSTDIR\GrayGuse.exe" 0
  CreateShortCut "$SMPROGRAMS\GrayGuse\Uninstall GrayGuse.lnk" "$INSTDIR\Uninstall GrayGuse.exe"

  WriteRegStr HKCU "Software\GrayGuse" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayName" "GrayGuse F-TERMINAL 1515"
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINST_KEY}" "Publisher" "GrayGuse"
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayIcon" "$INSTDIR\GrayGuse.exe"
  WriteRegStr HKCU "${UNINST_KEY}" "UninstallString" '"$INSTDIR\Uninstall GrayGuse.exe"'
  WriteRegDWORD HKCU "${UNINST_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINST_KEY}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  WriteRegDWORD HKCU "${UNINST_KEY}" "EstimatedSize" $0
SectionEnd

Section "Uninstall"
  nsExec::Exec 'taskkill /IM GrayGuse.exe /F'
  Delete "$DESKTOP\GrayGuse.lnk"
  RMDir /r "$SMPROGRAMS\GrayGuse"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "${UNINST_KEY}"
  DeleteRegKey HKCU "Software\GrayGuse"
  ; NOT removed: C:\GRAYGUSE PC (your files) and %APPDATA%\GrayGuse (users/settings).
SectionEnd
