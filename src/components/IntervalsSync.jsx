import { useState } from 'react';
import { C, Panel } from './ui';
import { localDate } from '../sync/intervals';

const buttonStyle = {
  border: `1px solid ${C.line}`,
  borderRadius: 9,
  background: 'transparent',
  color: C.ink,
  fontWeight: 700,
  padding: '9px 18px',
  cursor: 'pointer',
  fontSize: 13.5,
};
const primaryStyle = { ...buttonStyle, background: C.tealDeep, borderColor: C.tealDeep, color: '#2c3a34' };

const labelStyle = { fontSize: 12.5, color: C.sub, marginBottom: 4, display: 'block', fontWeight: 600 };
const inputStyle = {
  background: C.bg,
  border: `1px solid ${C.line}`,
  borderRadius: 8,
  color: C.ink,
  padding: '8px 10px',
  fontSize: 14,
  width: '100%',
  maxWidth: 320,
  boxSizing: 'border-box',
  display: 'block',
  marginBottom: 14,
};

export default function IntervalsSync({ sync }) {
  const { connected } = sync;
  const [startDate, setStartDate] = useState(sync.startDate);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null); // { ok, text }

  const test = async (e) => {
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
      setMessage({ ok: false, text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const disconnect = () => {
    sync.disconnect();
    setMessage({ ok: true, text: 'Verbindung getrennt, API-Key gelöscht. Importierte Einheiten bleiben erhalten.' });
  };

  const changeStartDate = (e) => {
    setStartDate(e.target.value);
    if (connected && e.target.value) sync.setStartDate(e.target.value);
  };

  return (
    <Panel
      title="Automatischer Sync"
      note="Lädt neue Rad- und Laufeinheiten beim Öffnen der App von Intervals.icu, höchstens alle 15 Minuten. Bereits vorhandene Einheiten werden nicht doppelt importiert."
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
              style={inputStyle}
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
          max={localDate(new Date())}
          value={startDate}
          disabled={busy || Boolean(sync.progress)}
          onChange={changeStartDate}
          style={{ ...inputStyle, colorScheme: 'dark', marginBottom: connected ? 4 : 14 }}
        />
        {connected && (
          <div style={{ fontSize: 12, color: C.sub, marginBottom: 14 }}>
            Ein früheres Datum wirkt ab dem nächsten „Jetzt synchronisieren“.
          </div>
        )}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="submit" disabled={busy} style={primaryStyle}>
            {busy ? 'Teste …' : connected ? 'Verbindung testen' : 'Testen und verbinden'}
          </button>
          {connected && (
            <button type="button" disabled={busy} onClick={disconnect} style={buttonStyle}>
              Verbindung trennen
            </button>
          )}
        </div>
        <div role="status" style={{ marginTop: message ? 12 : 0, fontSize: 13, color: message?.ok ? C.teal : C.coral }}>
          {message?.text}
        </div>
      </form>
    </Panel>
  );
}
