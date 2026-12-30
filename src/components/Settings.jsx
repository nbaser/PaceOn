import { useState } from 'react';
import { C, Panel, buttonStyle, fmtDate, inputStyle, primaryButtonStyle } from './ui';
import { athleteAt, withHistory } from '../config/athlete';
import { estimateThresholdHr } from '../metrics/heartrate';
import { localDay } from '../metrics/utils';

const FIELDS = [
  ['ftp', 'FTP (Watt)'],
  ['maxHr', 'Max-HF (bpm)'],
  ['restHr', 'Ruhe-HF (bpm)'],
  ['thresholdHr', 'Schwellen-HF (bpm)'],
  ['weightKg', 'Gewicht (kg)'],
];
const OPTIONAL = ['thresholdHr', 'weightKg'];
const labelStyle = { fontSize: 12.5, color: C.sub, marginBottom: 4, display: 'block', fontWeight: 600 };
const smallButton = { ...buttonStyle, padding: '6px 11px', fontSize: 12.5 };
const START = 'Von Anfang an';

const summary = (e) =>
  [`FTP ${e.ftp} W`, `Max-HF ${e.maxHr}`, `Ruhe-HF ${e.restHr}`, `Schwelle ${e.thresholdHr ?? `${estimateThresholdHr(e.maxHr)} (geschätzt)`}`, e.weightKg && `${e.weightKg} kg`]
    .filter(Boolean)
    .join(' · ');

function EntryForm({ entry, takenDates, onSave, onCancel }) {
  const [values, setValues] = useState(() => Object.fromEntries(FIELDS.map(([key]) => [key, entry[key] ?? ''])));
  const [validFrom, setValidFrom] = useState(entry.validFrom);
  const [error, setError] = useState(null);

  const save = (event) => {
    event.preventDefault();
    const next = { validFrom };
    for (const [key, label] of FIELDS) {
      const isEmpty = values[key] === '';
      next[key] = isEmpty ? null : Number(values[key]);
      if (isEmpty ? !OPTIONAL.includes(key) : !(next[key] > 0)) {
        setError(`Nicht gespeichert: „${label}“ braucht einen Wert über 0.`);
        return;
      }
    }
    const threshold = next.thresholdHr ?? estimateThresholdHr(next.maxHr);
    if (!(threshold > next.restHr && threshold < next.maxHr)) {
      setError(`Nicht gespeichert: Die Schwellen-HF muss zwischen Ruhe-HF (${next.restHr}) und Max-HF (${next.maxHr}) liegen.`);
      return;
    }
    if (validFrom === '') {
      setError('Nicht gespeichert: Wähle ein Datum, ab dem die Werte gelten.');
      return;
    }
    if (takenDates.includes(validFrom)) {
      setError(`Nicht gespeichert: Für den ${fmtDate(validFrom)} gibt es schon einen Eintrag. Bearbeite diesen.`);
      return;
    }
    onSave(next);
  };

  return (
    <form onSubmit={save} noValidate style={{ padding: '14px 0 4px' }}>
      <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', marginBottom: 14 }}>
        <div>
          <label style={labelStyle} htmlFor="valid-from">
            Gültig ab
          </label>
          {validFrom == null ? (
            <div style={{ fontSize: 14, padding: '9px 0' }}>{START}</div>
          ) : (
            <input id="valid-from" type="date" value={validFrom} onChange={(e) => setValidFrom(e.target.value)} style={{ ...inputStyle, width: 150, colorScheme: 'dark' }} />
          )}
        </div>
        {FIELDS.map(([key, label]) => (
          <div key={key}>
            <label style={labelStyle} htmlFor={`athlete-${key}`}>
              {label}
            </label>
            <input
              id={`athlete-${key}`}
              type="number"
              step={key === 'weightKg' ? 0.1 : 1}
              value={values[key]}
              placeholder={key === 'thresholdHr' ? `${estimateThresholdHr(Number(values.maxHr) || entry.maxHr)}` : key === 'weightKg' ? 'optional' : undefined}
              onChange={(e) => setValues({ ...values, [key]: e.target.value })}
              style={{ ...inputStyle, width: 100 }}
            />
            {key === 'thresholdHr' && <div style={{ fontSize: 11.5, color: C.sub, marginTop: 5 }}>leer = 90 % der Max-HF</div>}
          </div>
        ))}
      </div>
      {error && (
        <div role="alert" style={{ color: C.warn, fontSize: 13, marginBottom: 12 }}>
          {error}
        </div>
      )}
      <div style={{ display: 'flex', gap: 10 }}>
        <button type="submit" style={primaryButtonStyle}>
          Speichern
        </button>
        <button type="button" onClick={onCancel} style={buttonStyle}>
          Abbrechen
        </button>
      </div>
    </form>
  );
}

