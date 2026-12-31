import { useEffect, useRef, useState } from 'react';
import { C, Panel, buttonStyle, errorText, fmtDate, primaryButtonStyle } from './ui';
import type { Athlete, StoredSession } from '../types';
import type { UploadResult } from './useFitUpload';
import { createBackup, markBackupDone, readBackup, restoreBackup, type BackupContent, type RestoreMode } from '../store/backup';
import { countSessionsWithFile } from '../store/db';

const MODES: [RestoreMode, string, string][] = [
  ['merge', 'Zusammenführen', 'Fehlende Einheiten und Körperwerte ergänzen. Vorhandenes und deine Athletenwerte bleiben, wie sie sind.'],
  ['replace', 'Ersetzen', 'Alle jetzigen Einheiten, Körperwerte und Athletenwerte löschen und durch das Backup ersetzen.'],
];

function download({ blob, fileName }: { blob: Blob; fileName: string }) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

interface BackupProps {
  athlete: Athlete;
  sessions: StoredSession[];
  /** Es gibt Einheiten oder Körperwerte zu sichern. */
  hasData: boolean;
  uploadStatus: UploadResult | null;
  /** null: noch unbekannt oder nicht unterstützt */
  persisted: boolean | null;
  lastBackupAt?: number | null;
  onBackup: () => void;
  onRestored: (athlete: Partial<Athlete> | null) => Promise<void>;
}

export default function Backup({ athlete, sessions, hasData, uploadStatus, persisted, lastBackupAt, onBackup, onRestored }: BackupProps) {
  const sessionCount = sessions.length;
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileCount, setFileCount] = useState<number | null>(null);
  const [pending, setPending] = useState<BackupContent | null>(null); // geprüftes, noch nicht eingespieltes Backup
  const [mode, setMode] = useState<RestoreMode>('merge');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  // uploadStatus: Ein erneuter Upload kann nur die Originaldatei ergänzen.
  useEffect(() => {
    let active = true;
    countSessionsWithFile(sessions).then((n) => {
      if (active) setFileCount(n);
    });
    return () => {
      active = false;
    };
  }, [sessions, uploadStatus]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setMessage(null);
    try {
      await action();
    } catch (err) {
      setMessage({ ok: false, text: errorText(err) });
    } finally {
      setBusy(false);
    }
  };

  const save = () =>
    run(async () => {
      download(await createBackup(athlete));
      markBackupDone();
      onBackup();
      setMessage({ ok: true, text: 'Backup erstellt. Du findest die Datei in deinen Downloads.' });
    });

  const open = (file: File) =>
    run(async () => {
      setPending(null);
      const backup = await readBackup(file);
      setMode('merge');
      setPending(backup);
    });

  const restore = (backup: BackupContent) =>
    run(async () => {
      const { added, updated, skipped } = await restoreBackup(backup, mode);
      await onRestored(mode === 'replace' ? backup.athlete ?? null : null);
      setPending(null);
      setMessage({
        ok: true,
        text:
          mode === 'replace'
            ? `Bestand ersetzt: ${added} Einheiten wiederhergestellt.`
            : `${added} Einheiten ergänzt, ${updated} aktualisiert, ${skipped} waren schon vorhanden.`,
      });
    });

  return (
    <Panel
      title="Datensicherung"
      note={`Deine Daten liegen nur in diesem Browser. ${
        lastBackupAt ? `Letztes Backup: ${new Date(lastBackupAt).toLocaleDateString('de-DE')}.` : 'Bisher gibt es kein Backup.'
      }`}
    >
      <p style={{ margin: '0 0 14px', fontSize: 12.5, color: C.sub, lineHeight: 1.6 }}>
        App-Updates lassen deine Daten unberührt.
        {persisted === true && ' Der Browser hat dauerhaften Speicher zugesagt und räumt sie auch bei Platzmangel nicht weg.'}
        {persisted === false &&
          ' Der Browser hat noch keinen dauerhaften Speicher zugesagt und könnte sie bei Platzmangel löschen. Installiere PaceOn als App und lade regelmäßig ein Backup herunter.'}{' '}
        Löschst du die Website-Daten im Browser, sind sie weg. Dann hilft nur ein Backup.
      </p>
      {sessionCount > 0 && fileCount != null && (
        <p style={{ margin: '0 0 14px', fontSize: 12.5, color: C.sub, lineHeight: 1.6 }}>
          Original-FIT-Dateien gespeichert: {fileCount} von {sessionCount} Einheiten.
          {fileCount < sessionCount && ' Für die übrigen lade die FIT-Dateien noch einmal hoch; Einheiten von Intervals.icu ergänzt der nächste Sync.'}
        </p>
      )}
      <p style={{ margin: '0 0 14px', fontSize: 12.5, color: C.sub, lineHeight: 1.6 }}>
        Das Backup enthält Einheiten, Original-FIT-Dateien, Körperwerte und Athletenwerte. Die Datei kann Gesundheits- und Standortdaten enthalten (Herzfrequenz, Gewicht, GPS-Strecken). Bewahre sie sicher auf. Der
        API-Key von Intervals.icu ist nicht enthalten.
      </p>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button type="button" disabled={busy || !hasData} onClick={save} style={{ ...primaryButtonStyle, opacity: hasData ? 1 : 0.5 }}>
          Backup herunterladen
        </button>
        <button type="button" disabled={busy} onClick={() => inputRef.current?.click()} style={buttonStyle}>
          Backup wiederherstellen …
        </button>
        <input
          ref={inputRef}
          type="file"
          accept=".gz"
          style={{ display: 'none' }}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) open(file);
            e.target.value = '';
          }}
        />
      </div>

      {pending && (
        <div style={{ marginTop: 16, padding: 16, border: `1px solid ${C.line}`, borderRadius: 14, background: C.field }}>
          <div style={{ fontWeight: 700, marginBottom: 10 }}>
            Backup mit {pending.sessions.length} Einheiten
            {pending.bodyMeasurements && pending.bodyMeasurements.length > 0 && ` und ${pending.bodyMeasurements.length} Messungen`}
            {pending.from && ` vom ${fmtDate(pending.from)} bis ${fmtDate(pending.to)}`}
          </div>
          {MODES.map(([key, label, description]) => (
            <label key={key} style={{ display: 'flex', gap: 10, marginBottom: 10, fontSize: 13, cursor: 'pointer' }}>
              <input type="radio" name="restore-mode" checked={mode === key} onChange={() => setMode(key)} style={{ accentColor: C.accent }} />
              <span>
                <strong>{label}</strong>
                <span style={{ display: 'block', color: C.sub, marginTop: 2 }}>{description}</span>
              </span>
            </label>
          ))}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 14 }}>
            <button
              type="button"
              disabled={busy}
              onClick={() => restore(pending)}
              style={mode === 'replace' ? { ...buttonStyle, borderColor: C.warn, color: C.warn } : primaryButtonStyle}
            >
              {mode === 'replace' ? `Vorhandene Daten ersetzen (${sessionCount} Einheiten)` : 'Zusammenführen'}
            </button>
            <button type="button" disabled={busy} onClick={() => setPending(null)} style={buttonStyle}>
              Abbrechen
            </button>
          </div>
        </div>
      )}
      <div role="status" style={{ marginTop: message || busy ? 12 : 0, fontSize: 13, color: message?.ok === false ? C.warn : C.good }}>
        {busy ? 'Einen Moment …' : message?.text}
      </div>
    </Panel>
  );
}
