"""Background service: controller manager + key filter + tray icon + game watcher + IPC for the window.

The window runs in its own process on purpose: a UI event loop in the same process stops the
low-level keyboard hook from being called, so Xbox/Share would leak through to Windows.
"""
import copy
import json
import ctypes
import logging
import os
import queue
import secrets
import subprocess
import sys
import threading
import time
from multiprocessing import AuthenticationError
from multiprocessing.connection import Client, Listener

from . import __version__, actions, config, hidhide, lang, overlay, updates, winutil
from .bridge import Manager
from .tray import Tray

log = logging.getLogger('g7bridge.service')
QUIT_EVENT = 'Local\\PadRelayQuit'
STATE_HZ = 60
# Every service start picks a random pipe name and key and writes both to a file only this Windows
# user can read. Clients (window, --pause from Stream Deck) read it there. multiprocessing checks the
# key in both directions before anything is unpickled, so a foreign pipe server gets nowhere.
PIPE_PREFIX = '\\\\.\\pipe\\PadRelay-'
IPC_FILE = os.path.join(os.environ.get('LOCALAPPDATA') or os.path.expanduser(r'~\AppData\Local'),
                        'PadRelay', 'ipc.key')
# never offered as "game" in the profile list
SYSTEM_EXES = {'explorer.exe', 'searchhost.exe', 'shellexperiencehost.exe', 'startmenuexperiencehost.exe',
               'applicationframehost.exe', 'lockapp.exe', 'textinputhost.exe', 'gamebar.exe', 'claude.exe',
               'python.exe', 'pythonw.exe', 'msedgewebview2.exe', 'g7bridge.exe', 'padrelay.exe', 'taskmgr.exe',
               'snippingtool.exe', 'screenclippinghost.exe', 'gamingservicesui.exe', 'gamingservices.exe', 'shellhost.exe',
               'systemsettings.exe', 'windowsterminal.exe', 'openconsole.exe', 'conhost.exe', 'cmd.exe', 'powershell.exe',
               'pwsh.exe', 'mmc.exe', 'regedit.exe', 'control.exe', 'rundll32.exe', 'dllhost.exe', 'consent.exe',
               'werfault.exe', 'notepad.exe', 'xboxpcapp.exe', 'xboxpcappft.exe', 'gamebarftserver.exe',
               'xboxgamebarwidgets.exe', 'gamebarpresencewriter.exe', 'gamebarelevatedft_alias.exe', 'xboxapp.exe', ''}


# overlays that are steered with the controller themselves: no desktop mouse while they are in front
PAD_NATIVE_EXES = {'gamebar.exe', 'gamebarftserver.exe', 'xboxpcapp.exe'}


def window_command():
    if getattr(sys, 'frozen', False):
        return [sys.executable, '--window']
    exe = sys.executable
    pythonw = os.path.join(os.path.dirname(exe), 'pythonw.exe')
    if os.path.exists(pythonw):
        exe = pythonw
    return [exe, '-m', 'g7bridge', '--window']


def open_window():
    pkg_parent = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    flags = getattr(subprocess, 'CREATE_NO_WINDOW', 0)
    return subprocess.Popen(window_command(), cwd=pkg_parent, creationflags=flags)


def _read_ipc():
    """(pipe, key) the running service published, or None."""
    try:
        with open(IPC_FILE, encoding='ascii') as f:
            data = json.load(f)
        pipe, key = data['pipe'], bytes.fromhex(data['key'])
    except (OSError, ValueError, KeyError, TypeError, AttributeError):
        return None
    if not isinstance(pipe, str) or not pipe.startswith(PIPE_PREFIX) or len(key) < 32:
        return None
    return pipe, key


def _publish_ipc():
    """Open the pipe with a fresh random name and key, then write both to IPC_FILE."""
    pipe, key = PIPE_PREFIX + secrets.token_hex(16), secrets.token_bytes(32)
    listener = Listener(pipe, family='AF_PIPE', authkey=key)
    os.makedirs(os.path.dirname(IPC_FILE), exist_ok=True)
    tmp = '%s.%d.tmp' % (IPC_FILE, os.getpid())
    with open(tmp, 'w', encoding='ascii') as f:
        json.dump({'pipe': pipe, 'key': key.hex()}, f)
    for _ in range(50):              # a client may be reading the old file right now
        try:
            os.replace(tmp, IPC_FILE)
            break
        except PermissionError:
            time.sleep(0.05)
    else:
        os.replace(tmp, IPC_FILE)
    return listener, pipe


