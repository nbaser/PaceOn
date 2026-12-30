title: Fitness, Ermüdung und Form bis zum heutigen Tag berechnen
labels: bug, prio-1, size-S
milestone: 2 – Verlässliche Zahlen

## Story
Als Athlet möchte ich meine heutige Form sehen, damit ich richtig entscheide, ob ich trainiere oder pausiere.

## Ist-Zustand
`computePMC` in `src/metrics/load.js` endet am letzten Trainingstag. Nach einer Pause zeigt die App weiter die alte Ermüdung.

## Akzeptanzkriterien
- [ ] CTL, ATL und TSB laufen bis heute; Ruhetage zählen mit Load 0
- [ ] Nach 14 Tagen Pause ist die Ermüdung deutlich niedriger als am letzten Trainingstag
- [ ] Die Kacheln und das Diagramm zeigen denselben letzten Tag
- [ ] Ohne Einheiten bleibt der bisherige Leerzustand
- [ ] Einheiten werden dem lokalen Kalendertag zugeordnet, nicht dem UTC-Tag; ein Training um 00:30 Uhr liegt am richtigen Tag
- [ ] Bei unter 42 Tagen Historie weist die App darauf hin, dass der Fitnesswert noch nicht belastbar ist

## Technische Hinweise
- „Heute“ als Parameter an `computePMC` übergeben, damit es testbar ist
- `date` wird in `normalize.js` aus dem UTC-Zeitstempel geschnitten. Besser beim Ableiten aus `startTime` bestimmen, dann sind auch Bestandsdaten korrigiert.
