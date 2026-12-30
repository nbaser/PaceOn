title: Gemeinsame Belastungsskala für Rad und Lauf
labels: bug, prio-1, size-M
milestone: 2 – Verlässliche Zahlen

## Story
Als Duathlet möchte ich Rad- und Laufbelastung vergleichen können, damit Fitness und Form stimmen.

## Ist-Zustand
TSS (Rad) und TRIMP (Lauf) werden addiert, obwohl die Skalen verschieden sind. Radfahrten ohne Leistungsmesser zählen mit 0.

## Akzeptanzkriterien
- [ ] In den Einstellungen ist die Schwellen-HF editierbar; vorbelegt mit 90 % der Max-HF und als Schätzung gekennzeichnet
- [ ] Eine Stunde an der Schwelle ergibt für beide Sportarten rund 100 Punkte
- [ ] Radfahrten mit Leistung nutzen weiter TSS
- [ ] Läufe und Radfahrten ohne Leistung nutzen den HF-basierten Wert
- [ ] Ohne HF und Leistung erscheint „keine Belastung berechenbar“ statt stillschweigend 0
- [ ] Die Oberfläche nennt je Einheit die verwendete Methode
- [ ] Schwellen-HF muss zwischen Ruhe- und Max-HF liegen, sonst wird nicht gespeichert

## Technische Hinweise
- `hrTSS = TRIMP(Einheit) / TRIMP(60 min an Schwellen-HF) × 100`
- `loadValue` in `src/metrics/deriveSession.js`; Beschriftungen in Übersicht und Brick-Tab anpassen

## Abhängigkeiten
- {{S06}}
