# Baut PadRelay.exe neu und daraus den Installer ..\Installer\PadRelay-Setup-<Version>.exe (neben dem Repo-Ordner)
# Die installierte App darf dabei laufen; das Setup beendet sie selbst.
$root = Split-Path -Parent $PSScriptRoot
& "$PSScriptRoot\build_exe.ps1"
$src = "$root\build\dist\PadRelay"
if (-not (Test-Path "$src\PadRelay.exe")) { throw "Build fehlgeschlagen: $src\PadRelay.exe fehlt" }
$version = (Select-String -Path "$PSScriptRoot\g7bridge\__init__.py" -Pattern '__version__ = "(.+)"').Matches[0].Groups[1].Value
$iscc = @("$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe", "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe", "$env:ProgramFiles\Inno Setup 6\ISCC.exe") |
  Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $iscc) { throw "Inno Setup 6 fehlt: winget install JRSoftware.InnoSetup" }
& $iscc /Q "/DAppVersion=$version" "/DSrcDir=$src" "/DOutDir=$root\Installer" "$PSScriptRoot\installer\PadRelay.iss"
if ($LASTEXITCODE -eq 0) { Write-Host "Fertig: $root\Installer\PadRelay-Setup-$version.exe" }
