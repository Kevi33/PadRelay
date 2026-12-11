"""Program icons as small PNG data URLs (for the app list): read from the exe like Explorer does."""
import base64
import ctypes
import struct
import zlib
from ctypes import wintypes as w

SIZE = 48
_u32 = ctypes.windll.user32
_g32 = ctypes.windll.gdi32

_u32.PrivateExtractIconsW.argtypes = [w.LPCWSTR, ctypes.c_int, ctypes.c_int, ctypes.c_int,
                                      ctypes.POINTER(w.HICON), ctypes.POINTER(w.UINT), w.UINT, w.UINT]
_u32.DrawIconEx.argtypes = [w.HDC, ctypes.c_int, ctypes.c_int, w.HICON, ctypes.c_int, ctypes.c_int, w.UINT, w.HBRUSH, w.UINT]
_u32.DestroyIcon.argtypes = [w.HICON]
_g32.CreateCompatibleDC.argtypes = [w.HDC]
_g32.CreateCompatibleDC.restype = w.HDC
_g32.SelectObject.argtypes = [w.HDC, w.HGDIOBJ]
_g32.SelectObject.restype = w.HGDIOBJ
_g32.DeleteObject.argtypes = [w.HGDIOBJ]
_g32.DeleteDC.argtypes = [w.HDC]
_g32.CreateDIBSection.argtypes = [w.HDC, ctypes.c_void_p, w.UINT, ctypes.POINTER(ctypes.c_void_p), w.HANDLE, w.DWORD]
_g32.CreateDIBSection.restype = w.HBITMAP


class _BIH(ctypes.Structure):
    _fields_ = [('biSize', w.DWORD), ('biWidth', w.LONG), ('biHeight', w.LONG), ('biPlanes', w.WORD),
                ('biBitCount', w.WORD), ('biCompression', w.DWORD), ('biSizeImage', w.DWORD),
                ('biXPelsPerMeter', w.LONG), ('biYPelsPerMeter', w.LONG), ('biClrUsed', w.DWORD), ('biClrImportant', w.DWORD)]


def _render(hicon, fill):
    """Draw the icon onto a SIZE x SIZE 32-bit surface filled with `fill` (0 or 255); returns BGRA bytes."""
    bih = _BIH(ctypes.sizeof(_BIH), SIZE, -SIZE, 1, 32, 0, 0, 0, 0, 0, 0)
    bits = ctypes.c_void_p()
    dc = _g32.CreateCompatibleDC(None)
    bmp = _g32.CreateDIBSection(dc, ctypes.byref(bih), 0, ctypes.byref(bits), None, 0)
    old = _g32.SelectObject(dc, bmp)
    try:
        ctypes.memset(bits, fill, SIZE * SIZE * 4)
        _u32.DrawIconEx(dc, 0, 0, hicon, SIZE, SIZE, 0, None, 3)   # DI_NORMAL
        return ctypes.string_at(bits, SIZE * SIZE * 4)
    finally:
        _g32.SelectObject(dc, old)
        _g32.DeleteObject(bmp)
        _g32.DeleteDC(dc)


def _png(rgba):
    raw = b''.join(b'\x00' + rgba[y * SIZE * 4:(y + 1) * SIZE * 4] for y in range(SIZE))

    def chunk(tag, data):
        return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xffffffff)
    return (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', SIZE, SIZE, 8, 6, 0, 0, 0))
            + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b''))


def exe_icon(path):
    """'data:image/png;base64,...' of the program's icon, or '' if it has none."""
    hicon = w.HICON()
    iid = w.UINT()
    try:
        n = _u32.PrivateExtractIconsW(path, 0, SIZE, SIZE, ctypes.byref(hicon), ctypes.byref(iid), 1, 0)
    except OSError:
        return ''
    if n < 1 or not hicon:
        return ''
    try:
        black, white = _render(hicon, 0), _render(hicon, 255)
    finally:
        _u32.DestroyIcon(hicon)
    # alpha from the difference between drawing on black and on white (works for every icon type)
    out = bytearray(SIZE * SIZE * 4)
    seen = False
    for i in range(0, len(black), 4):
        a = 255 - (white[i + 1] - black[i + 1])
        a = 0 if a < 0 else 255 if a > 255 else a
        if a:
            seen = True
            k = 255 / a
            out[i] = min(255, round(black[i + 2] * k))       # BGRA -> RGBA
            out[i + 1] = min(255, round(black[i + 1] * k))
            out[i + 2] = min(255, round(black[i] * k))
            out[i + 3] = a
    if not seen:
        return ''
    return 'data:image/png;base64,' + base64.b64encode(_png(bytes(out))).decode()


def file_image(path, limit=120000):
    """A small image file (e.g. Steam's game icon) as data URL, or '' if missing / too big."""
    try:
        with open(path, 'rb') as f:
            data = f.read(limit + 1)
    except OSError:
        return ''
    if not data or len(data) > limit:
        return ''
    mime = 'image/png' if data[:4] == b'\x89PNG' else 'image/jpeg'
    return f'data:{mime};base64,' + base64.b64encode(data).decode()
