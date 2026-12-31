import { useMemo, useState, type ReactNode } from 'react';
import type { DerivedSession, TrackPoint } from '../types';
import { C, Panel, Segmented, fmtPace, fmtTime } from './ui';
import { buildSplits, type Split } from '../metrics/track';

const LENGTHS: [number, string][] = [
  [1000, '1 km'],
  [5000, '5 km'],
];
const paceOf = (speed: number) => 1000 / speed / 60;

function halvesText(track: TrackPoint[]) {
  const last = track[track.length - 1];
  const [first, second] = buildSplits(track, (last.d + (last.speed || 0) * last.dt) / 2);
  if (!first?.speed || !second?.speed) return null;
  const diff = Math.round((paceOf(second.speed) - paceOf(first.speed)) * 60);
  if (Math.abs(diff) < 2) return 'Beide Hälften waren gleich schnell.';
  return `Die zweite Hälfte war ${Math.abs(diff)} s/km ${diff < 0 ? 'schneller' : 'langsamer'} als die erste.`;
}

export default function Splits({ session }: { session: DerivedSession }) {
  const isRun = session.sport === 'running';
  const [length, setLength] = useState(isRun ? 1000 : 5000);
  const { track } = session;
  const splits = useMemo(() => buildSplits(track, length), [track, length]);
  const note = useMemo(() => (isRun && splits.length > 1 ? halvesText(track) : null), [isRun, splits, track]);

  if (!splits.length) {
    if (!session.distanceKm) return null;
    return (
      <Panel title="Abschnitte">
        <div style={{ fontSize: 13, color: C.sub }}>
          Dieser Einheit fehlen Tempodaten. Lade die FIT-Datei erneut hoch oder starte einen vollständigen Sync, um sie zu ergänzen.
        </div>
      </Panel>
    );
  }

  const fullSpeeds = splits.flatMap((s) => (!s.partial && s.speed ? [s.speed] : []));
  const speeds = fullSpeeds.length > 1 ? fullSpeeds : [];
  const [fastest, slowest] = [Math.max(...speeds), Math.min(...speeds)];
  const has = (key: keyof Split) => splits.some((s) => s[key] != null);
  const columns: [label: string, render: (s: Split) => ReactNode][] = [
    ['Zeit', (s) => fmtTime(s.sec)],
    isRun ? ['Pace', (s) => `${fmtPace(s.speed ? paceOf(s.speed) : null)} /km`] : ['Tempo', (s) => (s.speed ? `${(s.speed * 3.6).toFixed(1)} km/h` : '–')],
  ];
  if (has('avgHr')) columns.push(['Ø HF', (s) => s.avgHr ?? '–']);
  if (!isRun && session.hasPower) columns.push(['Ø Leis\u00adtung', (s) => (s.avgPower != null ? `${s.avgPower} W` : '–')]);
  if (has('ascent')) columns.push(['An\u00adstieg ca.', (s) => `${s.ascent} m`]);

  return (
    <Panel title="Abschnitte" note={note}>
      {!isRun && (
        <div style={{ display: 'flex', marginBottom: 10 }}>
          <Segmented label="Abschnittslänge" options={LENGTHS} value={length} onChange={setLength} />
        </div>
      )}
        <table className="splits">
          <thead>
            <tr style={{ color: C.sub }}>
              <th>km</th>
              {columns.map(([label]) => (
                <th key={label}>
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {splits.map((s) => {
              const isFull = speeds.length > 0 && !s.partial;
              const mark = isFull && s.speed === fastest ? 'schnellster' : isFull && s.speed === slowest ? 'langsamster' : null;
              return (
                <tr key={s.from} style={{ borderTop: `1px solid ${C.grid}`, color: s.partial ? C.sub : C.ink }}>
                  <td>
                    {s.partial ? `${((s.from + s.meters) / 1000).toFixed(2)} (angebrochen)` : (s.from + length) / 1000}
                    {mark && <span className="mark" style={{ color: mark === 'schnellster' ? C.good : C.warn }}>{mark}</span>}
                  </td>
                  {columns.map(([label, render]) => (
                    <td key={label}>
                      {render(s)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
    </Panel>
  );
}
