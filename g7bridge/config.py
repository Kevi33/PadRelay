"""Settings file (profiles, games, devices) and Windows autostart."""
import copy
import json
import math
import os
import re
import subprocess
import sys
import winreg

from .controller import BUTTONS, MACRO_KEYS, SHIFT_KEYS, TARGET_NAMES, TRIGGER_TARGETS
from .tuning import STICK_DEFAULT, TRIGGER_DEFAULT

APP_NAME = 'PadRelay'
_APPDATA = os.environ.get('APPDATA', os.path.expanduser('~'))
CONFIG_DIR = os.path.join(_APPDATA, 'PadRelay')
LEGACY_DIR = os.path.join(_APPDATA, 'G7Bridge')     # before the app was renamed to PadRelay
CONFIG_PATH = os.path.join(CONFIG_DIR, 'config.json')
RUN_KEY = r'Software\Microsoft\Windows\CurrentVersion\Run'
RUN_VALUE = 'PadRelay'
LEGACY_RUN_VALUE = 'G7BluetoothBridge'


def default_profile():
    return {
        'mapping': {},                       # only differences from DEFAULT_MAPPING
        'left': dict(STICK_DEFAULT), 'right': dict(STICK_DEFAULT),
        'lt': dict(TRIGGER_DEFAULT), 'rt': dict(TRIGGER_DEFAULT),
        'shift': {'key': '', 'mapping': {}},  # layer 2 while `key` is held; only differences from layer 1
        'turbo': [], 'turbo_hz': 10,          # buttons that repeat while held
        'macros': {},                         # id -> {'name': str, 'steps': [{'keys': [...], 'hold': ms, 'wait': ms}]}
    }


DEFAULTS = {
    'version': 2,
    'profiles': {'Standard': default_profile()},
    'active_profile': 'Standard',     # used when no game profile matches
    'games': {},                      # 'game.exe' -> profile name
    'game_names': {},                 # 'game.exe' -> display name (from the app list)
    'auto_profile': True,
    'desktop_mode': False,            # right stick = mouse, left stick = wheel when no game is in front
    'desktop_speed': 1.0,
    'desktop_swap_sticks': False,     # left stick = mouse, right stick = wheel
    'desktop_swap_triggers': False,   # LT = left click, RT = right click
    'pause_on_wired': True,
    'hide_original': True,            # HidHide: hide the real Bluetooth gamepad from games while the bridge runs           # pause the virtual pad while a GameSir is on cable/dongle
    'slots': [],                      # device keys in player order (P1, P2, ...)
    'devices': {},                    # MAC -> {'model': override, 'output': 'auto'|'x360'|'ds4', 'label': str}
    'ui': {'lite': False, 'theme': 'graphit', 'lang': ''},   # lang '' = not chosen yet
    'overlay': {'on': True, 'pos': 'top', 'profile': True, 'controller': True, 'status': True},   # popup in games
    'check_updates': False,           # the only thing that ever goes online: off until the user wants it
}
THEMES = ('graphit', 'tuerkis', 'smaragd', 'violett', 'oled')
OVERLAY_POS = ('top-left', 'top', 'top-right', 'bottom-left', 'bottom', 'bottom-right')

# ---------- profiles ----------
# Profiles can come from a file somebody else made, so everything in them is checked: unknown targets are
# dropped and numbers must be real numbers (a NaN would otherwise stop the thread that reads the controller).
MAX_MACROS, MAX_STEPS, MAX_MACRO_MS = 24, 64, 30000
_KEY_TARGET = re.compile(r'KEY:\d{1,3}(\+\d{1,3}){0,3}')
_MACRO_ID = re.compile(r'[A-Za-z0-9_-]{1,24}')
_SOURCES = set(BUTTONS) | set(TRIGGER_TARGETS)


def _num(v, default, lo, hi):
    if isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v):
        return default
    return min(hi, max(lo, v))


def _is_key(t):
    return isinstance(t, str) and bool(_KEY_TARGET.fullmatch(t)) and all(0 < int(x) < 255 for x in t[4:].split('+'))


def _clean_mapping(m, macros):
    if not isinstance(m, dict):
        return {}
    return {src: t for src, t in m.items() if src in _SOURCES and isinstance(t, str) and
            (t in TARGET_NAMES or _is_key(t) or (t.startswith('MACRO:') and t[6:] in macros))}


def _clean_macros(data):
    out = {}
    if not isinstance(data, dict):
        return out
    for mid, m in data.items():
        if len(out) >= MAX_MACROS or not isinstance(m, dict) or not _MACRO_ID.fullmatch(str(mid)):
            continue
        steps, total = [], 0
        for st in (m.get('steps') if isinstance(m.get('steps'), list) else [])[:MAX_STEPS]:
            if not isinstance(st, dict) or not isinstance(st.get('keys'), list):
                continue
            keys = [k for k in dict.fromkeys(x for x in st['keys'] if isinstance(x, str)) if k in MACRO_KEYS or _is_key(k)]
            hold, wait = int(_num(st.get('hold'), 60, 20, 5000)), int(_num(st.get('wait'), 40, 0, 5000))
            total += hold + wait
            if total > MAX_MACRO_MS:
                break
            steps.append({'keys': keys[:6], 'hold': hold, 'wait': wait})
        out[str(mid)] = {'name': str(m.get('name') or 'Makro')[:30], 'steps': steps}
    return out


