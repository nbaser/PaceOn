# Trainingsanalyse

Eine lokale Web-App zur Analyse von Rennrad-, Lauf- und Krafttrainings aus
Amazfit/Zepp-FIT-Dateien. Fokus: Grundlagenaufbau (Base Training). Kein
eigenes Backend: Auswertung und Speicherung laufen im Browser (IndexedDB).
Optional lässt sich die App mit Intervals.icu verbinden, siehe unten.

Siehe [files/PROJEKT-SPEC.md](files/PROJEKT-SPEC.md) für die vollständige
fachliche Spezifikation (Metrik-Definitionen, FIT-Eigenheiten etc.).

## Schnellstart

```bash
npm install
npm run dev
```

Dann im Browser `http://localhost:5173` öffnen und FIT-Dateien per Drag & Drop
hochladen. Eigene Dateien gehören nicht ins Repo: Sie enthalten GPS- und
Gesundheitsdaten, `testdata/` und `*.fit` sind deshalb ausgeschlossen.

Production-Build:

```bash
npm run build      # erzeugt /dist
npm run preview    # /dist lokal ausliefern (fester Port 4173)
```

Tests (laufen auch vor jedem Deploy):

```bash
npm test
```

## Als App installieren (Chrome, macOS)

Die App ist eine installierbare PWA (Web App Manifest + Service Worker via
`vite-plugin-pwa`). Einmal gebaut und über `npm run preview` ausgeliefert,
lässt sie sich in Chrome als eigenständige App installieren:

1. `npm run build && npm run preview` ausführen.
2. `http://localhost:4173` in Chrome öffnen.
3. Auf das Installieren-Symbol in der Adressleiste klicken (oder Chrome-Menü
   → "Trainingsanalyse installieren").
4. Die App startet danach als eigenes Fenster und legt ein Icon im Launchpad
   an (von dort aus ins Dock ziehbar).

Der Service Worker cached alle Assets beim ersten Laden, danach funktioniert
die installierte App auch ohne laufenden `preview`-Server offline weiter.
Nach Code-Änderungen einmal neu bauen und bei laufendem Server die App neu
öffnen, damit der Service Worker (`registerType: 'autoUpdate'`) den Cache
aktualisiert.

## Funktionen (MVP)

- **FIT-Upload** — Button oder Drag & Drop irgendwo im Fenster, mehrere
  Dateien gleichzeitig
- **Parsing im Browser** — `fit-file-parser` v5, inkl. Behandlung aller
  bekannten Zepp/Amazfit-Eigenheiten (gerundete `avg_speed`, halbierte
  Lauf-Kadenz, fehlende Rad-Kadenz, fehlende `normalized_power`,
  Duathlon-`transition`-Sessions)
- **Lokale Speicherung** — Dexie/IndexedDB, Duplikat-Erkennung über
  Sportart und Startzeit (Toleranz 60 Sekunden). Die Original-FIT-Dateien werden
  mitgespeichert; ändert ein Update das Import-Format, liest die App sie beim Start neu ein
- **Übersicht** — Fitness, Ermüdung und Form (CTL/ATL/TSB) bis heute, Umfang je
  Woche und Monat, Hinweis bei zu schneller Steigerung
- **Einheiten** — Liste mit Filter und Löschen, Detailansicht mit Verlauf von
  HF, Leistung oder Pace und Höhe
- **Einordnung je Einheit** — Vergleich bei gleicher Herzfrequenz mit den 42 Tagen
  davor, Bestwerte mit Rang über 90 Tage, steigungsbereinigte Pace, Abschnitte
- **Strecke** — als Linie nach HF, Pace oder Leistung eingefärbt, mit Kilometerpunkten,
  Maßstab und Höhenprofil, ohne Kartendienst; die neueste Strecke kompakt in der Übersicht
- **Trends** — Pace bzw. Leistung bei gleicher Herzfrequenz, Leistungskurve im
  Zeitvergleich, FTP-Verlauf mit Ausblick, Anteil lockeres und hartes Training
- **Wochenausblick** — passende Belastung für die laufende Woche als Faustregel
- **Rennrad, Laufen, Brick** — Auswertungen je Sportart; Rad und Lauf gelten als
  Koppeleinheit, wenn der Lauf höchstens 15 Minuten nach dem Rad beginnt
