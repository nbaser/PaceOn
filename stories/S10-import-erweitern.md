title: Runden, GPS, Schrittlänge und Laufleistung beim Import speichern
labels: tech, prio-1, size-M
milestone: 2 – Verlässliche Zahlen

## Story
Als Athlet möchte ich, dass alle nützlichen Daten meiner Uhr erhalten bleiben, damit spätere Auswertungen auch alte Einheiten umfassen.

## Ist-Zustand
Die FIT-Dateien enthalten diese Werte, aber `src/parsing/normalize.js` verwirft Runden, GPS und Schrittlänge. Laufleistung wird gespeichert, aber nicht ausgewertet. Erneutes Hochladen hilft nicht, weil die Einheit als Duplikat gilt.

## Akzeptanzkriterien
- [ ] Runden werden mit Startzeit, Dauer, Distanz und Ø-HF gespeichert
- [ ] GPS-Position und Schrittlänge werden je Messpunkt gespeichert
- [ ] Laufleistung wird als geschätzt gekennzeichnet und nie mit Radleistung vermischt
- [ ] Jede Einheit trägt eine Import-Version
- [ ] Erneuter Upload oder Sync aktualisiert Einheiten mit älterer Version und meldet „aktualisiert“ statt „übersprungen“
- [ ] Notizen und andere eigene Eingaben überleben die Aktualisierung
- [ ] Bestehende Daten bleiben ohne Neuimport lesbar

## Technische Hinweise
- Am besten vor dem ersten großen Sync umsetzen, dann ist nur ein Import nötig
- Dexie-Schema auf Version 2 heben
