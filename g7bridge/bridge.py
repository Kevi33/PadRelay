"""Bluetooth controllers -> virtual Xbox 360 / DualShock 4 controllers (ViGEmBus).

One `Device` per physical Bluetooth controller (own reader thread, own virtual slot).
The `Manager` finds devices, keeps the player slots P1..P8 in order, applies the active
profile (remapping, stick/trigger tuning) and drives the desktop mouse mode.
"""
import collections
import logging
import statistics
import threading
import time

import hid
import vgamepad as vg

from . import actions, tuning, winutil
from .controller import (VID, DEFAULT_MAPPING, TRIGGER_PRESS, TURBO_TARGETS, PadState, group_key, is_bluetooth_path,
                         model_for, parse_gamepad_report)
from .keyfilter import KeyFilter

log = logging.getLogger('g7bridge')

XB = vg.XUSB_BUTTON
X360 = {
    'A': XB.XUSB_GAMEPAD_A, 'B': XB.XUSB_GAMEPAD_B, 'X': XB.XUSB_GAMEPAD_X, 'Y': XB.XUSB_GAMEPAD_Y,
    'LB': XB.XUSB_GAMEPAD_LEFT_SHOULDER, 'RB': XB.XUSB_GAMEPAD_RIGHT_SHOULDER,
    'VIEW': XB.XUSB_GAMEPAD_BACK, 'MENU': XB.XUSB_GAMEPAD_START, 'XBOX': XB.XUSB_GAMEPAD_GUIDE,
    'LS': XB.XUSB_GAMEPAD_LEFT_THUMB, 'RS': XB.XUSB_GAMEPAD_RIGHT_THUMB,
    'UP': XB.XUSB_GAMEPAD_DPAD_UP, 'DOWN': XB.XUSB_GAMEPAD_DPAD_DOWN,
    'LEFT': XB.XUSB_GAMEPAD_DPAD_LEFT, 'RIGHT': XB.XUSB_GAMEPAD_DPAD_RIGHT,
}
D4 = vg.DS4_BUTTONS
DS4 = {
    'A': D4.DS4_BUTTON_CROSS, 'B': D4.DS4_BUTTON_CIRCLE, 'X': D4.DS4_BUTTON_SQUARE, 'Y': D4.DS4_BUTTON_TRIANGLE,
    'LB': D4.DS4_BUTTON_SHOULDER_LEFT, 'RB': D4.DS4_BUTTON_SHOULDER_RIGHT,
    'VIEW': D4.DS4_BUTTON_SHARE, 'MENU': D4.DS4_BUTTON_OPTIONS,
    'LS': D4.DS4_BUTTON_THUMB_LEFT, 'RS': D4.DS4_BUTTON_THUMB_RIGHT,
}
DS4_HAT = {('UP',): 0, ('RIGHT', 'UP'): 1, ('RIGHT',): 2, ('DOWN', 'RIGHT'): 3, ('DOWN',): 4,
           ('DOWN', 'LEFT'): 5, ('LEFT',): 6, ('LEFT', 'UP'): 7}
MAX_SLOTS = 8
XINPUT_SLOTS = 4


def _s16(v):
    return max(-32768, min(32767, int(round(v * 32767))))


def _c_byte(v):
    v = max(0, min(255, int(v)))
    return v - 256 if v > 127 else v


