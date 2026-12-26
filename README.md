# PadRelay – use the GameSir G7 Pro over Bluetooth as an Xbox controller on Windows

[![English](https://img.shields.io/badge/lang-English-blue?style=for-the-badge)](README.md)
[![Deutsch](https://img.shields.io/badge/Sprache-Deutsch-black?style=for-the-badge)](README.de.md)

[![Download](https://img.shields.io/github/v/release/Kevi33/PadRelay?label=Download&style=flat-square)](https://github.com/Kevi33/PadRelay/releases/latest)
![Windows 10/11](https://img.shields.io/badge/Windows-10%20%7C%2011-0078D6?style=flat-square)
[![License: MIT](https://img.shields.io/badge/License-MIT-green?style=flat-square)](LICENSE)

**PadRelay** is a free Windows app that turns the **GameSir G7 Pro**, connected over **Bluetooth**, into a
real **Xbox 360 controller (XInput)**, so every PC game, Steam and the Xbox Game Bar understand it, with no
dongle and no cable. It comes with button remapping, stick and trigger tuning, per-game profiles and a live
3D view of what you press and what the game receives.

**Website:** https://kevi33.github.io/PadRelay/ · **Download:** [latest release](https://github.com/Kevi33/PadRelay/releases/latest)

![PadRelay live view: the G7 Pro shown as a 3D Xbox controller, sent buttons, stick and trigger values](docs/screenshots/live.png)

## Why?

Over Bluetooth the GameSir G7 Pro does not show up as an Xbox controller on a PC. Windows sees a generic
“Android” HID gamepad plus a keyboard and a mouse. Most games ignore it, the **Xbox button opens your web
browser** and the **Share button presses PrintScreen**. PadRelay reads the Bluetooth reports itself and creates a
virtual Xbox controller from them, and it catches the Xbox and Share keys before Windows acts on them.

## Features

- **Bluetooth → Xbox 360 (XInput)** through the ViGEmBus driver. Games, Steam and the Game Bar see a normal Xbox controller.
- **Up to 8 controllers** with player slots P1–P8. P1–P4 become Xbox controllers; from P5 on PadRelay switches to
  DualShock 4 automatically, because Windows supports only four XInput controllers.
- **Button remapping** per profile. Any button can become another Xbox button, a trigger, a **keyboard key or key
  combination**, or a **PC action**: Game Bar screenshot, save the last seconds (“record that”), start/stop recording,
  Snipping Tool, open the Game Bar, open or close PadRelay, next profile, toggle the desktop mouse.
- **Second layer**: hold a button of your choice (say L3) and every other button gets an extra function. A short tap still does its normal job.
- **Turbo and macros**: a button repeats itself while held, or plays a sequence you record on the controller.
  Some online games count this as cheating and may ban you for it, so keep it to single-player.
- **Share button twice**: a single press and a double press are two separate buttons.
- **Back buttons**: L4/R4 and L5/R5 mapped in GameSir Nexus arrive as the mapped button (the firmware does it).
- **Stick tuning**: inner deadzone, full deflection, anti-deadzone, response curve (linear / precise / fast or fine), invert Y.
- **Trigger tuning**: deadzone and hair trigger. LT/RT can also act as buttons.
- **Controller test**: measures stick drift and circularity, checks every button and suggests a matching deadzone.
- **Per-game profiles** that load automatically when the game is in the foreground. The app picker finds games and
  apps from **Steam, Epic, GOG, Xbox**, the Start menu and installed programs, with their icons.
- **Share profiles** as a file, and start from templates for shooters, racing and football games.
- **Popup in games** when the profile changes, a controller connects or disconnects, or PadRelay is paused
  (windowed and borderless; exclusive fullscreen does not allow it).
- **Desktop mouse**: when no game is running, the right stick moves the mouse, RT left-clicks, LT right-clicks and the left stick scrolls. B goes back, X goes forward. Sticks and triggers can be swapped.
- **No double input**: with [HidHide](https://github.com/nefarius/HidHide) the real controller is hidden from games and Steam.
- **Xbox button opens the Xbox Game Bar**, and pressing it again closes it.
- **Live view** with a 3D model (Xbox, Xbox Elite or DualSense look) or a lightweight 2D view: accent color = pressed,
  orange = pressed but remapped, pink = sent instead.
- **Connection quality**: reports per second, jitter and estimated latency of each controller.
- **Cable or dongle plugged in?** Bluetooth input can pause automatically to avoid double input.
- Runs in the **notification area**, optional **start with Windows**, **English and German** interface, five color themes.
- **Controller navigation**: hold View + Menu and use the app from the couch.
- **Stream Deck / command line**: `PadRelay.exe --pause toggle` (or `on` / `off`) and `PadRelay.exe --quit`.

| Buttons | Sticks & triggers |
|---|---|
| ![Button remapping](docs/screenshots/mapping.png) | ![Stick and trigger tuning](docs/screenshots/tuning.png) |
| **Profiles & games** | **Controllers** |
| ![Per-game profiles](docs/screenshots/profiles.png) | ![Player slots and connection quality](docs/screenshots/controllers.png) |
| **Controller test** | **Settings** |
| ![Stick drift and circularity test](docs/screenshots/test.png) | ![Popups, color themes and updates](docs/screenshots/settings.png) |

## Download & installation

**Requirements:** Windows 10 or 11 (64-bit), Bluetooth, the Microsoft Edge WebView2 runtime (already part of
Windows 11 and of current Windows 10 installations).

1. Download **`PadRelay-Setup-<version>.exe`** from the [latest release](https://github.com/Kevi33/PadRelay/releases/latest).
2. Run it. The installer is not code-signed, so Windows SmartScreen may warn you: click **More info → Run anyway**.
3. Pick the options you want:
   - **Start menu entry** (then Windows search finds PadRelay), **desktop shortcut**
   - **Start with Windows** (hidden in the notification area)
   - **Install the driver for the virtual Xbox controller (ViGEmBus)**. This is required; the setup asks for
     administrator rights only for this step. It is skipped if ViGEmBus is already installed.
   - No admin rights are needed for PadRelay itself; it installs for the current user by default.
4. **Recommended:** install [HidHide](https://github.com/nefarius/HidHide/releases) and restart when asked.
   Then switch on **Controller → Hide the real controller from games** in PadRelay. Games and Steam then only
   see the virtual Xbox controller.
5. Pair the G7 Pro in **Windows Settings → Bluetooth & devices → Add device** (put the controller into
   Bluetooth pairing mode as described in the GameSir manual).
6. Start PadRelay. The controller appears as **P1** and games now see an Xbox controller.

> After the real controller is hidden for the first time, turn the G7 Pro off and on (or reconnect it) once.
> Steam or a game that was already running notices the change after a restart.

### Updating

PadRelay can tell you when there is a new version: **Settings → New versions**. The daily check is off until you switch
it on, and nothing is installed automatically.

Download the new setup and run it over the existing installation. It closes PadRelay, keeps the folder,
the options you ticked and all your settings and profiles.

### Uninstalling

**Windows Settings → Apps → PadRelay → Uninstall.** You are asked whether your settings and profiles should be
deleted too (they are kept by default). Settings live in `%APPDATA%\PadRelay`.

## FAQ & troubleshooting

**Which controllers are supported?**
The **GameSir G7 Pro** over Bluetooth is what PadRelay is built and tested for. Other GameSir controllers that use the
same Bluetooth report layout may work. Xbox and PlayStation controllers are recognised and shown, but not bridged
(Windows and Steam handle them already).

**GameSir G7 Pro over Bluetooth is not recognised in games. What do I do?**
That is exactly what PadRelay fixes: install it with the ViGEmBus driver and start it. Games then see an Xbox 360 controller.

**Games react twice / see two controllers.**
Install HidHide and switch on *Hide the real controller from games*. If a G7 Pro is also connected by cable or dongle,
keep *Pause Bluetooth while a GameSir is connected by cable or dongle* switched on.

**The Xbox button opens my browser, Share opens the Snipping Tool.**
PadRelay filters these two keys while it runs. Only key events that come from the GameSir are touched; your real
keyboard's PrintScreen keeps working.

**Battery level and gyro?**
Not possible over Bluetooth: each Bluetooth report of the G7 Pro only contains sticks, buttons and triggers, and
Windows provides no battery value. Use the dongle or the cable for these.

**Does the controller vibrate?**
Not over Bluetooth. Over Bluetooth the G7 Pro declares no output report for its motors, so Windows refuses every
rumble command (tested on the real controller; SDL turns rumble off on Windows for the same reason). Use the dongle
or the cable if you want vibration: there the controller is a regular Xbox controller and PadRelay steps aside.

**GameSir Nexus does not find the controller.**
While *Hide the real controller* is on, Nexus cannot see it either. Switch it off (or quit PadRelay) while you use Nexus.

**The window shows an error page or does not open.**
PadRelay's window needs the Microsoft Edge WebView2 runtime. Install it from Microsoft and start PadRelay again.

**Is PadRelay safe? It uses a keyboard hook.**
The low-level keyboard hook exists only to stop the controller's Xbox and Share keys from opening the browser or
the Snipping Tool. Raw Input tells PadRelay which device sent a key; events from any other keyboard are passed on
immediately and never stored. PadRelay only goes online if you
switch on the daily check for new versions or press *Check now*; it then asks GitHub for the latest version number
and sends nothing about you or your controller. The code is all here.

## Command line

```text
PadRelay.exe                 start (or bring the window to the front)
PadRelay.exe --minimized     start hidden in the notification area
PadRelay.exe --pause toggle  pause / resume all virtual controllers (also: on, off), e.g. for a Stream Deck button
PadRelay.exe --quit          quit the running app cleanly (gives the hidden controller back to Windows)
```

## Building from source

You need Python 3 (PadRelay is developed with Python 3.14) on Windows, plus the ViGEmBus driver.

```powershell
git clone https://github.com/Kevi33/PadRelay.git
cd PadRelay
pip install -r requirements.txt
python -m g7bridge                 # run the app from source
python -m g7bridge --cli --live    # console mode: shows every button you press
```

Build the EXE and the installer (needs [Inno Setup 6](https://jrsoftware.org/isinfo.php), e.g. `winget install JRSoftware.InnoSetup`):

```powershell
.\build_exe.ps1          # PyInstaller -> ..\build\dist\PadRelay\PadRelay.exe
.\build_installer.ps1    # EXE + setup  -> ..\Installer\PadRelay-Setup-<version>.exe
```

Both scripts write next to the repository folder, not into it.

### Project layout

```text
g7bridge/            Python package (name from the project's first days as “G7 Bridge”)
  bridge.py          Bluetooth controllers -> virtual Xbox 360 / DualShock 4 (ViGEmBus), slots, profiles
  controller.py      parsing of the G7 Pro Bluetooth HID reports
  keyfilter.py       catches the controller's Xbox / Share keys
  hidhide.py         HidHide integration (hide the real controller)
  apps.py, icons.py  game and app picker (Steam, Epic, GOG, Xbox, Start menu)
  service.py         background service, tray, profile switching
  webui.py, web/     app window (pywebview + Edge WebView2, three.js 3D view)
installer/           Inno Setup script
build_exe.ps1        PyInstaller build
build_installer.ps1  builds the EXE and the setup
```

Opening `g7bridge/web/index.html` in a normal browser shows the interface with animated demo data.

## Credits

PadRelay builds on [ViGEmBus](https://github.com/nefarius/ViGEmBus) and [vgamepad](https://github.com/yannbouteiller/vgamepad),
[HidHide](https://github.com/nefarius/HidHide), [hidapi](https://github.com/trezor/cython-hidapi),
[pywebview](https://pywebview.flowrl.com/), [pystray](https://github.com/moses-palmer/pystray) and
[three.js](https://threejs.org/). The 3D controller models are by Ahad4940 and AHarmlessPotato (CC BY 4.0).
Details and licences: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Disclaimer

PadRelay is an independent hobby project. It is not affiliated with or endorsed by GameSir, Microsoft or Sony.
GameSir, Xbox, PlayStation and DualSense are trademarks of their respective owners and are used here only to describe
compatibility.

## License

[MIT](LICENSE) © 2026 Kevi33
