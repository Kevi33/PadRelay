"""Parsing of the GameSir G7 Pro Bluetooth (HID / "Android") reports.

Over Bluetooth the controller exposes four HID collections:
  * Gamepad  (usage page 0x01, usage 0x05), report id 7
  * Consumer (usage page 0x0C, usage 0x01), report id 2  -> Xbox button = "AC Home"
  * Keyboard                                              -> Share button = PrintScreen
  * Mouse
Mappings made with GameSir Nexus (back buttons L4/R4, mini bumpers L5/R5) are applied
by the controller firmware itself, so they already arrive as the mapped button.
"""
from dataclasses import dataclass, field

VID = 0x3537
PID_BT = 0x1022
BT_GUIDS = ('{00001124-', '{00001812-')   # Bluetooth classic HID / Bluetooth LE HID in device paths

# VID/PID -> model info (name shown in the app, which 3D model to draw:
# 'xbox' = Xbox Wireless Controller, 'xbox_elite' = with back paddles, 'dualsense' = PlayStation)
MODELS = {
    (0x3537, 0x1022): {'name': 'GameSir G7 Pro', 'model': 'xbox'},
}
XBOX_ELITE_PIDS = {0x02E3, 0x0B00, 0x0B05, 0x0B22}
SONY_NAMES = {0x05C4: 'DualShock 4', 0x09CC: 'DualShock 4', 0x0CE6: 'DualSense', 0x0DF2: 'DualSense Edge'}
MODEL_CHOICES = {'xbox': 'Xbox Wireless Controller', 'xbox_elite': 'Xbox Elite Controller', 'dualsense': 'PlayStation DualSense'}


def model_for(vid, pid, product=''):
    info = MODELS.get((vid, pid))
    if info:
        return dict(info)
    if vid == 0x045E:
        elite = pid in XBOX_ELITE_PIDS
        return {'name': product or ('Xbox Elite Controller' if elite else 'Xbox Wireless Controller'),
                'model': 'xbox_elite' if elite else 'xbox'}
    if vid == 0x054C:
        return {'name': SONY_NAMES.get(pid, product or 'PlayStation Controller'), 'model': 'dualsense'}
    if vid == VID or 'gamesir' in (product or '').lower():
        return {'name': product or 'GameSir Controller', 'model': 'xbox'}
    return {'name': product or 'Unbekannter Controller (%04X:%04X)' % (vid, pid), 'model': 'xbox'}


def is_bluetooth_path(path):
    p = path.decode(errors='ignore') if isinstance(path, bytes) else path
    return any(g in p.lower() for g in BT_GUIDS)


def group_key(path):
    """Shared id of all HID collections of one physical device (Col01..Col04 differ only in the last part)."""
    p = path.decode(errors='ignore') if isinstance(path, bytes) else path
    parts = p.lower().split('#')
    if len(parts) < 3:
        return p.lower()
    inst = parts[2]
    return inst.rsplit('&', 1)[0]

# Logical button names used everywhere in the app (source side).
# SHARE2 = Share pressed twice quickly (the firmware only sends a short tap, so holding is not detectable)
BUTTONS = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'VIEW', 'MENU', 'LS', 'RS',
           'UP', 'DOWN', 'LEFT', 'RIGHT', 'XBOX', 'SHARE', 'SHARE2']

# Target names on the virtual Xbox controller (+ LT/RT fully pressed, + nothing)
XBOX_BUTTONS = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'VIEW', 'MENU', 'XBOX', 'LS', 'RS', 'UP', 'DOWN', 'LEFT', 'RIGHT']
TRIGGER_TARGETS = ('LT', 'RT')
# PC actions a button can trigger (fired once per press)
ACTIONS = ['ACT_SCREENSHOT', 'ACT_RECORD_THAT', 'ACT_RECORD', 'ACT_SNIP', 'ACT_GAMEBAR', 'ACT_OPEN_APP',
           'ACT_NEXT_PROFILE', 'ACT_TOGGLE_DESKTOP']
TARGET_NAMES = XBOX_BUTTONS + list(TRIGGER_TARGETS) + ACTIONS + ['NONE']
# LT/RT are sources too: mapped to LT/RT they stay analog, mapped to anything else they act as a button
TRIGGER_PRESS = 128          # 50 % of the (tuned) travel counts as "pressed"
DEFAULT_MAPPING = {name: name for name in XBOX_BUTTONS + list(TRIGGER_TARGETS)}
DEFAULT_MAPPING['SHARE'] = 'ACT_SCREENSHOT'
DEFAULT_MAPPING['SHARE2'] = 'ACT_OPEN_APP'
# Buttons that can be held to switch to layer 2 (Xbox and Share cannot be held reliably over Bluetooth)
SHIFT_KEYS = [b for b in BUTTONS if b not in ('XBOX', 'SHARE', 'SHARE2')]
# What a macro may press, and what turbo may repeat (never PC actions, never the Xbox button for turbo)
MACRO_KEYS = XBOX_BUTTONS + list(TRIGGER_TARGETS)
TURBO_TARGETS = set(MACRO_KEYS) - {'XBOX'}

# bit index in the 16-bit button field of report 7 -> logical button
_BIT_MAP = {0: 'A', 1: 'B', 3: 'X', 4: 'Y', 6: 'LB', 7: 'RB',
            10: 'VIEW', 11: 'MENU', 13: 'LS', 14: 'RS'}
# hat value -> pressed directions
_HAT = {0: ('UP',), 1: ('UP', 'RIGHT'), 2: ('RIGHT',), 3: ('DOWN', 'RIGHT'),
        4: ('DOWN',), 5: ('DOWN', 'LEFT'), 6: ('LEFT',), 7: ('UP', 'LEFT')}


@dataclass
class PadState:
    buttons: set = field(default_factory=set)
    lx: float = 0.0  # -1..1, right positive
    ly: float = 0.0  # -1..1, up positive
    rx: float = 0.0
    ry: float = 0.0
    lt: int = 0      # 0..255
    rt: int = 0

    def copy(self):
        return PadState(set(self.buttons), self.lx, self.ly, self.rx, self.ry, self.lt, self.rt)


def _axis(v):
    return max(-1.0, min(1.0, (v - 128) / 127.0))


def parse_gamepad_report(r, extra_buttons=()):
    """r: bytes of report id 7. Returns PadState or None if not a gamepad report."""
    if len(r) < 10 or r[0] != 0x07:
        return None
    s = PadState()
    s.lx, s.ly = _axis(r[1]), -_axis(r[2])
    s.rx, s.ry = _axis(r[3]), -_axis(r[4])
    s.buttons.update(_HAT.get(r[5] & 0x0F, ()))
    bits = r[6] | (r[7] << 8)
    for bit, name in _BIT_MAP.items():
        if bits & (1 << bit):
            s.buttons.add(name)
    s.rt, s.lt = r[8], r[9]          # accelerator = RT, brake = LT
    s.buttons.update(extra_buttons)  # XBOX / SHARE come from other collections
    return s
