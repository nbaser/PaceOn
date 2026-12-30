title: Automatische Tests für Kennzahlen und Import einführen
labels: tech, prio-1, size-M
milestone: 2 – Verlässliche Zahlen

## Story
Als Entwickler möchte ich die Berechnungen automatisch prüfen, damit Änderungen keine falschen Trainingswerte erzeugen.

## Akzeptanzkriterien
- [ ] `npm test` führt die Tests mit Vitest aus
- [ ] Abgedeckt sind NP, IF, TSS, TRIMP, Entkopplung, Power-Kurve, CTL/ATL/TSB, Pace und Koppeleinheiten
- [ ] Randfälle sind enthalten: leere Zeitreihe, fehlende HF, fehlende Leistung, sehr kurze Einheit
- [ ] Testdaten sind künstlich oder enthalten weder GPS noch persönliche Werte
- [ ] Der Deploy-Workflow bricht bei fehlgeschlagenen Tests ab

## Technische Hinweise
- Die Definition der Entkopplung prüfen: `efficiency.js` teilt durch die zweite Hälfte, verbreitet ist die erste. Ergebnis festhalten und einheitlich umsetzen.
