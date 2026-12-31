// Release Notes für „Das ist neu“ und das Fenster nach einem Update, neueste
// Version zuerst. Der oberste Eintrag gehört zur Version in package.json.

export interface Release {
  version: string;
  date: string;
  summary: string;
  items: [title: string, text: string][];
}

export const RELEASES: Release[] = [
  {
    version: '1.3.0',
    date: '2026-12-31',
    summary: 'Krafttraining mit eigenem Bereich, und Gewicht lässt sich für frühere Tage nachtragen.',
    items: [
      ['Neuer Bereich „Kraft“', 'Rechts neben Brick siehst du Sätze je Woche, bewegtes Gewicht, Satzpausen und die Übungen, die deine Uhr erkannt hat.'],
      ['Jeder Satz im Detail', 'Die Detailansicht einer Krafteinheit zeigt Wiederholungen, Gewicht, Dauer und Pause je Satz, dazu den Verlauf der Herzfrequenz.'],
      ['Krafttraining zählt mit', 'Krafteinheiten fließen in Fitness, Ermüdung, Form und Umfang ein. Ihre Belastung stammt aus der Herzfrequenz und fällt deshalb eher niedrig aus.'],
      ['Import von Intervals.icu', 'Der Sync lädt jetzt auch Krafttraining. Bisher übersprungene Einheiten ab deinem Startdatum holt er einmalig nach.'],
      ['Gewicht nachtragen', 'In den Einstellungen wählst du zum Gewicht jetzt auch den Tag, voreingestellt ist heute. Alle Körperwerte früherer Tage trägst du in der Übersicht über + ein.'],
    ],
  },
  {
    version: '1.2.0',
    date: '2026-12-31',
    summary: 'Körperwerte im Verlauf und eigene Seiten für Einstellungen und Neuerungen.',
    items: [
      ['Körperwerte', 'Trage in der Übersicht über + Gewicht, Körperfett, Muskel- und Wasseranteil ein. Jeder Wert bekommt eine eigene Linie.'],
      ['Alter, Geschlecht und Gewicht', 'Du findest sie in den Einstellungen unter „Über dich“. Für Watt pro Kilo zählt jetzt dein neuestes Gewicht.'],
      ['Eigene Seiten', '„Einstellungen“ und „Das ist neu“ öffnen sich als Seite und stehen beide oben rechts.'],
      ['Backup mit Körperwerten', 'Neue Backups enthalten auch deine Körperwerte. Ältere Backups lassen sich weiter einspielen.'],
    ],
  },
  {
    version: '1.1.1',
    date: '2026-12-31',
    summary: 'Deine Daten sind besser geschützt, und Neuerungen stehen jetzt direkt in der App.',
    items: [
      ['Originaldateien bleiben erhalten', 'PaceOn speichert deine FIT-Dateien lokal mit. Ändert ein Update die Auswertung, liest die App sie beim Start neu ein.'],
      ['Vollständigeres Backup', 'Das Backup enthält jetzt auch die Original-FIT-Dateien. Ältere Backups lassen sich weiter einspielen.'],
      ['Dauerhafter Speicher', 'Die App bittet den Browser, deine Daten auch bei Platzmangel zu behalten. Ob er zugesagt hat, steht unter Einstellungen bei der Datensicherung.'],
      ['Originaldateien von Intervals.icu', 'Bist du verbunden, lädt der nächste Sync die Dateien deiner bisherigen Einheiten einmalig nach.'],
      ['Neuerungen in der App', 'Die Seite „Das ist neu“ zeigt alle Versionen. Nach einem Update erscheint einmalig ein kurzer Hinweis.'],
    ],
  },
  {
    version: '1.1.0',
    date: '2026-12-31',
    summary: 'Automatischer Import, Strecken, Trends und ein neues Design.',
    items: [
      ['Import von Intervals.icu', 'Neue Rad- und Laufeinheiten kommen auf Wunsch beim Öffnen oder per Knopfdruck in die App.'],
      ['Streckenansicht', 'Deine Strecke mit Kilometerpunkten, Maßstab und Höhenprofil, ganz ohne Kartendienst.'],
      ['Trends', 'Pace und Leistung bei gleicher Herzfrequenz, Leistungskurve im Zeitvergleich, FTP-Verlauf und Anteil von lockerem und hartem Training.'],
      ['Einordnung je Einheit', 'Vergleich mit den Wochen davor, Bestwerte mit Rang, steigungsbereinigte Pace und Abschnitte je Kilometer.'],
      ['Einheitenliste', 'Alle Einheiten mit Filter, Löschen und Detailansicht.'],
      ['Wochen und Monate', 'Umfang im Überblick, mit Belastungswarnung und Wochenausblick.'],
      ['Backup', 'Lokale Daten sichern und wiederherstellen.'],
      ['Genauere Kennzahlen', 'Form bis heute, eine gemeinsame Belastungsskala für Rad und Lauf, Athletenwerte mit „gültig ab“-Datum und korrigierte Herzfrequenzzonen.'],
      ['Neues Design', '„Aurora Glass“ mit neuem App-Symbol, passend für Handy und großen Bildschirm.'],
    ],
  },
];
