title: Spike: Sync-Weg Amazfit → Zepp → Intervals.icu mit echtem Konto prüfen
labels: spike, sync, prio-1, size-S
milestone: 1 – Automatischer Sync

## Story
Als Athlet möchte ich wissen, ob meine Einheiten vollständig über Intervals.icu ankommen, damit wir den Sync nicht auf einer falschen Annahme bauen.

## Hintergrund
Zepp bietet keinen direkten Zugriff für PaceOn. Intervals.icu bindet Zepp aber offiziell an und stellt die Originaldateien per API bereit. Die API erlaubt Aufrufe direkt aus dem Browser (CORS geprüft), ein eigener Server ist also nicht nötig.

## Aufgaben
- [ ] Konto bei Intervals.icu anlegen und dort unter „Settings → Connections“ Amazfit (Zepp) verbinden
- [ ] Ältere Einheiten über „Download old data“ nachladen
- [ ] Je einen Lauf, eine Radfahrt und eine Koppeleinheit über `GET /api/v1/activity/{id}/file` herunterladen
- [ ] Mit den manuell aus Zepp exportierten Dateien vergleichen

## Zu klärende Fragen
- [ ] Kommt FIT, TCX oder ZIP an? (Die Forum-Angaben sind widersprüchlich.)
- [ ] Sind HF, Leistung, Kadenz, GPS und Runden vollständig?
- [ ] Wird eine Koppeleinheit in mehrere Aktivitäten zerlegt? Liefert jede davon die ganze Datei?
- [ ] Stimmt die Startzeit sekundengenau mit dem manuellen Export überein?
- [ ] Wie lange dauert es vom Speichern auf der Uhr bis zur Verfügbarkeit?

## Akzeptanzkriterien
- [ ] Alle Fragen sind in diesem Issue beantwortet, ohne persönliche Daten, API-Key oder GPS-Dateien anzuhängen
- [ ] Es gibt eine klare Entscheidung: Weg umsetzen oder auf den Ordner-Import ausweichen
- [ ] Bewusst entschieden ist, ob Trainingsdaten zusätzlich bei Intervals.icu liegen dürfen
