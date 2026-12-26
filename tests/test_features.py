"""Layer 2, turbo, macros and profile files. Run: python -m unittest discover tests

No controller and no virtual pad needed: the devices here only calculate what they would send."""
import copy
import json
import os
import sys
import threading
import time
import types
import unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from g7bridge import bridge, config, updates                       # noqa: E402
from g7bridge.controller import PadState                           # noqa: E402


class Clock:
    """Replaces time.monotonic in bridge.py, so tests do not depend on real time."""

    def __init__(self):
        self.t = 1000.0

    def __getattr__(self, name):
        return getattr(time, name)

    def monotonic(self):
        return self.t


class PadCase(unittest.TestCase):
    def setUp(self):
        self.clock = Clock()
        self._time, bridge.time = bridge.time, self.clock
        self.addCleanup(lambda: setattr(bridge, 'time', self._time))
        self.actions = []

    def pad(self, **profile):
        cfg = config.normalize({'version': 2, 'profiles': {'Standard': profile, 'Other': {}}})
        self.m = bridge.Manager(cfg, on_action=self.actions.append)
        d = bridge.Device(self.m, {'path': b'x', 'vendor_id': 1, 'product_id': 1})
        d.connected = True
        self.m.devices[d.key] = d
        self.d = d
        return d

    def press(self, *buttons, after=0.0, **axes):
        self.clock.t += after
        self.d.raw = PadState(set(buttons), **axes)
        self.d._push_locked()
        self.clock.t += 0.002           # look a little after a step begins, never exactly on the edge
        return set(self.d.out['targets'])

    def later(self, seconds):
        self.clock.t += seconds
        self.d._push_locked()
        return set(self.d.out['targets'])


class Layer2(PadCase):
    def setUp(self):
        super().setUp()
        self.pad(shift={'key': 'LS', 'mapping': {'A': 'Y', 'LT': 'B'}})

    def test_plain_profile_is_unchanged(self):
        self.pad()
        self.assertEqual(self.press('A', 'LS', 'UP'), {'A', 'LS', 'UP'})
        self.assertFalse(self.d.busy)

    def test_shift_switches_and_other_buttons_inherit(self):
        self.assertEqual(self.press('LS'), set())
        self.assertEqual(self.press('LS', 'A', 'B', after=0.1), {'Y', 'B'})
        self.assertEqual(self.d.out['layer'], 2)
        self.assertEqual(self.d.out['src'], {'LS': 'SHIFT', 'A': 'Y', 'B': 'B'})

    def test_button_keeps_its_layer_until_released(self):
        self.press('A')
        self.assertEqual(self.press('A', 'LS', after=0.1), {'A'})
        self.press('LS', after=0.1)
        self.assertEqual(self.press('LS', 'A', after=0.1), {'Y'})
        self.assertEqual(self.press('A', after=0.1), {'Y'})

    def test_short_tap_sends_the_normal_function(self):
        self.press('X')                       # e.g. already aiming: must not swallow the tap
        self.assertEqual(self.press('X', 'LS', after=0.1), {'X'})
        self.assertEqual(self.press('X', after=0.1), {'X', 'LS'})
        self.assertTrue(self.d.busy)
        self.assertEqual(self.later(0.1), {'X'})
        self.assertFalse(self.d.busy)

    def test_no_tap_after_long_hold_or_use(self):
        self.press('LS')
        self.assertEqual(self.press(after=0.4), set())
        self.press('LS')
        self.press('LS', 'A', after=0.05)
        self.assertEqual(self.press(after=0.05), set())

    def test_trigger_on_layer_2(self):
        self.press('LS')
        self.assertEqual(self.press('LS', lt=255), {'B'})
        self.assertEqual(self.d.out['lt'], 0)


class Turbo(PadCase):
    def test_repeats_while_held(self):
        self.pad(turbo=['A'], turbo_hz=10)
        seen = [bool(self.press('A'))] + [bool(self.later(0.05)) for _ in range(5)]
        self.assertEqual(seen, [True, False, True, False, True, False])
        self.press()
        self.assertFalse(self.d.busy)

    def test_never_repeats_pc_actions(self):
        self.pad(turbo=['A', 'XBOX'], mapping={'A': 'ACT_SCREENSHOT'})
        self.assertEqual(self.press('A', 'XBOX'), {'ACT_SCREENSHOT', 'XBOX'})
        self.assertFalse(self.d.busy)

    def test_analog_trigger(self):
        self.pad(turbo=['RT'], turbo_hz=10)
        self.press(rt=255)
        self.assertEqual(self.d.out['rt'], 255)
        self.later(0.05)
        self.assertEqual(self.d.out['rt'], 0)