def _merge_profile(p):
    out = default_profile()
    if not isinstance(p, dict):
        return out
    out['macros'] = _clean_macros(p.get('macros'))
    out['mapping'] = _clean_mapping(p.get('mapping'), out['macros'])
    for k in ('left', 'right', 'lt', 'rt'):
        src = p.get(k) if isinstance(p.get(k), dict) else {}
        for name, default in out[k].items():
            v = src.get(name, default)
            out[k][name] = bool(v) if isinstance(default, bool) else _num(v, default, 0.0, 5.0)
    sh = p.get('shift') if isinstance(p.get('shift'), dict) else {}
    out['shift'] = {'key': sh.get('key') if sh.get('key') in SHIFT_KEYS else '',
                    'mapping': _clean_mapping(sh.get('mapping'), out['macros'])}
    turbo = p.get('turbo') if isinstance(p.get('turbo'), list) else []
    out['turbo'] = [b for b in dict.fromkeys(x for x in turbo if isinstance(x, str)) if b in _SOURCES]
    out['turbo_hz'] = int(_num(p.get('turbo_hz'), 10, 3, 20))
    return out


# ---------- sharing a profile as a file ----------
PROFILE_EXT = '.padrelay'
MAX_PROFILE_BYTES = 256 * 1024


def export_profile(name, profile):
    return json.dumps({'padrelay_profile': 1, 'name': str(name), 'profile': _merge_profile(profile)},
                      indent=2, ensure_ascii=False)


def import_profile(text):
    """-> (name, checked profile). Raises ValueError when the text is not a PadRelay profile."""
    data = json.loads(text)          # JSONDecodeError is a ValueError
    if not isinstance(data, dict) or data.get('padrelay_profile') != 1 or not isinstance(data.get('profile'), dict):
        raise ValueError('not a PadRelay profile')
    return ' '.join(str(data.get('name') or 'Profil').split())[:40] or 'Profil', _merge_profile(data['profile'])


def load():
    try:
        with open(CONFIG_PATH, encoding='utf-8') as f:
            data = json.load(f)
    except (OSError, ValueError):
        data = None
    return normalize(data)


def normalize(data):
    """Fill in defaults / migrate old files. Also used for settings coming from the window."""
    cfg = copy.deepcopy(DEFAULTS)
    if not isinstance(data, dict):
        return cfg
    if data.get('version') != 2:   # v0.1/0.2: {'mapping': {...}, 'deadzone': x}
        p = default_profile()
        p['mapping'] = dict(data.get('mapping') or {})
        dz = data.get('deadzone')
        if isinstance(dz, (int, float)):
            p['left']['deadzone'] = p['right']['deadzone'] = float(dz)
        cfg['profiles']['Standard'] = p
        return cfg
    for k, v in data.items():
        if k in DEFAULTS:
            cfg[k] = v
    cfg['profiles'] = {n: _merge_profile(p) for n, p in (cfg.get('profiles') or {}).items()} or \
        {'Standard': default_profile()}
    if cfg['active_profile'] not in cfg['profiles']:
        cfg['active_profile'] = next(iter(cfg['profiles']))
    ui = dict(DEFAULTS['ui'])
    ui.update(cfg.get('ui') if isinstance(cfg.get('ui'), dict) else {})
    if ui.get('theme') not in THEMES:
        ui['theme'] = DEFAULTS['ui']['theme']
    cfg['ui'] = ui
    ov, given = dict(DEFAULTS['overlay']), cfg.get('overlay') if isinstance(cfg.get('overlay'), dict) else {}
    ov.update({k: bool(given[k]) for k in ('on', 'profile', 'controller', 'status') if k in given})
    if given.get('pos') in OVERLAY_POS:
        ov['pos'] = given['pos']
    cfg['overlay'] = ov
    for k in ('check_updates', 'desktop_swap_sticks', 'desktop_swap_triggers'):
        cfg[k] = cfg.get(k) is True
    if not isinstance(cfg.get('devices'), dict):
        cfg['devices'] = {}
    if not isinstance(cfg.get('games'), dict):
        cfg['games'] = {}
    cfg['games'] = {k.lower(): v for k, v in cfg['games'].items() if v in cfg['profiles']}
    if not isinstance(cfg.get('game_names'), dict):
        cfg['game_names'] = {}
    if not isinstance(cfg.get('slots'), list):
        cfg['slots'] = []
    return cfg


