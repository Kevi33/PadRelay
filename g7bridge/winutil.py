"""Small Windows helpers: foreground app, fullscreen check, wired/dongle detection, mouse output."""
import ctypes
import ctypes.wintypes as wt
import os

from .keyfilter import OUR_MARK, INPUT, MOUSEINPUT

u32 = ctypes.WinDLL('user32', use_last_error=True)
k32 = ctypes.WinDLL('kernel32', use_last_error=True)
cfg32 = ctypes.WinDLL('cfgmgr32')

u32.GetForegroundWindow.restype = wt.HWND
u32.GetWindowThreadProcessId.argtypes = [wt.HWND, ctypes.POINTER(wt.DWORD)]
u32.MonitorFromWindow.restype = wt.HANDLE
u32.MonitorFromWindow.argtypes = [wt.HWND, wt.DWORD]
u32.GetWindowRect.argtypes = [wt.HWND, ctypes.POINTER(wt.RECT)]
u32.GetClassNameW.argtypes = [wt.HWND, wt.LPWSTR, ctypes.c_int]
k32.OpenProcess.restype = wt.HANDLE
k32.QueryFullProcessImageNameW.argtypes = [wt.HANDLE, wt.DWORD, wt.LPWSTR, ctypes.POINTER(wt.DWORD)]
u32.SendInput.argtypes = [wt.UINT, ctypes.c_void_p, ctypes.c_int]


class MONITORINFO(ctypes.Structure):
    _fields_ = [('cbSize', wt.DWORD), ('rcMonitor', wt.RECT), ('rcWork', wt.RECT), ('dwFlags', wt.DWORD)]


SHELL_CLASSES = {'Progman', 'WorkerW', 'Shell_TrayWnd', 'Shell_SecondaryTrayWnd'}


last_fg_path = ''          # full path of the exe last returned by foreground()
_WINDIR = os.path.normcase(os.environ.get('SystemRoot', r'C:\Windows')) + os.sep
_SYSTEM_PACKAGES = ('microsoft.windows', 'microsoft.gamingservices', 'microsoft.screensketch', 'microsoft.xboxgamingoverlay',
                    'microsoft.windowsterminal', 'microsoft.windowsstore', 'microsoft.desktopappinstaller', 'microsoftwindows.',
                    'microsoft.gamingapp', 'microsoft.xboxapp', 'microsoft.xboxidentityprovider')


def is_system_program(path):
    """Part of Windows itself (Windows folder or a built-in Store package): never a game."""
    p = os.path.normcase(path or '')
    if not p:
        return False
    if p.startswith(_WINDIR):
        return True
    i = p.find(os.sep + 'windowsapps' + os.sep)
    return i >= 0 and p[i + 13:].startswith(_SYSTEM_PACKAGES)


def foreground():
    """Returns (exe_name_lower, pid, is_fullscreen) of the active window."""
    hwnd = u32.GetForegroundWindow()
    if not hwnd:
        return '', 0, False
    pid = wt.DWORD()
    u32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
    exe = ''
    h = k32.OpenProcess(0x1000, False, pid.value)  # PROCESS_QUERY_LIMITED_INFORMATION
    if h:
        buf = ctypes.create_unicode_buffer(520)
        n = wt.DWORD(520)
        if k32.QueryFullProcessImageNameW(h, 0, buf, ctypes.byref(n)):
            exe = os.path.basename(buf.value).lower()
            global last_fg_path
            last_fg_path = buf.value
        k32.CloseHandle(h)
    cls = ctypes.create_unicode_buffer(64)
    u32.GetClassNameW(hwnd, cls, 64)
    full = False
    if cls.value not in SHELL_CLASSES:
        r = wt.RECT()
        u32.GetWindowRect(hwnd, ctypes.byref(r))
        mi = MONITORINFO()
        mi.cbSize = ctypes.sizeof(mi)
        if u32.GetMonitorInfoW(u32.MonitorFromWindow(hwnd, 2), ctypes.byref(mi)):
            m = mi.rcMonitor
            full = r.left <= m.left and r.top <= m.top and r.right >= m.right and r.bottom >= m.bottom
    return exe, pid.value, full


def present_device_ids():
    """Instance ids of all present PnP devices."""
    size = wt.ULONG()
    if cfg32.CM_Get_Device_ID_List_SizeW(ctypes.byref(size), None, 0x100) != 0:  # FILTER_PRESENT
        return []
    buf = ctypes.create_unicode_buffer(size.value)
    if cfg32.CM_Get_Device_ID_ListW(None, buf, size, 0x100) != 0:
        return []
    return [s for s in ctypes.wstring_at(ctypes.addressof(buf), size.value).split('\0') if s]


def wired_gamesir():
    """Instance ids of GameSir devices connected by USB cable or 2.4 GHz dongle (USB ids use 'VID_3537')."""
    return sorted({i for i in present_device_ids() if 'VID_3537' in i.upper() and not i.upper().startswith('BTH')})


# ---------- mouse ----------
MOUSEEVENTF_MOVE, MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP = 0x1, 0x2, 0x4
MOUSEEVENTF_RIGHTDOWN, MOUSEEVENTF_RIGHTUP, MOUSEEVENTF_WHEEL = 0x8, 0x10, 0x800
MOUSEEVENTF_XDOWN, MOUSEEVENTF_XUP, XBUTTON_BACK, XBUTTON_FORWARD = 0x80, 0x100, 1, 2


def mouse(flags, dx=0, dy=0, data=0):
    inp = INPUT()
    inp.type = 0  # INPUT_MOUSE
    inp.u.mi = MOUSEINPUT(dx, dy, ctypes.c_ulong(data & 0xFFFFFFFF).value, flags, 0, OUR_MARK)
    u32.SendInput(1, ctypes.byref(inp), ctypes.sizeof(INPUT))