class Macro(PadCase):
    STEPS = [{'keys': ['DOWN'], 'hold': 50, 'wait': 0}, {'keys': ['DOWN', 'RIGHT'], 'hold': 50, 'wait': 0},
             {'keys': ['X'], 'hold': 50, 'wait': 50}, {'keys': ['RT'], 'hold': 50, 'wait': 0}]

    def setUp(self):
        super().setUp()
        self.pad(mapping={'Y': 'MACRO:m1'}, macros={'m1': {'name': 'Test', 'steps': self.STEPS}})

    def test_plays_all_steps_once(self):
        got = [self.press('Y')] + [self.later(0.05) for _ in range(5)]
        self.assertEqual(got, [{'DOWN'}, {'DOWN', 'RIGHT'}, {'X'}, set(), {'RT'}, set()])
        self.assertFalse(self.d.busy)
        self.assertEqual(self.later(1), set())                  # still held: does not start again

    def test_finishes_after_release_and_ignores_a_second_press(self):
        self.press('Y')
        self.press(after=0.01)
        self.press('Y', after=0.05)
        self.assertEqual(self.later(0.05), {'X'})

    def test_stops_on_disconnect_and_profile_change(self):
        self.press('Y')
        self.d.connected = False
        self.assertEqual(self.press(), set())
        self.d.connected = True
        self.press('Y')
        self.m.set_profile('Other')
        self.d.raw = PadState()
        self.assertEqual(self.later(0.01), set())


class Profiles(unittest.TestCase):
    def test_round_trip(self):
        p = config.normalize({'version': 2, 'profiles': {'S': {
            'mapping': {'A': 'KEY:17+65', 'B': 'MACRO:m1'}, 'shift': {'key': 'LS', 'mapping': {'A': 'B'}},
            'turbo': ['A'], 'turbo_hz': 12, 'macros': {'m1': {'name': 'M', 'steps': Macro.STEPS}},
            'right': {'curve': 1.6, 'invert_y': True}}}})['profiles']['S']
        self.assertEqual(config.import_profile(config.export_profile('Süß', p)), ('Süß', p))

    def test_bad_files_are_refused(self):
        for text in ('', '[]', '{}', '{"padrelay_profile": 1}', '{"padrelay_profile": 2, "profile": {}}', 'x' * 10):
            with self.assertRaises(ValueError):
                config.import_profile(text)

    def test_nonsense_is_dropped(self):
        text = json.dumps({'padrelay_profile': 1, 'name': ['x'], 'profile': {
            'mapping': {'A': 'ACT_FORMAT_C', 'B': 'MACRO:none', 'X': 'KEY:999', 'Q': 'A', 'Y': ['A']},
            'left': {'deadzone': float('nan'), 'curve': 'fast', 'x': 1}, 'lt': 5, 'shift': {'key': 'SHARE'},
            'turbo': [{}, 'A', 'A', 'Q'], 'turbo_hz': 1e9,
            'macros': {'../x': {}, 'm': {'steps': [{'keys': ['ACT_RECORD', 'A', {}], 'hold': -5, 'wait': 1e9}, 7] +
                                         [{'keys': ['A'], 'hold': 5000, 'wait': 5000}] * 60}}}})
        _, p = config.import_profile(text)
        self.assertEqual(p['mapping'], {})
        self.assertEqual((p['left'], p['lt'], p['shift']['key']),
                         (config.STICK_DEFAULT, config.TRIGGER_DEFAULT, ''))
        self.assertEqual((p['turbo'], p['turbo_hz'], list(p['macros'])), (['A'], 20, ['m']))
        steps = p['macros']['m']['steps']
        self.assertEqual(steps[0], {'keys': ['A'], 'hold': 20, 'wait': 5000})
        self.assertLessEqual(sum(s['hold'] + s['wait'] for s in steps), config.MAX_MACRO_MS)

    def test_old_settings_still_load(self):
        old = copy.deepcopy(config.DEFAULTS)
        for k in ('overlay', 'check_updates'):
            del old[k]
        old['profiles'] = {'Standard': {'mapping': {'A': 'B'}, 'left': {'deadzone': 0.1}}}
        cfg = config.normalize(old)
        self.assertEqual(cfg['profiles']['Standard']['mapping'], {'A': 'B'})
        self.assertEqual(cfg['profiles']['Standard']['left']['deadzone'], 0.1)
        self.assertFalse(cfg['check_updates'])
        self.assertTrue(cfg['overlay']['on'])


