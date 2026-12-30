title: Duplikate und Koppeleinheiten quellenübergreifend erkennen
labels: enhancement, sync, prio-1, size-M
milestone: 1 – Automatischer Sync

## Story
Als Athlet möchte ich Upload und Sync mischen können, ohne doppelte Einheiten oder zerrissene Koppeleinheiten zu bekommen.

## Hintergrund
Duplikate werden heute nur bei exakt gleicher Startzeit erkannt. Koppeleinheiten hängen am gemeinsamen Dateinamen (`src/metrics/brick.js`). Liefert der Sync Rad und Lauf getrennt, würde der Brick-Tab sie nicht mehr erkennen.

## Akzeptanzkriterien
- [ ] Gleiche Sportart und höchstens 60 Sekunden Abweichung beim Start gelten als dieselbe Einheit
- [ ] Eine manuell importierte Einheit erscheint nach dem Sync nicht doppelt, auch nicht umgekehrt
- [ ] Rad und Lauf aus getrennten Dateien gelten als Koppeleinheit, wenn der Lauf höchstens 15 Minuten nach dem Rad beginnt
- [ ] Koppeleinheiten aus einer gemeinsamen Datei werden weiterhin erkannt
- [ ] Zwei Läufe am selben Tag bleiben zwei Einheiten
- [ ] Alle Fälle sind durch Tests mit künstlichen Daten abgedeckt

## Abhängigkeiten
- {{S03}}
