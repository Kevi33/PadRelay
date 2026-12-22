"""HidHide integration: hide the real Bluetooth gamepad from games and Steam while the bridge runs,
so they only see the virtual Xbox controller (no double input). Our own Python is whitelisted.

Uses HidHideCLI.exe (https://github.com/nefarius/HidHide, MIT). Only the gamepad collection is hidden;
the keyboard / consumer collections (Share, Xbox button) stay visible for the key filter.
"""
import json
import logging
import os
import subprocess
import sys

log = logging.getLogger('g7bridge.hidhide')

CLI_CANDIDATES = [
    os.path.join(os.environ.get('ProgramFiles', r'C:\Program Files'), 'Nefarius Software Solutions', 'HidHide', 'x64', 'HidHideCLI.exe'),
    os.path.join(os.environ.get('ProgramFiles', r'C:\Program Files'), 'Nefarius Software Solutions', 'HidHide', 'HidHideCLI.exe'),
]
_NOWINDOW = 0x08000000


def cli_path():
    for p in CLI_CANDIDATES:
        if os.path.isfile(p):
            return p
    return None


def available():
    return cli_path() is not None


def _run(*args, timeout=10):
    exe = cli_path()
    if not exe:
        return None
    try:
        r = subprocess.run([exe, *args], capture_output=True, timeout=timeout, creationflags=_NOWINDOW)
    except (OSError, subprocess.TimeoutExpired):
        log.exception('HidHideCLI %s failed', args)
        return None
    return r.stdout.decode('utf-8', errors='replace')


def our_executables():
    """Our executables in their real spelling: HidHide silently ignores a lower-cased path."""
    paths = [os.path.realpath(sys.executable)]   # realpath also restores the on-disk spelling
    if not getattr(sys, 'frozen', False):
        for name in ('python.exe', 'pythonw.exe'):
            p = os.path.join(sys.base_prefix, name)
            if os.path.isfile(p):
                paths.append(p)
    seen, out = set(), []
    for p in paths:
        if os.path.normcase(p) not in seen:
            seen.add(os.path.normcase(p))
            out.append(p)
    return out


def state():
    """{'installed', 'cloaked', 'hidden': [instance paths], 'apps': [paths]}"""
    if not available():
        return {'installed': False, 'cloaked': False, 'hidden': [], 'apps': []}
    out = _run('--cloak-state', '--dev-list', '--app-list') or ''
    hidden, apps = [], []
    for line in out.splitlines():
        line = line.strip()
        if line.startswith('--dev-hide'):
            hidden.append(line.split(' ', 1)[1].strip().strip('"'))
        elif line.startswith('--app-reg'):
            apps.append(line.split(' ', 1)[1].strip().strip('"'))
    return {'installed': True, 'cloaked': '--cloak-on' in out, 'hidden': hidden, 'apps': apps}


def gaming_devices():
    out = _run('--dev-gaming')
    if not out:
        return []
    try:
        groups = json.loads(out)
    except ValueError:
        log.warning('unexpected --dev-gaming output')
        return []
    return [d for g in groups for d in g.get('devices', [])]


_instances = {}   # hidapi path -> instance path; stays the same while the device exists


def instance_for(hid_path):
    """Device instance path HidHide expects, for a hidapi path of ours."""
    p = hid_path.decode(errors='ignore') if isinstance(hid_path, bytes) else hid_path
    p = p.lower()
    if p in _instances:
        return _instances[p]
    for d in gaming_devices():     # slow (HidHideCLI): asked once per device, not on every sync
        if d.get('symbolicLink', '').lower() == p and d.get('deviceInstancePath'):
            _instances[p] = d['deviceInstancePath']
            return _instances[p]
    parts = p.split('#')
    if len(parts) >= 3:
        return 'HID\\%s\\%s' % (parts[1].upper(), parts[2].upper())
    return None


def register_self():
    """Put our executable on HidHide's allow list before looking for controllers: a controller that is still
    hidden from an earlier run (or hidden for another build of the app) is otherwise invisible to us."""
    if not available():
        return
    known = {os.path.normcase(a) for a in state()['apps']}
    args = []
    for exe in our_executables():
        if os.path.normcase(exe) not in known:
            args += ['--app-reg', exe]
    if args:
        _run(*args)
        log.info('HidHide: %s', ' '.join(args))


def apply(hid_paths):
    """Whitelist our Python, hide the given gamepad collections and turn hiding on. Returns state()."""
    if not available():
        return state()
    st = state()
    args = []
    known = {os.path.normcase(a) for a in st['apps']}
    for exe in our_executables():
        if os.path.normcase(exe) not in known:
            args += ['--app-reg', exe]
    hidden = {h.lower() for h in st['hidden']}
    for path in hid_paths:
        inst = instance_for(path)
        if inst and inst.lower() not in hidden:
            args += ['--dev-hide', inst]
            hidden.add(inst.lower())
    if not st['cloaked']:
        args.append('--cloak-on')
    if args:
        _run(*args)
        log.info('HidHide: %s', ' '.join(args))
    return state()


def release():
    """Turn hiding off (controller visible to everything again). Hidden-device list stays for next start."""
    if available():
        _run('--cloak-off')
        log.info('HidHide: Verstecken aus')
    return state()
