import { useRef } from 'react';
import type { FitUpload, UploadResult } from './useFitUpload';
import { C, headerButtonStyle } from './ui';

/** Kompakter Button für die Dateiauswahl; zeigt beim Ziehen von Dateien die Ablagefläche. */
export function UploadButton({ upload }: { upload: FitUpload }) {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        type="button"
        disabled={upload.busy}
        onClick={() => inputRef.current?.click()}
        title="Oder FIT-Dateien einfach ins Fenster ziehen"
        style={{ ...headerButtonStyle, opacity: upload.busy ? 0.6 : 1 }}
      >
        {upload.busy ? 'Importiere …' : '+ FIT-Dateien'}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept=".fit"
        multiple
        style={{ display: 'none' }}
        onChange={(e) => {
          if (e.target.files?.length) upload.handleFiles(e.target.files);
          e.target.value = ''; // dieselbe Datei erneut wählbar machen
        }}
      />
      {upload.dragOver && (
        <div
          style={{
            position: 'fixed',
            inset: 14,
            zIndex: 100,
            pointerEvents: 'none',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            border: `2px dashed ${C.accent}`,
            borderRadius: 24,
            background: 'rgba(40,22,86,0.72)',
            backdropFilter: 'blur(14px)',
            boxShadow: '0 0 50px rgba(145,90,255,0.45)',
            fontSize: 20,
            fontWeight: 700,
          }}
        >
          FIT-Dateien hier ablegen
        </div>
      )}
    </>
  );
}

/** Ergebnis des letzten Uploads. */
export function UploadStatus({ status }: { status: UploadResult | null }) {
  const { addedCount = 0, updatedCount = 0, skippedCount = 0, errors = [] } = status ?? {};
  return (
    <div role="status" style={{ fontSize: 12.5, marginBottom: status ? 14 : 0, color: errors.length ? C.warn : C.sub }}>
      {addedCount > 0 && <span>{addedCount} Session(en) importiert. </span>}
      {updatedCount > 0 && <span>{updatedCount} aktualisiert. </span>}
      {skippedCount > 0 && <span>{skippedCount} bereits vorhanden (Originaldatei gespeichert). </span>}
      {errors.map((e, i) => (
        <div key={i}>{e}</div>
      ))}
    </div>
  );
}
