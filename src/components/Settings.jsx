import { useState } from 'react';
import { C, Panel, buttonStyle, inputStyle, primaryButtonStyle } from './ui';
import { estimateThresholdHr } from '../metrics/heartrate';

const fieldStyle = { ...inputStyle, width: 100 };

const labelStyle = { fontSize: 12.5, color: C.sub, marginBottom: 4, display: 'block', fontWeight: 600 };

export default function Settings({ athlete, onChange, onClose }) {
  const [ftp, setFtp] = useState(athlete.ftp);
  const [maxHr, setMaxHr] = useState(athlete.maxHr);
  const [restHr, setRestHr] = useState(athlete.restHr);

  // null = Schätzung aus der Max-HF
  const [thresholdHr, setThresholdHr] = useState(athlete.thresholdHr);
  const [error, setError] = useState(null);
  const estimate = estimateThresholdHr(Number(maxHr) || athlete.maxHr);

  const save = () => {
    const next = {
      ...athlete,
      ftp: Number(ftp) || athlete.ftp,
      maxHr: Number(maxHr) || athlete.maxHr,
      restHr: Number(restHr) || athlete.restHr,
      thresholdHr: thresholdHr == null ? null : Number(thresholdHr),
    };
    const threshold = next.thresholdHr ?? estimateThresholdHr(next.maxHr);
    if (!(threshold > next.restHr && threshold < next.maxHr)) {
      setError(`Nicht gespeichert: Die Schwellen-HF muss zwischen Ruhe-HF (${next.restHr}) und Max-HF (${next.maxHr}) liegen.`);
      return;
    }
    onChange(next);
    onClose();
  };

  return (
    <Panel
      title="Athleten-Einstellungen"
      note="FTP und HF-Werte fließen in alle Kennzahlen ein (IF, Belastung, Zonen). Änderungen wirken sofort, ohne dass Dateien erneut importiert werden müssen."
      right={
        <button onClick={onClose} style={{ background: 'none', border: 'none', color: C.sub, cursor: 'pointer', fontSize: 13 }}>
          Schließen
        </button>
      }
    >
      <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', marginBottom: 16 }}>
        <div>
          <label style={labelStyle}>FTP (Watt)</label>
          <input style={fieldStyle} type="number" value={ftp} onChange={(e) => setFtp(e.target.value)} />
        </div>
        <div>
          <label style={labelStyle}>Max-HF (bpm)</label>
          <input style={fieldStyle} type="number" value={maxHr} onChange={(e) => setMaxHr(e.target.value)} />
        </div>
        <div>
          <label style={labelStyle}>Ruhe-HF (bpm)</label>
          <input style={fieldStyle} type="number" value={restHr} onChange={(e) => setRestHr(e.target.value)} />
        </div>
        <div>
          <label style={labelStyle} htmlFor="threshold-hr">
            Schwellen-HF (bpm)
          </label>
          <input
            id="threshold-hr"
            style={fieldStyle}
            type="number"
            value={thresholdHr ?? estimate}
            onChange={(e) => setThresholdHr(e.target.value)}
          />
          <div style={{ fontSize: 11.5, color: C.sub, marginTop: 6, maxWidth: 190 }}>
            {thresholdHr == null ? (
              'Schätzung: 90 % der Max-HF'
            ) : (
              <button type="button" onClick={() => setThresholdHr(null)} style={{ ...buttonStyle, padding: '4px 10px', fontSize: 11.5 }}>
                Schätzung verwenden ({estimate})
              </button>
            )}
          </div>
        </div>
      </div>
      {error && (
        <div role="alert" style={{ color: C.warn, fontSize: 13, marginBottom: 12 }}>
          {error}
        </div>
      )}
      <button onClick={save} style={primaryButtonStyle}>
        Speichern
      </button>
    </Panel>
  );
}
