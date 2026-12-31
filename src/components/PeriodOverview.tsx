import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Tooltip, XAxis, YAxis } from 'recharts';
import type { DailyLoad, Day, DerivedSession } from '../types';
import { C, Chart, Legend, Panel, Segmented, fmtDate, shortDate, tipStyle } from './ui';
import { rampCheck } from '../metrics/load';
import { aggregatePeriods, type Period, type PeriodUnit, type Totals } from '../metrics/periods';

const MAX_PERIODS = 12;
type Metric = keyof Totals;

const UNITS: [PeriodUnit, string][] = [
  ['week', 'Woche'],
  ['month', 'Monat'],
];
const METRICS: [Metric, string][] = [
  ['hours', 'Stunden'],
  ['km', 'Kilometer'],
  ['load', 'Belastung'],
];
const format: Record<Metric, (v: number) => string> = {
  hours: (v) => `${v.toFixed(1)} h`,
  km: (v) => `${v.toFixed(1)} km`,
  load: (v) => `${Math.round(v)} Punkte`,
};
const NAMES = {
  week: { current: 'Laufende Woche', done: 'Letzte volle Woche', previous: 'Vorwoche' },
  month: { current: 'Laufender Monat', done: 'Letzter voller Monat', previous: 'Vormonat' },
};

function change(value: number, previous: number | undefined) {
  if (!previous) return null;
  const percent = Math.round((value / previous - 1) * 100);
  return `${percent > 0 ? '+' : percent < 0 ? '−' : '±'}${Math.abs(percent)} %`;
}

interface ComparisonProps {
  label: string;
  period?: Period;
  previous?: Period;
  previousLabel: string;
  metric: Metric;
}

function Comparison({ label, period, previous, previousLabel, metric }: ComparisonProps) {
  if (!period) return null;
  const value = period.total[metric];
  const before = previous?.total[metric];
  const delta = previous && !period.incomplete ? change(value, before) : null;
  return (
    <div style={{ flex: '1 1 220px' }}>
      <div style={{ fontSize: 12.5, color: C.sub }}>
        {label}
        {period.incomplete && ' (unvollständig)'}
      </div>
      <div style={{ fontSize: 20, fontWeight: 700, margin: '3px 0' }}>{format[metric](value)}</div>
      {previous && (
        <div style={{ fontSize: 12, color: C.sub }}>
          {previousLabel}: {format[metric](previous.total[metric])}
          {delta && ` (${delta})`}
        </div>
      )}
    </div>
  );
}

export default function PeriodOverview({ sessions, dailyLoad, today }: { sessions: DerivedSession[]; dailyLoad: DailyLoad; today: Day }) {
  const [unit, setUnit] = useState<PeriodUnit>('week');
  const [metric, setMetric] = useState<Metric>('hours');
  const periods = useMemo(() => aggregatePeriods(sessions, unit, today), [sessions, unit, today]);
  const ramp = useMemo(() => rampCheck(dailyLoad, today), [dailyLoad, today]);

  const data = periods.slice(-MAX_PERIODS).map((p) => ({
    label: `${unit === 'week' ? shortDate(p.start) : `${p.start.slice(5, 7)}/${p.start.slice(2, 4)}`}${p.incomplete ? ' *' : ''}`,
    title: `${fmtDate(p.start)} – ${fmtDate(p.end)}${p.incomplete ? ' (unvollständig)' : ''}`,
    cycling: p.cycling[metric],
    running: p.running[metric],
    strength: p.strength[metric],
    incomplete: p.incomplete,
  }));
  const [beforeDone, done, current] = [periods.at(-3), periods.at(-2), periods.at(-1)];
  const names = NAMES[unit];
  const hasStrength = metric !== 'km' && data.some((d) => d.strength > 0);

  const bar = (key: string, name: string, color: string, radius: [number, number, number, number]) => (
    <Bar dataKey={key} name={name} stackId="sport" fill={color} radius={radius} maxBarSize={34}>
      {data.map((d) => (
        <Cell key={d.label} fillOpacity={d.incomplete ? 0.5 : 1} />
      ))}
    </Bar>
  );

  return (
    <Panel title="Umfang" note={`Wochen laufen von Montag bis Sonntag. * = noch nicht abgeschlossen.`}>
      {ramp?.warn && (
        <div style={{ margin: '0 0 16px', padding: '12px 14px', border: `1px solid ${C.amber}`, borderRadius: 14, fontSize: 13, lineHeight: 1.6 }}>
          <strong>⚠ Schnelle Steigerung:</strong> In den letzten 7 Tagen kamen {Math.round(ramp.last7)} Belastungspunkte zusammen,
          das {ramp.ratio.toFixed(1)}-Fache deines Wochenschnitts der letzten 28 Tage. Viele Sportler planen dann ein paar ruhigere
          Tage ein. Das ist eine Faustregel, keine medizinische Aussage.
        </div>
      )}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
        <Segmented label="Zeitraum" options={UNITS} value={unit} onChange={setUnit} />
        <Segmented label="Kennzahl" options={METRICS} value={metric} onChange={setMetric} />
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, marginBottom: 16 }}>
        <Comparison label={names.current} period={current} previous={done} previousLabel={names.previous} metric={metric} />
        <Comparison label={names.done} period={done} previous={beforeDone} previousLabel={`${names.previous} davor`} metric={metric} />
      </div>
      <Chart height={200}>
        <BarChart data={data} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
          <CartesianGrid stroke={C.grid} vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: C.sub }} />
          <YAxis tick={{ fontSize: 11, fill: C.sub }} />
          <Tooltip
            contentStyle={tipStyle}
            labelFormatter={(_label, payload) => payload?.[0]?.payload.title}
            formatter={(value: number, name: string) => [format[metric](value), name]}
          />
          {bar('cycling', 'Rad', C.cyc, [0, 0, 0, 0])}
          {bar('running', 'Lauf', C.run, hasStrength ? [0, 0, 0, 0] : [4, 4, 0, 0])}
          {hasStrength && bar('strength', 'Kraft', C.strength, [4, 4, 0, 0])}
        </BarChart>
      </Chart>
      <div style={{ display: 'flex', gap: 16, marginTop: 6, fontSize: 11.5, color: C.sub }}>
        <Legend c={C.cyc} t="Rad" />
        <Legend c={C.run} t="Lauf" />
        {hasStrength && <Legend c={C.strength} t="Kraft" />}
      </div>
    </Panel>
  );
}
