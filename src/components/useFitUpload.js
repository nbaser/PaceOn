import { useCallback, useEffect, useState } from 'react';
import { extractSessionsFromFile } from '../parsing/fitParser';
import { saveSessions } from '../store/db';

/** Importiert FIT-Dateien aus der Dateiauswahl oder per Drag & Drop irgendwo im Fenster. */
export function useFitUpload(onImported) {
  const [dragOver, setDragOver] = useState(false);
  const [status, setStatus] = useState(null); // { addedCount, updatedCount, skippedCount, errors: [] }
  const [busy, setBusy] = useState(false);

  const handleFiles = useCallback(
    async (fileList) => {
      const files = Array.from(fileList).filter((f) => f.name.toLowerCase().endsWith('.fit'));
      if (!files.length) {
        setStatus({ addedCount: 0, updatedCount: 0, skippedCount: 0, errors: ['Keine .fit-Dateien ausgewählt.'] });
        return;
      }
      setBusy(true);
      setStatus(null);
      let addedCount = 0;
      let updatedCount = 0;
      let skippedCount = 0;
      const errors = [];
      for (const file of files) {
        try {
          const sessions = await extractSessionsFromFile(file);
          if (!sessions.length) {
            errors.push(`${file.name}: keine auswertbare Session gefunden.`);
            continue;
          }
          const { added, updated, skipped } = await saveSessions(sessions);
          addedCount += added;
          updatedCount += updated;
          skippedCount += skipped;
        } catch (err) {
          errors.push(`${file.name}: ${err.message || 'Parsing fehlgeschlagen'}`);
        }
      }
      setBusy(false);
      setStatus({ addedCount, updatedCount, skippedCount, errors });
      if (addedCount + updatedCount > 0) onImported();
    },
    [onImported]
  );

  useEffect(() => {
    const hasFiles = (e) => e.dataTransfer?.types.includes('Files');
    const onDragOver = (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault(); // sonst öffnet der Browser die Datei beim Ablegen
      setDragOver(true);
    };
    const onDragLeave = (e) => {
      if (!e.relatedTarget) setDragOver(false); // Fenster verlassen
    };
    const onDrop = (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      setDragOver(false);
      handleFiles(e.dataTransfer.files);
    };
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [handleFiles]);

  return { busy, status, dragOver, handleFiles };
}
