title: Detailansicht einer Einheit
labels: enhancement, auswertung, prio-1, size-L
milestone: 3 – Auswertung

## Story
Als Athlet möchte ich den Verlauf einer Einheit sehen, damit ich verstehe, wann sie zu hart oder ungleichmäßig war.

## Akzeptanzkriterien
- [ ] Klick auf eine Einheit in der Liste öffnet die Ansicht; „Zurück“ erhält Filter und Position
- [ ] Kopfbereich mit allen Kennzahlen der Sportart
- [ ] Verlauf von HF und Höhe, dazu Leistung (Rad) oder Pace (Lauf)
- [ ] Kurven lassen sich ein- und ausblenden; der Tooltip zeigt alle Werte zum selben Zeitpunkt
- [ ] Zonenverteilung nach HF und beim Rad zusätzlich nach Leistung
- [ ] Beide Hälften für die Entkopplung sind im Diagramm markiert
- [ ] Fehlende Daten werden als Lücke gezeigt, nicht als 0
- [ ] Eine dreistündige Einheit öffnet in unter einer Sekunde

## Technische Hinweise
- Zeitreihen liegen schon in `records`; für das Diagramm auf etwa 500 Punkte reduzieren
- Pace über 15–30 Sekunden glätten, da sie sonst stark springt

## Abhängigkeiten
- {{S12}}
