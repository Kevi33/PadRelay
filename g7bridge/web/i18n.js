// UI language. The app is written in German; for English every German text in the DOM (text nodes,
// title / placeholder / aria-label) is swapped for its translation and swapped back when switching again.
// Names of devices, games and profiles are data: they stay as they are unless they match a UI text.

const EN = {
  // sidebar, navigation
  'Tasten': 'Buttons', 'Sticks & Trigger': 'Sticks & Triggers', 'Profile & Spiele': 'Profiles & Games',
  'Einstellungen': 'Settings', 'Warte auf Controller': 'Waiting for controller', 'Profil': 'Profile',
  'Menü': 'Menu', 'halten: mit dem Controller bedienen': '(hold): navigate with the controller',
  'Pausiert': 'Paused', 'Alle pausiert': 'All paused', 'Kabel/Dongle aktiv': 'Cable/dongle active',
  'Testmodus: Screenshot, Game Bar & Co. gesperrt': 'Test mode: screenshot, Game Bar etc. blocked',
  'Desktop-Maus aktiv': 'Desktop mouse active', 'aktiv': 'active',
  // live
  'Was du drückst und was Spiele davon bekommen.': 'What you press and what games receive.',
  'Vorderseite': 'Front', 'Oben (Schultertasten)': 'Top (shoulder buttons)', 'Rückseite': 'Back',
  'Automatisch drehen: zeigt Schultertasten und Trigger, sobald du sie drückst': 'Auto-rotate: shows the shoulder buttons and triggers as soon as you press them',
  'Rückseite zusätzlich klein einblenden': 'Also show the back in a small inset',
  'Röntgen: Gehäuse durchsichtig': 'X-ray: transparent shell', 'Leichte 2D-Ansicht': 'Light 2D view',
  'gedrückt': 'pressed', 'gedrückt, aber umbelegt': 'pressed, but remapped', 'wird stattdessen gesendet': 'sent instead',
  '+ rechter Stick: Modell drehen': '+ right stick: rotate model',
  'Kein Controller verbunden': 'No controller connected',
  'Schalte den G7 Pro im Bluetooth-Modus ein. Er erscheint hier automatisch.': 'Turn on the G7 Pro in Bluetooth mode. It will show up here automatically.',
  'Gesendet': 'Sent', 'An den virtuellen Controller': 'To the virtual controller', 'Keine Taste gedrückt': 'No button pressed',
  'Grau: dein Stick': 'Grey: your stick', 'Farbig: nach Tuning': 'Colored: after tuning', 'Links': 'Left', 'Rechts': 'Right',
  'Trigger': 'Triggers', 'Grau: gedrückt': 'Grey: pressed', 'Farbig: gesendet': 'Colored: sent',
  // buttons and actions
  'Xbox-Taste': 'Xbox button', 'Linker Stick drücken': 'Left stick click', 'Rechter Stick drücken': 'Right stick click',
  'Steuerkreuz hoch': 'D-pad up', 'Steuerkreuz runter': 'D-pad down', 'Steuerkreuz links': 'D-pad left', 'Steuerkreuz rechts': 'D-pad right',
  '– nichts –': '– none –', 'Letzte Sekunden speichern': 'Save last seconds', 'Aufnahme starten/stoppen': 'Start/stop recording',
  'Bildschirmausschnitt': 'Screen snip', 'Game Bar öffnen': 'Open Game Bar', 'Diese App öffnen/schließen': 'Open/close this app',
  'Nächstes Profil': 'Next profile', 'Desktop-Maus an/aus': 'Desktop mouse on/off',
  'Rücktaste': 'Backspace', 'Umschalt': 'Shift', 'Strg': 'Ctrl', 'Feststell': 'Caps Lock', 'Leertaste': 'Space',
  'Bild ↑': 'Page Up', 'Bild ↓': 'Page Down', 'Ende': 'End', 'Pos1': 'Home', 'Druck': 'Print', 'Einfg': 'Insert',
  'Entf': 'Delete', 'Kontextmenü': 'Menu key', 'Rollen': 'Scroll Lock',
  'Aktionstasten': 'Face buttons', 'Schultern': 'Shoulders', 'Steuerkreuz': 'D-pad', 'Mitte': 'Center',
  'Einmal kurz antippen': 'Tap once', 'Zweimal schnell antippen': 'Double-tap', 'Öffnet sonst die Game Bar': 'Otherwise opens the Game Bar',
  'Linker Trigger': 'Left trigger', 'Rechter Trigger': 'Right trigger',
  // mapping page
  'Leg fest, was jede Taste an Spiele sendet. Oder gib ihr eine PC-Aktion wie Screenshot.': 'Choose what each button sends to games, or give it a PC action such as a screenshot.',
  'Profil bearbeiten': 'Edit profile', 'Alles auf Standard': 'Reset all to default', 'Auf Standard': 'Reset to default',
  'LT und RT': 'LT and RT',
  'lassen sich wie Tasten belegen. Auf eine Taste oder PC-Aktion gelegt, lösen sie ab halbem Weg aus. LT auf RT (und umgekehrt) bleibt stufenlos.': 'can be mapped like buttons. Mapped to a button or PC action, they fire at half travel. LT to RT (and vice versa) stays analog.',
  'sendet nur ein kurzes Antippen, Halten ist technisch nicht erkennbar. Deshalb gibt es': 'only sends a short tap; holding it can’t be detected. That’s why there are',
  '1× drücken': 'press once', 'und': 'and', '2× schnell drücken': 'double-press', 'als zwei eigene Tasten.': 'as two separate buttons.',
  'PC-Aktion': 'PC action', 'Tastatur': 'Keyboard', 'Tastatur-Taste oder Kombination …': 'Keyboard key or combination …',
  'Warte auf Eingabe …': 'Waiting for input …', 'Übernehmen': 'Apply', 'Abbrechen': 'Cancel',
  'Drücke jetzt die Taste oder Kombination auf der Tastatur, zum Beispiel Strg + Umschalt + S. Sie wird gehalten, solange du die Controllertaste hältst.': 'Now press the key or combination on the keyboard, for example Ctrl + Shift + S. It is held as long as you hold the controller button.',
  'Nochmal drücken ersetzt die Aufnahme.': 'Pressing again replaces the captured key.',
  // layer 2, turbo, macros
  'Ebene 1': 'Layer 1', 'Ebene 2': 'Layer 2', 'Ebene 2 halten mit': 'Hold for layer 2', 'Aus (keine Ebene 2)': 'Off (no layer 2)',
  'Mit einer zweiten Ebene bekommt jede Taste eine zusätzliche Funktion. Wähle rechts, welche Taste du dafür hältst.': 'A second layer gives every button an extra function. Pick the button you hold for it on the right.',
  'Diese Belegung gilt, solange du die Ebenen-Taste hältst. Alles, was du nicht änderst, bleibt wie auf Ebene 1.': 'This mapping applies while you hold the layer button. Anything you don’t change stays as on layer 1.',
  'Halten schaltet auf Ebene 2. Kurzes Antippen löst weiter die normale Funktion aus.': 'Holding switches to layer 2. A short tap still triggers the normal function.',
  'Halten: Ebene 2': 'Hold: layer 2', 'Schaltet diese Ebene ein': 'Switches this layer on',
  'Turbo: beim Halten schnell wiederholen': 'Turbo: repeat quickly while held',
  'Tasten mit eingeschaltetem Blitz drücken sich beim Halten immer wieder selbst.': 'Buttons with the lightning bolt switched on press themselves repeatedly while held.',
  'Wiederholungen pro Sekunde': 'Repeats per second', 'Turbo und Makros': 'Turbo and macros',
  'gelten in manchen Online-Spielen als Schummeln und können zur Sperre führen. Im Einzelspieler sind sie kein Problem.': 'count as cheating in some online games and can get you banned. In single-player they are no problem.',
  'Makros': 'Macros', 'Makro': 'Macro', 'Eine Taste spielt eine ganze Tastenfolge ab.': 'One button plays a whole sequence of buttons.',
  'Noch keine Makros. Leg eins an und weise es dann links einer Taste zu.': 'No macros yet. Create one, then assign it to a button on the left.',
  'keiner Taste zugeordnet': 'not assigned to a button', 'Neues Makro': 'New macro', 'Makro bearbeiten': 'Edit macro',
  'Name, z. B. Spezialangriff': 'Name, e.g. special attack', 'Vom Controller aufnehmen': 'Record from controller', 'Aufnahme beenden': 'Stop recording',
  'Schritt': 'Step', 'Speichern': 'Save', 'Halten (ms)': 'Hold (ms)', 'Pause (ms)': 'Wait (ms)', 'Taste hinzufügen': 'Add button',
  'Entfernen': 'Remove', 'Nach oben': 'Move up', 'Aufnahme läuft: Drück die Tasten auf dem Controller.': 'Recording: press the buttons on the controller.',
  'Zu lang: höchstens 30 Sekunden.': 'Too long: 30 seconds at most.',
  'Nimm die Tastenfolge vom Controller auf oder füge Schritte von Hand hinzu.': 'Record the sequence from the controller or add steps by hand.',
  // controller test
  'Controller-Test': 'Controller test',
  'Prüft Stick-Drift, Rundlauf, Trigger und alle Tasten und schlägt passende Werte für dein Profil vor.': 'Checks stick drift, circularity, triggers and all buttons, and suggests matching values for your profile.',
  'Sticks loslassen und „Drift messen“ drücken.': 'Let go of the sticks and press “Measure drift”.', 'Beide Sticks langsam einmal ganz am Rand entlang kreisen.': 'Slowly move both sticks once all the way around the rim.',
  'Vorschlag übernehmen.': 'Apply the suggestion.', 'Vorschlag übernehmen': 'Apply suggestion', 'Drift messen': 'Measure drift', 'Test neu starten': 'Restart test',
  'Tasten und Trigger': 'Buttons and triggers', 'Drift in Ruhe': 'Drift at rest', 'Rand abgefahren': 'Rim covered',
  'Kleinster Ausschlag am Rand': 'Smallest deflection at the rim', 'Vorschlag: Totzone innen': 'Suggestion: inner deadzone',
  'Vorschlag: Volle Auslenkung ab': 'Suggestion: full deflection at', 'Alle Tasten funktionieren.': 'All buttons work.',
  'Ein Stick wurde bewegt. Bitte loslassen und nochmal messen.': 'A stick was moved. Let go and measure again.',
  'Drift gemessen. Jetzt beide Sticks am Rand kreisen.': 'Drift measured. Now circle both sticks along the rim.',
  'Der Stick ruht sauber in der Mitte.': 'The stick rests cleanly in the center.',
  'Leichte Abweichung, völlig normal. Die Totzone fängt sie ab.': 'Slight offset, perfectly normal. The deadzone absorbs it.',
  'Deutlicher Drift: ohne größere Totzone bewegt sich im Spiel etwas von allein.': 'Clear drift: without a larger deadzone things move by themselves in games.',
  'Der Stick erreicht rundum den vollen Ausschlag.': 'The stick reaches full deflection all around.',
  'Der Stick kommt nicht überall ganz an den Rand. Der Vorschlag gleicht das aus.': 'The stick does not reach the rim everywhere. The suggestion compensates for that.',
  // sharing and templates
  'Vorlage': 'Template', 'Ohne Vorlage': 'No template', 'Rennspiel': 'Racing', 'Fußball': 'Football',
  'Shooter: rechter Stick feiner zum Zielen, LT und RT lösen früh aus.': 'Shooter: finer right stick for aiming, LT and RT fire early.',
  'Rennspiel: Lenken mit kleiner Totzone und sanfter Mitte, Gas und Bremse über den ganzen Weg.': 'Racing: steering with a small deadzone and a soft center, throttle and brake over the full travel.',
  'Fußball: linker Stick reagiert direkter, Sprint auf RT ist schon bei halbem Weg voll da.': 'Football: the left stick reacts more directly, sprint on RT is fully on at half travel.',
  'Profil aus Datei laden': 'Load profile from file', 'Zum Verschicken speicherst du ein Profil in der Liste oben als Datei.': 'To share a profile, save it as a file in the list above.',
  'Als Datei speichern': 'Save as file', 'Speichern fehlgeschlagen': 'Saving failed', 'Das ist keine gültige Profildatei': 'This is not a valid profile file',
  'PadRelay Profil': 'PadRelay profile', 'Profil übernehmen': 'Add profile', 'Einstellungen für Sticks und Trigger': 'Stick and trigger settings',
  'Dieses Profil drückt Tasten auf deiner Tastatur.': 'This profile presses keys on your keyboard.',
  'Übernimm sie nur, wenn du der Quelle vertraust:': 'Only accept them if you trust the source:',
  'Mit Tastatur': 'With keyboard', 'Ohne Tastatur übernehmen': 'Add without keyboard',
  // sticks & triggers
  'Feinabstimmung pro Profil. Bewege den Stick, um die Wirkung direkt zu sehen.': 'Fine-tuning per profile. Move the stick to see the effect right away.',
  'Linker Stick': 'Left stick', 'Rechter Stick': 'Right stick', 'Präzise': 'Precise', 'Schnell': 'Fast', 'Standard': 'Default',
  'dein Stick': 'your stick', 'gesendet': 'sent', 'Totzone innen': 'Inner deadzone', 'Volle Auslenkung ab': 'Full deflection at',
  'Anti-Totzone': 'Anti-deadzone',
  'Anti-Totzone gleicht große Totzonen im Spiel aus: Die Ausgabe startet direkt bei diesem Wert.': 'Anti-deadzone compensates for large in-game deadzones: output starts right at this value.',
  'Ansprechkurve': 'Response curve', 'Kurve fein': 'Curve (fine)', 'Y-Achse umkehren': 'Invert Y axis',
  'Linker Trigger (LT)': 'Left trigger (LT)', 'Rechter Trigger (RT)': 'Right trigger (RT)', 'gedrückt →': 'pressed →', '↑ gesendet': '↑ sent',
  'Totzone': 'Deadzone', 'Hair-Trigger: 100 % erreicht bei': 'Hair trigger: 100 % reached at',
  'Kleiner Wert = Trigger löst schon nach kurzem Weg voll aus, gut für Shooter.': 'Low value = the trigger fires fully after a short pull, good for shooters.',
  // profiles
  'Jedes Spiel kann sein eigenes Profil bekommen. Es wird automatisch geladen, sobald das Spiel im Vordergrund ist.': 'Every game can have its own profile. It loads automatically as soon as the game is in the foreground.',
  'Profile': 'Profiles', 'Das Standardprofil gilt überall, wo kein Spielprofil greift.': 'The default profile applies wherever no game profile does.',
  'Name für neues Profil': 'Name for new profile', 'Neu': 'New', 'Automatik': 'Automatic',
  'Spielprofile automatisch laden': 'Load game profiles automatically',
  'Wechselt das Profil, wenn ein zugeordnetes Spiel aktiv wird.': 'Switches the profile when an assigned game becomes active.',
  'Desktop-Maus': 'Desktop mouse',
  'Wenn kein Spiel läuft, bedienst du mit dem Controller die Maus. B geht zurück, X geht vor.': 'When no game is running, the controller works as a mouse. B goes back, X goes forward.',
  'Sticks tauschen': 'Swap sticks', 'LT und RT tauschen': 'Swap LT and RT',
  'Rechter Stick bewegt die Maus, linker scrollt.': 'Right stick moves the mouse, left stick scrolls.',
  'Linker Stick bewegt die Maus, rechter scrollt.': 'Left stick moves the mouse, right stick scrolls.',
  'RT klickt links, LT klickt rechts.': 'RT left-clicks, LT right-clicks.',
  'LT klickt links, RT klickt rechts.': 'LT left-clicks, RT right-clicks.',
  'Mausgeschwindigkeit': 'Mouse speed', 'Spiele und Apps mit eigenem Profil': 'Games and apps with their own profile',
  'Läuft eine davon im Vordergrund, gilt ihr Profil.': 'When one of them is in the foreground, its profile applies.',
  'App oder Spiel hinzufügen': 'Add app or game', 'Zuletzt geöffnet': 'Recently opened',
  'Starte dein Spiel kurz, dann taucht es hier auf.': 'Start your game briefly and it will show up here.',
  'gilt überall sonst': 'applies everywhere else', 'keinem Spiel zugeordnet': 'not assigned to any game', 'Als Standard': 'Make default',
  'Tastenbelegung und Sticks dieses Profils bearbeiten': 'Edit this profile’s buttons and sticks', 'Bearbeiten': 'Edit',
  'Umbenennen': 'Rename', 'Duplizieren': 'Duplicate', 'Löschen': 'Delete', 'Wirklich löschen?': 'Really delete?',
  'läuft gerade': 'running now', 'Zuordnung entfernen': 'Remove assignment', 'Noch nichts zugeordnet': 'Nothing assigned yet',
  'Wähle oben „App oder Spiel hinzufügen“ oder unten ein zuletzt geöffnetes Programm.': 'Choose “Add app or game” above or a recently opened program below.',
  'Profil zuordnen …': 'Assign profile …', 'Noch nichts erkannt.': 'Nothing detected yet.', 'Desktop-Maus an': 'Desktop mouse on',
  'Desktop-Maus aus': 'Desktop mouse off', 'Durchsuchen': 'Browse', 'Durchsuchen …': 'Browse …',
  'Suchen: Name oder Programmdatei …': 'Search: name or program file …', 'Alle': 'All', 'Spiele': 'Games',
  'Gerade benutzt': 'Recently used', 'Neu einlesen': 'Rescan', 'Schließen': 'Close', 'Apps werden gesucht …': 'Searching for apps …',
  'Nichts gefunden. Mit „Durchsuchen …“ kannst du jedes Programm direkt auswählen.': 'Nothing found. Use “Browse …” to pick any program directly.',
  'Suche nach Apps und Spielen läuft …': 'Searching for apps and games …', 'Startmenü': 'Start menu', 'Installiert': 'Installed',
  'Programme (*.exe)': 'Programs (*.exe)', 'Alle Dateien (*.*)': 'All files (*.*)',
  // controllers
  'Spielerplätze, Ausgabe und Verbindungsqualität. P1–P4 werden Xbox-Controller, ab P5 automatisch DualShock 4, weil Windows nur vier Xbox-Controller kennt.': 'Player slots, output and connection quality. P1–P4 become Xbox controllers, from P5 on DualShock 4, because Windows only supports four Xbox controllers.',
  'Plätze neu verteilen': 'Reassign slots', 'Alle pausieren': 'Pause all', 'Fortsetzen': 'Resume', 'Kabel & Dongle': 'Cable & dongle',
  'Bluetooth pausieren, wenn ein GameSir per Kabel oder Dongle steckt': 'Pause Bluetooth while a GameSir is connected by cable or dongle',
  'Verhindert doppelte Eingaben beim Wechsel. Für Koop mit zwei GameSir-Controllern ausschalten.': 'Prevents double input when switching. Turn off for co-op with two GameSir controllers.',
  'Doppelte Controller verhindern': 'Prevent duplicate controllers', 'Echten Controller vor Spielen verstecken': 'Hide the real controller from games',
  'Mit HidHide sehen Spiele und Steam nur noch den virtuellen Xbox-Controller. Beim Beenden der Bridge wird er wieder sichtbar.': 'With HidHide, games and Steam only see the virtual Xbox controller. It becomes visible again when the bridge quits.',
  'Läuft Steam oder ein Spiel schon, erkennt es die Änderung erst nach einem Neustart oder wenn du den Controller kurz aus- und wieder einschaltest. Solange das Verstecken an ist, findet auch GameSir Nexus den Controller nicht.': 'If Steam or a game is already running, it only notices the change after a restart or after you turn the controller off and on again. While hiding is on, GameSir Nexus can’t find the controller either.',
  'HidHide öffnen': 'Open HidHide', 'HidHide ist nicht installiert.': 'HidHide is not installed.',
  'Aktiv: Spiele sehen nur den virtuellen Controller.': 'Active: games only see the virtual controller.',
  'Aus: Spiele sehen beide Controller.': 'Off: games see both controllers.', 'Wartet auf den Controller.': 'Waiting for the controller.',
  'Kein GameSir per Kabel oder Dongle angeschlossen.': 'No GameSir connected by cable or dongle.',
  'Kein Bluetooth-Controller gefunden': 'No Bluetooth controller found',
  'Koppel den Controller in den Windows-Bluetooth-Einstellungen und schalte ihn ein.': 'Pair the controller in the Windows Bluetooth settings and turn it on.',
  'nicht unterstützt': 'not supported', 'Diesen Controller unterstützen Windows und Steam schon direkt.': 'Windows and Steam already support this controller directly.',
  'Für dieses Modell kennt die Bridge das Bluetooth-Format noch nicht.': 'The bridge doesn’t know this model’s Bluetooth format yet.',
  'Automatisch': 'Automatic', 'Xbox-Layout': 'Xbox layout', 'Xbox-Elite-Layout': 'Xbox Elite layout', 'PlayStation-Layout': 'PlayStation layout',
  'Nur die Darstellung in der 3D-Ansicht. Erkennung und Ausgabe ändern sich dadurch nicht.': 'Only affects the 3D view. Detection and output stay the same.',
  'DualShock 4 aktiv': 'DualShock 4 active', 'Xbox 360 aktiv': 'Xbox 360 active', 'Platz nach vorn': 'Move slot up',
  'Platz nach hinten': 'Move slot down', 'Ausgabe': 'Output', '3D-Modell': '3D model', 'aus': 'off', 'an': 'on',
  'Nur die Darstellung. Ein eigenes G7-Pro-Modell gibt es nicht, darum wird das Xbox-Modell mit gleicher Tastenanordnung gezeigt.': 'Display only. There is no dedicated G7 Pro model, so the Xbox model with the same button layout is shown.',
  'Diesen Controller pausieren': 'Pause this controller', 'Der virtuelle Controller wird entfernt, bis du fortsetzt.': 'The virtual controller is removed until you resume.',
  'Meldungen pro Sekunde': 'Reports per second', 'Ø Abstand': 'Avg. interval', 'Schwankung (Jitter)': 'Variation (jitter)',
  'Halber Meldungsabstand + Jitter + Bluetooth-Funkintervall (~3,75 ms) + Verarbeitung in PadRelay (~1 ms). Eine Schätzung, keine Messung.': 'Half the report interval + jitter + Bluetooth radio interval (~3.75 ms) + processing in PadRelay (~1 ms). An estimate, not a measurement.',
  'Geschätzte Verzögerung': 'Estimated latency',
  '– wie oft der Controller Daten schickt. Hoch und gleichmäßig ist gut.': '– how often the controller sends data. High and steady is good.',
  '– wie stark die Abstände schwanken. Niedrig ist gut.': '– how much the intervals vary. Low is good.',
  'Verlauf der letzten 60 Sekunden, links alt, rechts jetzt.': 'History of the last 60 seconds, oldest on the left, now on the right.',
  'Akkustand und Gyro: Der G7 Pro sendet beides über Bluetooth nicht (jede Meldung enthält nur Sticks, Tasten und Trigger). Dafür braucht es den Dongle oder das Kabel.': 'Battery level and gyro: the G7 Pro sends neither over Bluetooth (each report only contains sticks, buttons and triggers). That needs the dongle or the cable.',
  'Spielername, Farbe und Platz': 'Player name, color and slot', 'Spielername': 'Player name', 'Standardfarbe': 'Default color',
  'Erst verbinden, dann gibt es einen Platz.': 'Connect it first, then it gets a slot.', 'Aktueller Platz': 'Current slot',
  'Spieler und Platz': 'Player and slot', 'Farbe': 'Color', 'Platz (tauscht mit dem Controller dort)': 'Slot (swaps with the controller there)',
  // settings
  'Start, Aufnahme-Aktionen und Darstellung.': 'Startup, capture actions and display.', 'Start': 'Startup',
  'Die Bridge läuft unten rechts im Infobereich weiter, wenn du dieses Fenster schließt.': 'The bridge keeps running in the notification area (bottom right) when you close this window.',
  'Mit Windows starten': 'Start with Windows', 'Startet unsichtbar im Infobereich.': 'Starts hidden in the notification area.',
  'Aufnahmen': 'Captures', 'Screenshot, Clip und Aufnahme nutzen die Xbox Game Bar von Windows.': 'Screenshot, clip and recording use the Xbox Game Bar built into Windows.',
  '„Letzte Sekunden speichern“ braucht die Hintergrundaufnahme. Die Länge (z. B. 30 Sekunden oder 1 Minute) stellst du in Windows ein.': '“Save last seconds” needs background recording. You set its length (e.g. 30 seconds or 1 minute) in Windows.',
  'Aufnahme-Einstellungen öffnen': 'Open capture settings', 'Screenshot testen': 'Test screenshot',
  'Xbox-Taste & Game Bar': 'Xbox button & Game Bar', 'Die Xbox-Taste öffnet die Game Bar. Zum Schließen drückst du die': 'The Xbox button opens the Game Bar. To close it, press the',
  'Xbox-Taste noch einmal': 'Xbox button again', '. Das klappt immer, auch wenn B dort nichts tut.': '. This always works, even when B does nothing there.',
  'Darstellung': 'Display',
  'Die 3D-Ansicht rechnet nur, wenn sich etwas ändert, und pausiert, sobald das Fenster im Hintergrund ist.': 'The 3D view only renders when something changes and pauses while the window is in the background.',
  'Für schwächere PCs. Ohne 3D.': 'For weaker PCs. No 3D.', 'Über': 'About', 'Einstellungsordner': 'Settings folder',
  'Bridge beenden': 'Quit bridge', 'Wirklich beenden?': 'Really quit?', '3D-Ansicht': '3D view',
  'nicht verfügbar (2D wird genutzt)': 'not available (using 2D)', 'aus (2D)': 'off (2D)', '(Vorschau ohne Dienst)': '(preview without service)',
  'Sprache': 'Language', 'Sprache der Oberfläche und des Tray-Menüs.': 'Language of the window and the tray menu.',
  'Einblendung im Spiel': 'Popup in games', 'Ein kleiner Hinweis am Bildschirmrand, der nach zwei Sekunden verschwindet.': 'A small note at the edge of the screen that disappears after two seconds.',
  'Einblendungen zeigen': 'Show popups', 'Klappt im Fenster- und im randlosen Modus. Im exklusiven Vollbild lässt Windows keine Einblendung zu.': 'Works in windowed and borderless mode. In exclusive fullscreen Windows allows no popups.',
  'Profilwechsel': 'Profile changes', 'Controller verbunden oder getrennt': 'Controller connected or disconnected',
  'Pause, Desktop-Maus und neue Versionen': 'Pause, desktop mouse and new versions', 'Position': 'Position', 'Ausprobieren': 'Try it',
  'Oben links': 'Top left', 'Oben Mitte': 'Top center', 'Oben rechts': 'Top right', 'Unten links': 'Bottom left', 'Unten Mitte': 'Bottom center', 'Unten rechts': 'Bottom right',
  'Farbthema': 'Color theme', 'Graphit': 'Graphite', 'Türkis': 'Turquoise', 'Smaragd': 'Emerald', 'Violett': 'Violet', 'OLED-Schwarz': 'OLED black',
  'Neue Versionen': 'New versions', 'Einmal am Tag nach neuen Versionen suchen': 'Look for new versions once a day',
  'Fragt dafür bei GitHub nach. Ohne diesen Schalter geht PadRelay nie von selbst ins Internet. Installiert wird nichts automatisch.': 'Asks GitHub for this. Without this switch PadRelay never goes online by itself. Nothing is installed automatically.',
  'Jetzt suchen': 'Check now', 'Download-Seite öffnen': 'Open download page', 'Suche läuft …': 'Checking …', 'Du hast die neueste Version.': 'You have the latest version.',
  'Die Suche hat nicht geklappt. Bist du online?': 'The check failed. Are you online?', 'Noch nicht gesucht.': 'Not checked yet.',
  // picker, controller navigation, misc
  'Tippen zum Suchen …': 'Type to search …', 'Nichts gefunden': 'Nothing found',
  'Controller-Bedienung …': 'Controller navigation …', 'Controller-Bedienung beenden …': 'Exiting controller navigation …',
  'Controller-Bedienung': 'Controller navigation', 'Steuerkreuz: bewegen': 'D-pad: move', 'wählen': 'select', 'zurück': 'back',
  'Seite': 'page', 'beenden': 'exit', 'Verbindung zur Bridge getrennt': 'Connection to the bridge lost',
  'Der Hintergrunddienst wurde beendet. Starte die App neu.': 'The background service has stopped. Restart the app.',
};

