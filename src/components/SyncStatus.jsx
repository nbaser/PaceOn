import { C } from './ui';

function formatTime(ms) {
  const date = new Date(ms);
  const time = date.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  const isToday = date.toDateString() === new Date().toDateString();
  return `${isToday ? 'heute' : date.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })}, ${time} Uhr`;
}

function describeResult({ added, skipped, failed }) {
  const parts = [added === 0 ? 'keine neuen Einheiten' : `${added} neue Einheit${added === 1 ? '' : 'en'}`];
  if (skipped) parts.push(`${skipped} übersprungen (Sportart oder Format nicht unterstützt)`);
  if (failed) parts.push(`${failed} fehlgeschlagen, neuer Versuch beim nächsten Sync`);
  return parts.join(' · ');
}

/** Schmale Statuszeile, nur sichtbar bei bestehender Verbindung zu Intervals.icu. */
export default function SyncStatus({ sync }) {
  if (!sync.connected) return null;
  const { progress, result, lastSyncAt } = sync;
  const error = result?.error;

  let text;
  if (progress) {
    text = progress.total ? `Lade Einheit ${progress.current} von ${progress.total} …` : 'Suche neue Einheiten …';
  } else {
    text = `Letzter Sync: ${lastSyncAt ? formatTime(lastSyncAt) : 'noch keiner'}`;
    if (error) {
      if (result.added) text += ` · ${describeResult(result)}`;
      text += error.code === 'network' ? ' · Intervals.icu gerade nicht erreichbar' : ` · ${error.message}`;
    } else if (result) text += ` · ${describeResult(result)}`;
  }
  const isWarning = !progress && ((error && error.code !== 'network') || result?.failed > 0);

  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 18, fontSize: 12.5 }}>
      <span role="status" style={{ color: isWarning ? C.coral : C.sub }}>
        {text}
      </span>
      <button
        type="button"
        disabled={Boolean(progress)}
        onClick={() => sync.sync({ full: true })}
        style={{
          background: 'transparent',
          border: `1px solid ${C.line}`,
          borderRadius: 9,
          color: C.ink,
          padding: '7px 14px',
          cursor: progress ? 'default' : 'pointer',
          opacity: progress ? 0.6 : 1,
          fontSize: 12.5,
          fontWeight: 600,
        }}
      >
        Jetzt synchronisieren
      </button>
    </div>
  );
}
