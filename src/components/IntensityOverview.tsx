import { useMemo } from 'react';
import { Bar, BarChart, CartesianGrid, ReferenceLine, Tooltip, XAxis, YAxis } from 'recharts';
import type { Day, DerivedSession } from '../types';
import { C, Chart, Legend, Panel, ZONE_COLORS, fmtDate, shortDate, tipStyle } from './ui';
import { EASY_SHARE, intensityDistribution } from '../metrics/intensity';

const PARTS = [
  ['easy', 'Locker (Z1–Z2)', ZONE_COLORS[1]],
  ['medium', 'Mittel (Z3)', ZONE_COLORS[3]],
  ['hard', 'Hart (Z4–Z5)', ZONE_COLORS[4]],
];
const percent = (v: number | null) => `${Math.round((v ?? 0) * 100)} %`;

export default function IntensityOverview({ sessions, today }: { sessions: DerivedSession[]; today: Day }) {
  const { weeks, last28 } = useMemo(() => intensityDistribution(sessions, today), [sessions, today]);
  const data = weeks.map((w) => ({ ...w, label: shortDate(w.start) }));
  const missing = last28.withoutHr;
  return (
    <Panel title="Locker oder hart?" note="Anteil der Trainingszeit je HF-Bereich und Woche, Rad und Lauf zusammen. Im Grundlagenaufbau gelten rund 80 % locker als Orientierung.">
      <div style={{ fontSize: 13, color: C.sub, marginBottom: 12, lineHeight: 1.5 }}>
        {last28.easy == null ? (
          'In den letzten 4 Wochen gab es keine Einheit mit Herzfrequenz.'
        ) : (
          <>
            <span style={{ fontSize: 20, fontWeight: 700, color: last28.easy >= EASY_SHARE ? C.good : C.ink }}>{percent(last28.easy)} locker</span> in den
            letzten 4 Wochen, {percent(last28.medium)} mittel, {percent(last28.hard)} hart
          </>
        )}
        {missing > 0 && ` · ${missing} ${missing === 1 ? 'Einheit' : 'Einheiten'} ohne HF nicht gezählt`}
      </div>
      <Chart height={190}>
        <BarChart data={data} margin={{ top: 4, right: 8, left: -14, bottom: 0 }}>
          <CartesianGrid stroke={C.grid} vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: C.sub }} />
          <YAxis domain={[0, 1]} ticks={[0, 0.2, 0.4, 0.6, 0.8, 1]} tickFormatter={percent} tick={{ fontSize: 11, fill: C.sub }} />
          <Tooltip
            contentStyle={tipStyle}
            labelFormatter={(_l, payload) => {
              const week = payload?.[0]?.payload;
              return week && `${fmtDate(week.start)} – ${fmtDate(week.end)}${week.withoutHr ? ` · ohne HF: ${week.withoutHr}` : ''}`;
            }}
            formatter={(v: number, name: string) => [percent(v), name]}
          />
          {PARTS.map(([key, name, color]) => (
            <Bar key={key} dataKey={key} name={name} stackId="share" fill={color} maxBarSize={34} />
          ))}
          <ReferenceLine y={EASY_SHARE} stroke={C.good} strokeDasharray="5 3" />
        </BarChart>
      </Chart>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 16px', marginTop: 6, fontSize: 11.5, color: C.sub }}>
        {PARTS.map(([key, name, color]) => (
          <Legend key={key} c={color} t={name} />
        ))}
        <Legend c={C.good} t="80 % locker" />
      </div>
    </Panel>
  );
}