// texts with a variable part: [German pattern, English replacement]
const PATTERNS = [
  [/^(\d+) Controller verbunden$/, '$1 controllers connected'],
  [/^Taste (\d+)$/, 'Key $1'],
  [/^(\d+) Spiel$/, '$1 game'], [/^(\d+) Spiele$/, '$1 games'],
  [/^(\d+) Apps und Spiele gefunden$/, '$1 apps and games found'],
  [/^Erkannt: (\d+) GameSir-Gerät per Kabel\/Dongle\.$/, 'Detected: $1 GameSir device(s) via cable/dongle.'],
  [/^Profil „(.*)“ wird bearbeitet$/, 'Editing profile “$1”'],
  [/^Tastatur für „(.*)“$/, 'Keyboard for “$1”'],
  [/^Jetzt aktiv: (.*) \(wegen (.*)\)$/, (m, a, b) => `Active now: ${word(a)} (because of ${b})`],
  [/^Platz (P\d+|keiner): Name, Farbe und Platz ändern$/, (m, a) => `Slot ${a === 'keiner' ? 'none' : a}: change name, color and slot`],
  [/^Mit (.*) tauschen$/, 'Swap with $1'],
  [/^Wie Ebene 1 \((.*)\)$/, 'Same as layer 1 ($1)'],
  [/^1 Schritt · (.*)$/, '1 step · $1'], [/^(\d+) Schritte · (.*)$/, '$1 steps · $2'],
  [/^Umbelegte Tasten: (\d+)$/, 'Remapped buttons: $1'], [/^Belegungen auf Ebene 2: (\d+)$/, 'Mappings on layer 2: $1'],
  [/^Tasten mit Turbo: (\d+)$/, 'Buttons with turbo: $1'], [/^Makros: (\d+)$/, 'Macros: $1'],
  [/^Profil „(.*)“ übernehmen\?$/, 'Add profile “$1”?'], [/^Profil „(.*)“ hinzugefügt$/, 'Profile “$1” added'],
  [/^Für „(.*)“ übernommen$/, 'Applied to “$1”'],
  [/^(\d+) von (\d+) geprüft\. Drück jede Taste einmal, LT und RT ganz durch\.$/, '$1 of $2 checked. Press every button once, LT and RT all the way.'],
  [/^Sticks nicht berühren … (\d+)$/, 'Don’t touch the sticks … $1'],
  [/^Version (\S+) ist da$/, 'Version $1 is out'], [/^Version (\S+) ist da\. Du hast (\S+)\.$/, 'Version $1 is out. You have $2.'],
  [/^Automatisch: (.*) \((.*)\)$/, (m, a, b) => `Automatic: ${a} (${word(b)})`],
];
// German prefix -> English prefix; the rest is a name and only translated if it is a UI word itself
const PREFIX = [
  ['Tastatur: ', 'Keyboard: '], ['Spielprofil: ', 'Game profile: '], ['Vordergrund: ', 'Foreground: '], ['Jetzt aktiv: ', 'Active now: '],
  ['Profil: ', 'Profile: '], ['Makro: ', 'Macro: '], ['Turbo für ', 'Turbo for '], ['Gespeichert: ', 'Saved: '], ['Ziel für ', 'Target for '], ['Profil für ', 'Profile for '], ['Farbe ', 'Color '],
  ['Kann nicht geöffnet werden: ', 'Can’t be opened: '],
  ['Virtueller Controller konnte nicht erstellt werden (ViGEmBus fehlt?): ', 'Couldn’t create the virtual controller (ViGEmBus missing?): '],
];
const SEPARATORS = [' · ', ' + ', ' – ', ' → '];
const GERMANISH = /[äöüÄÖÜß]|\b(der|die|das|und|nicht|kein|keine|mit|wird|ist|für|auf|oder|dein|Taste|Profil|Spiel|Spiele|gedrückt)\b/;

