"""PC actions that a controller button can trigger (Xbox Game Bar shortcuts etc.)."""
import ctypes
import os

from .keyfilter import INPUT, KEYBDINPUT, KEYEVENTF_EXTENDEDKEY, KEYEVENTF_KEYUP, OUR_MARK, u32

VK_LWIN, VK_MENU, VK_SHIFT, VK_SNAPSHOT = 0x5B, 0x12, 0x10, 0x2C
_EXTENDED = {VK_LWIN, VK_SNAPSHOT}

# Windows shortcuts (Xbox Game Bar must be enabled; "record what happened" needs background recording on)
HOTKEYS = {
    'ACT_SCREENSHOT': (VK_LWIN, VK_MENU, VK_SNAPSHOT),   # Game Bar: screenshot of the game/window
    'ACT_RECORD_THAT': (VK_LWIN, VK_MENU, ord('G')),     # Game Bar: save the last 30 s / 1 min / ...
    'ACT_RECORD': (VK_LWIN, VK_MENU, ord('R')),          # Game Bar: start/stop recording
    'ACT_SNIP': (VK_LWIN, VK_SHIFT, ord('S')),           # Snipping Tool selection
    'ACT_GAMEBAR': (VK_LWIN, ord('G')),                  # open Game Bar
}


def _key(vk, up):
    flags = (KEYEVENTF_KEYUP if up else 0) | (KEYEVENTF_EXTENDEDKEY if vk in _EXTENDED else 0)
    inp = INPUT(type=1)
    inp.u.ki = KEYBDINPUT(wVk=vk, wScan=u32.MapVirtualKeyW(vk, 0), dwFlags=flags, dwExtraInfo=OUR_MARK)
    return inp


def send_hotkey(keys):
    seq = [_key(k, False) for k in keys] + [_key(k, True) for k in reversed(keys)]
    arr = (INPUT * len(seq))(*seq)
    u32.SendInput(len(seq), arr, ctypes.sizeof(INPUT))


KEYEVENTF_SCANCODE = 0x0008
# keys that need the "extended" flag (arrows, navigation block, right Ctrl/Alt, Windows keys, numpad / ...)
_EXT_KEYS = {0x21, 0x22, 0x23, 0x24, 0x25, 0x26, 0x27, 0x28, 0x2D, 0x2E, 0x5B, 0x5C, 0x5D, 0x6F, 0x90, 0xA3, 0xA5, 0x2C}


def parse_key_target(target):
    """'KEY:17+65' -> (17, 65): virtual-key codes of a keyboard key or combination, modifiers first."""
    try:
        return tuple(int(x) for x in target[4:].split('+') if x)[:4]
    except ValueError:
        return ()


def _scan(vk, up):
    sc = u32.MapVirtualKeyW(vk, 0)
    flags = (KEYEVENTF_KEYUP if up else 0) | (KEYEVENTF_EXTENDEDKEY if vk in _EXT_KEYS else 0)
    if sc:
        flags |= KEYEVENTF_SCANCODE    # games often read scan codes (DirectInput / raw input)
    inp = INPUT(type=1)
    inp.u.ki = KEYBDINPUT(wVk=0 if sc else vk, wScan=sc, dwFlags=flags, dwExtraInfo=OUR_MARK)
    return inp


def keys_down(vks):
    """Hold a key combination (released again with keys_up) - for buttons mapped to the keyboard."""
    if vks:
        arr = (INPUT * len(vks))(*[_scan(k, False) for k in vks])
        u32.SendInput(len(vks), arr, ctypes.sizeof(INPUT))


def keys_up(vks):
    if vks:
        arr = (INPUT * len(vks))(*[_scan(k, True) for k in reversed(vks)])
        u32.SendInput(len(vks), arr, ctypes.sizeof(INPUT))


def run(action):
    keys = HOTKEYS.get(action)
    if keys:
        send_hotkey(keys)


def open_capture_settings():
    os.startfile('ms-settings:gaming-gamedvr')
