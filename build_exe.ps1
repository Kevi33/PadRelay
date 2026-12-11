# Baut PadRelay.exe nach ..\build\dist\PadRelay (neben dem Repo-Ordner; nur Zwischenstand für den Installer,
# installiert wird mit build_installer.ps1 bzw. dem Setup).
$root = Split-Path -Parent $PSScriptRoot
Set-Location $PSScriptRoot
python -m PyInstaller --noconfirm --windowed --name PadRelay --icon "$PSScriptRoot\g7bridge\web\logo.ico" `
  --add-data "$PSScriptRoot\g7bridge\web;g7bridge/web" --collect-all webview --collect-all vgamepad --collect-all pystray `
  --collect-submodules g7bridge --hidden-import hid --hidden-import clr `
  --distpath "$root\build\dist" --workpath "$root\build\work" --specpath "$root\build" PadRelay.py
if ($?) { Write-Host "Fertig: $root\build\dist\PadRelay\PadRelay.exe" }
