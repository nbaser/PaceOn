import type { DerivedSession } from '../types';
import { C, Panel, ZONE_LABELS, fmtPace, fmtTime } from './ui';
import { RANK_DAYS, sessionBests } from '../metrics/bests';
import { BASELINE_DAYS, compareAtHr } from '../metrics/hrTrend';

type Comparison = NonNullable<ReturnType<typeof compareAtHr>>;

function comparisonText(session: DerivedSession, comparison: Comparison) {
  const { value, average, diff, zone, count } = comparison;
  const isRun = session.sport === 'running';
  const amount = isRun ? Math.round(Math.abs(diff) * 60) : Math.round(Math.abs(diff));
  const isBetter = isRun ? diff < 0 : diff > 0;
  const headline = !amount
    ? 'Genau dein Schnitt'
    : isRun
      ? `${amount} s/km ${isBetter ? 'schneller' : 'langsamer'} als sonst`
      : `${amount} W ${isBetter ? 'mehr' : 'weniger'} als sonst`;
  const show = (v: number) => (isRun ? `${fmtPace(v)} /km` : `${Math.round(v)} W`);
  return {
    headline,
    color: !amount ? C.ink : isBetter ? C.good : C.warn,
    detail: `Bei Herzfrequenz in ${ZONE_LABELS[zone]}: ${show(value)}, im Schnitt der ${count} Einheiten aus den ${BASELINE_DAYS} Tagen davor ${show(average)}. Hitze, Wind und Höhenmeter können den Vergleich verschieben.`,
  };
}

/** Einordnung: Vergleich bei gleicher HF und Bestwerte mit Rang. */
export default function SessionInsights({ session, sessions }: { session: DerivedSession; sessions: DerivedSession[] }) {
  const comparison = compareAtHr(session, sessions);
  const bests = sessionBests(session, sessions);
  if (!comparison && !bests.length) return null;
  const text = comparison && comparisonText(session, comparison);
  return (
    <Panel title="Einordnung">
      {text && (
        <div style={{ margin: '10px 0 18px' }}>
          <div style={{ fontSize: 20, fontWeight: 700, color: text.color }}>{text.headline}</div>
          <div style={{ fontSize: 12.5, color: C.sub, marginTop: 4, maxWidth: 620, lineHeight: 1.5 }}>{text.detail}</div>
        </div>
      )}
      {bests.length > 0 && (
        <dl style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(125px, 1fr))', gap: '16px 14px', margin: '10px 0 0' }}>
          {bests.map((b) => (
            <div key={b.label}>
              <dt style={{ fontSize: 12, color: C.sub }}>{session.sport === 'running' ? 'Schnellste' : 'Beste'} {b.label}</dt>
              <dd style={{ margin: '3px 0 0', fontSize: 17, fontWeight: 700 }}>
                {b.unit === 'sec' ? fmtTime(b.value) : `${b.value} W`}
                <span style={{ display: 'block', marginTop: 2, fontSize: 11.5, fontWeight: 600, color: b.rank === 1 && b.of > 1 ? C.good : C.sub }}>
                  {b.of > 1 ? `Platz ${b.rank} von ${b.of} (${RANK_DAYS} Tage)` : `einziger Wert in ${RANK_DAYS} Tagen`}
                </span>
              </dd>
            </div>
          ))}
        </dl>
      )}
    </Panel>
  );
}