let lang = 'de';
const missing = new Set();
const word = s => EN[s] ?? s;

function core(s) {
  if (EN[s] !== undefined) return EN[s];
  for (const [re, to] of PATTERNS) if (re.test(s)) return s.replace(re, to);
  for (const [de, en] of PREFIX) if (s.startsWith(de) && s.length > de.length) return en + split(s.slice(de.length), false);
  const r = split(s, true);
  if (r === s && GERMANISH.test(s)) missing.add(s);
  return r;
}
// composite texts like "Xbox 360 · P1 · Pausiert": translate the pieces
function split(s, deep) {
  if (EN[s] !== undefined) return EN[s];
  for (const sep of SEPARATORS) {
    if (!s.includes(sep)) continue;
    const parts = s.split(sep), out = parts.map(p => (deep ? core(p) : word(p)));
    if (out.some((p, i) => p !== parts[i])) return out.join(sep);
  }
  return s;
}

/** Translate a German UI text into the current language (keeps surrounding white space). */
export function t(s) {
  if (lang === 'de' || typeof s !== 'string' || !/[A-Za-zÄÖÜäöüß]/.test(s)) return s;
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s);
  return m[1] + core(m[2]) + m[3];
}

// ---- DOM: remember the German source of every text node / attribute we change ----
const textSrc = new WeakMap();     // Text -> { src, out }
const attrSrc = new WeakMap();     // Element -> { attr: { src, out } }
const ATTRS = ['title', 'placeholder', 'aria-label'];

