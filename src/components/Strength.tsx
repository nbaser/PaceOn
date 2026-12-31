import { useMemo } from 'react';
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from 'recharts';
import type { Day, DerivedSession } from '../types';
import { C, Chart, Empty, Panel, Stat, buttonStyle, fmtDate, fmtDateTime, fmtDuration, fmtKg, fmtLoad, fmtTime, shortDate, tipStyle } from './ui';
import { exerciseLabel } from './exercises';
import { exerciseSummaries, strengthWeeks } from '../metrics/strength';
import { addDays, mean } from '../metrics/utils';

const RECENT_DAYS = 28;
const MAX_BARS = 20;
const LIST_LENGTH = 10;

interface StrengthProps {
  sessions: DerivedSession[];
  today: Day;
  onOpenSession: (id: number) => void;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export default function Strength({ sessions, today, onOpenSession }: StrengthProps) {
  const strength = useMemo(() => sessions.filter((s) => s.sport === 'strength'), [sessions]);
  const weeks = useMemo(() => strengthWeeks(strength, today), [strength, today]);
  const { exercises, unknownSets } = useMemo(() => exerciseSummaries(strength), [strength]);
  if (!strength.length) {
    return <Empty t="Noch kein Krafttraining in diesem Bestand. Lade eine FIT-Datei hoch oder starte in den Einstellungen einen Sync mit Intervals.icu." />;
  }

  const recent = strength.filter((s) => s.date > addDays(today, -RECENT_DAYS) && s.date <= today);
  const sum = (pick: (s: DerivedSession) => number | null | undefined) => recent.reduce((total, s) => total + (pick(s) ?? 0), 0);
  const sets = sum((s) => s.sets?.length);
  const setsWithReps = recent.flatMap((s) => (s.sets ?? []).filter((set) => set.reps));
  const rests = recent.flatMap((s) => s.avgRestSec ?? []);
  const volume = sum((s) => s.volumeKg);
  const volumeData = strength
    .filter((s) => s.volumeKg)
    .slice(-MAX_BARS)
    .map((s) => ({ id: s.id, d: shortDate(s.date), title: fmtDateTime(s.startTime), volume: s.volumeKg }));

  return (
    <div>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 18 }}>
        <Stat
          label="Einheiten"
          value={recent.length}
          hint={`letzte 4 Wochen · ${strength.length} insgesamt`}
          accent={C.strength}
          info="Krafteinheiten der letzten 28 Tage."
        />
        <Stat
          label="Trainingszeit"
          value={(sum((s) => s.durationMin) / 60).toFixed(1)}
          unit="h"
          hint="letzte 4 Wochen"
          info="Gesamte Dauer der Einheiten, Satzpausen eingeschlossen."
        />
        <Stat
          label="Sätze"
          value={sets}
          hint={setsWithReps.length ? `Ø ${Math.round(mean(setsWithReps.map((s) => s.reps ?? 0)))} Wiederholungen je Satz` : 'letzte 4 Wochen'}
          info="Sätze der letzten 28 Tage. Der leere Satz, den die Uhr beim Beenden anlegt, zählt nicht."
        />
        <Stat
          label="Bewegtes Gewicht"
          value={volume ? Math.round(volume).toLocaleString('de-DE') : '–'}
          unit={volume ? 'kg' : undefined}
          hint="letzte 4 Wochen"
          accent={C.strength}
          info="Wiederholungen × Gewicht, über alle Sätze summiert. Sätze ohne eingetragenes Gewicht, etwa mit dem eigenen Körpergewicht, fehlen darin."
        />
        <Stat
          label="Ø Satzpause"
          value={rests.length ? fmtTime(mean(rests)) : '–'}
          unit={rests.length ? 'min' : undefined}
          hint="letzte 4 Wochen"
          info="Mittlere Zeit zwischen dem Ende eines Satzes und dem Beginn des nächsten, auch beim Wechsel der Übung."
        />
      </div>

