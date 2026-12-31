; Installs Slop Maker for one person, with no admin prompt. Built by build.sh, which passes Version.
; Made from Inkquire's installer.
[Setup]
AppId={{6E0B7C52-3E0F-4C0B-9C39-0B2D6A7F51D4}
AppName=Slop Maker
AppVersion={#Version}
AppPublisher=Trading Stack Limited
VersionInfoVersion={#Version}
DefaultDirName={localappdata}\Programs\Slop Maker
PrivilegesRequired=lowest
DisableProgramGroupPage=yes
DisableDirPage=yes
DisableReadyPage=yes
WizardStyle=modern
WizardSmallImageFile=small.bmp
SetupIconFile=..\assets\icon.ico
UninstallDisplayIcon={app}\slop-maker.exe
UninstallDisplayName=Slop Maker
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0.17763
; Its games are safe: every change is saved as it is made.
CloseApplications=force
RestartApplications=no
Compression=lzma2/max
SolidCompression=yes
OutputDir=..\build
OutputBaseFilename=Slop-Maker-Setup

[Messages]
FinishedHeadingLabel=Slop Maker is ready
FinishedLabelNoIcons=Next, open it and describe a game.
FinishedLabel=Next, open it and describe a game.
ClickFinish=

[Files]
Source: "..\build\slop-maker.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\build\licences.txt"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{userprograms}\Slop Maker"; Filename: "{app}\slop-maker.exe"; AppUserModelID: "TradingStack.SlopMaker"

[Run]
Filename: "{app}\slop-maker.exe"; Description: "Open Slop Maker"; Flags: nowait postinstall skipifsilent

[UninstallRun]
Filename: "{sys}\taskkill.exe"; Parameters: "/IM slop-maker.exe /F"; Flags: runhidden; RunOnceId: "Stop"

[Code]
const Runtime = 'Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}';

function HasRuntime: Boolean;
var Found: String;
begin
  Result := (RegQueryStringValue(HKLM, 'SOFTWARE\WOW6432Node\' + Runtime, 'pv', Found) or RegQueryStringValue(HKCU, 'Software\' + Runtime, 'pv', Found))
    and (Found <> '') and (Found <> '0.0.0.0');
end;

function InitializeSetup: Boolean;
var Code: Integer;
begin
  Result := HasRuntime;
  if not Result and (SuppressibleMsgBox('Slop Maker needs Microsoft Edge WebView2, which this PC doesn''t have. Open Microsoft''s download page? Run this installer again afterwards.', mbConfirmation, MB_YESNO, IDNO) = IDYES) then
    ShellExec('open', 'https://developer.microsoft.com/microsoft-edge/webview2/', '', '', SW_SHOWNORMAL, ewNoWait, Code);
end;