class VirtualPad:
    """A virtual controller on the ViGEm bus: kind 'x360' (XInput) or 'ds4' (DualShock 4)."""

    def __init__(self, kind):
        self.kind = kind
        self.pad = vg.VX360Gamepad() if kind == 'x360' else vg.VDS4Gamepad()

    def send(self, targets, lt, rt, lx, ly, rx, ry):
        rep = self.pad.report
        if self.kind == 'x360':
            mask = 0
            for t in targets:
                mask |= X360.get(t, 0)
            rep.wButtons = mask
            rep.bLeftTrigger, rep.bRightTrigger = _c_byte(lt), _c_byte(rt)
            rep.sThumbLX, rep.sThumbLY, rep.sThumbRX, rep.sThumbRY = _s16(lx), _s16(ly), _s16(rx), _s16(ry)
        else:
            mask = 0
            for t in targets:
                mask |= DS4.get(t, 0)
            if lt > 30:
                mask |= D4.DS4_BUTTON_TRIGGER_LEFT
            if rt > 30:
                mask |= D4.DS4_BUTTON_TRIGGER_RIGHT
            dirs = tuple(sorted(t for t in targets if t in ('UP', 'DOWN', 'LEFT', 'RIGHT')))
            rep.wButtons = mask | DS4_HAT.get(dirs, 8)
            rep.bSpecial = 1 if 'XBOX' in targets else 0
            rep.bTriggerL, rep.bTriggerR = _c_byte(lt), _c_byte(rt)
            rep.bThumbLX, rep.bThumbLY = _c_byte(128 + lx * 127), _c_byte(128 - ly * 127)
            rep.bThumbRX, rep.bThumbRY = _c_byte(128 + rx * 127), _c_byte(128 - ry * 127)
        self.pad.update()

    def close(self):
        try:
            self.pad.reset()
            self.pad.update()
        except Exception:
            pass
        del self.pad   # removes the virtual controller from Windows


SCROLL_STEP = 30         # wheel units per event (120 = one notch of a real wheel): small steps scroll smoothly


def scroll_speed(y):
    """Desktop mouse: scroll stick (-1..1) -> wheel units per second. A little tilt scrolls slowly, full tilt fast."""
    m = (min(1.0, abs(y)) - 0.15) / 0.85         # ignore the slight up/down of a stick pushed sideways
    return 0.0 if m <= 0 else (2400.0 if y > 0 else -2400.0) * m ** 1.8


# desktop mouse: name -> (down, up, data) for winutil.mouse
MOUSE_BUTTONS = {'left': (winutil.MOUSEEVENTF_LEFTDOWN, winutil.MOUSEEVENTF_LEFTUP, 0),
                 'right': (winutil.MOUSEEVENTF_RIGHTDOWN, winutil.MOUSEEVENTF_RIGHTUP, 0),
                 'back': (winutil.MOUSEEVENTF_XDOWN, winutil.MOUSEEVENTF_XUP, winutil.XBUTTON_BACK),
                 'forward': (winutil.MOUSEEVENTF_XDOWN, winutil.MOUSEEVENTF_XUP, winutil.XBUTTON_FORWARD)}


def macro_keys(steps, t):
    """What a macro presses `t` seconds after its start: a list of targets, or None once it is over."""
    ms = t * 1000.0
    for st in steps:
        if ms < st['hold']:
            return st['keys']
        ms -= st['hold']
        if ms < st['wait']:
            return []
        ms -= st['wait']
    return None


