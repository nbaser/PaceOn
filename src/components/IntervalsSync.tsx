import { useState, type ChangeEvent, type CSSProperties, type FormEvent } from 'react';
import type { IntervalsConnection } from '../sync/useIntervalsSync';
import { C, Panel, buttonStyle, errorText, inputStyle, labelStyle, primaryButtonStyle } from './ui';
import { localDay } from '../metrics/utils';

const fieldStyle: CSSProperties = {
  ...inputStyle,
  width: '100%',
  maxWidth: 320,
  boxSizing: 'border-box',
  display: 'block',
  marginBottom: 14,
};

export default function IntervalsSync({ sync }: { sync: IntervalsConnection }) {
  const { connected } = sync;
  const [startDate, setStartDate] = useState(sync.startDate);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const test = async (e: FormEvent) => {
    e.preventDefault();
    const key = input.trim();
    if (!connected && !key) {
      setMessage({ ok: false, text: 'Bitte gib zuerst deinen API-Key ein.' });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      if (connected) {
        await sync.test();
        setMessage({ ok: true, text: 'Verbindung erfolgreich.' });
      } else {
        await sync.connect(key, startDate);
        setInput('');
        setMessage({ ok: true, text: 'Verbindung erfolgreich. Deine Einheiten werden jetzt geladen.' });
      }
    } catch (err) {
      setMessage({ ok: false, text: errorText(err) });
    } finally {
      setBusy(false);
    }
  };

  const disconnect = () => {
    sync.disconnect();
    setMessage({ ok: true, text: 'Verbindung getrennt, API-Key gelöscht. Importierte Einheiten bleiben erhalten.' });
  };

  const changeStartDate = (e: ChangeEvent<HTMLInputElement>) => {
    setStartDate(e.target.value);
    if (connected && e.target.value) sync.setStartDate(e.target.value);
  };

  return (
    <Panel
      title="Automatischer Sync"
      note="Lädt neue Rad-, Lauf- und Krafteinheiten beim Öffnen der App von Intervals.icu, höchstens alle 15 Minuten. Bereits vorhandene Einheiten werden nicht doppelt importiert."
    >
      <form onSubmit={test}>
        {connected ? (
          <div style={{ fontSize: 13.5, marginBottom: 14 }}>
            <strong>Verbunden mit Intervals.icu</strong>
            <span style={{ color: C.sub }}> · API-Key ••••••••</span>
          </div>
        ) : (
          <>
            <ol style={{ margin: '0 0 14px', paddingLeft: 20, fontSize: 13, lineHeight: 1.7 }}>
              <li>Bei Intervals.icu unter „Settings → Connections“ Zepp (Amazfit) verbinden.</li>
              <li>Weiter unten auf derselben Seite unter „Developer Settings“ den API-Key anzeigen und kopieren.</li>
              <li>Den Key hier einfügen und verbinden. Klappt der Test, wird er gespeichert und der Import startet.</li>
            </ol>
            <p style={{ margin: '0 0 14px', fontSize: 12.5, color: C.sub, lineHeight: 1.6 }}>
              Hinweis: Auf diesem Weg liegen deine Trainingsdaten (auch Herzfrequenz und GPS) zusätzlich bei
              Intervals.icu. Der API-Key gibt Zugriff auf dein dortiges Konto. Er wird nur in diesem Browser gespeichert
              und ausschließlich an Intervals.icu gesendet.
            </p>
            <label htmlFor="intervals-key" style={labelStyle}>
              API-Key
            </label>
            <input
              id="intervals-key"
              type="password"
              autoComplete="off"
              spellCheck={false}
              value={input}
              disabled={busy}
              onChange={(e) => setInput(e.target.value)}
              style={fieldStyle}
            />
          </>
        )}
        <label htmlFor="intervals-start" style={labelStyle}>
          Einheiten importieren ab
        </label>
        <input
          id="intervals-start"
          type="date"
          required
          max={localDay(new Date())}
          value={startDate}
          disabled={busy || Boolean(sync.progress)}
          onChange={changeStartDate}
          style={{ ...fieldStyle, marginBottom: connected ? 4 : 14 }}
        />
        {connected && (
          <div style={{ fontSize: 12, color: C.sub, marginBottom: 14 }}>
            Ein früheres Datum wirkt ab dem nächsten „Jetzt synchronisieren“.
          </div>
        )}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="submit" disabled={busy} style={primaryButtonStyle}>
            {busy ? 'Teste …' : connected ? 'Verbindung testen' : 'Testen und verbinden'}
          </button>
          {connected && (
            <button type="button" disabled={busy} onClick={disconnect} style={buttonStyle}>
              Verbindung trennen
            </button>
          )}
        </div>
        <div role="status" style={{ marginTop: message ? 12 : 0, fontSize: 13, color: message?.ok ? C.good : C.warn }}>
          {message?.text}
        </div>
      </form>
    </Panel>
  );
}