def save(cfg):
    os.makedirs(CONFIG_DIR, exist_ok=True)
    text = json.dumps(cfg, indent=2, ensure_ascii=False)
    tmp = CONFIG_PATH + '.tmp'
    try:
        with open(tmp, 'w', encoding='utf-8') as f:
            f.write(text)
        os.replace(tmp, CONFIG_PATH)
    except OSError:
        # some environments (virtualised AppData) refuse the atomic rename -> plain write
        with open(CONFIG_PATH, 'w', encoding='utf-8') as f:
            f.write(text)
        try:
            os.remove(tmp)
        except OSError:
            pass


def _launch_command():
    if getattr(sys, 'frozen', False):  # packaged .exe
        return '"%s" --minimized' % sys.executable
    pythonw = os.path.join(os.path.dirname(sys.executable), 'pythonw.exe')
    exe = pythonw if os.path.exists(pythonw) else sys.executable
    pkg_parent = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    return '"%s" -c "import sys; sys.path.insert(0, r\'%s\'); from g7bridge.__main__ import main; main()" --minimized' % (
        exe, pkg_parent)


def migrate_legacy():
    """Take over settings and autostart from the time the app was called 'G7 Bridge'."""
    import shutil
    old = os.path.join(LEGACY_DIR, 'config.json')
    if os.path.exists(old) and not os.path.exists(CONFIG_PATH):
        os.makedirs(CONFIG_DIR, exist_ok=True)
        shutil.copy2(old, CONFIG_PATH)
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, RUN_KEY, 0, winreg.KEY_READ | winreg.KEY_SET_VALUE) as k:
            winreg.QueryValueEx(k, LEGACY_RUN_VALUE)
            winreg.DeleteValue(k, LEGACY_RUN_VALUE)
            winreg.SetValueEx(k, RUN_VALUE, 0, winreg.REG_SZ, _launch_command())
    except OSError:
        pass


def autostart_enabled():
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, RUN_KEY) as k:
            winreg.QueryValueEx(k, RUN_VALUE)
            return True
    except OSError:
        return False


def refresh_autostart():
    """Setup installation: an autostart entry left by an older copy is pointed at this exe."""
    if not installed_by_setup() or not autostart_enabled():
        return
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, RUN_KEY) as k:
            if winreg.QueryValueEx(k, RUN_VALUE)[0] == _launch_command():
                return
        set_autostart(True)
    except OSError:
        pass


def set_autostart(on):
    with winreg.OpenKey(winreg.HKEY_CURRENT_USER, RUN_KEY, 0, winreg.KEY_SET_VALUE) as k:
        if on:
            winreg.SetValueEx(k, RUN_VALUE, 0, winreg.REG_SZ, _launch_command())
        else:
            try:
                winreg.DeleteValue(k, RUN_VALUE)
            except FileNotFoundError:
                pass


# ---------- Start menu entry (so Windows search finds PadRelay) ----------
START_MENU_LNK = os.path.join(os.environ.get('APPDATA', ''), r'Microsoft\Windows\Start Menu\Programs\PadRelay.lnk')


def installed_by_setup():
    """True when PadRelay was installed with the setup: then the setup owns shortcuts and uninstall."""
    if not getattr(sys, 'frozen', False):
        return False
    d = os.path.dirname(os.path.realpath(sys.executable))
    return any(f.lower().startswith('unins') and f.lower().endswith('.exe')
                                                  for f in os.listdir(d))


def ensure_start_menu():
    """Create/refresh the Start menu shortcut for the packaged exe (only when missing or pointing elsewhere).
    Not for a setup installation: there the user decided in the setup whether to have one."""
    refresh_autostart()
    if not getattr(sys, 'frozen', False) or not os.environ.get('APPDATA') or installed_by_setup():
        return
    exe = os.path.realpath(sys.executable)
    stamp = os.path.join(CONFIG_DIR, 'startmenu.txt')   # which exe the shortcut was made for
    try:
        with open(stamp, encoding='utf-8') as f:
            if f.read() == exe and os.path.isfile(START_MENU_LNK):
                return
    except OSError:
        pass
    ps = ("$s=(New-Object -ComObject WScript.Shell).CreateShortcut($env:PR_LNK);"
          "$s.TargetPath=$env:PR_EXE;$s.WorkingDirectory=$env:PR_DIR;$s.IconLocation=$env:PR_EXE+',0';"
          "$s.Description='PadRelay - GameSir-Controller als Xbox-Controller';$s.Save()")
    env = dict(os.environ, PR_LNK=START_MENU_LNK, PR_EXE=exe, PR_DIR=os.path.dirname(exe))
    try:
        subprocess.run(['powershell', '-NoProfile', '-NonInteractive', '-Command', ps], env=env, timeout=30,
                       creationflags=0x08000000, capture_output=True)   # CREATE_NO_WINDOW
        if os.path.isfile(START_MENU_LNK):
            os.makedirs(CONFIG_DIR, exist_ok=True)
            with open(stamp, 'w', encoding='utf-8') as f:
                f.write(exe)
    except (OSError, subprocess.SubprocessError):
        pass
