"""The app window (own process): WebView2 page in g7bridge/web, talking to the service over the pipe.

The page polls `api.poll()` (~60x per second while visible, rarely when hidden) and sends changes
with `api.send(...)`. Nothing is rendered while the window is minimized or in the background.
"""
import ctypes
import os
import queue
import socket
import threading

import webview

from . import config

TITLE = 'PadRelay'
WEB_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'web')


class Api:
    def __init__(self, conn):
        self._conn = conn
        self._events = queue.Queue()
        self._latest = {}            # newest message per kind for high-rate kinds
        self._lock = threading.Lock()
        self._window = None
        self._hello = conn.recv()[1]
        threading.Thread(target=self._reader, daemon=True).start()

    # called from JS -------------------------------------------------------
    def init(self):
        return self._hello

    def poll(self):
        with self._lock:
            latest, self._latest = self._latest, {}
        events = []
        try:
            while True:
                events.append(self._events.get_nowait())
        except queue.Empty:
            pass
        return {'latest': latest, 'events': events}

    def send(self, msg):
        try:
            self._conn.send(tuple(msg))
        except OSError:
            pass
        return True

    def close(self):
        if self._window:
            self._window.destroy()

    def minimize(self):
        if self._window:
            self._window.minimize()

    def pick_exe(self, programs='Programme (*.exe)', all_files='Alle Dateien (*.*)'):
        """Windows file dialog for choosing a program; returns its full path or ''."""
        if not self._window:
            return ''
        kind = getattr(getattr(webview, 'FileDialog', None), 'OPEN', None) or getattr(webview, 'OPEN_DIALOG', 10)
        res = self._window.create_file_dialog(kind, allow_multiple=False,
                                              file_types=(str(programs), str(all_files)))
        if not res:
            return ''
        return res[0] if isinstance(res, (list, tuple)) else str(res)

    def save_profile(self, name, profile, kind='PadRelay Profil'):
        """Write a profile to a file the user picks. Returns the file name, '' (cancelled) or None (failed)."""
        if not self._window:
            return ''
        safe = ''.join(c for c in str(name) if c not in '<>:"/\\|?*' and ord(c) >= 32).strip(' .')[:60] or 'Profil'
        dlg = getattr(getattr(webview, 'FileDialog', None), 'SAVE', None) or getattr(webview, 'SAVE_DIALOG', 30)
        res = self._window.create_file_dialog(dlg, save_filename=safe + config.PROFILE_EXT,
                                              file_types=('%s (*%s)' % (kind, config.PROFILE_EXT),))
        if not res:
            return ''
        path = res[0] if isinstance(res, (list, tuple)) else str(res)
        if not path.lower().endswith(config.PROFILE_EXT):
            path += config.PROFILE_EXT
        try:
            with open(path, 'w', encoding='utf-8') as f:
                f.write(config.export_profile(name, profile))
        except OSError:
            return None
        return os.path.basename(path)

    def load_profile(self, kind='PadRelay Profil', all_files='Alle Dateien (*.*)'):
        """Pick and read a profile file: {'name', 'profile'} (checked), {'error': True} or None (cancelled)."""
        if not self._window:
            return None
        dlg = getattr(getattr(webview, 'FileDialog', None), 'OPEN', None) or getattr(webview, 'OPEN_DIALOG', 10)
        res = self._window.create_file_dialog(dlg, allow_multiple=False,
                                              file_types=('%s (*%s)' % (kind, config.PROFILE_EXT), str(all_files)))
        if not res:
            return None
        try:
            with open(res[0] if isinstance(res, (list, tuple)) else str(res), 'rb') as f:
                raw = f.read(config.MAX_PROFILE_BYTES + 1)
            if len(raw) > config.MAX_PROFILE_BYTES:
                raise ValueError('file too large')
            name, profile = config.import_profile(raw.decode('utf-8-sig'))
        except (OSError, ValueError, RecursionError):
            return {'error': True}
        return {'name': name, 'profile': profile}

    # pipe -----------------------------------------------------------------
    def _reader(self):
        try:
            while True:
                msg = self._conn.recv()
                kind = msg[0]
                if kind in ('state', 'telemetry'):
                    with self._lock:
                        self._latest[kind] = msg[1]
                elif kind == 'show':
                    bring_to_front()
                elif kind == 'quit':
                    self.close()
                    return
                else:
                    self._events.put(list(msg))
        except (EOFError, OSError):
            self._events.put(['gone'])