function doText(n) {
  const rec = textSrc.get(n);
  const cur = n.data;
  const src = rec && cur === rec.out ? rec.src : cur;
  if (lang === 'de' && !rec) return;
  const out = t(src);
  if (out === src && lang === 'de') { textSrc.delete(n); if (cur !== src) n.data = src; return; }
  textSrc.set(n, { src, out });
  if (cur !== out) n.data = out;
}
function doAttr(el, a) {
  const v = el.getAttribute(a);
  if (v == null) return;
  let recs = attrSrc.get(el);
  const rec = recs?.[a];
  if (lang === 'de' && !rec) return;
  const src = rec && v === rec.out ? rec.src : v;
  const out = t(src);
  if (!recs) attrSrc.set(el, recs = {});
  recs[a] = { src, out };
  if (v !== out) el.setAttribute(a, out);
}
function walk(root) {
  if (root.nodeType === 3) { if (!skip(root.parentNode)) doText(root); return; }
  if (root.nodeType !== 1 || skip(root)) return;
  for (const a of ATTRS) if (root.hasAttribute(a)) doAttr(root, a);
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
    { acceptNode: n => (n.nodeType === 1 && skip(n) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
  let n;
  while ((n = tw.nextNode())) {
    if (n.nodeType === 3) doText(n);
    else for (const a of ATTRS) if (n.hasAttribute(a)) doAttr(n, a);
  }
}
// user data that must never be "translated": inputs, code, and anything marked translate="no"
const skip = el => !el || el.nodeType !== 1 || /^(SCRIPT|STYLE|TEXTAREA|CODE)$/.test(el.tagName) || el.closest('[translate="no"]');

const obs = new MutationObserver(list => {
  for (const m of list) {
    if (m.type === 'characterData') { if (!skip(m.target.parentNode)) doText(m.target); }
    else if (m.type === 'attributes') { if (!skip(m.target)) doAttr(m.target, m.attributeName); }
    else for (const n of m.addedNodes) walk(n);
  }
});

export function setLang(l) {
  lang = l === 'en' ? 'en' : 'de';
  document.documentElement.lang = lang;
  try { localStorage.setItem('padrelay.lang', lang); } catch { /* storage off */ }
  walk(document.body);
}
export const getLang = () => lang;

export function initLang() {
  let l = null;
  try { l = localStorage.getItem('padrelay.lang'); } catch { /* storage off */ }
  setLang(l || ((navigator.language || 'de').toLowerCase().startsWith('de') ? 'de' : 'en'));
  obs.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}
window.__i18nMissing = missing;
