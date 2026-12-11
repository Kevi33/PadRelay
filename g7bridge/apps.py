"""Installed apps and games, for assigning profiles: Steam, Epic, GOG, Xbox app, Start menu, installed programs.

Each entry: {'name', 'exes': [lower-case exe names], 'path', 'kind': 'game'|'app', 'source'}.
Profiles match the foreground process by its exe name, so a game lists the exe(s) that may run.
"""
import glob
import json
import logging
import os
import re
import string
import struct
import winreg

log = logging.getLogger(__name__)

# helper programs that are never "the game"
_SKIP_EXE = re.compile(r'unins|uninst|setup|install|redist|vcredist|dxsetup|dotnet|directx|prereq|crash|report|'
                       r'helper|update|patcher|easyanticheat|eac_|battleye|be_service|unitycrash|cefprocess|'
                       r'webhelper|activation|benchmark|config|settings|touchup|cleanup|repair|diagnos|7z|vc_|createdump|'
                       r'vconsole|vbsp|vrad|vvis|beservice|start_protected|relauncher|editor|compiler|browser|dump|'
                       r'media_player|uploader|server', re.I)
_SKIP_NAME = re.compile(r'uninstall|deinstall|entfernen|readme|liesmich|help|hilfe|website|manual|handbuch|'
                        r'documentation|license|lizenz|release notes|support|feedback', re.I)


def _reg(root, path, name):
    try:
        with winreg.OpenKey(root, path) as k:
            return winreg.QueryValueEx(k, name)[0]
    except OSError:
        return None


def _subkeys(root, path):
    try:
        with winreg.OpenKey(root, path) as k:
            i = 0
            while True:
                try:
                    yield winreg.EnumKey(k, i)
                except OSError:
                    return
                i += 1
    except OSError:
        return


def _game_exes(folder, depth=3, limit=3):
    """The biggest plausible exe files in a game folder (the real game is nearly always the largest)."""
    found = []
    base = folder.rstrip('\\/').count(os.sep)
    for root, dirs, files in os.walk(folder):
        if root.count(os.sep) - base >= depth:
            dirs[:] = []
        dirs[:] = [d for d in dirs if not re.search(r'redist|_commonredist|prereq|support|directx|dotnet', d, re.I)]
        for f in files:
            if f.lower().endswith('.exe') and not _SKIP_EXE.search(f):
                try:
                    found.append((os.path.getsize(os.path.join(root, f)), os.path.join(root, f)))
                except OSError:
                    pass
    found.sort(reverse=True)
    return [p for _, p in found[:limit]]


def _steam_icon(steam, appid):
    """Steam's small square game icon (<sha1>.jpg in the library cache), if present."""
    folder = os.path.join(steam, 'appcache', 'librarycache', appid)
    for f in glob.glob(os.path.join(folder, '*.jpg')):
        if re.fullmatch(r'[0-9a-f]{40}\.jpg', os.path.basename(f)):
            return f
    return ''


def _steam():
    out = []
    steam = _reg(winreg.HKEY_CURRENT_USER, r'Software\Valve\Steam', 'SteamPath')
    if not steam:
        return out
    libs = {os.path.normpath(steam)}
    try:
        with open(os.path.join(steam, 'steamapps', 'libraryfolders.vdf'), encoding='utf-8', errors='ignore') as f:
            for m in re.finditer(r'"path"\s+"([^"]+)"', f.read()):
                libs.add(os.path.normpath(m.group(1).replace('\\\\', '\\')))
    except OSError:
        pass
    for lib in libs:
        for acf in glob.glob(os.path.join(lib, 'steamapps', 'appmanifest_*.acf')):
            try:
                with open(acf, encoding='utf-8', errors='ignore') as f:
                    text = f.read()
            except OSError:
                continue
            name = re.search(r'"name"\s+"([^"]+)"', text)
            inst = re.search(r'"installdir"\s+"([^"]+)"', text)
            if not name or not inst or re.search(r'redistributable|steamworks|proton|runtime', name.group(1), re.I):
                continue
            folder = os.path.join(lib, 'steamapps', 'common', inst.group(1))
            exes = _game_exes(folder) if os.path.isdir(folder) else []
            if exes:
                appid = re.search(r'appmanifest_(\d+)', acf)
                out.append({'name': name.group(1), 'paths': exes, 'kind': 'game', 'source': 'Steam',
                            'image': _steam_icon(steam, appid.group(1)) if appid else ''})
    return out


