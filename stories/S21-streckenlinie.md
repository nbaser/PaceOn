title: Strecke ohne externen Kartendienst anzeigen
labels: enhancement, auswertung, prio-3, size-S
milestone: 4 – Planung

## Story
Als Athlet möchte ich die Form meiner Strecke sehen, ohne meinen Standort an einen Kartendienst zu geben.

## Akzeptanzkriterien
- [ ] Die Detailansicht zeigt die Strecke als Linie mit Start und Ziel
- [ ] Die Linie ist nach HF, Pace oder Leistung einfärbbar
- [ ] Beim Überfahren des Verlaufsdiagramms erscheint die Position auf der Strecke
- [ ] Es gehen keine Standortdaten nach außen
- [ ] Indoor-Einheiten ohne GPS zeigen den Bereich nicht

## Technische Hinweise
- Als SVG zeichnen und den Breitengrad bei der Skalierung berücksichtigen, sonst wirkt die Strecke verzerrt

## Abhängigkeiten
- {{S10}}
- {{S13}}