def _unpublish_ipc(pipe):
    info = _read_ipc()
    if info and info[0] == pipe:
        try:
            os.remove(IPC_FILE)
        except OSError:
            pass


def connect(timeout=0.0):
    """Connect to a running service. Returns a Connection or None."""
    end = time.time() + timeout
    while True:
        info = _read_ipc()      # read again on every try: the service may have just (re)started
        if info:
            try:
                return Client(info[0], family='AF_PIPE', authkey=info[1])
            except (OSError, EOFError, AuthenticationError):
                pass
        if time.time() >= end:
            return None
        time.sleep(0.2)


def already_running():
    """Single instance via a named mutex (handle kept for the process lifetime)."""
    k32 = ctypes.WinDLL('kernel32', use_last_error=True)
    k32.CreateMutexW.restype = ctypes.c_void_p
    already_running.handle = k32.CreateMutexW(None, False, 'Local\\PadRelay')
    return ctypes.get_last_error() == 183  # ERROR_ALREADY_EXISTS


class Service:
    def __init__(self):
        self.cfg = config.load()
        if self.cfg['ui'].get('lang') not in ('de', 'en'):       # first start: installer choice / Windows language
            self.cfg['ui']['lang'] = lang.detect()
            config.save(self.cfg)
        lang.set_lang(self.cfg['ui']['lang'])
        self.manager = Manager(self.cfg, on_action=self._action)
        self.tray = Tray(on_open=self.open_window, on_quit=self.quit,
                         on_autostart=self._toggle_autostart, autostart_state=config.autostart_enabled,
                         on_pause=self._toggle_pause, pause_state=lambda: self.manager.paused_all)
        self._clients = []
        self._lock = threading.Lock()
        self._stop = threading.Event()
        self._save_due = 0.0
        self._window = None
        self._window_pids = set()
        self._last_push = 0.0
        self._state_pending = False
        self._devices_pending = False
        self._out = queue.Queue()
        self.fg = {'exe': '', 'profile': self.manager.profile_name, 'desktop': False, 'game': False}
        self.recent = []                      # recently active apps (for "assign profile to game")
        self.apps = self._load_apps_cache()   # installed apps and games (refreshed in the background)
        self._apps_scanning = False
        self.manager.listeners.append(self._on_manager)
        self.hidhide = {'installed': hidhide.available(), 'cloaked': False, 'hidden': [], 'apps': [], 'ours': False}
        self._hh_event = threading.Event()
        self._hh_we_cloaked = False
        self.overlay = overlay.Overlay()
        self.update = {'state': 'idle', 'version': ''}    # idle | checking | current | new | error
        self._update_event = threading.Event()            # set = check now
        self._update_shown = ''

    # ---------- lifecycle ----------
    def run(self, show_window=True):
        try:
            hidhide.register_self()
        except Exception:
            log.exception('HidHide registration failed')
        self._listener, pipe = _publish_ipc()     # before the window starts, so it finds the pipe
        self.manager.start()
        self.tray.start()
        for target, name in ((self._serve, 'ipc'), (self._status_loop, 'status'), (self._sender, 'ipc-send'),
                             (self._fg_loop, 'foreground'), (self._hidhide_loop, 'hidhide'), (self._scan_apps, 'apps'),
                             (self._update_loop, 'updates'),
                             (config.ensure_start_menu, 'startmenu'), (self._quit_watch, 'quit-event')):
            threading.Thread(target=target, name=name, daemon=True).start()
        if show_window:
            self.open_window()
        self._hh_event.set()
        self._stop.wait()
        _unpublish_ipc(pipe)
        if self._hh_we_cloaked:
            hidhide.release()     # without the bridge running, games should see the real controller again
        self.manager.stop()
        self._flush_save()
        self.tray.stop()

    def quit(self):
        self._broadcast(('quit',))
        self._stop.set()

    def _quit_watch(self):
        """The setup / uninstaller (or 'PadRelay.exe --quit') asks us to close cleanly through a named event."""
        k32 = ctypes.windll.kernel32
        k32.CreateEventW.restype = ctypes.c_void_p
        h = k32.CreateEventW(None, False, False, QUIT_EVENT)
        if not h:
            return
        while not self._stop.is_set():
            if k32.WaitForSingleObject(ctypes.c_void_p(h), 500) == 0:
                log.info('Beenden angefordert (Setup)')
                self.quit()
                return

    # ---------- installed apps / games ----------
    APPS_CACHE = os.path.join(config.CONFIG_DIR, 'apps_cache.json')

    def _load_apps_cache(self):
        try:
            with open(self.APPS_CACHE, encoding='utf-8') as f:
                data = json.load(f)
            return data if isinstance(data, list) else []
        except (OSError, ValueError):
            return []

    def _scan_apps(self):
        if self._apps_scanning:
            return
        self._apps_scanning = True
        try:
            from . import apps
            found = apps.list_apps()
            cache = {a.get('image') or a['path']: a.get('icon', '') for a in self.apps if a.get('icon')}
            self.apps = apps.add_icons(found, cache)
            found = self.apps
            try:
                os.makedirs(config.CONFIG_DIR, exist_ok=True)
                with open(self.APPS_CACHE, 'w', encoding='utf-8') as f:
                    json.dump(found, f, ensure_ascii=False)
            except OSError:
                pass
            self._broadcast(('apps', found, False))
        except Exception:
            log.exception('app scan failed')
        finally:
            self._apps_scanning = False

    # ---------- popup in games ----------
    def _popup(self, group, title, text, color=None):
        """group: which switch in the settings belongs to it ('profile', 'controller', 'status')."""
        ov = self.cfg['overlay']
        if ov['on'] and ov[group]:
            self.overlay.show(title, text, color or overlay.ACCENTS.get(self.cfg['ui']['theme'], '#5aa9ff'), ov['pos'])

    def _popup_devices(self, before, now):
        """before / now: {device key: (slot, name)} of the connected controllers."""
        for key, (slot, name) in now.items():
            if key not in before:
                self._popup('controller', lang.tr('%s verbunden') % (slot or lang.tr('Controller')), name)
        for key, (slot, name) in before.items():
            if key not in now:
                self._popup('controller', lang.tr('%s getrennt') % (slot or lang.tr('Controller')), name, overlay.IDLE)

    def _connected(self):
        out = {}
        with self.manager.lock:
            order = {d.key: i for i, d in enumerate(self.manager.ordered())}
            for d in self.manager.devices.values():
                if d.connected:
                    dc = self.cfg['devices'].get(d.key, {})
                    out[d.key] = ('P%d' % (order[d.key] + 1) if d.key in order else '', dc.get('player') or dc.get('label') or d.name)
        return out

    # ---------- updates ----------
    def _update_loop(self):
        """Once a day, and only when switched on (or on request from the window)."""
        due = time.monotonic() + 20
        while not self._stop.is_set():
            asked = self._update_event.wait(5)
            self._update_event.clear()
            if self._stop.is_set() or not (asked or (self.cfg['check_updates'] and time.monotonic() >= due)):
                continue
            due = time.monotonic() + 24 * 3600
            self._set_update('checking')
            try:
                v = updates.latest()
            except (OSError, ValueError) as e:
                log.info('update check failed: %s', e)
                self._set_update('error')
                due = time.monotonic() + 3600        # e.g. no network yet right after the start of the PC
                continue
            if not updates.newer(v, __version__):
                self._set_update('current', v)
                continue
            self._set_update('new', v)
            if not asked and self._update_shown != v:
                self._update_shown = v
                self._popup('status', lang.tr('Neue Version verfügbar'), 'PadRelay ' + v)

    def _set_update(self, state, version=''):
        self.update = {'state': state, 'version': version}
        self._broadcast(('meta', self._meta()))

    # ---------- actions ----------
    def _action(self, name):
        if name == 'ACT_OPEN_APP':
            if winutil.foreground()[1] in self._window_pids:
                self._broadcast(('toggle_close',))       # already in front: the same button closes it again
            else:
                self.open_window()
        elif name == 'ACT_NEXT_PROFILE':
            names = list(self.cfg['profiles'])
            i = names.index(self.manager.profile_name) if self.manager.profile_name in names else -1
            nxt = names[(i + 1) % len(names)]
            self.cfg['active_profile'] = nxt
            self._override = (getattr(self, '_fg_exe', ''), nxt)
            self.manager.set_profile(nxt)
            self._schedule_save()
            self._broadcast(('cfg', copy.deepcopy(self.cfg)))
            self._broadcast(('toast', 'Profil: ' + nxt))
            self._popup('profile', lang.tr('Profil'), nxt)
        elif name == 'ACT_TOGGLE_DESKTOP':
            self.cfg['desktop_mode'] = not self.cfg.get('desktop_mode')
            self._schedule_save()
            self._broadcast(('cfg', copy.deepcopy(self.cfg)))
            self._broadcast(('toast', 'Desktop-Maus ' + ('an' if self.cfg['desktop_mode'] else 'aus')))
            self._popup('status', lang.tr('Desktop-Maus'), lang.tr('An' if self.cfg['desktop_mode'] else 'Aus'))
        else:
            actions.run(name)

    def open_window(self):
        # let the window process take the foreground (we just handled user input, so we may grant it)
        ctypes.windll.user32.AllowSetForegroundWindow(-1)  # ASFW_ANY
        if self._window is not None and self._window.poll() is None:
            self._broadcast(('show',))
            return
        self._window = open_window()

    def _toggle_autostart(self):
        config.set_autostart(not config.autostart_enabled())
        self.tray.refresh()
        self._broadcast(('autostart', config.autostart_enabled()))

    def _toggle_pause(self):
        self.manager.set_paused_all(not self.manager.paused_all)
        self.tray.refresh()
        self._broadcast(('paused_all', self.manager.paused_all))

    # ---------- settings ----------
    def _schedule_save(self):
        self._save_due = time.monotonic() + 0.8

    def _flush_save(self):
        if self._save_due:
            self._save_due = 0.0
            try:
                config.save(self.cfg)
            except (OSError, RuntimeError):
                log.exception('saving settings failed')

    # ---------- HidHide ----------
    def _hidhide_loop(self):
        while not self._stop.is_set():
            self._hh_event.wait(30)
            self._hh_event.clear()
            if self._stop.is_set():
                break
            try:
                self._hidhide_sync()
            except Exception:
                log.exception('HidHide sync failed')

    def _hidhide_sync(self):
        if not hidhide.available():
            st = {'installed': False, 'cloaked': False, 'hidden': [], 'apps': []}
        elif self.cfg.get('hide_original', True):
            with self.manager.lock:
                paths = [d.path for d in self.manager.devices.values() if d.supported]
                paths += [d.home_path for d in self.manager.devices.values() if d.supported and d.home_path]
            st = hidhide.apply(paths) if paths else hidhide.state()
            if paths and st['cloaked']:
                self._hh_we_cloaked = True
            insts = self._our_instances()
            st['ours'] = bool(insts - {''}) and st['cloaked'] and bool(insts & {h.lower() for h in st['hidden']})
        else:
            st = hidhide.state()
            insts = self._our_instances()
            mine = bool(insts & {h.lower() for h in st['hidden']})
            if st['cloaked'] and (self._hh_we_cloaked or mine):
                st = hidhide.release()
                self._hh_we_cloaked = False
        st.setdefault('ours', False)
        if st != self.hidhide:
            self.hidhide = st
            self._broadcast(('meta', self._meta()))

    def _our_instances(self):
        # HidHideCLI takes up to seconds: never run it while holding the manager lock, the controller
        # readers wait on that lock for every report and the virtual pad would freeze meanwhile
        with self.manager.lock:
            paths = [d.path for d in self.manager.devices.values() if d.supported]
        return {(hidhide.instance_for(p) or '').lower() for p in paths}

    def _apply_cfg(self, data):
        cfg = config.normalize(data)
        if cfg['ui'].get('lang') not in ('de', 'en'):
            cfg['ui']['lang'] = self.cfg['ui'].get('lang', 'de')
        if cfg['ui']['lang'] != lang.current:
            lang.set_lang(cfg['ui']['lang'])
            self.tray.refresh()
            self.tray.retitle()
        hide_changed = cfg.get('hide_original') != self.cfg.get('hide_original')
        cfg['slots'] = self.cfg.get('slots', [])   # slot order is owned by the service
        self.cfg = cfg
        self.manager.reload_cfg(cfg)
        self._update_profile(force=True)
        self._schedule_save()
        if hide_changed:
            self._hh_event.set()

    # ---------- game / desktop watcher ----------
    def _fg_loop(self):
        while not self._stop.wait(0.5):
            try:
                exe, pid, full = winutil.foreground()
            except Exception:
                continue
            ours = pid in self._window_pids
            if exe and not ours and exe not in SYSTEM_EXES and not winutil.is_system_program(winutil.last_fg_path):
                if exe in self.recent:
                    self.recent.remove(exe)
                self.recent.insert(0, exe)
                del self.recent[12:]
            self._fg_exe, self._fg_ours, self._fg_full = exe, ours, full
            self._update_profile()

    def _update_profile(self, force=False):
        exe = getattr(self, '_fg_exe', '')
        ours = getattr(self, '_fg_ours', False)
        full = getattr(self, '_fg_full', False)
        game_profile = self.cfg['games'].get(exe) if self.cfg.get('auto_profile', True) else None
        if not ours or force:      # in our window: keep the profile the user is editing
            prof = game_profile or self.cfg['active_profile']
            ov = getattr(self, '_override', None)
            if ov and ov[0] == exe and ov[1] in self.cfg['profiles']:
                prof = ov[1]        # switched by button while this game is in front
            elif ov:
                self._override = None
            if prof != self.manager.profile_name:
                self.manager.set_profile(prof)
                if game_profile and not ours:      # not when leaving a game: that would only be in the way
                    self._popup('profile', lang.tr('Profil'), prof)
        is_game = bool(game_profile) or full
        desktop = bool(self.cfg.get('desktop_mode')) and not is_game and not ours and bool(exe) and exe not in PAD_NATIVE_EXES
        self.manager.desktop_active = desktop
        if self.manager.test_mode != ours:
            self.manager.test_mode = ours
            self.manager.repush()
        fg = {'exe': exe, 'profile': self.manager.profile_name, 'desktop': desktop, 'game': is_game,
              'by_game': bool(game_profile), 'test': ours}
        if fg != self.fg or force:
            self.fg = fg
            self._broadcast(('fg', fg, list(self.recent)))

    # ---------- state to windows ----------
    def _on_manager(self, kind):
        if kind == 'devices':
            self._devices_pending = True
        now = time.monotonic()
        if now - self._last_push >= 1.0 / STATE_HZ:
            self._last_push = now
            self._state_pending = False
            self._broadcast(('state', self.manager.snapshot()))
        else:
            self._state_pending = True

    def _status_loop(self):
        last_conn = None
        last_devs, last_paused, last_wired = {}, self.manager.paused_all, None
        next_tel = 0.0
        while not self._stop.wait(0.03):
            now = time.monotonic()
            if self._state_pending and now - self._last_push > 0.03:
                self._state_pending = False
                self._last_push = now
                self._broadcast(('state', self.manager.snapshot()))
            if self._devices_pending:
                self._devices_pending = False
                self._broadcast(('state', self.manager.snapshot()))
                self._broadcast(('meta', self._meta()))
                self._hh_event.set()
            n = sum(1 for d in self.manager.devices.values() if d.connected)
            if n != last_conn:
                last_conn = n
                self.tray.set_connected(n > 0, lang.tr('%d Controller verbunden') % n if n > 1 else None)
                devs = self._connected()
                self._popup_devices(last_devs, devs)
                last_devs = devs
            if self.manager.paused_all != last_paused:
                last_paused = self.manager.paused_all
                self._popup('status', lang.tr('Virtuelle Controller'), lang.tr('Pausiert' if last_paused else 'Wieder aktiv'),
                            overlay.WARN if last_paused else None)
            wired = bool(self.manager.wired) and self.cfg.get('pause_on_wired', True)
            if wired != last_wired:
                if last_wired is not None and n:
                    self._popup('status', lang.tr('Kabel oder Dongle erkannt') if wired else 'PadRelay',
                                lang.tr('Bluetooth pausiert' if wired else 'Bluetooth wieder aktiv'),
                                overlay.WARN if wired else None)
                last_wired = wired
            if now >= next_tel:
                next_tel = now + 1.0
                self._broadcast(('telemetry', self.manager.telemetry()))
            if self._save_due and now >= self._save_due:
                self._flush_save()

    def _meta(self):
        hh = self.hidhide
        return {'wired': list(self.manager.wired), 'paused_all': self.manager.paused_all,
                'vigem_error': self.manager.vigem_error, 'update': dict(self.update),
                'hidhide': {'installed': hh.get('installed', False), 'active': bool(hh.get('ours'))}}

    def _broadcast(self, msg):
        # never block the input threads on a pipe: hand over to the sender thread
        self._out.put(msg)

    def _sender(self):
        while True:
            msg = self._out.get()
            if msg[0] == 'state':      # coalesce: only the newest state matters
                try:
                    while True:
                        nxt = self._out.get_nowait()
                        if nxt[0] == 'state':
                            msg = nxt
                            continue
                        self._send_all(msg)
                        msg = nxt
                        break
                except queue.Empty:
                    pass
            self._send_all(msg)

    def _send_all(self, msg):
        with self._lock:
            for conn in list(self._clients):
                try:
                    conn.send(msg)
                except OSError:
                    self._clients.remove(conn)

    # ---------- IPC ----------
    def _serve(self):
        listener = self._listener
        while not self._stop.is_set():
            try:
                conn = listener.accept()
            except (OSError, EOFError):
                continue
            except Exception:  # bad auth etc.
                log.exception('ipc accept failed')
                continue
            threading.Thread(target=self._client, args=(conn,), daemon=True).start()

    def _client(self, conn):
        pid = None
        try:
            conn.send(('hello', {'cfg': copy.deepcopy(self.cfg), 'autostart': config.autostart_enabled(),
                                 'version': __version__, 'fg': self.fg, 'recent': list(self.recent),
                                 'meta': self._meta(), 'config_path': config.CONFIG_PATH}))
            conn.send(('state', self.manager.snapshot()))
        except OSError:
            return
        with self._lock:
            self._clients.append(conn)
        try:
            while True:
                msg = conn.recv()
                kind = msg[0]
                if kind == 'cfg':
                    self._apply_cfg(msg[1])
                elif kind == 'window_pid':
                    pid = msg[1]
                    self._window_pids.add(pid)
                elif kind == 'autostart':
                    config.set_autostart(bool(msg[1]))
                    self.tray.refresh()
                    self._broadcast(('autostart', config.autostart_enabled()))
                elif kind == 'pause_all':
                    self.manager.set_paused_all(bool(msg[1]))
                    self.tray.refresh()
                    self._broadcast(('meta', self._meta()))
                elif kind == 'move_slot':
                    self.manager.move_slot(msg[1], msg[2])
                elif kind == 'set_slot':
                    self.manager.set_slot(msg[1], msg[2])
                    self._schedule_save()
                elif kind == 'auto_assign':
                    self.manager.auto_assign()
                    self._schedule_save()
                elif kind == 'action':
                    threading.Thread(target=self._action, args=(msg[1],), daemon=True).start()
                elif kind == 'overlay_test':
                    ov = self.cfg['overlay']
                    self.overlay.show(lang.tr('Einblendung'), lang.tr('So sieht es im Spiel aus'),
                                      overlay.ACCENTS.get(self.cfg['ui']['theme'], '#5aa9ff'), ov['pos'])
                elif kind == 'check_update':
                    self._update_event.set()
                elif kind == 'open_release':
                    os.startfile(updates.PAGE)
                elif kind == 'capture_settings':
                    actions.open_capture_settings()
                elif kind == 'open_config_folder':
                    os.startfile(os.path.dirname(config.CONFIG_PATH))
                elif kind == 'list_apps':
                    self._broadcast(('apps', self.apps, self._apps_scanning))
                    if len(msg) > 1 and msg[1]:
                        threading.Thread(target=self._scan_apps, daemon=True).start()
                elif kind == 'hidhide_client':
                    exe = os.path.join(os.path.dirname(hidhide.cli_path() or ''), 'HidHideClient.exe')
                    if os.path.isfile(exe):
                        os.startfile(exe)
                elif kind == 'quit':
                    self.quit()
        except (EOFError, OSError):
            pass
        finally:
            with self._lock:
                if conn in self._clients:
                    self._clients.remove(conn)
            if pid is not None:
                self._window_pids.discard(pid)
