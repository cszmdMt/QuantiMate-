; Inno Setup-szkript a QuantiMate Windows-telepítőjéhez.
; Fordítás: python packaging/build_release.py  (ez adja át az AppVersion értékét)

#ifndef AppVersion
  #define AppVersion "1.1.0"
#endif
#define AppName "QuantiMate"
#define AppExe "QuantiMate.exe"
#define TaskName "QuantiMate napi elorejelzes (telepitett)"

[Setup]
AppId={{6B3F1C2E-8E4A-4C1D-9B57-2F1E7A9C4D10}
AppName={#AppName}
AppVersion={#AppVersion}
AppVerName={#AppName} {#AppVersion}
AppPublisher=Csizmadia Máté
AppPublisherURL=https://github.com/cszmdMt/QuantiMate-
AppSupportURL=https://github.com/cszmdMt/QuantiMate-/issues
AppUpdatesURL=https://github.com/cszmdMt/QuantiMate-/releases
AppCopyright=© 2026 Csizmadia Máté
; Felhasználói szintű telepítés: nem kell rendszergazdai jog, a program a saját profilba kerül.
PrivilegesRequired=lowest
DefaultDirName={autopf}\{#AppName}
DefaultGroupName={#AppName}
DisableProgramGroupPage=yes
LicenseFile=..\LICENSE
OutputDir=output
OutputBaseFilename=QuantiMate-Setup-{#AppVersion}
SetupIconFile=build\QuantiMate.ico
UninstallDisplayIcon={app}\{#AppExe}
UninstallDisplayName={#AppName} {#AppVersion}
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
CloseApplications=yes

[Languages]
Name: "hungarian"; MessagesFile: "compiler:Languages\Hungarian.isl"
Name: "english"; MessagesFile: "compiler:Default.isl"

[CustomMessages]
hungarian.DesktopIcon=Ikon az asztalon
hungarian.LaunchNow=QuantiMate indítása (első indításkor rövid beállítás)
hungarian.DataKept=A napló, a modellek és a beállítások a(z) %1 mappában maradnak; ha már nincs rájuk szükséged, kézzel törölheted.
english.DesktopIcon=Desktop shortcut
english.LaunchNow=Start QuantiMate (short setup on first launch)
english.DataKept=Your ledger, models and settings remain in %1; delete that folder manually if you no longer need it.

[Tasks]
Name: "desktopicon"; Description: "{cm:DesktopIcon}"; Flags: unchecked

[Files]
Source: "dist\QuantiMate\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\{#AppName}"; Filename: "{app}\{#AppExe}"; WorkingDir: "{app}"
Name: "{group}\{#AppName} — kezdeti beállítás"; Filename: "{app}\{#AppExe}"; Parameters: "--setup"; WorkingDir: "{app}"
Name: "{group}\Licenc"; Filename: "{app}\LICENSE.txt"
Name: "{group}\{cm:UninstallProgram,{#AppName}}"; Filename: "{uninstallexe}"
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\{#AppExe}"; WorkingDir: "{app}"; Tasks: desktopicon

[Run]
Filename: "{app}\{#AppExe}"; Description: "{cm:LaunchNow}"; Flags: postinstall nowait skipifsilent

[UninstallRun]
; A napi ütemezett feladat eltávolítása (ha a felhasználó regisztrálta).
Filename: "{sys}\schtasks.exe"; Parameters: "/Delete /TN ""{#TaskName}"" /F"; Flags: runhidden; RunOnceId: "RemoveDailyTask"

[Code]
procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
begin
  if (CurUninstallStep = usPostUninstall) and not UninstallSilent then
    MsgBox(FmtMessage(CustomMessage('DataKept'), [ExpandConstant('{localappdata}\QuantiMate')]), mbInformation, MB_OK);
end;
