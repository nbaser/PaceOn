import { useMemo, useState } from 'react';
import { C, Panel, Segmented, fmtPace, fmtTime } from './ui';
import { buildSplits } from '../metrics/track';

const LENGTHS = [
  [1000, '1 km'],
  [5000, '5 km'],
];
const cell = { padding: '7px 10px 7px 0', textAlign: 'right', whiteSpace: 'nowrap' };
const paceOf = (speed) => (speed ? 1000 / speed / 60 : null);

function halvesText(track) {
  const last = track[track.length - 1];
  const [first, second] = buildSplits(track, (last.d + (last.speed || 0) * last.dt) / 2);
  if (!first?.speed || !second?.speed) return null;
  const diff = Math.round((paceOf(second.speed) - paceOf(first.speed)) * 60);
  if (Math.abs(diff) < 2) return 'Beide Hälften waren gleich schnell.';
  return `Die zweite Hälfte war ${Math.abs(diff)} s/km ${diff < 0 ? 'schneller' : 'langsamer'} als die erste.`;
}

export default function Splits({ session }) {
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

  const full = splits.filter((s) => !s.partial && s.speed);
  const speeds = full.length > 1 ? full.map((s) => s.speed) : [];
  const [fastest, slowest] = [Math.max(...speeds), Math.min(...speeds)];
  const has = (key) => splits.some((s) => s[key] != null);
  const columns = [
    ['Zeit', (s) => fmtTime(s.sec)],
    isRun ? ['Pace', (s) => `${fmtPace(paceOf(s.speed))} /km`] : ['Tempo', (s) => (s.speed ? `${(s.speed * 3.6).toFixed(1)} km/h` : '–')],
    has('avgHr') && ['Ø HF', (s) => s.avgHr ?? '–'],
    !isRun && session.hasPower && ['Ø Leistung', (s) => (s.avgPower != null ? `${s.avgPower} W` : '–')],
    has('ascent') && ['Anstieg ca.', (s) => `${s.ascent} m`],
  ].filter(Boolean);

  return (
    <Panel title="Abschnitte" note={note}>
      {!isRun && (
        <div style={{ display: 'flex', marginBottom: 10 }}>
          <Segmented label="Abschnittslänge" options={LENGTHS} value={length} onChange={setLength} />
        </div>
      )}
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, fontVariantNumeric: 'tabular-nums' }}>
          <thead>
            <tr style={{ color: C.sub, fontSize: 12 }}>
              <th style={{ ...cell, textAlign: 'left', fontWeight: 600 }}>km</th>
              {columns.map(([label]) => (
                <th key={label} style={{ ...cell, fontWeight: 600 }}>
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
                  <td style={{ ...cell, textAlign: 'left' }}>
                    {s.partial ? `${((s.from + s.meters) / 1000).toFixed(2)} (angebrochen)` : (s.from + length) / 1000}
                    {mark && <span style={{ marginLeft: 8, fontSize: 11.5, color: mark === 'schnellster' ? C.good : C.warn }}>{mark}</span>}
                  </td>
                  {columns.map(([label, render]) => (
                    <td key={label} style={cell}>
                      {render(s)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
