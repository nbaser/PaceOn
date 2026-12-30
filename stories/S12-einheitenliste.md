title: Einheitenliste mit Filter und Löschen
labels: enhancement, auswertung, prio-1, size-M
milestone: 3 – Auswertung

## Story
Als Athlet möchte ich alle Einheiten in einer Liste sehen, damit ich sie finde und fehlerhafte entfernen kann.

## Akzeptanzkriterien
- [ ] Neuer Tab „Einheiten“, neueste zuerst
- [ ] Je Zeile: Datum, Sportart, Dauer, Distanz, Ø-HF, Belastung sowie Pace oder NP
- [ ] Filter nach Sportart und Zeitraum
- [ ] Löschen erst nach Rückfrage; alle Kennzahlen aktualisieren sich sofort
- [ ] Gelöschte Einheiten kommen beim nächsten Sync nicht zurück, lassen sich aber per manuellem Upload wieder hinzufügen
- [ ] Auf 375 px Breite ohne horizontales Scrollen nutzbar
- [ ] Mit 500 Einheiten bleibt die Liste flüssig

## Technische Hinweise
- `deleteSession` existiert bereits in `src/store/db.js`
- Gelöschte Startzeiten merken und im Sync berücksichtigen