def _epic():
    out = []
    for item in glob.glob(r'C:\ProgramData\Epic\EpicGamesLauncher\Data\Manifests\*.item'):
        try:
            with open(item, encoding='utf-8') as f:
                d = json.load(f)
        except (OSError, ValueError):
            continue
        loc, exe = d.get('InstallLocation') or '', d.get('LaunchExecutable') or ''
        if not loc or not d.get('DisplayName'):
            continue
        paths = [os.path.join(loc, exe)] if exe else []
        paths += [p for p in _game_exes(loc) if p not in paths] if os.path.isdir(loc) else []
        if paths:
            out.append({'name': d['DisplayName'], 'paths': paths[:3], 'kind': 'game', 'source': 'Epic'})
    return out


def _gog():
    out = []
    for root in (r'SOFTWARE\WOW6432Node\GOG.com\Games', r'SOFTWARE\GOG.com\Games'):
        for gid in _subkeys(winreg.HKEY_LOCAL_MACHINE, root):
            key = root + '\\' + gid
            name, exe = _reg(winreg.HKEY_LOCAL_MACHINE, key, 'gameName'), _reg(winreg.HKEY_LOCAL_MACHINE, key, 'exe')
            if name and exe:
                out.append({'name': name, 'paths': [exe], 'kind': 'game', 'source': 'GOG'})
    return out


def _xbox_logo(content):
    """Logo of an Xbox app game: the paths named in MicrosoftGame.config, else the usual file names."""
    names = []
    try:
        with open(os.path.join(content, 'MicrosoftGame.config'), encoding='utf-8', errors='ignore') as f:
            cfg = f.read()
        for attr in ('Square44x44Logo', 'StoreLogo', 'Square150x150Logo', 'Square480x480Logo'):
            m = re.search(attr + r'\s*=\s*"([^"]+)"', cfg)
            if m:
                names.append(m.group(1))
    except OSError:
        pass
    names += ['Square44x44Logo.png', 'StoreLogo.png', 'SmallLogo.png', 'Square150x150Logo.png',
              r'Resources\SmallLogo.png', r'Resources\StoreLogo.png', r'Resources\Logo.png']
    for n in names:
        path = os.path.join(content, n.replace('/', '\\'))
        if os.path.isfile(path):
            return path
        # scaled variants, e.g. SmallLogo.scale-200.png / SmallLogo.targetsize-256.png
        stem, ext = os.path.splitext(path)
        found = sorted(glob.glob(glob.escape(stem) + '.*' + ext))
        if found:
            return found[-1]
    return ''


def _xbox():
    """Xbox app / Game Pass games installed to <drive>:\\XboxGames\\<Name>\\Content."""
    out = []
    for drive in string.ascii_uppercase:
        base = f'{drive}:\\XboxGames'
        if not os.path.isdir(base):
            continue
        for name in os.listdir(base):
            content = os.path.join(base, name, 'Content')
            if os.path.isdir(content):
                exes = _game_exes(content)
                if exes:
                    out.append({'name': name, 'paths': exes, 'kind': 'game', 'source': 'Xbox',
                                'image': _xbox_logo(content)})
    return out


