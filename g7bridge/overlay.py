"""Small popup over the game: "Profil: Shooter", "P1 verbunden" ...

A plain Win32 layered window drawn with Pillow, shown for two seconds. It never takes the focus and clicks go
through it. The window only exists while a popup is visible, so nothing of it is around during normal play.
It cannot appear above games in exclusive fullscreen (Windows hands them the whole screen).
"""
import ctypes
import ctypes.wintypes as wt
import logging
import os
import queue
import threading
import time

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

log = logging.getLogger('g7bridge.overlay')

ACCENTS = {'graphit': '#5aa9ff', 'tuerkis': '#2dd4bf', 'smaragd': '#4ade80', 'violett': '#a78bfa', 'oled': '#5aa9ff'}
WARN, IDLE = '#fbbf24', '#808a9b'
FADE_IN, HOLD, HOLD_MORE, FADE_OUT = 0.14, 1.9, 0.9, 0.25     # HOLD_MORE: another popup is already waiting

# own library objects: argtypes set here must not change those of the other modules
u32 = ctypes.WinDLL('user32', use_last_error=True)
g32 = ctypes.WinDLL('gdi32')
k32 = ctypes.WinDLL('kernel32')


class _BLEND(ctypes.Structure):
    _fields_ = [('op', ctypes.c_ubyte), ('flags', ctypes.c_ubyte), ('alpha', ctypes.c_ubyte), ('fmt', ctypes.c_ubyte)]


class _BMI(ctypes.Structure):
    _fields_ = [('biSize', wt.DWORD), ('biWidth', wt.LONG), ('biHeight', wt.LONG), ('biPlanes', wt.WORD),
                ('biBitCount', wt.WORD), ('biCompression', wt.DWORD), ('biSizeImage', wt.DWORD), ('x', wt.LONG),
                ('y', wt.LONG), ('used', wt.DWORD), ('important', wt.DWORD)]


class _MONITORINFO(ctypes.Structure):
    _fields_ = [('cbSize', wt.DWORD), ('rcMonitor', wt.RECT), ('rcWork', wt.RECT), ('dwFlags', wt.DWORD)]


def _sig(fn, res, *args):
    fn.restype, fn.argtypes = res, args


_sig(u32.CreateWindowExW, wt.HWND, wt.DWORD, wt.LPCWSTR, wt.LPCWSTR, wt.DWORD, ctypes.c_int, ctypes.c_int, ctypes.c_int,
     ctypes.c_int, wt.HWND, wt.HMENU, wt.HINSTANCE, wt.LPVOID)
_sig(u32.DestroyWindow, wt.BOOL, wt.HWND)
_sig(u32.ShowWindow, wt.BOOL, wt.HWND, ctypes.c_int)
_sig(u32.GetForegroundWindow, wt.HWND)
_sig(u32.MonitorFromWindow, wt.HANDLE, wt.HWND, wt.DWORD)
_sig(u32.GetMonitorInfoW, wt.BOOL, wt.HANDLE, ctypes.POINTER(_MONITORINFO))
_sig(u32.GetDC, wt.HDC, wt.HWND)
_sig(u32.ReleaseDC, ctypes.c_int, wt.HWND, wt.HDC)
_sig(u32.UpdateLayeredWindow, wt.BOOL, wt.HWND, wt.HDC, ctypes.POINTER(wt.POINT), ctypes.POINTER(wt.SIZE), wt.HDC,
     ctypes.POINTER(wt.POINT), wt.DWORD, ctypes.POINTER(_BLEND), wt.DWORD)
_sig(u32.PeekMessageW, wt.BOOL, ctypes.POINTER(wt.MSG), wt.HWND, wt.UINT, wt.UINT, wt.UINT)
_sig(u32.DispatchMessageW, ctypes.c_ssize_t, ctypes.POINTER(wt.MSG))
_sig(u32.SetThreadDpiAwarenessContext, wt.HANDLE, wt.HANDLE)
_sig(g32.CreateCompatibleDC, wt.HDC, wt.HDC)
_sig(g32.CreateDIBSection, wt.HANDLE, wt.HDC, ctypes.POINTER(_BMI), wt.UINT, ctypes.POINTER(ctypes.c_void_p),
     wt.HANDLE, wt.DWORD)
