import { useCallback, useEffect, useState } from 'react';
import { importFit } from '../store/fitImport';

export interface UploadResult {
  addedCount: number;
  updatedCount: number;
  skippedCount: number;
  errors: string[];
}

export type FitUpload = ReturnType<typeof useFitUpload>;

/** Importiert FIT-Dateien aus der Dateiauswahl oder per Drag & Drop irgendwo im Fenster. */
export function useFitUpload(onImported: () => void) {
  const [dragOver, setDragOver] = useState(false);
  const [status, setStatus] = useState<UploadResult | null>(null);
  const [busy, setBusy] = useState(false);

  const handleFiles = useCallback(
    async (fileList: FileList) => {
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
      const errors: string[] = [];
      for (const file of files) {
        try {
          const imported = await importFit(await file.arrayBuffer(), file.name);
          if (!imported) {
            errors.push(`${file.name}: keine auswertbare Session gefunden.`);
            continue;
          }
          const { added, updated, skipped } = imported;
          addedCount += added;
          updatedCount += updated;
          skippedCount += skipped;
        } catch (err) {
          errors.push(`${file.name}: ${err instanceof Error && err.message ? err.message : 'Parsing fehlgeschlagen'}`);
        }
      }
      setBusy(false);
      setStatus({ addedCount, updatedCount, skippedCount, errors });
      if (addedCount + updatedCount > 0) onImported();
    },
    [onImported]
  );

  useEffect(() => {
    const hasFiles = (e: DragEvent) => e.dataTransfer?.types.includes('Files');
    const onDragOver = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault(); // sonst öffnet der Browser die Datei beim Ablegen
      setDragOver(true);
    };
    const onDragLeave = (e: DragEvent) => {
      if (!e.relatedTarget) setDragOver(false); // Fenster verlassen
    };
    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      setDragOver(false);
      if (e.dataTransfer) handleFiles(e.dataTransfer.files);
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
