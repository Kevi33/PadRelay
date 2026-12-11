"""Catch the controller's Xbox (AC Home -> VK_BROWSER_HOME) and Share (PrintScreen) keys.

Windows turns those two buttons into keyboard events, which opens the browser / Snipping Tool.
We:
  * read Raw Input to learn which *device* produced the key (only the GameSir is looked at;
    events from every other keyboard are ignored immediately and never stored),
  * hold back VK_BROWSER_HOME / VK_SNAPSHOT in a low-level keyboard hook for a few ms,
  * drop them if they came from the controller, otherwise replay them unchanged.
So the real keyboard's PrintScreen keeps working (with a ~50 ms delay).
"""
import ctypes
import ctypes.wintypes as wt
import logging
import os
import threading
import time

log = logging.getLogger('g7bridge.keyfilter')

u32 = ctypes.WinDLL('user32', use_last_error=True)
k32 = ctypes.WinDLL('kernel32', use_last_error=True)

LRESULT = ctypes.c_ssize_t
WNDPROC = ctypes.WINFUNCTYPE(LRESULT, wt.HWND, wt.UINT, wt.WPARAM, wt.LPARAM)
HOOKPROC = ctypes.WINFUNCTYPE(LRESULT, ctypes.c_int, wt.WPARAM, wt.LPARAM)

k32.GetModuleHandleW.restype = wt.HMODULE
k32.GetModuleHandleW.argtypes = [wt.LPCWSTR]
u32.DefWindowProcW.argtypes = [wt.HWND, wt.UINT, wt.WPARAM, wt.LPARAM]
u32.DefWindowProcW.restype = LRESULT
u32.CallNextHookEx.argtypes = [wt.HHOOK, ctypes.c_int, wt.WPARAM, wt.LPARAM]
u32.CallNextHookEx.restype = LRESULT
u32.SetWindowsHookExW.argtypes = [ctypes.c_int, HOOKPROC, wt.HINSTANCE, wt.DWORD]
u32.SetWindowsHookExW.restype = wt.HHOOK
u32.UnhookWindowsHookEx.argtypes = [wt.HHOOK]
u32.GetRawInputData.argtypes = [wt.HANDLE, wt.UINT, ctypes.c_void_p, ctypes.POINTER(wt.UINT), wt.UINT]
u32.GetRawInputDeviceInfoW.argtypes = [wt.HANDLE, wt.UINT, ctypes.c_void_p, ctypes.POINTER(wt.UINT)]
u32.CreateWindowExW.argtypes = [wt.DWORD, wt.LPCWSTR, wt.LPCWSTR, wt.DWORD, ctypes.c_int, ctypes.c_int,
                                ctypes.c_int, ctypes.c_int, wt.HWND, wt.HMENU, wt.HINSTANCE, wt.LPVOID]
u32.CreateWindowExW.restype = wt.HWND
u32.PostThreadMessageW.argtypes = [wt.DWORD, wt.UINT, wt.WPARAM, wt.LPARAM]
u32.SetTimer.argtypes = [wt.HWND, ctypes.c_size_t, wt.UINT, ctypes.c_void_p]
u32.SetTimer.restype = ctypes.c_size_t


class WNDCLASSW(ctypes.Structure):
    _fields_ = [('style', wt.UINT), ('lpfnWndProc', WNDPROC), ('cbClsExtra', ctypes.c_int),
                ('cbWndExtra', ctypes.c_int), ('hInstance', wt.HINSTANCE), ('hIcon', wt.HICON),
                ('hCursor', wt.HANDLE), ('hbrBackground', wt.HBRUSH), ('lpszMenuName', wt.LPCWSTR),
                ('lpszClassName', wt.LPCWSTR)]


class RAWINPUTDEVICE(ctypes.Structure):
    _fields_ = [('usUsagePage', wt.USHORT), ('usUsage', wt.USHORT), ('dwFlags', wt.DWORD), ('hwndTarget', wt.HWND)]


class RAWINPUTHEADER(ctypes.Structure):
    _fields_ = [('dwType', wt.DWORD), ('dwSize', wt.DWORD), ('hDevice', wt.HANDLE), ('wParam', wt.WPARAM)]


class RAWKEYBOARD(ctypes.Structure):
    _fields_ = [('MakeCode', wt.USHORT), ('Flags', wt.USHORT), ('Reserved', wt.USHORT), ('VKey', wt.USHORT),
                ('Message', wt.UINT), ('ExtraInformation', wt.ULONG)]


class KBDLLHOOKSTRUCT(ctypes.Structure):
    _fields_ = [('vkCode', wt.DWORD), ('scanCode', wt.DWORD), ('flags', wt.DWORD), ('time', wt.DWORD),
                ('dwExtraInfo', ctypes.c_size_t)]


class KEYBDINPUT(ctypes.Structure):
    _fields_ = [('wVk', wt.WORD), ('wScan', wt.WORD), ('dwFlags', wt.DWORD), ('time', wt.DWORD),
                ('dwExtraInfo', ctypes.c_size_t)]