      <div className="charts">
        <Panel title="Sätze je Woche" note="Die letzten 12 Wochen, Montag bis Sonntag.">
          <Chart height={200}>
            <BarChart data={weeks.map((w) => ({ ...w, d: shortDate(w.start) }))} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
              <CartesianGrid stroke={C.grid} vertical={false} />
              <XAxis dataKey="d" tick={{ fontSize: 11, fill: C.sub }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: C.sub }} />
              <Tooltip
                contentStyle={tipStyle}
                cursor={{ fill: C.grid }}
                labelFormatter={(_l, payload) => {
                  const week = payload?.[0]?.payload;
                  return week && `${fmtDate(week.start)} – ${fmtDate(week.end)}`;
                }}
                formatter={(v: number, name: string, item: { payload?: { sessions: number } }) => [`${v} in ${plural(item.payload?.sessions ?? 0, 'Einheit', 'Einheiten')}`, name]}
              />
              <Bar dataKey="sets" name="Sätze" fill={C.strength} radius={[4, 4, 0, 0]} maxBarSize={34} isAnimationActive={false} />
            </BarChart>
          </Chart>
        </Panel>

        {volumeData.length > 0 && (
          <Panel title="Bewegtes Gewicht je Einheit" note="Wiederholungen × Gewicht. Vergleichbar sind vor allem Einheiten mit ähnlichen Übungen.">
            <Chart height={200}>
              <BarChart data={volumeData} margin={{ top: 8, right: 8, left: -6, bottom: 0 }}>
                <CartesianGrid stroke={C.grid} vertical={false} />
                <XAxis dataKey="id" tickFormatter={(id: number) => volumeData.find((v) => v.id === id)?.d ?? ''} tick={{ fontSize: 11, fill: C.sub }} />
                <YAxis tickFormatter={(v: number) => v.toLocaleString('de-DE')} tick={{ fontSize: 11, fill: C.sub }} />
                <Tooltip
                  contentStyle={tipStyle}
                  cursor={{ fill: C.grid }}
                  labelFormatter={(_l, payload) => payload?.[0]?.payload.title}
                  formatter={(v: number) => [fmtKg(v), 'Bewegtes Gewicht']}
                />
                <Bar dataKey="volume" fill={C.strength} radius={[4, 4, 0, 0]} maxBarSize={34} isAnimationActive={false} />
              </BarChart>
            </Chart>
          </Panel>
        )}

        <Panel title="Letzte Einheiten" note="Die Belastung stammt aus der Herzfrequenz. Beim Krafttraining unterschätzt sie, wie stark die Muskeln gefordert waren.">
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {strength
              .slice(-LIST_LENGTH)
              .reverse()
              .map((s) => (
                <li key={s.id} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 12px', padding: '10px 0', borderTop: `1px solid ${C.grid}` }}>
                  <div style={{ flex: '1 1 200px' }}>
                    <div style={{ fontSize: 14, fontWeight: 700 }}>{fmtDateTime(s.startTime)}</div>
                    <div style={{ fontSize: 12.5, color: C.sub, marginTop: 4, lineHeight: 1.5 }}>
                      {[
                        fmtDuration(s.durationMin),
                        s.sets?.length && plural(s.sets.length, 'Satz', 'Sätze'),
                        s.volumeKg && fmtKg(s.volumeKg),
                        s.avgHr && `Ø ${s.avgHr} bpm`,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                      <br />
                      {fmtLoad(s)}
                    </div>
                  </div>
                  <button type="button" onClick={() => onOpenSession(s.id)} aria-label={`Details vom ${fmtDateTime(s.startTime)}`} style={{ ...buttonStyle, padding: '7px 12px' }}>
                    Details
                  </button>
                </li>
              ))}
          </ul>
        </Panel>

        {exercises.length > 0 && (
          <Panel
            title="Erkannte Übungen"
            note={unknownSets ? `Bei ${plural(unknownSets, 'Satz', 'Sätzen')} hat die Uhr keine Übung erkannt. Sie fehlen in dieser Liste.` : undefined}
          >
            <table className="splits">
              <thead>
                <tr style={{ color: C.sub }}>
                  <th>Übung</th>
                  <th>Sätze</th>
                  <th>Schwerster Satz</th>
                  <th>Zuletzt</th>
                </tr>
              </thead>
              <tbody>
                {exercises.map((e) => (
                  <tr key={e.exercise} style={{ borderTop: `1px solid ${C.grid}` }}>
                    <td>{exerciseLabel(e.exercise)}</td>
                    <td>{e.sets}</td>
                    <td>{e.best ? `${e.best.reps ? `${e.best.reps} × ` : ''}${fmtKg(e.best.weightKg)}` : '–'}</td>
                    <td>{shortDate(e.lastDate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        )}
      </div>
    </div>
  );
}