export default function Settings({ athlete, onChange, onClose }) {
  const { history } = athlete;
  const today = localDay(new Date());
  const [editing, setEditing] = useState(null); // Index, 'new' oder null
  const [confirming, setConfirming] = useState(null);

  const store = (next) => {
    onChange(withHistory(athlete, next));
    setEditing(null);
    setConfirming(null);
  };
  const others = (index) => history.filter((_, i) => i !== index);
  const form = (entry, index) => (
    <EntryForm
      entry={entry}
      takenDates={others(index).map((e) => e.validFrom)}
      onSave={(next) => store([...others(index), next])}
      onCancel={() => setEditing(null)}
    />
  );

  return (
    <Panel
      title="Athleten-Einstellungen"
      note="Jede Einheit wird mit den Werten berechnet, die an ihrem Tag galten. Trage eine neue FTP als neuen Eintrag ein, dann behalten ältere Einheiten ihre Bewertung. War ein Wert schon immer falsch, bearbeite den Eintrag."
      right={
        <button onClick={onClose} style={{ background: 'none', border: 'none', color: C.sub, cursor: 'pointer', fontSize: 13 }}>
          Schließen
        </button>
      }
    >
      <ul style={{ listStyle: 'none', margin: '0 0 14px', padding: 0 }}>
        {history
          .map((entry, index) => (
            <li key={entry.validFrom ?? 'start'} style={{ borderTop: `1px solid ${C.grid}`, padding: '10px 0' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 12px' }}>
                <div style={{ flex: '1 1 240px' }}>
                  <div style={{ fontSize: 14, fontWeight: 700 }}>{entry.validFrom ? `Ab ${fmtDate(entry.validFrom)}` : START}</div>
                  <div style={{ fontSize: 12.5, color: C.sub, marginTop: 3 }}>{summary(entry)}</div>
                </div>
                {confirming === index ? (
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5 }}>
                    Eintrag löschen?
                    <button type="button" onClick={() => store(others(index))} style={{ ...smallButton, color: C.warn, borderColor: C.warn }}>
                      Löschen
                    </button>
                    <button type="button" autoFocus onClick={() => setConfirming(null)} style={smallButton}>
                      Abbrechen
                    </button>
                  </span>
                ) : (
                  editing == null && (
                    <span style={{ display: 'flex', gap: 8 }}>
                      <button type="button" onClick={() => setEditing(index)} style={smallButton}>
                        Bearbeiten
                      </button>
                      {history.length > 1 && (
                        <button type="button" onClick={() => setConfirming(index)} style={{ ...smallButton, color: C.sub }}>
                          Löschen
                        </button>
                      )}
                    </span>
                  )
                )}
              </div>
              {editing === index && form(entry, index)}
            </li>
          ))
          .reverse()}
      </ul>
      {editing === 'new' && form({ ...athleteAt(athlete, today), validFrom: today }, -1)}
      {editing == null && (
        <button type="button" onClick={() => setEditing('new')} style={primaryButtonStyle}>
          Neue Werte eintragen
        </button>
      )}
    </Panel>
  );
}