class MOUSEINPUT(ctypes.Structure):  # only to give the INPUT union its full size
    _fields_ = [('dx', wt.LONG), ('dy', wt.LONG), ('mouseData', wt.DWORD), ('dwFlags', wt.DWORD),
                ('time', wt.DWORD), ('dwExtraInfo', ctypes.c_size_t)]


class _INPUTUNION(ctypes.Union):
    _fields_ = [('ki', KEYBDINPUT), ('mi', MOUSEINPUT)]


class INPUT(ctypes.Structure):
    _fields_ = [('type', wt.DWORD), ('u', _INPUTUNION)]


WM_INPUT_DEVICE_CHANGE, WM_INPUT, WM_TIMER, WM_QUIT = 0x00FE, 0x00FF, 0x0113, 0x0012
RIDEV_INPUTSINK, RIDEV_DEVNOTIFY = 0x100, 0x2000
RID_INPUT, RIDI_DEVICENAME = 0x10000003, 0x20000007
WH_KEYBOARD_LL = 13
LLKHF_EXTENDED, LLKHF_INJECTED = 0x01, 0x10
KEYEVENTF_EXTENDEDKEY, KEYEVENTF_KEYUP = 0x1, 0x2
VK_SNAPSHOT, VK_BROWSER_HOME = 0x2C, 0xAC
WATCHED = {VK_SNAPSHOT: 'SHARE', VK_BROWSER_HOME: 'XBOX'}
if os.environ.get('G7BRIDGE_SELFTEST'):
    WATCHED[0x87] = 'SELFTEST'  # F24, used only by the self-test
HOLD_S = 0.06      # how long a watched key is held back while we wait for Raw Input
MATCH_S = 0.30     # a controller event this close to the key means "it was the controller"
DEVICE_TAG = '_vid&00023537'   # any GameSir device
OUR_MARK = 0x47374252  # dwExtraInfo of keys we replay ourselves ('G7BR')


