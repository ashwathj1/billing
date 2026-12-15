Unicode true
!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "x64.nsh"
Name "Sweet Stall Billing"
OutFile "${OUTPUT}"
RequestExecutionLevel user
ShowInstDetails show
SetCompressor /SOLID lzma

!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "Set up Sweet Stall Billing"
!define MUI_WELCOMEPAGE_TEXT "Setup checks Register.zip and extracts the app beside Setup.exe. Keep the new folder here after activation.$\r$\n$\r$\nChoose Install to begin. You can run the register offline."
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\Sweet Stall Billing.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Open Sweet Stall Billing"
!define MUI_FINISHPAGE_TEXT "The register is ready to open. Approve this PC and folder once before entering the shop details."
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_LANGUAGE "English"

Function .onInit
  StrCpy $INSTDIR "$EXEDIR\Sweet Stall Billing"
  ${IfNot} ${RunningX64}
    MessageBox MB_OK|MB_ICONSTOP "Sweet Stall Billing requires Windows x64." /SD IDOK
    SetErrorLevel 1
    Quit
  ${EndIf}
FunctionEnd

Section
  SetOutPath "$EXEDIR"
  IfFileExists "$INSTDIR\*.*" existing
  IfFileExists "$INSTDIR" existing
  IfFileExists "$EXEDIR\Register.zip" verify missing
  verify:
    DetailPrint "Checking Register.zip and unpacking the register..."
    ; Read only the sibling archive. Never interpolate user-supplied paths into a command.
    nsExec::ExecToLog `"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -Command "$$ErrorActionPreference='Stop'; $$root=[Environment]::CurrentDirectory; $$zip=[IO.Path]::Combine($$root,'Register.zip'); $$file=[IO.File]::OpenRead($$zip); try { if ([BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash($$file)).Replace('-','') -ne '${PAYLOAD_SHA256}') { exit 2 }; Add-Type -AssemblyName System.IO.Compression.FileSystem; $$stage=[IO.Path]::Combine($$root,[guid]::NewGuid().ToString()); try { [IO.Compression.ZipFile]::ExtractToDirectory($$zip,$$stage); [IO.Directory]::Move($$stage,[IO.Path]::Combine($$root,'Sweet Stall Billing')) } finally { if ([IO.Directory]::Exists($$stage)) { [IO.Directory]::Delete($$stage,$$true) } } } finally { $$file.Dispose() }"`
    Pop $0
    StrCmp $0 2 damaged
    StrCmp $0 0 0 failed
    IfFileExists "$INSTDIR\Sweet Stall Billing.exe" done failed
  existing:
    MessageBox MB_OK|MB_ICONINFORMATION "Sweet Stall Billing already exists here. Open the existing app directly. Setup has left its files alone." /SD IDOK
    SetErrorLevel 3
    Abort
  missing:
    MessageBox MB_OK|MB_ICONSTOP "Keep Register.zip beside Setup.exe. Extract the entire download first." /SD IDOK
    SetErrorLevel 4
    Abort
  damaged:
    MessageBox MB_OK|MB_ICONSTOP "Register.zip does not match Setup.exe. Extract both files again from the original download." /SD IDOK
    SetErrorLevel 2
    Abort
  failed:
    MessageBox MB_OK|MB_ICONSTOP "Could not extract the register. Check disk space and write access. Use a short local folder path." /SD IDOK
    SetErrorLevel 1
    Abort
  done:
    DetailPrint "Ready to open Sweet Stall Billing."
SectionEnd
