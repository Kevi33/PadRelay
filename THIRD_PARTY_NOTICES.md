# Third-party notices

PadRelay's own code is under the [MIT License](LICENSE). It ships or uses the following third-party work.

## Bundled in this repository (`g7bridge/web/`)

| Component | Files | Author | License |
|---|---|---|---|
| [three.js](https://threejs.org/) r187 (core, GLTFLoader, OrbitControls, BufferGeometryUtils, SkeletonUtils) | `lib/` | three.js authors | MIT |
| [Manrope](https://github.com/sharanda/manrope) | `fonts/manrope-*.woff2` | Mikhail Sharanda | SIL Open Font License 1.1 |
| [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono) | `fonts/jetbrains-mono-*.woff2` | JetBrains | SIL Open Font License 1.1 |
| ["XboxOne Controller"](https://sketchfab.com/3d-models/xboxone-controller-56bc325c399e4a67a71bdba6b48348f2) 3D model (modified) | `models/xbox_one/` | [Ahad4940](https://sketchfab.com/Ahad4940) | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) – changes listed in `models/xbox_one/ATTRIBUTION.md` |
| ["Playstation 5 Dualsense"](https://sketchfab.com/3d-models/playstation-5-dualsense-878c1f882808477ab81c2fe86d5a3936) 3D model (modified) | `models/dualsense/` | [AHarmlessPotato](https://sketchfab.com/AHarmlessPotato) | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) – changes listed in `models/dualsense/ATTRIBUTION.md` |
| PlayStation logo vector path | `scene3d.js` (`PS_LOGO_PATH`) | [Simple Icons](https://simpleicons.org/) | CC0 1.0 (the logo itself is a trademark of Sony Interactive Entertainment) |

## Python packages and drivers (installed via pip / bundled in the setup)

| Component | Used for | License |
|---|---|---|
| [ViGEmBus](https://github.com/nefarius/ViGEmBus) (driver installer shipped inside vgamepad) | virtual Xbox 360 / DualShock 4 controllers | BSD 3-Clause |
| [vgamepad](https://github.com/yannbouteiller/vgamepad) | Python access to ViGEmBus | MIT |
| [HidHide](https://github.com/nefarius/HidHide) (not bundled, optional) | hiding the real controller from games | MIT |
| [hidapi / cython-hidapi](https://github.com/trezor/cython-hidapi) | reading the Bluetooth HID reports | BSD / GPL-3.0 / HIDAPI (choice) |
| [pywebview](https://github.com/r0x0r/pywebview) | app window (Edge WebView2) | BSD 3-Clause |
| [pythonnet](https://github.com/pythonnet/pythonnet) | WebView2 backend of pywebview | MIT |
| [pystray](https://github.com/moses-palmer/pystray) | tray icon | LGPL-3.0 |
| [Pillow](https://github.com/python-pillow/Pillow) | images and icons | MIT-CMU (HPND) |
| [PyInstaller](https://github.com/pyinstaller/pyinstaller) (build only) | packaging the EXE | GPL-2.0 with bootloader exception |
| [Inno Setup](https://jrsoftware.org/isinfo.php) (build only) | the setup program | Inno Setup License |

## Trademarks

GameSir, Xbox, Xbox Elite, PlayStation, DualShock and DualSense are trademarks of their respective owners.
PadRelay is not affiliated with or endorsed by any of them.
