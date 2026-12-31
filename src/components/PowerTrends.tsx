import { CartesianGrid, ComposedChart, Line, LineChart, Tooltip, XAxis, YAxis } from 'recharts';
import type { AthleteEntry, Day, DerivedSession } from '../types';
import { C, Chart, Legend, Panel, fmtDate, shortDate, tipStyle } from './ui';
import { MIN_HARD_RIDES, RANK_DAYS, comparePowerCurves, ftpTrend } from '../metrics/bests';
import { addDays, daysBetween } from '../metrics/utils';

const windowLabel = (w: number) => (w < 60 ? `${w} s` : `${w / 60} min`);

export function PowerCurveComparison({ sessions, today }: { sessions: DerivedSession[]; today: Day }) {
  const { rows, currentRides, previousRides } = comparePowerCurves(sessions, today);
  if (!currentRides && !previousRides) return null;
  return (
    <Panel title="Leistungskurve im Vergleich" note="Beste Durchschnittsleistung je Zeitfenster. Nur wenn du in beiden Zeiträumen auch hart gefahren bist, zeigt der Abstand echten Fortschritt.">
      <Chart height={220}>
        <LineChart data={rows.map((r) => ({ ...r, w: windowLabel(r.window) }))} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
          <CartesianGrid stroke={C.grid} vertical={false} />
          <XAxis dataKey="w" tick={{ fontSize: 11, fill: C.sub }} />
          <YAxis tick={{ fontSize: 11, fill: C.sub }} />
          <Tooltip contentStyle={tipStyle} formatter={(v: number, name: string) => [`${v} W`, name]} />
          <Line dataKey="previous" name="6 Wochen davor" stroke={C.sub} strokeWidth={2} strokeDasharray="6 4" dot={{ r: 3 }} isAnimationActive={false} />
          <Line dataKey="current" name="Letzte 6 Wochen" stroke={C.cyc} strokeWidth={2.5} dot={{ r: 4 }} isAnimationActive={false} />
        </LineChart>
      </Chart>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 16px', marginTop: 6, fontSize: 11.5, color: C.sub }}>
        <Legend c={C.cyc} t={`Letzte 6 Wochen (Fahrten: ${currentRides})`} />
        <Legend c={C.sub} t={`6 Wochen davor (Fahrten: ${previousRides})`} />
      </div>
    </Panel>
  );
}

/** Eingestellte FTP als Stufen, Schätzungen aus harten Fahrten als Punkte. */
export function FtpHistory({ sessions, history, today }: { sessions: DerivedSession[]; history: AthleteEntry[]; today: Day }) {
  const { estimates, forecast } = ftpTrend(sessions, today);
  const ftpOn = (day: Day) => (history.findLast((e) => !e.validFrom || e.validFrom <= day) ?? history[0]).ftp;
  const firstRide = sessions.find((s) => s.sport === 'cycling')?.date ?? today;
  const changes = history.map((e) => e.validFrom).filter((d): d is Day => d != null && d <= today);
  const start = [firstRide, today, ...changes].sort()[0];
  const byDate = new Map<Day, { ftp: number; estimate?: number }>([start, ...changes, today].map((d) => [d, { ftp: ftpOn(d) }]));
  estimates.forEach((e) => {
    const point = byDate.get(e.date) ?? { ftp: ftpOn(e.date) };
    byDate.set(e.date, { ...point, estimate: Math.max(e.value, point.estimate ?? 0) });
  });
  const data = [...byDate].sort(([a], [b]) => a.localeCompare(b)).map(([date, p]) => ({ date, x: daysBetween(start, date), ...p }));
  const change = forecast ? Math.round(forecast.perMonth) : 0;
  const signedChange = `${change > 0 ? '+' : change < 0 ? '−' : '±'}${Math.abs(change)}`;

  return (
    <Panel
      title="FTP-Verlauf"
      note={
        forecast
          ? `Trend aus ${estimates.length} harten Fahrten: ${signedChange} W pro Monat. Hält er an, liegt deine FTP am ${fmtDate(forecast.date)} bei etwa ${forecast.low} bis ${forecast.high} W. Das ist eine Hochrechnung, keine Zusage.`
          : `Ein Ausblick erscheint ab ${MIN_HARD_RIDES} harten Fahrten über mindestens 4 Wochen, bisher ${estimates.length} in ${RANK_DAYS} Tagen. Hart heißt: beste 20 Minuten bei mindestens 90 % der FTP.`
      }
    >
      <Chart height={200}>
        <ComposedChart data={data} margin={{ top: 8, right: 14, left: -16, bottom: 0 }}>
          <CartesianGrid stroke={C.grid} vertical={false} />
          <XAxis dataKey="x" type="number" domain={['dataMin', 'dataMax']} allowDecimals={false} tickFormatter={(x: number) => shortDate(addDays(start, x))} tick={{ fontSize: 11, fill: C.sub }} />
          <YAxis domain={['dataMin - 10', 'dataMax + 10']} tickFormatter={(v: number) => `${Math.round(v)}`} tick={{ fontSize: 11, fill: C.sub }} />
          <Tooltip contentStyle={tipStyle} labelFormatter={(_x, payload) => fmtDate(payload?.[0]?.payload.date)} formatter={(v: number, name: string) => [`${v} W`, name]} />
          <Line type="stepAfter" dataKey="ftp" name="Eingestellte FTP" stroke={C.cyc} strokeWidth={2.5} dot={false} isAnimationActive={false} />
          <Line dataKey="estimate" name="Schätzung aus 20 min" stroke="none" dot={{ r: 4, fill: C.amber, stroke: 'none' }} isAnimationActive={false} />
        </ComposedChart>
      </Chart>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 16px', marginTop: 6, fontSize: 11.5, color: C.sub }}>
        <Legend c={C.cyc} t="Eingestellte FTP" />
        <Legend c={C.amber} t="Schätzung aus harten Fahrten" />
      </div>
    </Panel>
  );
}
