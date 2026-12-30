title: FTP-Realitätscheck an tatsächlichen Werten ausrichten
labels: bug, prio-1, size-S
milestone: 2 – Verlässliche Zahlen

## Story
Als Athlet möchte ich einen FTP-Hinweis, der zu meinen Daten passt, damit ich meine Zonen nicht falsch einstelle.

## Ist-Zustand
Der Text in `src/components/Cycling.jsx` behauptet immer, die FTP liege über dem eingestellten Wert, auch wenn die Daten das Gegenteil zeigen.

## Akzeptanzkriterien
- [ ] Vorschlag = 95 % der besten 20-Minuten-Leistung der letzten 90 Tage
- [ ] Liegt der Vorschlag mehr als 3 % über der FTP, empfiehlt die App eine Erhöhung
- [ ] Liegt er innerhalb von ±3 %, bestätigt die App den Wert
- [ ] Liegt er darunter, erklärt die App, dass dies nur ein Hinweis ist, weil lockere Fahrten keine Maximalleistung zeigen
- [ ] „Vorschlag übernehmen“ ändert die FTP erst nach Klick und berechnet alles neu
- [ ] Ohne passende Fahrt erscheint ein Hinweis statt einer Empfehlung
- [ ] Der beste Wert nennt Datum und Einheit