class Device:
    SHARE_DOUBLE_S = 0.35   # second Share tap within this time = "Share 2x"
    PULSE_S = 0.08          # how long a generated Share press lasts
    SHIFT_TAP_S = 0.25      # layer button released within this time without using layer 2 = its normal function

    def __init__(self, manager, info):
        self.m = manager
        self.path = info['path']
        self.group = group_key(info['path'])
        self.serial = (info.get('serial_number') or '').lower()
        self.key = self.serial or self.group
        self.vid, self.pid = info['vendor_id'], info['product_id']
        self.product = info.get('product_string') or ''
        mi = model_for(self.vid, self.pid, self.product)
        self.name = mi['name']
        self.detected_model = mi['model']
        self.supported = self.vid == VID          # GameSir report layout
        self.connected = False
        self.raw = PadState()
        self.extra = set()
        self.state = PadState()
        self.out = {'targets': [], 'lt': 0, 'rt': 0, 'lx': 0.0, 'ly': 0.0, 'rx': 0.0, 'ry': 0.0}
        self.vpad = None
        self.error = ''
        self._actions = set()
        self._share_taps = 0
        self._share_timer = None
        self._held = {}             # source -> (pressed while layer 2 was on, press time): fixed until release
        self._shift = None          # (layer button, press time) while it is held
        self._shift_used = False
        self._pulses = {}           # target -> end time (short press generated by us)
        self._macros = {}           # running macro id -> start time
        self._macro_down = set()
        self.busy = False           # turbo, macro or pulse running: Manager._tick_loop keeps pushing
        self._times = collections.deque(maxlen=2000)
        self.history = collections.deque(maxlen=60)   # (hz, jitter_ms) once per second
        self.gone = False
        self.home_path = self._find_home()

    @property
    def mac(self):
        s = self.serial
        return ':'.join(s[i:i + 2] for i in range(0, 12, 2)).upper() if len(s) == 12 else ''

    # ---------- reader ----------
    def start(self):
        threading.Thread(target=self._run, name='hid-' + self.key, daemon=True).start()
        if self.home_path:
            threading.Thread(target=self._run_home, name='home-' + self.key, daemon=True).start()

    # The Xbox button sits in its own HID collection (consumer control, AC Home). Windows turns it into
    # a keyboard key and the gaming stack reads it as a second Guide press: that toggles the Game Bar
    # from its controller bar into the mouse/keyboard overlay, which a pad cannot steer. So the
    # collection is hidden from everybody but us (HidHide) and read here directly.
    def _find_home(self):
        if self.vid != VID:
            return None
        base = self.path.lower().split(b'&col')[0]
        for info in hid.enumerate(self.vid, self.pid):
            if (info['usage_page'], info['usage']) == (0x0C, 0x01) and info['path'].lower().split(b'&col')[0] == base:
                return info['path']
        return None

    def _run_home(self):
        dev = hid.device()
        try:
            dev.open_path(self.home_path)
        except OSError as e:
            log.warning('Xbox-Tasten-Kanal nicht lesbar: %s', e)
            return
        down = False
        try:
            while not self.m._stop.is_set() and not self.gone:
                r = dev.read(64, 500)
                if not r or r[0] != 0x02 or len(r) < 2:
                    continue
                home = bool(r[1] & 0x80)
                if home != down:
                    down = home
                    log.debug('home collection XBOX %s', 'down' if home else 'up')
                    self.key_button('XBOX', home)
        except OSError:
            pass
        finally:
            dev.close()
            if down:
                self.key_button('XBOX', False)

    def _run(self):
        dev = hid.device()
        try:
            dev.open_path(self.path)
        except OSError as e:
            self.error = 'Kann nicht geöffnet werden: %s' % e
            self.gone = True
            self.m._device_changed()
            return
        self.connected = True
        self.m._device_changed()
        log.info('Controller verbunden: %s (%s)', self.name, self.mac or self.key)
        last = None
        try:
            while not self.m._stop.is_set():
                r = dev.read(64, 500)
                if not r:
                    continue
                self._times.append(time.perf_counter())
                r = bytes(r)
                if r == last:
                    continue
                last = r
                s = parse_gamepad_report(r)
                if s is not None:
                    with self.m.lock:
                        self.raw = s
                        self._push_locked()
        except OSError:
            pass   # switched off / out of range
        finally:
            dev.close()
            with self.m.lock:
                self.connected = False
                self.raw, self.extra = PadState(), set()
                self._push_locked()
            self.gone = True
            log.info('Controller getrennt: %s', self.name)
            self.m._device_changed()

    # ---------- Xbox / Share from the key filter ----------
    def key_button(self, name, pressed):
        with self.m.lock:
            if name == 'SHARE' and any(x.get('SHARE2', 'NONE') != 'NONE' for x in (self.m.mapping, self.m.mapping2)):
                if pressed:
                    self._share_taps += 1
                    if self._share_timer is None:
                        self._share_timer = threading.Timer(self.SHARE_DOUBLE_S, self._share_resolve)
                        self._share_timer.daemon = True
                        self._share_timer.start()
                return
            (self.extra.add if pressed else self.extra.discard)(name)
            self._push_locked()

    def _share_resolve(self):
        with self.m.lock:
            taps, self._share_taps, self._share_timer = self._share_taps, 0, None
            name = 'SHARE2' if taps >= 2 else 'SHARE'
            self.extra.add(name)
            self._push_locked()
        t = threading.Timer(self.PULSE_S, self._release, args=(name,))
        t.daemon = True
        t.start()

    def _release(self, name):
        with self.m.lock:
            self.extra.discard(name)
            self._push_locked()

    # ---------- mapping + output ----------
    def reset_layers(self):
        """Another profile: forget running macros and the held layer button."""
        self._shift, self._macros, self._pulses = None, {}, {}

    def _resolve(self, s):
        """Buttons and triggers -> (targets, lt, rt, {source: target}) with layer 2, turbo and macros applied."""
        m, prof, now = self.m, self.m.profile, time.monotonic()
        trig = {'LT': tuning.trigger(s.lt, prof['lt']), 'RT': tuning.trigger(s.rt, prof['rt'])}
        down = set(s.buttons) | {t for t, v in trig.items() if v}
        shift = prof['shift']['key']
        shifted = bool(shift) and shift in down

        # a button keeps the layer it was pressed in until it is released, whatever the layer button does
        for b in [b for b in self._held if b not in down]:
            del self._held[b]
        for b in down:
            if b not in self._held:
                self._held[b] = (shifted and b != shift, now)
                if self._held[b][0]:
                    self._shift_used = True
        if shifted:
            if self._shift is None:
                self._shift = (shift, self._held[shift][1])
                self._shift_used = any(l2 for l2, _ in self._held.values())
        elif self._shift is not None:
            key, t0 = self._shift
            self._shift = None
            if key == shift and self.connected and not self._shift_used and now - t0 < self.SHIFT_TAP_S:
                self._pulses[m.mapping.get(shift, 'NONE')] = now + self.PULSE_S

        targets, sources, turbo_on = set(), {}, False
        lt = rt = 0
        for b in down:
            if b == shift:
                sources[b] = 'SHIFT'
                continue
            layer2, t0 = self._held[b]
            tgt = (m.mapping2 if layer2 else m.mapping).get(b, 'NONE')
            sources[b] = tgt
            if b in prof['turbo'] and (tgt in TURBO_TARGETS or tgt.startswith('KEY:')):
                turbo_on = True
                if int((now - t0) * prof['turbo_hz'] * 2) % 2:
                    continue                     # released half of the turbo period
            if b not in trig:
                targets.add(tgt)
            elif tgt == 'LT':
                lt = max(lt, trig[b])            # analog (also LT <-> RT swapped)
            elif tgt == 'RT':
                rt = max(rt, trig[b])
            elif trig[b] >= TRIGGER_PRESS:
                targets.add(tgt)                 # trigger used as a button / PC action

        for t, end in list(self._pulses.items()):
            if now < end:
                targets.add(t)
            else:
                del self._pulses[t]

        started = {t[6:] for t in targets if t.startswith('MACRO:')}
        targets = {t for t in targets if not t.startswith('MACRO:')}
        if not self.connected:
            self._macros.clear()
            self._pulses.clear()
        else:
            for mid in started - self._macro_down:
                self._macros.setdefault(mid, now)     # pressing again while it runs changes nothing
        self._macro_down = started
        for mid, t0 in list(self._macros.items()):
            keys = macro_keys(prof['macros'].get(mid, {}).get('steps', []), now - t0)
            if keys is None:
                del self._macros[mid]
            else:
                targets.update(keys)

        self.busy = turbo_on or bool(self._macros) or bool(self._pulses)
        if self.busy:
            m.tick.set()
        targets.discard('NONE')
        return targets, lt, rt, sources

    def _push_locked(self):
        s = self.raw.copy()
        s.buttons |= self.extra
        self.state = s
        prof = self.m.profile
        targets, lt, rt, sources = self._resolve(s)
        if 'LT' in targets:
            lt = 255
        if 'RT' in targets:
            rt = 255
        targets.discard('LT')
        targets.discard('RT')
        trig_out = {t for t, v in (('LT', lt), ('RT', rt)) if v > 8}
        lx, ly = tuning.stick(s.lx, s.ly, prof['left'])
        rx, ry = tuning.stick(s.rx, s.ry, prof['right'])
        self.out = {'targets': sorted(targets | trig_out), 'lt': lt, 'rt': rt, 'lx': lx, 'ly': ly, 'rx': rx, 'ry': ry,
                    'src': sources, 'layer': 2 if self._shift else 1}

        # test mode (our window is in front): show everything, but trigger no PC action and no Guide,
        # so trying buttons in the app does not take screenshots or open the Game Bar
        test = self.m.test_mode
        acts = {t for t in targets if t.startswith('ACT_')} if self.connected else set()
        new, self._actions = acts - self._actions, acts
        if test:
            new &= {'ACT_OPEN_APP'}         # the button that opened the window also closes it
        for a in new:
            threading.Thread(target=self.m.on_action, args=(a,), daemon=True).start()
        # keyboard keys / combinations: held as long as the button is held (not in test mode)
        keys = {t for t in targets if t.startswith('KEY:')} if self.connected and not test else set()
        held = getattr(self, '_keys', set())
        for k in held - keys:
            actions.keys_up(actions.parse_key_target(k))
        for k in sorted(keys - held):
            actions.keys_down(actions.parse_key_target(k))
        self._keys = keys

        # the Game Bar is steered with the pad itself and Windows does not report it as the foreground
        # window: guess it from the buttons so the desktop mouse keeps out of the way meanwhile
        fresh = targets - getattr(self, '_prev_targets', set())
        self._prev_targets = set(targets)
        if self.connected and not test:
            if 'XBOX' in fresh:
                self.m.overlay_until = 0.0 if self.m.overlay_until > time.monotonic() else time.monotonic() + 300
            elif 'B' in fresh and self.m.overlay_until:
                self.m.overlay_until = 0.0

        if self.vpad is not None:
            try:
                self.vpad.send(targets - {'XBOX'} if test else targets, lt, rt, lx, ly, rx, ry)
            except Exception:
                log.exception('virtual pad update failed')
        self.m._notify(self)

    # ---------- telemetry ----------
    def sample(self):
        """Called once per second: reports per second and jitter of the report intervals."""
        now = time.perf_counter()
        ts = [t for t in self._times if now - t <= 1.0]
        hz = len(ts)
        jit = 0.0
        if len(ts) > 2:
            iv = [(b - a) * 1000 for a, b in zip(ts, ts[1:])]
            jit = statistics.pstdev(iv)
        if self.connected:
            self.history.append((hz, round(jit, 2)))
        return hz, jit


