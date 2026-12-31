import { useMemo, useState } from 'react';
import { CartesianGrid, ComposedChart, Line, Tooltip, XAxis, YAxis } from 'recharts';
import type { Day, DerivedSession } from '../types';
import { C, Chart, Panel, SPORT_COLORS, Segmented, ZONE_LABELS, fmtDate, fmtPace, shortDate, tipStyle } from './ui';
import { MIN_TREND_SESSIONS, hrTrend } from '../metrics/hrTrend';
import { addDays } from '../metrics/utils';

const ZONES = ZONE_LABELS.map((label, i): [number, string] => [i, label.slice(0, 2)]);
const PERIODS: [number, string][] = [
  [28, '4 Wochen'],
  [90, '3 Monate'],
  [0, 'Alles'],
];

interface HrTrendProps {
  sessions: DerivedSession[];
  sport: 'cycling' | 'running';
  zoneBounds: number[];
  today: Day;
}

/** Fortschritt bei gleicher Herzfrequenz: Pace beim Laufen, Leistung beim Rad. */
export default function HrTrend({ sessions, sport, zoneBounds, today }: HrTrendProps) {
  const [zone, setZone] = useState(1);
  const [days, setDays] = useState(90);
  const { points, trend } = useMemo(() => hrTrend(sessions, sport, zone, days, today), [sessions, sport, zone, days, today]);

  const isRun = sport === 'running';
  const show = (v: number) => (isRun ? `${fmtPace(v)} /km` : `${Math.round(v)} W`);
  const upper = zoneBounds[zone + 1];
  const range = zone === 0 ? `unter ${upper} bpm` : upper ? `${zoneBounds[zone]}–${upper - 1} bpm` : `ab ${zoneBounds[zone]} bpm`;
  const amount = trend && Math.round(Math.abs(trend.change) * (isRun ? 60 : 1));
  const isBetter = trend && (isRun ? trend.change < 0 : trend.change > 0);
  const word = isRun ? (isBetter ? 'schneller' : 'langsamer') : isBetter ? 'mehr' : 'weniger';

  return (
    <Panel
      title={isRun ? 'Pace bei gleicher Herzfrequenz' : 'Leistung bei gleicher Herzfrequenz'}
      note={`${isRun ? 'Wirst du bei gleichem Puls schneller' : 'Trittst du bei gleichem Puls mehr Watt'}, wächst deine Grundlage. Gezählt wird nur die Zeit im gewählten Bereich, ohne die ersten 10 Minuten und ohne Stillstand. Hitze und Höhenmeter können einzelne Werte verschieben.`}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
        <Segmented label="HF-Bereich" options={ZONES} value={zone} onChange={setZone} />
        <Segmented label="Zeitraum" options={PERIODS} value={days} onChange={setDays} />
      </div>
      <div style={{ fontSize: 12.5, color: C.sub, marginBottom: 10 }}>
        {ZONE_LABELS[zone]} · {range}
      </div>
      {points.length === 0 ? (
        <div style={{ fontSize: 13, color: C.sub }}>
          {isRun ? 'Kein Lauf' : 'Keine Fahrt mit Leistungsdaten'} mit mindestens 5 Minuten in diesem Bereich. Wähle einen anderen Bereich oder Zeitraum.
        </div>
      ) : (
        <>
          <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 8, color: !trend || !amount ? C.ink : isBetter ? C.good : C.warn }}>
            {trend
              ? amount
                ? `Trend: ${amount} ${isRun ? 's/km' : 'W'} ${word} in ${trend.days} Tagen`
                : 'Trend: unverändert'
              : `Trendlinie ab ${MIN_TREND_SESSIONS} Einheiten, bisher ${points.length}`}
          </div>
          <Chart height={210}>
            <ComposedChart data={points} margin={{ top: 8, right: 14, left: -10, bottom: 0 }}>
              <CartesianGrid stroke={C.grid} vertical={false} />
              <XAxis
                dataKey="x"
                type="number"
                domain={['dataMin', 'dataMax']}
                allowDecimals={false}
                tickFormatter={(x: number) => shortDate(addDays(points[0].date, x))}
                tick={{ fontSize: 11, fill: C.sub }}
              />
              <YAxis
                reversed={isRun}
                domain={isRun ? ['dataMin - 0.2', 'dataMax + 0.2'] : ['dataMin - 10', 'dataMax + 10']}
                tickFormatter={isRun ? fmtPace : (v: number) => `${Math.round(v)}`}
                tick={{ fontSize: 11, fill: C.sub }}
              />
              <Tooltip contentStyle={tipStyle} labelFormatter={(_x, payload) => fmtDate(payload?.[0]?.payload.date)} formatter={(v: number, name: string) => [show(v), name]} />
              <Line dataKey="value" name={isRun ? 'Pace' : 'Leistung'} stroke="none" dot={{ r: 4, fill: SPORT_COLORS[sport], stroke: 'none' }} isAnimationActive={false} />
              {trend && <Line dataKey="trend" name="Trend" stroke={C.amber} strokeWidth={2} strokeDasharray="6 4" dot={false} activeDot={false} isAnimationActive={false} />}
            </ComposedChart>
          </Chart>
        </>
      )}
    </Panel>
  );
}