class Updates(unittest.TestCase):
    def test_versions(self):
        self.assertTrue(updates.newer('0.10.0', '0.9.9'))
        self.assertFalse(updates.newer('0.6.0', '0.6.0'))
        self.assertFalse(updates.newer('0.5.2', '0.6.0'))
        self.assertEqual(updates.parse_tag('v1.2.3'), '1.2.3')
        for bad in ('', None, 'v1.2.3; calc.exe', '../x'):
            self.assertEqual(updates.parse_tag(bad), '')


class DesktopScroll(unittest.TestCase):
    def run_loop(self, ly, buttons=(), seconds=0.4, cfg=None, only_wheel=True, held=(), **pad):
        m = bridge.Manager.__new__(bridge.Manager)
        m.lock, m._stop, m.cfg = threading.RLock(), threading.Event(), cfg or {}
        m.desktop_active, m.overlay_until = True, 0
        d = types.SimpleNamespace(connected=True, out={'rx': pad.get('rx', 0.0), 'ry': pad.get('ry', 0.0), 'lx': pad.get('lx', 0.0), 'ly': ly},
                                  state=types.SimpleNamespace(lt=0, rt=0, buttons=set(held)))
        m.devices = {'a': d}
        sent = []
        with mock.patch.object(bridge.winutil, 'mouse', lambda f, dx=0, dy=0, data=0: sent.append((f, data or dx or dy))):
            # pressed a moment later: what is already held when the desktop mouse takes over does not count
            threading.Timer(0.1, lambda: setattr(d, 'state', types.SimpleNamespace(
                lt=pad.get('lt', 0), rt=pad.get('rt', 0), buttons=set(buttons)))).start()
            threading.Timer(seconds, m._stop.set).start()
            m._mouse_loop()
        if not only_wheel:
            return sent
        self.assertTrue(all(f == bridge.winutil.MOUSEEVENTF_WHEEL for f, _ in sent))
        return sum(x for _, x in sent)

    def test_left_stick_scrolls_both_ways_dpad_does_not(self):
        self.assertGreater(self.run_loop(1.0), 400)
        self.assertLess(self.run_loop(-1.0), -400)
        self.assertEqual(self.run_loop(0.1), 0)
        self.assertEqual(self.run_loop(0.0, {'UP'}), 0)

    def test_swapped_sticks(self):
        w, cfg = bridge.winutil, {'desktop_swap_sticks': True}
        sent = self.run_loop(0.0, cfg=cfg, only_wheel=False, lx=1.0)
        self.assertEqual({f for f, _ in sent}, {w.MOUSEEVENTF_MOVE})
        self.assertGreater(sum(x for _, x in sent), 0)
        sent = self.run_loop(0.0, cfg=cfg, only_wheel=False, ry=-1.0)
        self.assertEqual({f for f, _ in sent}, {w.MOUSEEVENTF_WHEEL})
        self.assertLess(sum(x for _, x in sent), 0)

    def test_swapped_triggers(self):
        w = bridge.winutil
        for swap, pad, want in ((False, {'rt': 255}, w.MOUSEEVENTF_LEFTDOWN), (False, {'lt': 255}, w.MOUSEEVENTF_RIGHTDOWN),
                                (True, {'rt': 255}, w.MOUSEEVENTF_RIGHTDOWN), (True, {'lt': 255}, w.MOUSEEVENTF_LEFTDOWN)):
            sent = self.run_loop(0.0, seconds=0.2, cfg={'desktop_swap_triggers': swap}, only_wheel=False, **pad)
            self.assertEqual([f for f, _ in sent], [want], (swap, pad))

    def test_b_goes_back_x_goes_forward(self):
        w = bridge.winutil
        self.assertEqual(self.run_loop(0.0, {'B'}, 0.2, only_wheel=False), [(w.MOUSEEVENTF_XDOWN, w.XBUTTON_BACK)])
        self.assertEqual(self.run_loop(0.0, {'X'}, 0.2, only_wheel=False), [(w.MOUSEEVENTF_XDOWN, w.XBUTTON_FORWARD)])

    def test_button_held_from_before_is_ignored(self):
        self.assertEqual(self.run_loop(0.0, {'B'}, 0.2, only_wheel=False, held={'B'}), [])

    def test_more_tilt_is_faster(self):
        v = [bridge.scroll_speed(y) for y in (0.1, 0.3, 0.6, 1.0)]
        self.assertEqual(v, sorted(v))
        self.assertEqual((v[0], v[-1]), (0.0, 2400.0))
        self.assertEqual(bridge.scroll_speed(-0.6), -bridge.scroll_speed(0.6))


if __name__ == '__main__':
    unittest.main()