class Manager:
    def __init__(self, cfg, on_action=None):
        self.cfg = cfg
        self.on_action = on_action or (lambda a: None)
        self.lock = threading.RLock()
        self._stop = threading.Event()
        self.devices = {}             # key -> Device
        self.listeners = []           # callables(kind) kind: 'state' | 'devices'
        self.profile_name = cfg['active_profile']
        self.profile = cfg['profiles'][self.profile_name]
        self._build_mapping()
        self.tick = threading.Event()  # set while a turbo button, macro or generated press is running
        self.paused_all = False
        self.wired = []
        self.desktop_active = False
        self.test_mode = False         # our window is in front: buttons are only being tried out
        self.overlay_until = 0.0       # Game Bar (opened with the Xbox button) is probably open until then
        self.vigem_error = ''
        self._vorder = []             # keys with a virtual pad, in creation order
        self.keyfilter = KeyFilter(self._on_key_button)

    # ---------- lifecycle ----------
    def start(self):
        self.keyfilter.start()
        threading.Thread(target=self._scan_loop, name='scan', daemon=True).start()
        threading.Thread(target=self._mouse_loop, name='mouse', daemon=True).start()
        threading.Thread(target=self._tick_loop, name='tick', daemon=True).start()

    def stop(self):
        self._stop.set()
        self.keyfilter.stop()
        with self.lock:
            for k in list(self._vorder):
                self._destroy_vpad(self.devices.get(k))

    @property
    def connected(self):
        return any(d.connected for d in self.devices.values())

    # ---------- settings ----------
    def _build_mapping(self):
        self.mapping = dict(DEFAULT_MAPPING, **self.profile['mapping'])
        self.mapping2 = dict(self.mapping, **self.profile['shift']['mapping'])   # layer 2 inherits layer 1

    def set_profile(self, name):
        with self.lock:
            if name not in self.cfg['profiles']:
                name = next(iter(self.cfg['profiles']))
            changed = name != self.profile_name
            self.profile_name = name
            self.profile = self.cfg['profiles'][name]
            self._build_mapping()
            for d in self.devices.values():
                if changed:
                    d.reset_layers()
                d._push_locked()

    def repush(self):
        with self.lock:
            for d in self.devices.values():
                d._push_locked()

    def reload_cfg(self, cfg):
        with self.lock:
            self.cfg = cfg
        self.set_profile(self.profile_name if self.profile_name in cfg['profiles'] else cfg['active_profile'])
        self.sync_slots()

    def set_paused_all(self, on):
        self.paused_all = bool(on)
        self.sync_slots()

    # ---------- slots ----------
    def ordered(self):
        """Connected, supported devices in player order (P1, P2, ...)."""
        order = self.cfg.setdefault('slots', [])
        devs = [d for d in self.devices.values() if d.connected and d.supported]
        for d in devs:
            if d.key not in order:
                order.append(d.key)
        return sorted(devs, key=lambda d: order.index(d.key))

    def pause_reason(self, d):
        dc = self.cfg['devices'].get(d.key, {})
        if self.paused_all:
            return 'Alle pausiert'
        if dc.get('paused'):
            return 'Pausiert'
        if self.wired and self.cfg.get('pause_on_wired', True):
            return 'Kabel/Dongle aktiv'
        return ''

    def kind_for(self, d, index):
        want = self.cfg['devices'].get(d.key, {}).get('output', 'auto')
        if want in ('x360', 'ds4'):
            return want
        return 'x360' if index < XINPUT_SLOTS else 'ds4'

    def sync_slots(self):
        with self.lock:
            devs = [d for d in self.ordered() if not self.pause_reason(d)][:MAX_SLOTS]
            desired = [(d.key, self.kind_for(d, i)) for i, d in enumerate(devs)]
            current = [(k, self.devices[k].vpad.kind) for k in self._vorder
                       if k in self.devices and self.devices[k].vpad]
            if desired == current:
                return
            want_keys = [k for k, _ in desired]
            for k, kind in list(current):           # remove the ones that should go
                if k not in want_keys or dict(desired)[k] != kind:
                    self._destroy_vpad(self.devices.get(k))
            remaining = [k for k in self._vorder if k in want_keys]
            if remaining != want_keys[:len(remaining)]:   # order changed -> recreate all
                for k in list(self._vorder):
                    self._destroy_vpad(self.devices.get(k))
            for k, kind in desired:
                d = self.devices[k]
                if d.vpad is None:
                    try:
                        d.vpad = VirtualPad(kind)
                        self._vorder.append(k)
                        self.vigem_error = ''
                    except Exception as e:
                        self.vigem_error = 'Virtueller Controller konnte nicht erstellt werden (ViGEmBus fehlt?): %s' % e
                        log.error(self.vigem_error)
                        break
                d._push_locked()
        self._emit('devices')

    def _destroy_vpad(self, d):
        if d is None or d.vpad is None:
            return
        d.vpad.close()
        d.vpad = None
        if d.key in self._vorder:
            self._vorder.remove(d.key)

    def move_slot(self, key, delta):
        with self.lock:
            order = self.cfg.setdefault('slots', [])
            live = [d.key for d in self.ordered()]
            if key not in live:
                return
            i = live.index(key)
            j = max(0, min(len(live) - 1, i + delta))
            if i == j:
                return
            live[i], live[j] = live[j], live[i]
            rest = [k for k in order if k not in live]
            self.cfg['slots'] = live + rest
            for k in list(self._vorder):
                self._destroy_vpad(self.devices.get(k))
        self.sync_slots()

    def set_slot(self, key, index):
        """Put a controller on player slot `index` (0 = P1); the one there takes its old place."""
        with self.lock:
            order = self.cfg.setdefault('slots', [])
            live = [d.key for d in self.ordered()]
            if key not in live:
                return
            i, j = live.index(key), max(0, min(len(live) - 1, int(index)))
            if i == j:
                return
            live[i], live[j] = live[j], live[i]
            self.cfg['slots'] = live + [k for k in order if k not in live]
            for k in list(self._vorder):
                self._destroy_vpad(self.devices.get(k))
        self.sync_slots()

    def auto_assign(self):
        """Give every connected controller the next free slot, in connection order."""
        with self.lock:
            live = [d.key for d in self.devices.values() if d.connected and d.supported]
            self.cfg['slots'] = live + [k for k in self.cfg.get('slots', []) if k not in live]
            for k in list(self._vorder):
                self._destroy_vpad(self.devices.get(k))
        self.sync_slots()

    # ---------- discovery ----------
    def _scan_loop(self):
        last_wired = None
        while not self._stop.is_set():
            try:
                self._scan()
                wired = winutil.wired_gamesir()
                if wired != last_wired:
                    last_wired = wired
                    self.wired = wired
                    log.info('Kabel/Dongle-Geräte: %s', wired or 'keine')
                    self.sync_slots()
            except Exception:
                log.exception('scan failed')
            self._stop.wait(2.0)

    def _scan(self):
        found = {}
        for info in hid.enumerate():
            if (info['usage_page'], info['usage']) not in ((0x01, 0x05), (0x01, 0x04)):
                continue
            if not is_bluetooth_path(info['path']):
                continue
            found[info['path']] = info
        changed = False
        with self.lock:
            for k, d in list(self.devices.items()):
                if d.gone:
                    self._destroy_vpad(d)
                    del self.devices[k]
                    changed = True
            known = {d.path for d in self.devices.values()}
            for path, info in found.items():
                if path in known:
                    continue
                d = Device(self, info)
                if d.key in self.devices:
                    continue
                self.devices[d.key] = d
                changed = True
                if d.supported:
                    d.start()
        self.keyfilter.active = any(d.supported for d in self.devices.values())
        if changed:
            self._device_changed()

    def _device_changed(self):
        self.keyfilter.active = any(d.supported and not d.gone for d in self.devices.values())
        self.sync_slots()

    def _on_key_button(self, group, name, pressed):
        with self.lock:
            dev = next((d for d in self.devices.values() if d.group == group), None)
            if dev is None:
                dev = next((d for d in self.devices.values() if d.supported and d.connected), None)
        if dev is not None:
            dev.key_button(name, pressed)

    # ---------- turbo / macros ----------
    def _tick_loop(self):
        """The controller only reports changes, turbo and macros need time to pass: push again while one runs."""
        while not self._stop.is_set():
            if not self.tick.wait(0.5):
                continue
            with self.lock:
                for d in list(self.devices.values()):
                    if d.busy:
                        d._push_locked()
                if not any(d.busy for d in self.devices.values()):
                    self.tick.clear()
            time.sleep(0.004)

    # ---------- desktop mouse ----------
    def _mouse_loop(self):
        prev = set()         # mouse buttons held down right now
        stale = None         # held since before the desktop mouse took over: ignored until released, so the B
                             # that closed the Game Bar does not also go back a page
        acc_x = acc_y = scroll = 0.0
        last = time.monotonic()
        while not self._stop.wait(0.008):
            with self.lock:
                devs = [d for d in self.devices.values() if d.connected]
            if not devs or not self.desktop_active or time.monotonic() < self.overlay_until:
                for k in prev:
                    winutil.mouse(MOUSE_BUTTONS[k][1], data=MOUSE_BUTTONS[k][2])
                prev, stale = set(), None
                last = time.monotonic()
                continue
            with self.lock:
                speed = float(self.cfg.get('desktop_speed', 1.0))
                # normally: right stick = pointer, left stick = wheel, RT = left click, LT = right click,
                # B = back, X = forward (like the side buttons of a mouse)
                ptr, whl = ('l', 'r') if self.cfg.get('desktop_swap_sticks') else ('r', 'l')
                px = sum(d.out[ptr + 'x'] for d in devs)
                py = sum(d.out[ptr + 'y'] for d in devs)
                wheel = max((d.out[whl + 'y'] for d in devs), key=abs)
                right = max(d.state.lt for d in devs) > 128
                left = max(d.state.rt for d in devs) > 128
                if self.cfg.get('desktop_swap_triggers'):
                    left, right = right, left
                back = any('B' in d.state.buttons for d in devs)
                forward = any('X' in d.state.buttons for d in devs)
            m = (px * px + py * py) ** 0.5
            if m > 0:
                v = 22.0 * speed * (m ** 1.6) / m
                acc_x += px * v
                acc_y += -py * v
                dx, dy = int(acc_x), int(acc_y)
                if dx or dy:
                    acc_x -= dx
                    acc_y -= dy
                    winutil.mouse(winutil.MOUSEEVENTF_MOVE, dx, dy)
            held = {k for k, on in (('left', left), ('right', right), ('back', back), ('forward', forward)) if on}
            stale = held if stale is None else stale & held
            held = held - stale
            for k in prev ^ held:
                winutil.mouse(MOUSE_BUTTONS[k][0 if k in held else 1], data=MOUSE_BUTTONS[k][2])
            prev = held
            now = time.monotonic()
            speed_y = scroll_speed(wheel)
            scroll = scroll + speed_y * min(now - last, 0.05) if speed_y else 0.0
            last = now
            steps = int(scroll / SCROLL_STEP)
            if steps:
                scroll -= steps * SCROLL_STEP
                winutil.mouse(winutil.MOUSEEVENTF_WHEEL, data=steps * SCROLL_STEP)

    # ---------- notifications ----------
    def _notify(self, dev):
        self._emit('state')

    def _emit(self, kind):
        for cb in list(self.listeners):
            try:
                cb(kind)
            except Exception:
                log.exception('listener failed')

    # ---------- snapshots for the window ----------
    def snapshot(self):
        with self.lock:
            order = self.ordered()
            idx = {d.key: i for i, d in enumerate(order)}
            out = []
            for d in sorted(self.devices.values(), key=lambda d: idx.get(d.key, 99)):
                dc = self.cfg['devices'].get(d.key, {})
                s = d.state
                out.append({
                    'key': d.key, 'name': dc.get('label') or d.name, 'product': d.product, 'mac': d.mac,
                    'vidpid': '%04X:%04X' % (d.vid, d.pid), 'supported': d.supported, 'connected': d.connected,
                    'model': dc.get('model') or d.detected_model, 'detected_model': d.detected_model,
                    'slot': idx[d.key] + 1 if d.key in idx else None,
                    'kind': d.vpad.kind if d.vpad else None, 'output': dc.get('output', 'auto'),
                    'paused': bool(dc.get('paused')), 'pause_reason': self.pause_reason(d) if d.supported else '',
                    'error': d.error,
                    'raw': {'b': sorted(s.buttons), 'lx': s.lx, 'ly': s.ly, 'rx': s.rx, 'ry': s.ry,
                            'lt': s.lt, 'rt': s.rt},
                    'out': d.out,
                })
            return out

    def telemetry(self):
        res = {}
        with self.lock:
            devs = list(self.devices.values())
        for d in devs:
            if not d.supported:
                continue
            hz, jit = d.sample()
            res[d.key] = {'hz': hz, 'jitter': round(jit, 2), 'history': list(d.history)}
        return res