def _lnk_target(path):
    """Target of a .lnk shortcut (local path from its LinkInfo block), or None."""
    try:
        with open(path, 'rb') as f:
            data = f.read(65536)
        if len(data) < 76 or data[:4] != b'L\x00\x00\x00':
            return None
        flags = struct.unpack_from('<I', data, 0x14)[0]
        pos = 76
        if flags & 0x01:                                   # HasLinkTargetIDList
            pos += 2 + struct.unpack_from('<H', data, pos)[0]
        if not flags & 0x02:                               # HasLinkInfo
            return None
        li = pos
        hdr = struct.unpack_from('<I', data, li + 4)[0]
        li_flags = struct.unpack_from('<I', data, li + 8)[0]
        if not li_flags & 0x01:
            return None
        if hdr >= 0x24:
            off = struct.unpack_from('<I', data, li + 0x1C)[0]
            end = off
            while data[li + end:li + end + 2] != b'\x00\x00':
                end += 2
            base = data[li + off:li + end].decode('utf-16-le', 'ignore')
        else:
            off = struct.unpack_from('<I', data, li + 0x10)[0]
            base = data[li + off:data.index(b'\x00', li + off)].decode('mbcs', 'ignore')
        suf_off = struct.unpack_from('<I', data, li + 0x18)[0]
        suffix = data[li + suf_off:data.index(b'\x00', li + suf_off)].decode('mbcs', 'ignore')
        return base + suffix
    except (OSError, struct.error, ValueError, IndexError):
        return None


def _start_menu():
    out = []
    roots = [os.path.join(os.environ.get('ProgramData', r'C:\ProgramData'), r'Microsoft\Windows\Start Menu\Programs'),
             os.path.join(os.environ.get('APPDATA', ''), r'Microsoft\Windows\Start Menu\Programs')]
    for root in roots:
        for lnk in glob.glob(os.path.join(root, '**', '*.lnk'), recursive=True):
            name = os.path.splitext(os.path.basename(lnk))[0]
            if _SKIP_NAME.search(name):
                continue
            target = _lnk_target(lnk)
            if target and target.lower().endswith('.exe') and not _SKIP_EXE.search(os.path.basename(target)) \
                    and os.path.isfile(target):
                out.append({'name': name, 'paths': [target], 'kind': 'app', 'source': 'Startmenü'})
    return out


def _uninstall():
    out = []
    for root, path in ((winreg.HKEY_LOCAL_MACHINE, r'SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall'),
                       (winreg.HKEY_LOCAL_MACHINE, r'SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall'),
                       (winreg.HKEY_CURRENT_USER, r'SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall')):
        for sub in _subkeys(root, path):
            key = path + '\\' + sub
            name = _reg(root, key, 'DisplayName')
            icon = _reg(root, key, 'DisplayIcon') or ''
            if not name or _reg(root, key, 'SystemComponent') == 1 or _SKIP_NAME.search(name):
                continue
            exe = icon.split(',')[0].strip().strip('"')
            if exe.lower().endswith('.exe') and not _SKIP_EXE.search(os.path.basename(exe)) and os.path.isfile(exe):
                out.append({'name': name, 'paths': [exe], 'kind': 'app', 'source': 'Installiert'})
    return out


def list_apps():
    """All found apps and games, games first, without duplicates (same exe)."""
    result, seen = [], set()
    for fn in (_steam, _epic, _gog, _xbox, _start_menu, _uninstall):
        try:
            entries = fn()
        except Exception:
            log.exception('app scan %s failed', fn.__name__)
            continue
        for e in entries:
            exes = []
            for p in e['paths']:
                x = os.path.basename(p).lower()
                if x not in exes:
                    exes.append(x)
            if not exes or exes[0] in seen or exes[0] == 'padrelay.exe':
                continue
            seen.update(exes)
            result.append({'name': e['name'], 'exes': exes, 'path': e['paths'][0], 'kind': e['kind'],
                           'source': e['source'], 'image': e.get('image', '')})
    result.sort(key=lambda e: (e['kind'] != 'game', e['name'].lower()))
    return result


def add_icons(entries, cache):
    """Give each entry an 'icon' data URL (Steam image or the exe's own icon); `cache` maps path -> data URL."""
    from . import icons
    for e in entries:
        key = e.get('image') or e['path']
        if key not in cache:
            try:
                cache[key] = icons.file_image(key) if e.get('image') else icons.exe_icon(key)
            except Exception:
                cache[key] = ''
            if not cache[key] and e.get('image'):
                cache[key] = icons.exe_icon(e['path'])
        e['icon'] = cache[key]
    return entries


if __name__ == '__main__':
    import time
    t = time.time()
    apps = list_apps()
    print(len(apps), 'in', round(time.time() - t, 2), 's')
    for a in apps[:40]:
        print(a['kind'], a['source'], a['name'], a['exes'])
