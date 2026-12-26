"""Popups, update check and profile files, without controller, driver or window.  python -m unittest discover tests"""
import os
import sys
import tempfile
import threading
import types
import unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from g7bridge import config, lang, overlay, service, updates, webui      # noqa: E402


def make_service():
    s = service.Service.__new__(service.Service)
    s.cfg = config.normalize({})
    s.shown, s.sent = [], []
    s.overlay = types.SimpleNamespace(show=lambda title, text, accent='', pos='': s.shown.append((title, text, accent, pos)))
    s._broadcast = s.sent.append
    s._meta = lambda: dict(s.update)
    s.update = {'state': 'idle', 'version': ''}
    s._update_event, s._stop, s._update_shown = threading.Event(), threading.Event(), ''
    return s


class OpenAppButton(unittest.TestCase):
    def test_opens_and_closes(self):
        s, opened = make_service(), []
        s._window_pids, s.open_window = {42}, lambda: opened.append(1)
        for pid, sent, n in ((7, [], 1), (42, [('toggle_close',)], 1)):
            with mock.patch.object(service.winutil, 'foreground', lambda pid=pid: ('x.exe', pid, False)):
                s._action('ACT_OPEN_APP')
            self.assertEqual((s.sent, len(opened)), (sent, n))

    def test_swap_settings_are_real_booleans(self):
        self.assertFalse(config.normalize({'version': 2, 'desktop_swap_sticks': 'ja'})['desktop_swap_sticks'])
        self.assertTrue(config.normalize({'version': 2, 'desktop_swap_triggers': True})['desktop_swap_triggers'])


class Popup(unittest.TestCase):
    def setUp(self):
        lang.set_lang('de')
        self.s = make_service()

    def test_connect_and_disconnect(self):
        self.s._popup_devices({}, {'a': ('P1', 'G7 Pro')})
        self.s._popup_devices({'a': ('P1', 'G7 Pro')}, {'b': ('P1', 'Zweiter')})
        self.assertEqual([x[:2] for x in self.s.shown],
                         [('P1 verbunden', 'G7 Pro'), ('P1 verbunden', 'Zweiter'), ('P1 getrennt', 'G7 Pro')])

    def test_switches_and_theme(self):
        self.s.cfg['ui']['theme'] = 'violett'
        self.s._popup('profile', 'Profil', 'X')
        self.assertEqual(self.s.shown, [('Profil', 'X', overlay.ACCENTS['violett'], 'top')])
        self.s.cfg['overlay']['profile'] = False
        self.s._popup('profile', 'Profil', 'Y')
        self.s.cfg['overlay'].update(profile=True, on=False)
        self.s._popup('profile', 'Profil', 'Z')
        self.assertEqual(len(self.s.shown), 1)

    def test_every_theme_has_an_accent(self):
        self.assertEqual(set(overlay.ACCENTS), set(config.THEMES))

    def test_game_profile_popup_only_when_entering_the_game(self):
        s = self.s
        s.cfg['profiles']['Shooter'] = config.default_profile()
        s.cfg['games'] = {'game.exe': 'Shooter'}
        s.manager = types.SimpleNamespace(profile_name='Standard', test_mode=False, desktop_active=False, repush=lambda: None)
        s.manager.set_profile = lambda n: setattr(s.manager, 'profile_name', n)
        s.cfg['active_profile'] = 'Standard'
        s.cfg['profiles'].setdefault('Standard', config.default_profile())
        s.fg, s.recent = {}, []
        s._fg_exe = 'game.exe'
        s._update_profile()
        s._fg_exe = 'explorer.exe'
        s._update_profile()
        self.assertEqual([x[:2] for x in s.shown], [('Profil', 'Shooter')])
        self.assertEqual(s.manager.profile_name, 'Standard')


class Updates(unittest.TestCase):
    def run_loop(self, asked, result, enabled=False):
        s = make_service()
        s.cfg['check_updates'] = enabled
        calls = []

        def latest():
            calls.append(1)
            s._stop.set()
            if isinstance(result, Exception):
                raise result
            return result
        if asked:
            s._update_event.set()
        else:
            threading.Timer(0.05, s._stop.set).start()
        s._update_event.wait = lambda t, e=s._update_event: e.is_set()
        with mock.patch.object(updates, 'latest', latest):
            s._update_loop()
        return s, calls

    def test_never_online_when_switched_off(self):
        s, calls = self.run_loop(False, '99.0.0')
        self.assertEqual((calls, s.update['state']), ([], 'idle'))

    def test_new_current_and_error(self):
        self.assertEqual(self.run_loop(True, '99.0.0')[0].update, {'state': 'new', 'version': '99.0.0'})
        self.assertEqual(self.run_loop(True, '0.0.1')[0].update['state'], 'current')
        self.assertEqual(self.run_loop(True, OSError('offline'))[0].update['state'], 'error')


class ProfileFiles(unittest.TestCase):
    def setUp(self):
        self.api = webui.Api.__new__(webui.Api)
        self.dir = tempfile.TemporaryDirectory()
        self.addCleanup(self.dir.cleanup)
        self.answer, self.asked = None, []

        def dialog(kind, **kw):
            from webview.util import parse_file_type
            for f in kw['file_types']:
                parse_file_type(f)                 # raises on a filter that Windows would refuse
            self.asked.append(kw)
            return self.answer
        self.api._window = types.SimpleNamespace(create_file_dialog=dialog)

    def path(self, name):
        return os.path.join(self.dir.name, name)

    def test_round_trip_and_safe_file_name(self):
        p = config.default_profile()
        p['shift'] = {'key': 'LS', 'mapping': {'A': 'KEY:17+83'}}
        self.answer = self.path('x')
        self.assertEqual(self.api.save_profile('../Böse: "Name"?', p), 'x.padrelay')
        self.assertEqual(self.asked[0]['save_filename'], 'Böse Name.padrelay')
        self.answer = (self.path('x.padrelay'),)
        r = self.api.load_profile()
        self.assertEqual((r['name'], r['profile']['shift']), ('../Böse: "Name"?', p['shift']))

    def test_english_filter_names(self):
        self.assertEqual(self.api.save_profile('A', config.default_profile(), 'PadRelay profile'), '')
        self.assertIsNone(self.api.load_profile('PadRelay profile', 'All files (*.*)'))

    def test_broken_files(self):
        for i, raw in enumerate((b'', b'{', b'[]', b'\xff\xfe\x00', b'{"a": 1}', b'[' * 200000, b' ' * (config.MAX_PROFILE_BYTES + 1))):
            f = self.path('b%d' % i)
            with open(f, 'wb') as h:
                h.write(raw)
            self.answer = (f,)
            self.assertEqual(self.api.load_profile(), {'error': True}, raw[:10])


if __name__ == '__main__':
    unittest.main()
