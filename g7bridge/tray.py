"""Tray icon (bottom right of the taskbar)."""
import pystray
from PIL import Image, ImageDraw, ImageFilter

from .lang import tr


def make_icon(connected, size=64):
    """App mark: an analog stick seen from above (gate ring + deflected cap) on a dark tile.
    Grey while no controller is connected."""
    S = 512
    k = S / 32.0
    img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((0, 0, S - 1, S - 1), radius=int(8 * k), fill=(18, 21, 28, 255))
    ring, cap = ((63, 111, 174, 255), (140, 194, 255, 255)) if connected else ((96, 98, 110, 255), (160, 163, 176, 255))
    r = 10 * k
    d.ellipse((16 * k - r, 16 * k - r, 16 * k + r, 16 * k + r), outline=ring, width=int(1.5 * k))
    # deflected cap with a soft halo
    cx, cy, rc = 19.2 * k, 12.8 * k, 4.6 * k
    halo = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    ImageDraw.Draw(halo).ellipse((cx - rc * 1.9, cy - rc * 1.9, cx + rc * 1.9, cy + rc * 1.9), fill=cap[:3] + (60,))
    img.alpha_composite(halo.filter(ImageFilter.GaussianBlur(k * 1.6)))
    d = ImageDraw.Draw(img)
    d.ellipse((cx - rc, cy - rc, cx + rc, cy + rc), fill=cap)
    return img.resize((size, size), Image.LANCZOS)


def write_ico(path):
    img = make_icon(True, 256)
    img.save(path, sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])


class Tray:
    def __init__(self, on_open, on_quit, on_autostart, autostart_state, on_pause=None, pause_state=None):
        self._connected = False
        menu = pystray.Menu(
            pystray.MenuItem(lambda item: tr('Fenster öffnen'), lambda: on_open(), default=True),
            pystray.MenuItem(lambda item: tr('Virtuelle Controller pausieren'), lambda: on_pause and on_pause(),
                             checked=lambda item: bool(pause_state and pause_state())),
            pystray.MenuItem(lambda item: tr('Mit Windows starten'), lambda: on_autostart(),
                             checked=lambda item: autostart_state()),
            pystray.Menu.SEPARATOR,
            pystray.MenuItem(lambda item: tr('Beenden'), lambda: on_quit()),
        )
        self.icon = pystray.Icon('G7BluetoothBridge', make_icon(False), self._title(), menu)

    def _title(self):
        if isinstance(self._connected, str):
            return 'PadRelay – ' + self._connected
        return 'PadRelay – ' + tr('Controller verbunden' if self._connected else 'warte auf Controller')

    def start(self):
        self.icon.run_detached()

    def stop(self):
        self.icon.stop()

    def refresh(self):
        self.icon.update_menu()

    def retitle(self):
        self.icon.title = self._title()

    def set_connected(self, connected, text=None):
        self._connected = text or connected
        self.icon.icon = make_icon(bool(connected))
        self.icon.title = self._title()
