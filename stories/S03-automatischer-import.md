title: Neue Einheiten beim Öffnen automatisch importieren
labels: enhancement, sync, prio-1, size-L
milestone: 1 – Automatischer Sync

## Story
Als Athlet möchte ich PaceOn nur öffnen müssen, um meine neuesten Einheiten zu sehen, damit das manuelle Importieren entfällt.

## Akzeptanzkriterien
- [ ] Bei bestehender Verbindung startet der Abgleich beim Öffnen der App, höchstens alle 15 Minuten
- [ ] Ein Button „Jetzt synchronisieren“ startet ihn jederzeit manuell
- [ ] Sichtbar sind Zeitpunkt des letzten Syncs, laufender Fortschritt und Anzahl neuer Einheiten
- [ ] Beim ersten Sync ist der Startzeitpunkt wählbar (Standard: 90 Tage)
- [ ] Bereits importierte Einheiten werden nicht erneut heruntergeladen
- [ ] Scheitert eine Einheit, laufen die übrigen weiter; die fehlgeschlagene wird beim nächsten Mal erneut versucht
- [ ] Offline bleibt die App voll nutzbar und zeigt nur einen dezenten Hinweis
- [ ] Nicht unterstützte Sportarten werden übersprungen, ohne den Sync abzubrechen
- [ ] Der manuelle Datei-Upload funktioniert weiter

## Technische Hinweise
- Liste: `GET /api/v1/athlete/0/activities?oldest=…`, Datei: `GET /api/v1/activity/{id}/file`
- Nur Aktivitäten mit `source: ZEPP` oder `UPLOAD` laden. Von Strava stammende liefert die API nur als leere Hülle.
- Zeitraum ab letztem Sync minus 7 Tage abfragen, damit verspätete Uploads nicht verloren gehen
- Inhalt an den ersten Bytes erkennen: gzip (`1f 8b`), ZIP (`PK`) oder FIT. Der Browser kann gzip bereits selbst entpackt haben.
- `extractSessionsFromFile` in Funktionen für Buffer und Datei aufteilen, damit Upload und Sync denselben Parser nutzen
- Neue Dexie-Tabelle für Sync-Status je Aktivitäts-ID; Downloads nacheinander, bei HTTP 429 später erneut versuchen
- Falls {{S01}} TCX ergibt, ist ein TCX-Parser als eigene Story nötig

## Nicht enthalten
- Sync bei geschlossener App. Dafür wäre ein Server nötig.

## Abhängigkeiten
- {{S01}}
- {{S02}}