- **Krafttraining** — eigener Bereich mit Sätzen je Woche, bewegtem Gewicht, Satzpausen und
  erkannten Übungen; in der Detailansicht jeder Satz mit Wiederholungen, Gewicht, Dauer und Pause
- **Gemeinsame Belastungsskala** — 100 Punkte = eine Stunde an der Schwelle, aus
  der Leistung (TSS) oder der Herzfrequenz (hrTSS)
- **Datensicherung** — Backup (Einheiten, FIT-Dateien, Körperwerte, Athletenwerte) herunterladen, zusammenführen oder ersetzen
- **Körperwerte** — Gewicht, Körperfett, Muskel- und Wasseranteil in der Übersicht
  eintragen und als Linien verfolgen, ein Eintrag je Tag; voreingestellt ist heute, frühere
  Tage lassen sich nachtragen
- **Einstellungen** — eigene Seite mit Geburtsdatum (Alter), Geschlecht und Gewicht sowie
  FTP, Max-HF, Ruhe-HF und Schwellen-HF mit „gültig ab“-Datum; jede Einheit wird mit den
  Werten ihres Tages berechnet
- **Das ist neu** — Release Notes aller Versionen, eigene Seite, erreichbar über den Button
  oben rechts; nach einem Update erscheint einmalig ein Hinweisfenster
- **FTP-Realitätscheck** — vergleicht die FTP mit der besten 20-Minuten-Leistung
  der letzten 90 Tage

## Krafttraining: was die FIT-Dateien liefern

Geprüft an einer Zepp-Datei, geladen über Intervals.icu:

| Daten | Verwendung |
| --- | --- |
| Sätze mit Beginn, Dauer, Wiederholungen und Gewicht | Satzliste, bewegtes Gewicht (Wiederholungen × Gewicht), Pausen |
| Übungskategorie | nur, wenn die Uhr die Übung erkannt hat; sonst steht dort „unknown“ |
| Herzfrequenz je Sekunde | Verlauf, HF-Zonen, Belastung (hrTSS) |
| Kalorien, Trainingseffekt | Detailansicht |

- Als Krafttraining gilt `sport: training` mit `sub_sport: strength_training`. Der Sync überspringt andere
  Trainingsarten wie Yoga.
- Beim Beenden legt die Uhr einen leeren Satz an, er zählt nicht mit.
- Sätze ohne eingetragenes Gewicht fehlen im bewegten Gewicht.
- Die Belastung aus der Herzfrequenz unterschätzt, wie stark die Muskeln gefordert waren. „Locker oder
  hart?“ wertet deshalb weiter nur Rad und Lauf aus.

## Intervals.icu verbinden (optional)

Unter „Einstellungen → Automatischer Sync“ den persönlichen API-Key aus den
Intervals.icu-Einstellungen („Developer Settings“) und das Startdatum eintragen
(Standard: 90 Tage zurück). PaceOn lädt dann beim Öffnen neue Rad-, Lauf-
und Krafteinheiten, höchstens alle 15 Minuten; „Jetzt synchronisieren“ prüft jederzeit
den gesamten Zeitraum ab dem Startdatum. Andere Sportarten werden übersprungen,
fehlgeschlagene Einheiten beim nächsten Sync erneut versucht.

- Die Trainingsdaten liegen dann zusätzlich bei Intervals.icu.
- Der Key wird unverschlüsselt im `localStorage` des Browsers gespeichert und
  nur an Intervals.icu gesendet. „Verbindung trennen“ löscht ihn.
- `localStorage` gilt für die gesamte Origin: Bei GitHub Pages können alle
  Projekte unter derselben `github.io`-Domain den Key lesen. Eine eigene Domain
  vermeidet das.

`node scripts/intervals-check.mjs` prüft, in welchem Format und wie vollständig
Intervals.icu die eigenen Einheiten liefert. Das Skript braucht Node ab 22.18, fragt den Key verdeckt
ab, speichert nichts und gibt keine persönlichen Daten aus.

## Wo die Daten liegen

Einheiten, FIT-Dateien und Körperwerte liegen in IndexedDB, Athletenwerte, API-Key und
Sync-Einstellungen im `localStorage`. App-Updates ändern daran nichts, solange
Datenbankname, Speicherschlüssel und Adresse gleich bleiben;
`tests/persistence.test.ts` sichert das ab. Die App bittet den Browser um
dauerhaften Speicher, damit er bei Platzmangel nichts löscht.