_sig(g32.SelectObject, wt.HANDLE, wt.HDC, wt.HANDLE)
_sig(g32.DeleteObject, wt.BOOL, wt.HANDLE)
_sig(g32.DeleteDC, wt.BOOL, wt.HDC)
_sig(k32.GetModuleHandleW, wt.HMODULE, wt.LPCWSTR)


def _font(name, size):
    path = os.path.join(os.environ.get('SystemRoot', r'C:\Windows'), 'Fonts', name)
    try:
        return ImageFont.truetype(path, size)
    except OSError:
        return ImageFont.load_default(size)


def _shorten(draw, text, font, width):
    if draw.textlength(text, font=font) <= width:
        return text
    while text and draw.textlength(text + '…', font=font) > width:
        text = text[:-1]
    return text.rstrip() + '…'


def render(title, text, accent, scale=1.0):
    """The popup as an RGBA image (with its shadow around it)."""
    k = scale
    small, big = _font('segoeui.ttf', round(12.5 * k)), _font('seguisb.ttf', round(16 * k))
    probe = ImageDraw.Draw(Image.new('L', (1, 1)))
    title, text = _shorten(probe, title, small, 380 * k), _shorten(probe, text, big, 380 * k)
    tw = max(probe.textlength(title, font=small), probe.textlength(text, font=big))
    margin, w, h = round(18 * k), round(tw + 78 * k), round(58 * k)
    size = (w + 2 * margin, h + 2 * margin)
    aa = 4                                            # shapes are drawn 4x larger and scaled down: smooth edges
    mask = Image.new('L', (w * aa, h * aa), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, w * aa - 1, h * aa - 1), radius=round(14 * k * aa), fill=255)
    mask = mask.resize((w, h), Image.LANCZOS)

    shadow = Image.new('L', size, 0)
    shadow.paste(mask.point(lambda v: v * 120 // 255), (margin, margin + round(4 * k)))
    img = Image.new('RGBA', size, (0, 0, 0, 0))
    img.putalpha(shadow.filter(ImageFilter.GaussianBlur(7 * k)))
    img.paste((17, 20, 26, 255), (margin, margin), mask)
    img.putalpha(ImageChops.lighter(img.getchannel('A'), _at(mask.point(lambda v: v * 242 // 255), size, margin)))

    # app mark: ring with a deflected stick in the accent colour
    s = round(34 * k)
    mark = Image.new('RGBA', (s * aa, s * aa), (0, 0, 0, 0))
    d, u = ImageDraw.Draw(mark), s * aa / 34
    d.ellipse((5 * u, 5 * u, 29 * u, 29 * u), outline=accent, width=round(2 * u))
    d.ellipse((14.5 * u, 6.5 * u, 27.5 * u, 19.5 * u), fill=accent)
    img.alpha_composite(mark.resize((s, s), Image.LANCZOS), (margin + round(12 * k), margin + (h - s) // 2))

    d = ImageDraw.Draw(img)
    x = margin + round(58 * k)
    d.text((x, margin + 21 * k), title, font=small, fill=(167, 175, 189, 255), anchor='ls')
    d.text((x, margin + 42 * k), text, font=big, fill=(238, 241, 246, 255), anchor='ls')
    return img


def _at(mask, size, margin):
    out = Image.new('L', size, 0)
    out.paste(mask, (margin, margin))
    return out


def _bgra(img):
    """Premultiplied BGRA bytes, as UpdateLayeredWindow wants them."""
    r, g, b, a = img.split()
    r, g, b = (ImageChops.multiply(c, a) for c in (r, g, b))
    return Image.merge('RGBA', (b, g, r, a)).tobytes()


def _place(rc, size, pos, scale):
    w, h = size
    gap = round(14 * scale)
    x = rc.left + gap if pos.endswith('left') else rc.right - w - gap if pos.endswith('right') else (rc.left + rc.right - w) // 2
    y = rc.bottom - h - gap if pos.startswith('bottom') else rc.top + gap
    return x, y


class Overlay:
    def __init__(self):
        self._q = queue.Queue()
        self._thread = None

    def show(self, title, text, accent='#5aa9ff', pos='top'):
        """Queue a popup. Returns at once (called from the input and watcher threads)."""
        if self._q.qsize() < 4:
            self._q.put((title, text, accent, pos))
        if self._thread is None:
            self._thread = threading.Thread(target=self._run, name='overlay', daemon=True)
            self._thread.start()

    def _run(self):
        try:
            u32.SetThreadDpiAwarenessContext(ctypes.c_void_p(-4))   # per monitor v2: sharp on every screen
        except (OSError, AttributeError):
            pass
        while True:
            item = self._q.get()
            try:
                self._popup(*item)
            except Exception:
                log.exception('popup failed')

    def _popup(self, title, text, accent, pos):
        mon = u32.MonitorFromWindow(u32.GetForegroundWindow(), 1)    # the screen the game is on
        mi = _MONITORINFO(cbSize=ctypes.sizeof(_MONITORINFO))
        if not u32.GetMonitorInfoW(mon, ctypes.byref(mi)):
            return
        dx, dy = wt.UINT(96), wt.UINT(96)
        try:
            ctypes.WinDLL('shcore').GetDpiForMonitor(wt.HANDLE(mon), 0, ctypes.byref(dx), ctypes.byref(dy))
        except OSError:
            pass
        scale = dx.value / 96
        img = render(title, text, accent, scale)
        w, h = img.size
        x, y = _place(mi.rcWork, img.size, pos, scale)      # not over the taskbar

        # layered, click-through, always on top, never activated, not in Alt+Tab
        hwnd = u32.CreateWindowExW(0x80000 | 0x20 | 0x8 | 0x8000000 | 0x80, 'STATIC', 'PadRelay', 0x80000000, x, y, w, h,
                                   None, None, k32.GetModuleHandleW(None), None)
        if not hwnd:
            return
        screen, dc, bmp, old = u32.GetDC(None), None, None, None
        try:
            dc = g32.CreateCompatibleDC(screen)
            bits = ctypes.c_void_p()
            bmi = _BMI(biSize=ctypes.sizeof(_BMI), biWidth=w, biHeight=-h, biPlanes=1, biBitCount=32)
            bmp = g32.CreateDIBSection(dc, ctypes.byref(bmi), 0, ctypes.byref(bits), None, 0)
            if not bmp:
                return
            ctypes.memmove(bits, _bgra(img), w * h * 4)
            old = g32.SelectObject(dc, bmp)
            at, src, size = wt.POINT(x, y), wt.POINT(0, 0), wt.SIZE(w, h)

            def alpha(v):
                blend = _BLEND(0, 0, max(0, min(255, round(v * 255))), 1)
                u32.UpdateLayeredWindow(hwnd, screen, ctypes.byref(at), ctypes.byref(size), dc, ctypes.byref(src), 0,
                                        ctypes.byref(blend), 2)
            alpha(0)
            u32.ShowWindow(hwnd, 8)       # SW_SHOWNA
            self._phase(FADE_IN, alpha)
            t0 = time.monotonic()
            while time.monotonic() - t0 < (HOLD if self._q.empty() else HOLD_MORE):
                self._pump()
                time.sleep(0.03)
            self._phase(FADE_OUT, lambda v: alpha(1 - v))
        finally:
            if old:
                g32.SelectObject(dc, old)
            if bmp:
                g32.DeleteObject(bmp)
            if dc:
                g32.DeleteDC(dc)
            u32.ReleaseDC(None, screen)
            u32.DestroyWindow(hwnd)

    def _phase(self, seconds, fn):
        t0 = time.monotonic()
        while True:
            v = min(1.0, (time.monotonic() - t0) / seconds)
            fn(v)
            self._pump()
            if v >= 1.0:
                return
            time.sleep(0.012)

    @staticmethod
    def _pump():
        msg = wt.MSG()
        while u32.PeekMessageW(ctypes.byref(msg), None, 0, 0, 1):
            u32.DispatchMessageW(ctypes.byref(msg))
