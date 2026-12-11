"""Start: python -m g7bridge [--minimized] | [--cli [--live] [--debug]]"""
import argparse
import logging
import sys
import time


def run_cli(args):
    from .bridge import Manager
    from . import config
    mgr = Manager(config.load())
    if args.live:
        last = {}

        def show(kind):
            for d in mgr.snapshot():
                r = d['raw']
                key = (' '.join(r['b']), r['lt'] // 64, r['rt'] // 64, round(r['lx'], 1), round(r['ly'], 1),
                       round(r['rx'], 1), round(r['ry'], 1))
                if last.get(d['key']) != key:
                    last[d['key']] = key
                    print(time.strftime('%H:%M:%S'), 'P%s' % d['slot'], key[0] or '-',
                          'LT=%3d RT=%3d L=(%+.2f,%+.2f) R=(%+.2f,%+.2f)' % (
                              r['lt'], r['rt'], r['lx'], r['ly'], r['rx'], r['ry']), flush=True)
        mgr.listeners.append(show)
    mgr.start()
    print('PadRelay läuft. Warte auf Controller per Bluetooth ... (Strg+C beendet)', flush=True)
    t0 = time.time()
    try:
        while not args.seconds or time.time() - t0 < args.seconds:
            time.sleep(0.2)
    except KeyboardInterrupt:
        pass
    mgr.stop()


def main():
    ap = argparse.ArgumentParser(prog='PadRelay')
    ap.add_argument('--minimized', action='store_true', help='nur im Infobereich der Taskleiste starten')
    ap.add_argument('--window', action='store_true', help=argparse.SUPPRESS)
    ap.add_argument('--cli', action='store_true', help='ohne Fenster in der Konsole laufen')
    ap.add_argument('--live', action='store_true', help='(cli) gedrückte Tasten anzeigen')
    ap.add_argument('--debug', action='store_true', help='Diagnose-Ausgaben')
    ap.add_argument('--pause', choices=['on', 'off', 'toggle'],
                    help='virtuelle Controller der laufenden App pausieren/fortsetzen (z. B. für Stream Deck)')
    ap.add_argument('--quit', action='store_true', help='laufende App sauber beenden')
    ap.add_argument('--seconds', type=float, default=0, help='(cli) nach N Sekunden beenden')
    args = ap.parse_args()
    if not args.window:
        try:
            from . import config
            config.migrate_legacy()
        except Exception:
            pass
    if sys.stdout and hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    logging.basicConfig(level=logging.DEBUG if args.debug else logging.INFO, format='%(asctime)s %(message)s',
                        stream=sys.stdout)
    if args.cli:
        run_cli(args)
        return

    if args.quit:
        import ctypes
        from .service import QUIT_EVENT
        k32 = ctypes.windll.kernel32
        k32.OpenEventW.restype = ctypes.c_void_p
        h = k32.OpenEventW(0x0002, False, QUIT_EVENT)    # EVENT_MODIFY_STATE
        if h:
            k32.SetEvent(ctypes.c_void_p(h))
            k32.CloseHandle(ctypes.c_void_p(h))
        return

    if args.pause:
        from .service import connect
        conn = connect(timeout=2)
        if conn is None:
            return
        hello = conn.recv()[1]
        cur = bool((hello.get('meta') or {}).get('paused_all'))
        conn.send(('pause_all', {'on': True, 'off': False}.get(args.pause, not cur)))
        time.sleep(0.3)
        conn.close()
        return

    if args.window:
        from .service import connect
        conn = connect(timeout=5)
        if conn is None:
            _message(_tr('PadRelay läuft nicht.'))
            return
        try:
            from . import webui
            webui.run(conn)
        except Exception:
            logging.exception('WebView2-Fenster fehlgeschlagen, nutze einfaches Fenster')
            _message(_tr('Das Fenster konnte nicht geöffnet werden (WebView2 fehlt?).'))
        return

    from .service import Service, already_running, open_window
    if already_running():
        if not args.minimized:
            open_window()
        return
    Service().run(show_window=not args.minimized)


def _tr(text):
    from . import config, lang
    lang.set_lang(config.load()['ui'].get('lang') or lang.detect())
    return lang.tr(text)


def _message(text):
    import ctypes
    ctypes.windll.user32.MessageBoxW(None, text, 'PadRelay', 0x40)


if __name__ == '__main__':
    main()
