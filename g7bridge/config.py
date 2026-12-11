"""Settings file (profiles, games, devices) and Windows autostart."""
import copy
import json
import os
import subprocess
import sys
import winreg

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
    }


DEFAULTS = {
    'version': 2,
    'profiles': {'Standard': default_profile()},
    'active_profile': 'Standard',     # used when no game profile matches
    'games': {},                      # 'game.exe' -> profile name
    'game_names': {},                 # 'game.exe' -> display name (from the app list)
    'auto_profile': True,
    'desktop_mode': False,            # right stick = mouse when no game is in front
    'desktop_speed': 1.0,
    'pause_on_wired': True,
    'hide_original': True,            # HidHide: hide the real Bluetooth gamepad from games while the bridge runs           # pause the virtual pad while a GameSir is on cable/dongle
    'slots': [],                      # device keys in player order (P1, P2, ...)
    'devices': {},                    # MAC -> {'model': override, 'output': 'auto'|'x360'|'ds4', 'label': str}
    'ui': {'lite': False, 'theme': 'graphit', 'lang': ''},   # lang '' = not chosen yet
}


def _merge_profile(p):
    out = default_profile()
    if isinstance(p, dict):
        out['mapping'] = dict(p.get('mapping') or {})
        for k in ('left', 'right', 'lt', 'rt'):
            if isinstance(p.get(k), dict):
                out[k].update(p[k])
    return out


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
    ui.update(cfg.get('ui') or {})
    cfg['ui'] = ui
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
