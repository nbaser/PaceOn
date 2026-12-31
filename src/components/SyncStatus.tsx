import { isNetworkError } from '../sync/intervals';
import type { SyncResult } from '../sync/syncSessions';
import type { IntervalsConnection } from '../sync/useIntervalsSync';
import { C, buttonStyle } from './ui';

function formatTime(ms: number) {
  const date = new Date(ms);
  const time = date.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  const isToday = date.toDateString() === new Date().toDateString();
  return `${isToday ? 'heute' : date.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })}, ${time} Uhr`;
}

function describeResult({ added, updated, skipped, failed }: SyncResult) {
  const parts = [added === 0 ? 'keine neuen Einheiten' : `${added} neue Einheit${added === 1 ? '' : 'en'}`];
  if (updated) parts.push(`${updated} aktualisiert`);
  if (skipped) parts.push(`${skipped} übersprungen (Sportart oder Format nicht unterstützt)`);
  if (failed) parts.push(`${failed} fehlgeschlagen, neuer Versuch beim nächsten Sync`);
  return parts.join(' · ');
}

/** Schmale Statuszeile, nur sichtbar bei bestehender Verbindung zu Intervals.icu. */
export default function SyncStatus({ sync }: { sync: IntervalsConnection }) {
  if (!sync.connected) return null;
  const { progress, result, lastSyncAt } = sync;
  const error = result?.error;
  const isOffline = isNetworkError(error);

  let text;
  if (progress) {
    text = progress.total ? `Lade Einheit ${progress.current} von ${progress.total} …` : 'Suche neue Einheiten …';
  } else {
    text = `Letzter Sync: ${lastSyncAt ? formatTime(lastSyncAt) : 'noch keiner'}`;
    if (result && error) {
      if (result.added || result.updated) text += ` · ${describeResult(result)}`;
      text += isOffline ? ' · Intervals.icu gerade nicht erreichbar' : ` · ${error.message}`;
    } else if (result) text += ` · ${describeResult(result)}`;
  }
  const isWarning = !progress && ((error && !isOffline) || (result?.failed ?? 0) > 0);

  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 18, fontSize: 12.5 }}>
      <span role="status" style={{ color: isWarning ? C.warn : C.sub }}>
        {text}
      </span>
      <button
        type="button"
        disabled={Boolean(progress)}
        onClick={() => sync.sync({ full: true })}
        style={{ ...buttonStyle, cursor: progress ? 'default' : 'pointer', opacity: progress ? 0.6 : 1 }}
      >
        Jetzt synchronisieren
      </button>
    </div>
  );
}