def _hwnd():
    """Our own top-level window (searched by process: other windows may carry the same title)."""
    u32 = ctypes.windll.user32
    me, found = os.getpid(), []

    @ctypes.WINFUNCTYPE(ctypes.c_bool, ctypes.c_void_p, ctypes.c_void_p)
    def cb(hwnd, _):
        pid = ctypes.c_ulong()
        u32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
        if pid.value == me and u32.IsWindowVisible(hwnd):
            buf = ctypes.create_unicode_buffer(128)
            u32.GetWindowTextW(hwnd, buf, 128)
            if buf.value == TITLE:
                found.append(hwnd)
                return False
        return True
    u32.EnumWindows(cb, 0)
    return found[0] if found else 0


def bring_to_front():
    u32, k32 = ctypes.windll.user32, ctypes.windll.kernel32
    hwnd = _hwnd()
    if not hwnd:
        return
    fg = u32.GetForegroundWindow()
    fg_tid = u32.GetWindowThreadProcessId(fg, None)
    my_tid = k32.GetCurrentThreadId()
    attached = fg_tid and fg_tid != my_tid and u32.AttachThreadInput(my_tid, fg_tid, True)
    if u32.IsIconic(hwnd):
        u32.ShowWindow(hwnd, 9)   # SW_RESTORE
    else:
        u32.ShowWindow(hwnd, 5)   # SW_SHOW
    u32.BringWindowToTop(hwnd)
    u32.SetForegroundWindow(hwnd)
    if attached:
        u32.AttachThreadInput(my_tid, fg_tid, False)


def set_icon():
    """Window + taskbar icon (pywebview would show the Python icon)."""
    u32 = ctypes.windll.user32
    hwnd = _hwnd()
    ico = os.path.join(WEB_DIR, 'logo.ico')
    if not hwnd or not os.path.isfile(ico):
        return
    u32.LoadImageW.restype = ctypes.c_void_p
    u32.SendMessageW.argtypes = [ctypes.c_void_p, ctypes.c_uint, ctypes.c_size_t, ctypes.c_void_p]
    u32.SetClassLongPtrW.argtypes = [ctypes.c_void_p, ctypes.c_int, ctypes.c_void_p]
    dpi = u32.GetDpiForWindow(hwnd) or 96
    big = max(32, round(32 * dpi / 96))
    for which, size, gcl in ((0, 16, -34), (1, big, -14)):   # ICON_SMALL/GCLP_HICONSM, ICON_BIG/GCLP_HICON
        h = u32.LoadImageW(None, ico, 1, size, size, 0x10)   # IMAGE_ICON, LR_LOADFROMFILE
        if h:
            u32.SendMessageW(hwnd, 0x80, which, h)            # WM_SETICON
            u32.SetClassLongPtrW(hwnd, gcl, h)                 # taskbar reads the class icon too


def _on_shown():
    set_icon()
    bring_to_front()


APP_ID = 'PadRelay.App'

# Windows reserves port ranges for Hyper-V/WSL that move after reboots (pywebview's fixed 42001 can land in one);
# prefer a few stable ports so the page origin stays the same, otherwise let Windows pick one.
PORTS = (42001, 47811, 47833, 51871, 52913)


def _free_port():
    for port in PORTS + (0,):
        try:
            with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
                s.bind(('127.0.0.1', port))
                return s.getsockname()[1]
        except OSError:
            continue
    return None


def run(conn):
    # own taskbar identity: otherwise Windows groups the window under pythonw.exe and shows the Python icon
    try:
        ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID(APP_ID)
    except Exception:
        pass
    api = Api(conn)
    api.send(('window_pid', os.getpid()))
    window = webview.create_window(TITLE, url=os.path.join(WEB_DIR, 'index.html'), js_api=api,
                                   width=1320, height=860, min_size=(1040, 700), background_color='#0b0b10')
    api._window = window
    window.events.shown += lambda: threading.Timer(0.3, _on_shown).start()
    webview.start(gui='edgechromium', http_server=True, private_mode=False, http_port=_free_port(),
                  storage_path=os.path.join(os.environ.get('LOCALAPPDATA', ''), 'PadRelay', 'webview'))