class KeyFilter:
    """Runs its own thread with a message loop. Calls on_button(device_group, name, pressed) for XBOX/SHARE."""

    def __init__(self, on_button):
        self.on_button = on_button
        self.active = False       # only swallow keys while the controller is connected
        self._pending = []        # [t, vk, wparam, scan, flags]
        self._last_gs = {}        # vk -> time of last controller event
        self._names = {}
        self._xbox = {}         # device group -> pressed
        self._share_down = {}
        self._thread = None
        self._tid = None

    # ---------- public ----------
    def start(self):
        self._thread = threading.Thread(target=self._run, name='keyfilter', daemon=True)
        self._thread.start()

    def stop(self):
        if self._tid:
            u32.PostThreadMessageW(self._tid, WM_QUIT, 0, 0)

    # ---------- internals ----------
    def _is_gamesir(self, hdev):
        name = self._names.get(hdev)
        if name is None:
            n = wt.UINT(0)
            u32.GetRawInputDeviceInfoW(hdev, RIDI_DEVICENAME, None, ctypes.byref(n))
            buf = ctypes.create_unicode_buffer(n.value + 1)
            u32.GetRawInputDeviceInfoW(hdev, RIDI_DEVICENAME, buf, ctypes.byref(n))
            from .controller import group_key, is_bluetooth_path
            v = buf.value.lower()
            name = group_key(v) if (DEVICE_TAG in v and is_bluetooth_path(v)) else False
            self._names[hdev] = name
        return name

    def _controller_event(self, group, vk, pressed):
        log.debug('controller %s %s', WATCHED[vk], 'down' if pressed else 'up')
        self._last_gs[vk] = time.monotonic()
        self.on_button(group, WATCHED[vk], pressed)
        self._flush()

    def _wndproc(self, hwnd, msg, wp, lp):
        if msg == WM_INPUT:
            self._on_raw(lp)
        elif msg == WM_INPUT_DEVICE_CHANGE:
            self._names.clear()
        elif msg == WM_TIMER:
            self._flush()
        return u32.DefWindowProcW(hwnd, msg, wp, lp)

    def _on_raw(self, hraw):
        hsz = ctypes.sizeof(RAWINPUTHEADER)
        sz = wt.UINT(0)
        u32.GetRawInputData(hraw, RID_INPUT, None, ctypes.byref(sz), hsz)
        buf = ctypes.create_string_buffer(sz.value)
        if u32.GetRawInputData(hraw, RID_INPUT, buf, ctypes.byref(sz), hsz) == 0xFFFFFFFF:
            return
        hdr = RAWINPUTHEADER.from_buffer_copy(buf)
        group = self._is_gamesir(hdr.hDevice)
        if not group:
            return  # other keyboards: ignored, nothing is read or stored
        if hdr.dwType == 1:  # keyboard
            kb = RAWKEYBOARD.from_buffer_copy(buf, hsz)
            log.debug('raw gamesir key vk=%#x flags=%d', kb.VKey, kb.Flags)
            # PrintScreen arrives as "E0 2A" (fake shift, vk 0xFF) + "E0 37". Once our hook swallows
            # the PrintScreen key itself, Windows no longer creates raw input for it, so the
            # fake-shift prefix from the controller is what tells us the key came from the GameSir.
            if kb.VKey == VK_SNAPSHOT or (kb.VKey == 0xFF and kb.MakeCode == 0x2A):
                pressed = not (kb.Flags & 1)
                if pressed != self._share_down.get(group, False):
                    self._share_down[group] = pressed
                    self._controller_event(group, VK_SNAPSHOT, pressed)
                else:
                    self._last_gs[VK_SNAPSHOT] = time.monotonic()
                    self._flush()
        elif hdr.dwType == 2:  # HID (consumer control)
            size = ctypes.c_uint32.from_buffer_copy(buf, hsz).value
            count = ctypes.c_uint32.from_buffer_copy(buf, hsz + 4).value
            data = buf.raw[hsz + 8: hsz + 8 + size * count]
            for i in range(count):
                rep = data[i * size:(i + 1) * size]
                if len(rep) >= 2 and rep[0] == 0x02:
                    home = bool(rep[1] & 0x80)
                    if home != self._xbox.get(group, False):
                        self._xbox[group] = home
                        self._controller_event(group, VK_BROWSER_HOME, home)

    def _hook(self, code, wp, lp):
        if code == 0 and self.active:
            k = KBDLLHOOKSTRUCT.from_address(lp)
            if k.vkCode in WATCHED and k.dwExtraInfo != OUR_MARK:
                now = time.monotonic()
                log.debug('hook vk=%#x msg=%#x flags=%#x dt=%.3f', k.vkCode, wp, k.flags, now - self._last_gs.get(k.vkCode, -9))
                if now - self._last_gs.get(k.vkCode, -9) < MATCH_S:
                    return 1  # controller event already seen -> swallow right away
                self._pending.append([now, k.vkCode, wp, k.scanCode, k.flags])
                return 1
        return u32.CallNextHookEx(None, code, wp, lp)

    def _flush(self):
        now = time.monotonic()
        keep = []
        for item in self._pending:
            t, vk = item[0], item[1]
            if abs(self._last_gs.get(vk, -9) - t) < MATCH_S:
                continue  # came from the controller -> drop
            if now - t < HOLD_S:
                keep.append(item)
                continue
            self._replay(item)
        self._pending = keep

    @staticmethod
    def _replay(item):
        _, vk, wp, scan, flags = item
        f = (KEYEVENTF_KEYUP if wp in (0x101, 0x105) else 0) | (KEYEVENTF_EXTENDEDKEY if flags & LLKHF_EXTENDED else 0)
        inp = INPUT(type=1)
        inp.u.ki = KEYBDINPUT(wVk=vk, wScan=scan, dwFlags=f, dwExtraInfo=OUR_MARK)
        log.debug('replay vk=%#x up=%s', vk, bool(f & KEYEVENTF_KEYUP))
        u32.SendInput(1, ctypes.byref(inp), ctypes.sizeof(INPUT))

    def _run(self):
        self._tid = k32.GetCurrentThreadId()
        hinst = k32.GetModuleHandleW(None)
        self._wndproc_ref = WNDPROC(self._wndproc)
        self._hook_ref = HOOKPROC(self._hook)
        wc = WNDCLASSW()
        wc.lpfnWndProc = self._wndproc_ref
        wc.hInstance = hinst
        wc.lpszClassName = 'G7BridgeKeyFilter'
        u32.RegisterClassW(ctypes.byref(wc))
        hwnd = u32.CreateWindowExW(0, wc.lpszClassName, 'G7BridgeKeyFilter', 0, 0, 0, 0, 0,
                                   wt.HWND(-3), None, hinst, None)  # HWND_MESSAGE
        flags = RIDEV_INPUTSINK | RIDEV_DEVNOTIFY
        devs = (RAWINPUTDEVICE * 2)(RAWINPUTDEVICE(0x01, 0x06, flags, hwnd),   # keyboards
                                    RAWINPUTDEVICE(0x0C, 0x01, flags, hwnd))   # consumer control
        if not u32.RegisterRawInputDevices(devs, 2, ctypes.sizeof(RAWINPUTDEVICE)):
            raise ctypes.WinError(ctypes.get_last_error())
        hook = u32.SetWindowsHookExW(WH_KEYBOARD_LL, self._hook_ref, hinst, 0)
        if not hook:
            raise ctypes.WinError(ctypes.get_last_error())
        u32.SetTimer(hwnd, 1, 15, None)
        msg = wt.MSG()
        try:
            while u32.GetMessageW(ctypes.byref(msg), None, 0, 0) > 0:
                u32.TranslateMessage(ctypes.byref(msg))
                u32.DispatchMessageW(ctypes.byref(msg))
        finally:
            u32.UnhookWindowsHookEx(hook)
            for item in self._pending:
                self._replay(item)
