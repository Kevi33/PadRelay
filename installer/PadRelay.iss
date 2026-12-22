; PadRelay setup (Inno Setup 6). Built by build_installer.ps1 from the PyInstaller folder ..\build\dist\PadRelay (next to the repo folder).
#define AppName "PadRelay"
#ifndef AppVersion
  #define AppVersion "0.5.2"
#endif
#ifndef SrcDir
  #define SrcDir "..\..\build\dist\PadRelay"
#endif
#ifndef OutDir
  #define OutDir "..\..\Installer"
#endif

[Setup]
AppId={{87EBA0A2-609C-4352-9262-A1F53A910AD5}
AppName={#AppName}
AppVersion={#AppVersion}
AppVerName={#AppName} {#AppVersion}
AppPublisher={#AppName}
VersionInfoVersion={#AppVersion}
DefaultDirName={autopf}\{#AppName}
; the folder can be chosen freely; PadRelay always gets its own sub-folder (see NextButtonClick)
DisableDirPage=no
AppendDefaultDirName=yes
DirExistsWarning=no
UsePreviousAppDir=yes
DisableProgramGroupPage=yes
; installs for the current user without admin rights; "for all users" (Program Files) can be picked in the dialog
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
ShowLanguageDialog=yes
; the running app is closed cleanly by the code below (it gives the hidden controller back to Windows)
CloseApplications=no
WizardStyle=modern
SetupIconFile=..\g7bridge\web\logo.ico
UninstallDisplayIcon={app}\PadRelay.exe
UninstallDisplayName={#AppName}
OutputDir={#OutDir}
OutputBaseFilename=PadRelay-Setup-{#AppVersion}
Compression=lzma2/ultra64
SolidCompression=yes

[Languages]
Name: "de"; MessagesFile: "compiler:Languages\German.isl"
Name: "en"; MessagesFile: "compiler:Default.isl"

[CustomMessages]
de.GroupShortcuts=Verknüpfungen:
en.GroupShortcuts=Shortcuts:
de.TaskStartMenu=Im Startmenü eintragen (dann findet die Windows-Suche PadRelay)
en.TaskStartMenu=Add to the Start menu (so Windows search finds PadRelay)
de.TaskDesktop=Verknüpfung auf dem Desktop
en.TaskDesktop=Desktop shortcut
de.GroupStart=Start:
en.GroupStart=Startup:
de.TaskAutostart=Mit Windows starten (unsichtbar im Infobereich)
en.TaskAutostart=Start with Windows (hidden in the notification area)
de.GroupDriver=Treiber:
en.GroupDriver=Driver:
de.TaskVigem=Treiber für den virtuellen Xbox-Controller installieren (ViGEmBus, fragt nach Administratorrechten)
en.TaskVigem=Install the driver for the virtual Xbox controller (ViGEmBus, asks for administrator rights)
de.DirHint=PadRelay legt im gewählten Ordner immer einen eigenen Unterordner „PadRelay“ an. Wählst du zum Beispiel nur E:\, landet alles in E:\PadRelay.
en.DirHint=PadRelay always creates its own "PadRelay" sub-folder in the folder you choose. If you pick just E:\, for example, everything goes into E:\PadRelay.
de.VigemStatus=Treiber für den virtuellen Controller wird installiert …
en.VigemStatus=Installing the driver for the virtual controller …
de.LaunchApp=PadRelay jetzt starten
en.LaunchApp=Start PadRelay now
de.ClosingApp=PadRelay wird beendet …
en.ClosingApp=Closing PadRelay …
de.UninstSettings=Auch deine Einstellungen und Profile löschen?%n%nMit „Nein“ bleiben sie erhalten und PadRelay übernimmt sie bei einer neuen Installation.
en.UninstSettings=Also delete your settings and profiles?%n%nChoose "No" to keep them; a new installation of PadRelay picks them up again.
de.ShortcutComment=GameSir-Controller als Xbox-Controller
en.ShortcutComment=GameSir controller as an Xbox controller

[Tasks]
Name: "startmenu"; Description: "{cm:TaskStartMenu}"; GroupDescription: "{cm:GroupShortcuts}"
Name: "desktopicon"; Description: "{cm:TaskDesktop}"; GroupDescription: "{cm:GroupShortcuts}"; Flags: unchecked
Name: "autostart"; Description: "{cm:TaskAutostart}"; GroupDescription: "{cm:GroupStart}"
Name: "vigem"; Description: "{cm:TaskVigem}"; GroupDescription: "{cm:GroupDriver}"; Check: not ViGEmInstalled

[InstallDelete]
; an update replaces the program files completely (no leftovers from the old version)
Type: filesandordirs; Name: "{app}\_internal"
; the Start menu entry the portable version made for itself; the setup creates its own (or none, if unticked)
Type: files; Name: "{userprograms}\PadRelay.lnk"

[Files]
Source: "{#SrcDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{autoprograms}\{#AppName}"; Filename: "{app}\PadRelay.exe"; WorkingDir: "{app}"; Comment: "{cm:ShortcutComment}"; AppUserModelID: "PadRelay.App"; Tasks: startmenu
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\PadRelay.exe"; WorkingDir: "{app}"; Comment: "{cm:ShortcutComment}"; AppUserModelID: "PadRelay.App"; Tasks: desktopicon

[Registry]
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: string; ValueName: "PadRelay"; ValueData: """{app}\PadRelay.exe"" --minimized"; Tasks: autostart
; language picked in the setup = language of the app on its first start (can be changed in the settings)
Root: HKCU; Subkey: "Software\PadRelay"; ValueType: string; ValueName: "Language"; ValueData: "{language}"; Flags: uninsdeletekey

[Run]
Filename: "msiexec.exe"; Parameters: "/i ""{app}\_internal\vgamepad\win\vigem\install\x64\ViGEmBusSetup_x64.msi"" /passive /norestart"; StatusMsg: "{cm:VigemStatus}"; Tasks: vigem; Flags: shellexec waituntilterminated; Verb: "runas"
Filename: "{app}\PadRelay.exe"; Description: "{cm:LaunchApp}"; Flags: nowait postinstall skipifsilent runasoriginaluser

[UninstallDelete]
Type: filesandordirs; Name: "{app}\_internal"

[Code]
const
  EVENT_MODIFY_STATE = $0002;
  SYNCHRONIZE = $00100000;
  RUN_KEY = 'Software\Microsoft\Windows\CurrentVersion\Run';

function OpenEvent(dwDesiredAccess: DWORD; bInheritHandle: BOOL; lpName: String): THandle;
  external 'OpenEventW@kernel32.dll stdcall';
function SetEvent(hEvent: THandle): BOOL;
  external 'SetEvent@kernel32.dll stdcall';
function CloseHandle(hObject: THandle): BOOL;
  external 'CloseHandle@kernel32.dll stdcall';

function ViGEmInstalled: Boolean;
begin
  Result := RegKeyExists(HKLM, 'SYSTEM\CurrentControlSet\Services\ViGEmBus');
end;

{ Ask a running PadRelay to quit (it then releases the hidden controller), wait for it, kill leftovers. }
procedure QuitPadRelay;
var
  H: THandle;
  I, Code: Integer;
begin
  H := OpenEvent(EVENT_MODIFY_STATE, False, 'Local\PadRelayQuit');
  if H <> 0 then
  begin
    SetEvent(H);
    CloseHandle(H);
    for I := 1 to 40 do
    begin
      Sleep(200);
      H := OpenEvent(SYNCHRONIZE, False, 'Local\PadRelayQuit');
      if H = 0 then
        Break;
      CloseHandle(H);
    end;
  end;
  Exec(ExpandConstant('{sys}\taskkill.exe'), '/F /IM PadRelay.exe', '', SW_HIDE, ewWaitUntilTerminated, Code);
end;

procedure InitializeWizard;
var
  Hint: TNewStaticText;
begin
  Hint := TNewStaticText.Create(WizardForm);
  Hint.Parent := WizardForm.SelectDirPage;
  Hint.Left := WizardForm.DirEdit.Left;
  Hint.Top := WizardForm.DirEdit.Top + WizardForm.DirEdit.Height + ScaleY(14);
  Hint.Width := WizardForm.SelectDirPage.ClientWidth - Hint.Left;
  Hint.AutoSize := False;
  Hint.WordWrap := True;
  Hint.Height := ScaleY(44);
  Hint.Caption := CustomMessage('DirHint');
end;

{ Whatever folder is chosen (even a bare drive like E:\), PadRelay goes into its own "PadRelay" folder in it. }
function NextButtonClick(CurPageID: Integer): Boolean;
var
  Dir: String;
begin
  Result := True;
  if CurPageID = wpSelectDir then
  begin
    Dir := RemoveBackslashUnlessRoot(Trim(WizardForm.DirEdit.Text));
    if CompareText(ExtractFileName(RemoveBackslash(Dir)), 'PadRelay') <> 0 then
      WizardForm.DirEdit.Text := AddBackslash(Dir) + 'PadRelay';
  end;
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
begin
  WizardForm.PreparingLabel.Caption := CustomMessage('ClosingApp');
  QuitPadRelay;
  Result := '';
end;

procedure CurStepChanged(CurStep: TSetupStep);
begin
  { autostart unticked: also drop an entry an older copy left behind }
  if (CurStep = ssPostInstall) and not WizardIsTaskSelected('autostart') then
    RegDeleteValue(HKCU, RUN_KEY, 'PadRelay');
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
begin
  if CurUninstallStep = usUninstall then
  begin
    QuitPadRelay;
    RegDeleteValue(HKCU, RUN_KEY, 'PadRelay');
  end;
  if (CurUninstallStep = usPostUninstall) and not UninstallSilent then
    if MsgBox(CustomMessage('UninstSettings'), mbConfirmation, MB_YESNO or MB_DEFBUTTON2) = IDYES then
    begin
      DelTree(ExpandConstant('{userappdata}\PadRelay'), True, True, True);
      DelTree(ExpandConstant('{localappdata}\PadRelay'), True, True, True);
    end;
end;
