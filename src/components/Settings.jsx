import { useState } from 'react';
import { C, Panel, inputStyle, primaryButtonStyle } from './ui';

const fieldStyle = { ...inputStyle, width: 100 };

const labelStyle = { fontSize: 12.5, color: C.sub, marginBottom: 4, display: 'block', fontWeight: 600 };

export default function Settings({ athlete, onChange, onClose }) {
  const [ftp, setFtp] = useState(athlete.ftp);
  const [maxHr, setMaxHr] = useState(athlete.maxHr);
  const [restHr, setRestHr] = useState(athlete.restHr);

  const save = () => {
    onChange({
      ...athlete,
      ftp: Number(ftp) || athlete.ftp,
      maxHr: Number(maxHr) || athlete.maxHr,
      restHr: Number(restHr) || athlete.restHr,
    });
    onClose();
  };

  return (
    <Panel
      title="Athleten-Einstellungen"
      note="FTP und HF-Werte fließen in alle Kennzahlen ein (IF, TSS, TRIMP, Zonen). Änderungen wirken sofort, ohne dass Dateien erneut importiert werden müssen."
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
      </div>
      <button onClick={save} style={primaryButtonStyle}>
        Speichern
      </button>
    </Panel>
  );
}
