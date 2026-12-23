; Extra installer steps (electron-builder includes this file into the NSIS installer).
;
; An unsupported Windows is turned away before anything is written (the shared system check, recon-core).
!include "${PROJECT_DIR}\src\main\core\system-check\system-check.nsh"
!macro preInit
  !insertmacro reconSystemCheck
!macroend
;
; The app says it is installed, for other Recon apps (src/main/installed.js). Removed with it, but not by an update.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    Delete "$APPDATA\Recon Towers\app-link\installed\recon-calculator.json"
  ${endIf}
!macroend
;
; RT Calculator was called Recon Calculator before 1.1.0. It has its own app id, install folder, shortcuts and uninstall entry,
; so it installs as a separate app. This installer never looks at, changes, moves or removes an installed Recon Calculator,
; which keeps its own folder, shortcuts and update feed and keeps working. The first screen says so.
; (History and settings are copied once by the app itself, the first time it starts: src/main/legacy-data.js.)
!macro customWelcomePage
  !define MUI_WELCOMEPAGE_TITLE "Install RT Calculator"
  ; Short on purpose: the text box on this page is about six lines tall.
  !define MUI_WELCOMEPAGE_TEXT "RT Calculator was called Recon Calculator before 1.1.0. It installs as a separate app in its own folder. If Recon Calculator is installed, it keeps working and is left alone; keep both, or remove the old one yourself when you are ready.$\r$\n$\r$\nYour history and settings are copied once when RT Calculator first starts. The old copy is not deleted."
  !insertmacro MUI_PAGE_WELCOME
!macroend
