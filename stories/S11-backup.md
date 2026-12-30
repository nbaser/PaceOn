title: Daten sichern und wiederherstellen
labels: enhancement, daten, prio-1, size-S
milestone: 2 – Verlässliche Zahlen

## Story
Als Athlet möchte ich meine Daten sichern, damit sie beim Leeren des Browsers oder Gerätewechsel nicht verloren gehen.

## Akzeptanzkriterien
- [ ] „Backup herunterladen“ erzeugt eine Datei mit Datum im Namen
- [ ] Enthalten sind Einheiten, Athletenwerte und Format-Version, aber nicht der API-Key
- [ ] Vor dem Wiederherstellen zeigt die App Anzahl und Zeitraum der Einheiten und fragt nach
- [ ] Wählbar sind „Zusammenführen“ (Standard) und „Ersetzen“
- [ ] Eine beschädigte oder fremde Datei verändert keine vorhandenen Daten
- [ ] Die App erinnert nach 30 Tagen ohne Backup dezent daran
- [ ] Ein Hinweis erklärt, dass die Datei Gesundheits- und Standortdaten enthalten kann

## Technische Hinweise
- `exportAllSessions` und `importSessions` existieren in `src/store/db.js`, sind aber nicht angebunden
- `importSessions` löscht vor dem Einfügen ohne Transaktion. Bei einem Fehler wären alle Daten weg, daher in eine Dexie-Transaktion packen.
- Dateien werden groß, daher komprimieren (`CompressionStream`)
