# PadRelay – GameSir G7 Pro per Bluetooth als Xbox-Controller unter Windows

[![English](https://img.shields.io/badge/lang-English-blue?style=for-the-badge)](README.md)
[![Deutsch](https://img.shields.io/badge/Sprache-Deutsch-black?style=for-the-badge)](README.de.md)

[![Download](https://img.shields.io/github/v/release/Kevi33/PadRelay?label=Download&style=flat-square)](https://github.com/Kevi33/PadRelay/releases/latest)
![Windows 10/11](https://img.shields.io/badge/Windows-10%20%7C%2011-0078D6?style=flat-square)
[![Lizenz: MIT](https://img.shields.io/badge/Lizenz-MIT-green?style=flat-square)](LICENSE)

**PadRelay** ist eine kostenlose Windows-App, die den **GameSir G7 Pro** per **Bluetooth** zu einem echten
**Xbox-360-Controller (XInput)** macht. So verstehen ihn alle PC-Spiele, Steam und die Xbox Game Bar, ganz ohne
Dongle und Kabel. Dazu gibt es Tastenbelegung, Stick- und Trigger-Feinabstimmung, Profile pro Spiel und eine
3D-Live-Ansicht, die zeigt, was du drückst und was beim Spiel ankommt.

**Webseite:** https://kevi33.github.io/PadRelay/ · **Download:** [neueste Version](https://github.com/Kevi33/PadRelay/releases/latest)

![PadRelay-Live-Ansicht: der G7 Pro als 3D-Xbox-Controller, gesendete Tasten, Sticks und Trigger](docs/screenshots/live_de.png)

## Wozu?

Per Bluetooth meldet sich der GameSir G7 Pro am PC nicht als Xbox-Controller. Windows sieht ein allgemeines
„Android“-HID-Gamepad plus Tastatur und Maus. Die meisten Spiele ignorieren das, die **Xbox-Taste öffnet den
Browser** und die **Share-Taste drückt „Druck“**. PadRelay liest die Bluetooth-Daten selbst, erzeugt daraus einen
virtuellen Xbox-Controller und fängt Xbox- und Share-Taste ab, bevor Windows darauf reagiert.

## Funktionen

- **Bluetooth → Xbox 360 (XInput)** über den Treiber ViGEmBus. Spiele, Steam und die Game Bar sehen einen normalen Xbox-Controller.
- **Bis zu 8 Controller** mit Spielerplätzen P1–P8. P1–P4 werden Xbox-Controller, ab P5 schaltet PadRelay automatisch
  auf DualShock 4 um, weil Windows nur vier XInput-Controller kennt.
- **Tastenbelegung** pro Profil. Jede Taste kann eine andere Xbox-Taste, ein Trigger, eine **Tastaturtaste oder
  Tastenkombination** oder eine **PC-Aktion** werden: Screenshot über die Game Bar, letzte Sekunden speichern,
  Aufnahme starten/stoppen, Snipping Tool, Game Bar öffnen, App öffnen/schließen, nächstes Profil, Desktop-Maus an/aus.
- **Zweite Ebene**: Halte eine Taste deiner Wahl (zum Beispiel L3), und jede andere Taste bekommt eine zusätzliche
  Funktion. Kurz antippen löst weiter die normale Funktion aus.
- **Turbo und Makros**: Eine Taste wiederholt sich beim Halten oder spielt eine Folge ab, die du am Controller aufnimmst.
  Manche Online-Spiele werten das als Schummeln und können dich sperren, also besser nur im Einzelspieler nutzen.
- **Share-Taste doppelt**: einmal drücken und zweimal drücken sind zwei eigene Tasten.
- **Rückentasten**: L4/R4 und L5/R5, in GameSir Nexus belegt, kommen als die belegte Taste an (das macht die Firmware).
- **Sticks einstellen**: innere Totzone, Vollausschlag, Anti-Totzone, Kennlinie (linear / präzise / schnell oder fein), Y-Achse umkehren.
- **Trigger einstellen**: Totzone und Hair-Trigger. LT/RT können auch als Taste dienen.
- **Controller-Test**: misst Stick-Drift und Rundlauf, prüft jede Taste und schlägt eine passende Totzone vor.
- **Profile pro Spiel**, die automatisch laden, sobald das Spiel im Vordergrund ist. Die App-Auswahl findet Spiele und
  Programme aus **Steam, Epic, GOG, Xbox**, dem Startmenü und den installierten Programmen, mit ihren Symbolen.
- **Profile teilen** als Datei, dazu Vorlagen für Shooter, Rennspiele und Fußball.
- **Einblendung im Spiel**, wenn das Profil wechselt, ein Controller sich verbindet oder trennt oder PadRelay pausiert
  (im Fenster- und im randlosen Modus; exklusives Vollbild lässt das nicht zu).
- **Desktop-Maus**: Läuft kein Spiel, bewegt der rechte Stick die Maus, RT ist Linksklick, LT Rechtsklick, der linke Stick scrollt. B geht zurück, X geht vor. Sticks und Trigger lassen sich tauschen.
- **Keine doppelten Eingaben**: Mit [HidHide](https://github.com/nefarius/HidHide) wird der echte Controller vor Spielen und Steam versteckt.
- **Xbox-Taste öffnet die Xbox Game Bar**, nochmal drücken schließt sie.
- **Live-Ansicht** mit 3D-Modell (Xbox-, Xbox-Elite- oder DualSense-Optik) oder schlanker 2D-Ansicht: Themenfarbe = gedrückt,
  Orange = gedrückt, aber umbelegt, Pink = wird stattdessen gesendet.
- **Verbindungsqualität**: Berichte pro Sekunde, Schwankung (Jitter) und geschätzte Latenz je Controller.
- **Kabel oder Dongle eingesteckt?** Bluetooth kann dann automatisch pausieren, damit nichts doppelt ankommt.
- Läuft im **Infobereich**, auf Wunsch **mit Windows starten**, Oberfläche auf **Deutsch und Englisch**, fünf Farbthemen.
- **Mit dem Controller bedienbar**: View + Menü halten, dann geht alles vom Sofa aus.
- **Stream Deck / Kommandozeile**: `PadRelay.exe --pause toggle` (oder `on` / `off`) und `PadRelay.exe --quit`.

| Tasten | Sticks & Trigger |
|---|---|
| ![Tastenbelegung](docs/screenshots/mapping.png) | ![Sticks und Trigger einstellen](docs/screenshots/tuning.png) |
| **Profile & Spiele** | **Controller** |
| ![Profile pro Spiel](docs/screenshots/profiles.png) | ![Spielerplätze und Verbindungsqualität](docs/screenshots/controllers.png) |
| **Controller-Test** | **Einstellungen** |
| ![Test für Stick-Drift und Rundlauf](docs/screenshots/test.png) | ![Einblendungen, Farbthemen und Updates](docs/screenshots/settings.png) |

*(Die Screenshots außer dem ersten zeigen die englische Oberfläche; die Sprache stellst du in den Einstellungen um.)*

## Download & Installation

**Voraussetzungen:** Windows 10 oder 11 (64 Bit), Bluetooth und die Microsoft-Edge-WebView2-Runtime (bei Windows 11
und aktuellen Windows-10-Installationen schon dabei).

1. Lade **`PadRelay-Setup-<Version>.exe`** aus der [neuesten Version](https://github.com/Kevi33/PadRelay/releases/latest) herunter.
2. Starte das Setup. Es ist nicht signiert, deshalb warnt Windows SmartScreen eventuell: **Weitere Informationen → Trotzdem ausführen**.
3. Wähle die Optionen:
   - **Im Startmenü eintragen** (dann findet die Windows-Suche PadRelay), **Verknüpfung auf dem Desktop**
   - **Mit Windows starten** (unsichtbar im Infobereich)
   - **Treiber für den virtuellen Xbox-Controller installieren (ViGEmBus)**. Der ist nötig; nur für diesen Schritt fragt
     das Setup nach Administratorrechten. Ist ViGEmBus schon installiert, entfällt der Punkt.
   - PadRelay selbst braucht keine Administratorrechte und installiert sich standardmäßig nur für dich.
4. **Empfohlen:** Installiere [HidHide](https://github.com/nefarius/HidHide/releases) und starte neu, wenn es danach fragt.
   Schalte dann in PadRelay unter **Controller → Echten Controller vor Spielen verstecken** ein. Spiele und Steam sehen
   dann nur noch den virtuellen Xbox-Controller.
5. Kopple den G7 Pro unter **Windows-Einstellungen → Bluetooth und Geräte → Gerät hinzufügen** (den Controller dafür in
   den Bluetooth-Kopplungsmodus bringen, wie in der GameSir-Anleitung beschrieben).
6. Starte PadRelay. Der Controller erscheint als **P1**, und Spiele sehen jetzt einen Xbox-Controller.

> Nachdem der echte Controller zum ersten Mal versteckt wurde, schalte den G7 Pro einmal aus und wieder ein (oder
> verbinde ihn neu). Steam oder ein Spiel, das schon lief, bemerkt die Änderung nach einem Neustart.

### Aktualisieren

PadRelay kann dir sagen, wenn es eine neue Version gibt: **Einstellungen → Neue Versionen**. Die tägliche Suche ist aus,
bis du sie einschaltest, und installiert wird nichts automatisch.

Lade das neue Setup herunter und installiere es über die bestehende Installation. Es beendet PadRelay und behält
den Ordner, deine Häkchen und alle Einstellungen und Profile.

### Deinstallieren

**Windows-Einstellungen → Apps → PadRelay → Deinstallieren.** Du wirst gefragt, ob auch deine Einstellungen und Profile
gelöscht werden sollen (standardmäßig bleiben sie). Die Einstellungen liegen in `%APPDATA%\PadRelay`.

## Häufige Fragen & Probleme

**Welche Controller werden unterstützt?**
PadRelay ist für den **GameSir G7 Pro** per Bluetooth gebaut und damit getestet. Andere GameSir-Controller mit
demselben Bluetooth-Datenformat können funktionieren. Xbox- und PlayStation-Controller werden erkannt und angezeigt,
aber nicht umgesetzt (die versteht Windows bzw. Steam schon selbst).

**Der GameSir G7 Pro wird per Bluetooth in Spielen nicht erkannt. Was tun?**
Genau das löst PadRelay: mit dem ViGEmBus-Treiber installieren und starten. Spiele sehen dann einen Xbox-360-Controller.

**Spiele reagieren doppelt / sehen zwei Controller.**
Installiere HidHide und schalte *Echten Controller vor Spielen verstecken* ein. Hängt ein G7 Pro zusätzlich per Kabel
oder Dongle am PC, lass *Bluetooth pausieren, wenn ein GameSir per Kabel oder Dongle steckt* eingeschaltet.

**Die Xbox-Taste öffnet den Browser, Share das Snipping Tool.**
PadRelay fängt diese beiden Tasten ab, solange es läuft. Es betrifft nur Tastenereignisse vom GameSir; die Druck-Taste
deiner echten Tastatur funktioniert weiter.

**Akkustand und Gyro?**
Per Bluetooth nicht möglich: Jeder Bluetooth-Bericht des G7 Pro enthält nur Sticks, Tasten und Trigger, und Windows
liefert keinen Akkuwert. Dafür brauchst du den Dongle oder das Kabel.

**Vibriert der Controller?**
Per Bluetooth nicht. Über Bluetooth meldet der G7 Pro keinen Ausgabekanal für seine Motoren, deshalb lehnt Windows
jeden Vibrationsbefehl ab (am echten Controller getestet; SDL schaltet die Vibration unter Windows aus demselben Grund
ab). Wer Vibration möchte, nimmt den Dongle oder das Kabel: Dort ist der Controller ein normaler Xbox-Controller und
PadRelay hält sich heraus.

**GameSir Nexus findet den Controller nicht.**
Solange *Echten Controller verstecken* an ist, sieht ihn auch Nexus nicht. Schalte es aus (oder beende PadRelay),
während du Nexus benutzt.

**Das Fenster zeigt eine Fehlerseite oder geht nicht auf.**
Das Fenster braucht die Microsoft-Edge-WebView2-Runtime. Installiere sie von Microsoft und starte PadRelay neu.

**Ist PadRelay sicher? Es nutzt einen Tastatur-Hook.**
Der Tastatur-Hook ist nur dafür da, dass Xbox- und Share-Taste des Controllers nicht den Browser oder das Snipping
Tool öffnen. Über Raw Input erfährt PadRelay, von welchem Gerät eine Taste kommt; Ereignisse jeder anderen Tastatur
werden sofort weitergegeben und nie gespeichert. PadRelay geht nur ins Internet, wenn du die
tägliche Suche nach neuen Versionen einschaltest oder *Jetzt suchen* drückst. Dann fragt es GitHub nach der neuesten
Versionsnummer und schickt nichts über dich oder deinen Controller mit. Der ganze Code liegt hier.

## Kommandozeile

```text
PadRelay.exe                 starten (oder das Fenster nach vorn holen)
PadRelay.exe --minimized     unsichtbar im Infobereich starten
PadRelay.exe --pause toggle  alle virtuellen Controller pausieren / fortsetzen (auch: on, off), z. B. für eine Stream-Deck-Taste
PadRelay.exe --quit          laufende App sauber beenden (gibt den versteckten Controller an Windows zurück)
```

## Selbst bauen

Du brauchst Python 3 (entwickelt mit Python 3.14) unter Windows und den Treiber ViGEmBus.

```powershell
git clone https://github.com/Kevi33/PadRelay.git
cd PadRelay
pip install -r requirements.txt
python -m g7bridge                 # App aus dem Quellcode starten
python -m g7bridge --cli --live    # Konsolenmodus: zeigt jede gedrückte Taste
```

EXE und Setup bauen (braucht [Inno Setup 6](https://jrsoftware.org/isinfo.php), z. B. `winget install JRSoftware.InnoSetup`):

```powershell
.\build_exe.ps1          # PyInstaller -> ..\build\dist\PadRelay\PadRelay.exe
.\build_installer.ps1    # EXE + Setup  -> ..\Installer\PadRelay-Setup-<Version>.exe
```

Beide Skripte schreiben neben den Repo-Ordner, nicht hinein.

### Aufbau

```text
g7bridge/            Python-Paket (Name aus der Anfangszeit als „G7 Bridge“)
  bridge.py          Bluetooth-Controller -> virtuelle Xbox 360 / DualShock 4 (ViGEmBus), Plätze, Profile
  controller.py      liest die Bluetooth-HID-Berichte des G7 Pro
  keyfilter.py       fängt Xbox- / Share-Taste des Controllers ab
  hidhide.py         HidHide-Anbindung (echten Controller verstecken)
  apps.py, icons.py  Spiele- und App-Auswahl (Steam, Epic, GOG, Xbox, Startmenü)
  service.py         Hintergrunddienst, Tray, Profilwechsel
  webui.py, web/     App-Fenster (pywebview + Edge WebView2, three.js-3D-Ansicht)
installer/           Inno-Setup-Skript
build_exe.ps1        PyInstaller-Build
build_installer.ps1  baut EXE und Setup
```

Öffnest du `g7bridge/web/index.html` in einem normalen Browser, zeigt die Oberfläche animierte Demo-Daten.

## Danksagung

PadRelay baut auf [ViGEmBus](https://github.com/nefarius/ViGEmBus) und [vgamepad](https://github.com/yannbouteiller/vgamepad),
[HidHide](https://github.com/nefarius/HidHide), [hidapi](https://github.com/trezor/cython-hidapi),
[pywebview](https://pywebview.flowrl.com/), [pystray](https://github.com/moses-palmer/pystray) und
[three.js](https://threejs.org/) auf. Die 3D-Controller-Modelle stammen von Ahad4940 und AHarmlessPotato (CC BY 4.0).
Details und Lizenzen: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Hinweis

PadRelay ist ein unabhängiges Hobbyprojekt und steht in keiner Verbindung zu GameSir, Microsoft oder Sony.
GameSir, Xbox, PlayStation und DualSense sind Marken ihrer jeweiligen Inhaber und werden hier nur genannt, um die
Kompatibilität zu beschreiben.

## Lizenz

[MIT](LICENSE) © 2026 Kevi33
