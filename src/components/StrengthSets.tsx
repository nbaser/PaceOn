import type { StrengthSet } from '../types';
import { C, Panel, fmtKg, fmtTime } from './ui';
import { exerciseLabel } from './exercises';
import { restBefore } from '../metrics/strength';

/** Alle Sätze einer Krafteinheit in ihrer Reihenfolge. */
export default function StrengthSets({ sets }: { sets: StrengthSet[] }) {
  if (!sets.length) {
    return (
      <Panel title="Sätze">
        <div style={{ fontSize: 13, color: C.sub }}>
          Zu dieser Einheit gibt es keine Satzdaten. Wurde sie mit einer älteren Version importiert, lade die FIT-Datei erneut hoch.
        </div>
      </Panel>
    );
  }
  const rests = restBefore(sets);
  return (
    <Panel title="Sätze" note="Wiederholungen und Gewicht so, wie sie auf der Uhr stehen. Übungen, die die Uhr nicht erkannt hat, bleiben ohne Namen.">
      <table className="splits">
        <thead>
          <tr style={{ color: C.sub }}>
            <th>Satz</th>
            <th>Wdh.</th>
            <th>Gewicht</th>
            <th>Dauer</th>
            <th>Pause davor</th>
          </tr>
        </thead>
        <tbody>
          {sets.map((set, i) => (
            <tr key={i} style={{ borderTop: `1px solid ${C.grid}` }}>
              <td>
                {i + 1}
                {set.exercise && <span className="mark" style={{ color: C.sub }}>{exerciseLabel(set.exercise)}</span>}
              </td>
              <td>{set.reps ?? '–'}</td>
              <td>{set.weightKg ? fmtKg(set.weightKg) : '–'}</td>
              <td>{set.durationSec == null ? '–' : fmtTime(set.durationSec)}</td>
              <td>{rests[i] == null ? '–' : fmtTime(rests[i])}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}
