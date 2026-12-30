title: Intervals.icu in den Einstellungen verbinden
labels: enhancement, sync, prio-1, size-M
milestone: 1 – Automatischer Sync

## Story
Als Athlet möchte ich PaceOn einmalig mit Intervals.icu verbinden, damit neue Einheiten ohne Dateiexport ankommen.

## Akzeptanzkriterien
- [ ] In den Einstellungen gibt es einen Bereich „Automatischer Sync“ mit kurzer Anleitung und Feld für den API-Key
- [ ] „Verbindung testen“ meldet Erfolg, ungültigen Key und fehlende Internetverbindung jeweils verständlich
- [ ] Der Key wird verdeckt angezeigt und nur lokal im Browser gespeichert
- [ ] „Verbindung trennen“ löscht den Key; importierte Einheiten bleiben erhalten
- [ ] Vor dem Verbinden steht ein Hinweis, dass die Trainingsdaten dann auch bei Intervals.icu liegen
- [ ] Ohne Verbindung macht die App weiterhin keine externen Aufrufe
- [ ] README und Footer („Rein lokal, kein Server“) beschreiben das neue Verhalten korrekt

## Technische Hinweise
- Neues Modul `src/sync/intervals.js`, UI in `src/components/Settings.jsx`
- Anmeldung per Basic Auth: Benutzername `API_KEY`, Passwort ist der Key; Athleten-ID `0` steht für den Key-Inhaber
- Test-Aufruf: `GET https://intervals.icu/api/v1/athlete/0/activities?oldest=<heute>`
- Der Key darf nie in URL, Logs, Backup oder Repo landen
- Risiko: Browser-Speicher gilt für die gesamte Origin. Alle GitHub-Pages-Projekte unter derselben `github.io`-Domain können ihn lesen. Eine eigene Domain vermeidet das.

## Abhängigkeiten
- {{S01}}