Der Speicher gehört zur Adresse: `localhost:5173`, `localhost:4173` und die
GitHub-Pages-Seite haben jeweils eigene Daten. Umziehen geht per Backup. Gegen
das Löschen der Website-Daten oder ein defektes Gerät hilft nur ein Backup.

## Neue Version veröffentlichen

1. `npm version <x.y.z> --no-git-tag-version` setzt die Version. Die App liest sie
   aus der `package.json`.
2. In `src/config/releaseNotes.ts` oben einen Eintrag für dieselbe Version ergänzen.
   Er erscheint unter „Das ist neu“ und im Hinweisfenster nach dem Update; die Tests
   schlagen fehl, wenn er fehlt.
3. Nach `main` mergen und pushen. GitHub Actions testet, baut und veröffentlicht die
   App auf <https://nbaser.github.io/PaceOn/>.
4. Ein GitHub-Release mit dem Tag `v<x.y.z>` anlegen.

Installierte Apps laden das Update beim nächsten Öffnen im Hintergrund. Aktiv ist
es nach einem weiteren Neustart der App.

## Technik

- **Vite + React + TypeScript** — Frontend; `npm run typecheck` prüft die Typen, `npm run build` ebenfalls
- **fit-file-parser** — FIT-Parsing im Browser via ArrayBuffer
- **Dexie** — IndexedDB-Wrapper für lokale Persistenz
- **Recharts** — Charts

Kein eigener Server. Externe Aufrufe gibt es nur, wenn Intervals.icu verbunden
oder die Verbindung getestet wird.

## Projektstruktur

```
src/
  parsing/
    fitParser.ts       FIT-Datei -> Rohdaten (fit-file-parser v5)
    normalize.ts        Feld-Mapping, Zepp-Eigenheiten, Record-Zeitreihe
  metrics/
    power.ts             NP, IF, TSS, VI, Power-Kurve, Power-Zonen
    heartrate.ts         TRIMP, hrTSS, HF-Zonen
    efficiency.ts        EF, aerobe Entkopplung
    load.ts               CTL/ATL/TSB (PMC), Belastungswarnung
    ftp.ts                FTP-Realitätscheck
    brick.ts              Koppeleinheiten erkennen
    strength.ts           Krafttraining: Sätze, bewegtes Gewicht, Pausen
    periods.ts            Wochen- und Monatssummen
    timeline.ts           Zeitreihe für die Detailansicht
    body.ts               Körperwerte: neuester Wert, Alter
    running.ts            Pace, Kadenz-Korrektur
    deriveSession.ts     verknüpft Rohdaten + Athleten-Config zu allen Kennzahlen
  sync/
    intervals.ts         Intervals.icu-API: Key, Verbindungstest, Liste, Download
    syncSessions.ts      Ablauf und Zustand des Abgleichs
    useIntervalsSync.ts  React-Anbindung, automatischer Start
  store/
    db.ts                 Dexie-Schema, CRUD, Duplikat-Erkennung
    fitImport.ts          FIT-Datei importieren, nach Updates neu einlesen
    persistence.ts        dauerhaften Speicher anfordern
    backup.ts             Backup erstellen, prüfen, wiederherstellen
    appVersion.ts         App-Version, Hinweis nach einem Update
  config/
    athlete.ts            FTP/HF-Konfiguration (localStorage)
    releaseNotes.ts       Release Notes je Version
  components/
    Overview.tsx, BodyTrends.tsx, PeriodOverview.tsx, Sessions.tsx, SessionDetail.tsx,
    Cycling.tsx, FtpCheck.tsx, Running.tsx, Brick.tsx, Strength.tsx,
    StrengthSets.tsx, Upload.tsx, Settings.tsx,
    Backup.tsx, IntervalsSync.tsx, SyncStatus.tsx, ReleaseNotes.tsx, useFitUpload.ts, ui.tsx
  types.ts                Datentypen der App
  usePage.ts              Seiten „Einstellungen“ und „Das ist neu“ (Adresse mit #)
  App.tsx
tests/                   Automatische Tests (Vitest, künstliche Daten)
```

## Ausbau (nächste Schritte)

- Monotonie/Strain
- Export der Auswertung (PDF/CSV)
- Trend-Vergleich über längere Zeiträume
