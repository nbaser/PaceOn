title: Ausweichlösung: FIT-Dateien aus einem festen Ordner einlesen
labels: enhancement, sync, prio-3, size-M
milestone: 1 – Automatischer Sync

## Story
Als Athlet möchte ich einen Ordner einmal auswählen und alle neuen Dateien daraus mit einem Klick laden, falls ich keinen Online-Dienst nutzen will.

## Akzeptanzkriterien
- [ ] Ein Ordner kann ausgewählt und gemerkt werden
- [ ] „Ordner prüfen“ importiert nur neue Dateien und nennt deren Anzahl
- [ ] ZIP-Dateien mit mehreren FIT-Dateien werden unterstützt, auch beim normalen Upload
- [ ] Entzogene Ordnerrechte führen zu einer verständlichen Nachfrage
- [ ] In Browsern ohne Ordnerzugriff wird die Funktion ausgeblendet

## Technische Hinweise
- File System Access API (`showDirectoryPicker`), nur Chromium-Desktop; Handle in IndexedDB speichern
- Der Export aus Zepp bleibt hier manuell. Die Story ist nur nötig, wenn {{S01}} gegen Intervals.icu ausgeht.

## Abhängigkeiten
- {{S01}}
