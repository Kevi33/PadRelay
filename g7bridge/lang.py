"""Language of the tray menu and message boxes (the window translates itself, see web/i18n.js)."""
import ctypes
import winreg

_EN = {
    'Fenster öffnen': 'Open window',
    'Virtuelle Controller pausieren': 'Pause virtual controllers',
    'Mit Windows starten': 'Start with Windows',
    'Beenden': 'Quit',
    'Controller verbunden': 'controller connected',
    'warte auf Controller': 'waiting for controller',
    '%d Controller verbunden': '%d controllers connected',
    # popups in games
    'Profil': 'Profile',
    '%s verbunden': '%s connected',
    '%s getrennt': '%s disconnected',
    'Controller': 'Controller',
    'Virtuelle Controller': 'Virtual controllers',
    'Pausiert': 'Paused',
    'Wieder aktiv': 'Active again',
    'Desktop-Maus': 'Desktop mouse',
    'An': 'On',
    'Aus': 'Off',
    'Kabel oder Dongle erkannt': 'Cable or dongle detected',
    'Bluetooth pausiert': 'Bluetooth paused',
    'Bluetooth wieder aktiv': 'Bluetooth active again',
    'Einblendung': 'Popup',
    'So sieht es im Spiel aus': 'This is how it looks in a game',
    'Neue Version verfügbar': 'New version available',
    'PadRelay läuft nicht.': 'PadRelay is not running.',
    'Das Fenster konnte nicht geöffnet werden (WebView2 fehlt?).': 'The window could not be opened (WebView2 missing?).',
}
current = 'de'


def detect():
    """First start: the language picked in the installer, otherwise the Windows display language."""
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, r'Software\PadRelay') as k:
            v = str(winreg.QueryValueEx(k, 'Language')[0]).lower()
            if v in ('de', 'en'):
                return v
    except OSError:
        pass
    try:
        return 'de' if ctypes.windll.kernel32.GetUserDefaultUILanguage() & 0x3FF == 0x07 else 'en'
    except Exception:
        return 'de'


def set_lang(lang):
    global current
    current = 'en' if lang == 'en' else 'de'


def tr(text):
    return _EN.get(text, text) if current == 'en' else text
