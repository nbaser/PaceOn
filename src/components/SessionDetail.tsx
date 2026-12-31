import { memo, useMemo, useState } from 'react';
import { CartesianGrid, Line, LineChart, ReferenceArea, ReferenceLine, Tooltip, XAxis, YAxis } from 'recharts';
import type { CurveKey, DerivedSession, TimelinePoint } from '../types';
import { C, Chart, Panel, SPORT_COLORS, ZoneBar, buttonStyle, fmtDateTime, fmtDuration, fmtKg, fmtLoad, fmtPace, fmtTime, sportLabel, tipStyle } from './ui';
import RouteMap from './RouteMap';
import SessionInsights from './SessionInsights';
import Splits from './Splits';
import StrengthSets from './StrengthSets';
import { steadyHalves } from '../metrics/efficiency';
import { DURABILITY_KJ } from '../metrics/power';
import { hasRouteProfile, withDistance } from '../metrics/route';
import { buildTimeline } from '../metrics/timeline';

const fmtElapsed = (sec: number) => {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return h ? `${h}:${String(m).padStart(2, '0')} h` : `${m} min`;
};

interface Curve {
  label: string;
  color: string;
  format: (v: number) => string;
  axis?: (v: number) => string;
}

const CURVES: Record<CurveKey, Curve> = {
  hr: { label: 'Herzfrequenz', color: '#e36bb0', format: (v) => `${Math.round(v)} bpm` },
  power: { label: 'Leistung', color: SPORT_COLORS.cycling, format: (v) => `${Math.round(v)} W` },
  pace: { label: 'Pace', color: SPORT_COLORS.running, format: (v) => `${fmtPace(v)} /km` },
  altitude: { label: 'Höhe', color: '#a79fc0', format: (v) => `${Math.round(v)} m` },
  cadence: { label: 'Kadenz', color: '#d9822b', format: (v) => `${Math.round(v)} spm` },
  stepLength: { label: 'Schrittlänge', color: '#6fd3b0', format: (v) => `${v.toFixed(2)} m`, axis: (v) => v.toFixed(2) },
};

type Fact = [label: string, value: string | null | undefined];

function facts(s: DerivedSession): Fact[] {
  const unit = (value: number | null | undefined, suffix: string) => (value == null ? null : `${value}${suffix}`);
  const common: Fact[] = [
    ['Dauer', fmtDuration(s.durationMin)],
    ['Distanz', s.distanceKm ? `${s.distanceKm.toFixed(2)} km` : null],
    ['Belastung', fmtLoad(s)],
    ['Ø HF', unit(s.avgHr, ' bpm')],
    ['Max. HF', unit(s.maxHr, ' bpm')],
  ];
  const bySport: Record<string, Fact[]> = {
    cycling: [
      ['Normalized Power', unit(s.np, ' W')],
      ['Ø Leistung', unit(s.avgPower, ' W')],
      ['Intensität (IF)', unit(s.IF, '')],
      ['Variabilität (VI)', unit(s.VI, '')],
      ['Arbeit', unit(s.workKj, ' kJ')],
      [`5 min nach ${DURABILITY_KJ.toLocaleString('de-DE')} kJ`, s.durability && `${s.durability.tired} W (${s.durability.change > 0 ? '+' : s.durability.change < 0 ? '−' : '±'}${Math.abs(s.durability.change)} %)`],
    ],
    running: [
      ['Ø Pace', s.paceMinKm ? `${fmtPace(s.paceMinKm)} /km` : null],
      ['Steigungsbereinigt', s.gradeAdjustedPace ? `${fmtPace(s.gradeAdjustedPace)} /km` : null],
      ['Kadenz', unit(s.cadenceSpm, ' spm')],
      ['Ø Laufleistung (geschätzt)', unit(s.avgEstimatedRunPower, ' W')],
    ],
    strength: [
      ['Sätze', unit(s.sets?.length || null, '')],
      ['Wiederholungen', unit(s.totalReps || null, '')],
      ['Bewegtes Gewicht', s.volumeKg ? fmtKg(s.volumeKg) : null],
      ['Ø Satzpause', s.avgRestSec != null ? `${fmtTime(s.avgRestSec)} min` : null],
    ],
  };
  const tail: Fact[] = [
    ['Effizienz (EF)', unit(s.ef, '')],
    ['Entkopplung', unit(s.decoupling, ' %')],
    ['Höhenmeter', unit(s.ascent || null, ' m')],
    ['Kalorien', unit(s.calories || null, ' kcal')],
    ['Trainingseffekt aerob', unit(s.teAerobic, '')],
    ['Trainingseffekt anaerob', unit(s.teAnaerobic, '')],
  ];
  return [...common, ...(bySport[s.sport] ?? []), ...tail].filter(([, value]) => value != null);
}

/** Pace-Ausreißer (Gehen, Anhalten) sollen die Skala nicht zusammendrücken. */
function paceDomain(timeline: TimelinePoint[]): [number, number] {
  const values = timeline.map((p) => p.pace).filter((v) => v != null).sort((a, b) => a - b);
  const median = values[Math.floor(values.length / 2)];
  return [Math.max(values[0], median * 0.6) - 0.1, Math.min(values[values.length - 1], median * 1.5) + 0.1];
}

interface CurveTooltipProps {
  active?: boolean;
  payload?: { payload: TimelinePoint }[];
  curves: CurveKey[];
}

function CurveTooltip({ active, payload, curves }: CurveTooltipProps) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div style={tipStyle}>
      <div style={{ fontWeight: 700, marginBottom: 4 }}>{fmtElapsed(point.t)}</div>
      {curves.map((key) => {
        const value = point[key];
        return (
          <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 6, lineHeight: 1.7 }}>
            <span style={{ width: 10, height: 3, borderRadius: 2, background: CURVES[key].color }} />
            {CURVES[key].label}: {value == null ? 'keine Daten' : CURVES[key].format(value)}
          </div>
        );
      })}
    </div>
  );
}

interface CurveChartProps {
  curve: CurveKey;
  timeline: TimelinePoint[];
  curves: CurveKey[];
  halves: { from: number; middle: number } | null;
  showHalfLabels: boolean;
  isActive: boolean;
  onActivate: (curve: CurveKey) => void;
  onHover: (index: number | null) => void;
}

const CurveChart = memo(function CurveChart({ curve, timeline, curves, halves, showHalfLabels, isActive, onActivate, onHover }: CurveChartProps) {
  const { label, color } = CURVES[curve];
  const isPace = curve === 'pace';
  const end = timeline[timeline.length - 1].t;
  const halfLabel = (value: string) => (showHalfLabels ? { value, position: 'insideTop' as const, fill: C.sub, fontSize: 11 } : undefined);
  return (
    <div onPointerEnter={() => onActivate(curve)} onPointerDown={() => onActivate(curve)} style={{ display: 'flex', flexDirection: 'column', flex: '1 0 auto', marginBottom: 10 }}>
      <div style={{ fontSize: 12, fontWeight: 600, color: C.sub, marginBottom: 4 }}>{label}</div>
      <Chart height={curve === 'altitude' ? 110 : 160}>
        <LineChart
          data={timeline}
          syncId="session"
          margin={{ top: 6, right: 8, left: -16, bottom: 0 }}
          onMouseMove={(state) => onHover(state?.isTooltipActive ? state.activeTooltipIndex ?? null : null)}
          onMouseLeave={() => onHover(null)}
        >
          <CartesianGrid stroke={C.grid} vertical={false} />
          <XAxis dataKey="t" type="number" domain={[0, end]} tickFormatter={fmtElapsed} tick={{ fontSize: 11, fill: C.sub }} />
          <YAxis
            reversed={isPace}
            domain={isPace ? paceDomain(timeline) : curve === 'power' ? [0, 'auto'] : ['auto', 'auto']}
            allowDataOverflow={isPace}
            tickFormatter={CURVES[curve].axis ?? (isPace ? fmtPace : (v: number) => `${Math.round(v)}`)}
            tick={{ fontSize: 11, fill: C.sub }}
          />
          {halves && <ReferenceArea x1={halves.from} x2={halves.middle} fill={C.accent} fillOpacity={0.04} label={halfLabel('1. Hälfte')} />}
          {halves && <ReferenceArea x1={halves.middle} x2={end} fill={C.accent} fillOpacity={0.11} label={halfLabel('2. Hälfte')} />}
          {halves && <ReferenceLine x={halves.middle} stroke={C.accentText} strokeDasharray="4 3" />}
          {/* Alle Diagramme zeigen denselben Zeitpunkt, das Infofenster nur das berührte. */}
          <Tooltip content={isActive ? <CurveTooltip curves={curves} /> : () => null} />
          <Line dataKey={curve} name={label} stroke={color} strokeWidth={2} dot={false} isAnimationActive={false} />
        </LineChart>
      </Chart>
    </div>
  );
});

export default function SessionDetail({ session, sessions, onBack }: { session: DerivedSession; sessions: DerivedSession[]; onBack: () => void }) {
  const timeline = useMemo(() => withDistance(buildTimeline(session.records), session.track), [session]);
  const [hidden, setHidden] = useState<CurveKey[]>(['cadence', 'stepLength']);
  const [active, setActive] = useState<CurveKey | null>(null);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  const available = useMemo(
    () => {
      const keys: CurveKey[] = session.sport === 'running' ? ['hr', 'pace', 'cadence', 'stepLength', 'altitude'] : ['hr', 'power', 'altitude'];
      // Mit GPS steht die Höhe schon als Profil unter der Strecke.
      return keys.filter((key) => !(key === 'altitude' && hasRouteProfile(timeline)) && timeline.some((p) => p[key] != null));
    },
    [session.sport, timeline]
  );
  const visible = useMemo(() => available.filter((key) => !hidden.includes(key)), [available, hidden]);
  const halves = useMemo(() => {
    const parts = session.decoupling != null ? steadyHalves(session.records) : null;
    return parts && { from: parts[0][0].t, middle: parts[1][0].t };
  }, [session]);
  const hasHrZones = session.hrZoneSeconds.some((v) => v > 0);

  return (
    <div>
      <button type="button" onClick={onBack} style={{ ...buttonStyle, marginBottom: 14 }}>
        ← Zurück
      </button>
      <div className="charts">
        <Panel title={sportLabel(session.sport)} note={fmtDateTime(session.startTime)}>
          <dl style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(125px, 1fr))', gap: '16px 14px', margin: 0 }}>
            {facts(session).map(([label, value]) => (
              <div key={label}>
                <dt style={{ fontSize: 12, color: C.sub }}>{label}</dt>
                <dd style={{ margin: '3px 0 0', fontSize: 17, fontWeight: 700 }}>{value}</dd>
              </div>
            ))}
          </dl>
        </Panel>

        <SessionInsights session={session} sessions={sessions} />
      </div>

      <div className="charts roomy">
        <RouteMap sport={session.sport} timeline={timeline} hoverIndex={hoverIndex} onHover={setHoverIndex} />

        <Panel
          title="Verlauf"
          note={
          halves
            ? 'Die Markierung zeigt beide Hälften, aus denen die Entkopplung berechnet wird, ohne die ersten 10 Minuten. Lücken bedeuten Pause oder fehlende Messwerte.'
            : 'Lücken bedeuten Pause oder fehlende Messwerte.'
          }
        >
          {available.length ? (
          <>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
              {available.map((key) => {
                const isOn = visible.includes(key);
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={isOn}
                    onClick={() => setHidden(isOn ? [...hidden, key] : hidden.filter((k) => k !== key))}
                    style={{ ...buttonStyle, padding: '6px 12px', opacity: isOn ? 1 : 0.5 }}
                  >
                    <span style={{ display: 'inline-block', width: 12, height: 3, borderRadius: 2, marginRight: 7, verticalAlign: 'middle', background: CURVES[key].color }} />
                    {CURVES[key].label}
                  </button>
                );
              })}
            </div>
            {visible.map((key, i) => (
              <CurveChart
                key={key}
                curve={key}
                timeline={timeline}
                curves={visible}
                halves={halves}
                showHalfLabels={i === 0}
                isActive={active === key}
                onActivate={setActive}
                onHover={setHoverIndex}
              />
            ))}
          </>
        ) : (
          <div style={{ fontSize: 13, color: C.sub }}>Diese Einheit enthält keine Verlaufsdaten.</div>
        )}
        </Panel>

      </div>

      <Splits session={session} />

      {session.sport === 'strength' && <StrengthSets sets={session.sets ?? []} />}

      {(hasHrZones || session.pwZoneSeconds) && (
        <Panel title="Zonenverteilung">
          <div className="tiles">
            {hasHrZones && (
              <div style={{ marginTop: 10 }}>
                <div style={{ fontSize: 12.5, color: C.sub, marginBottom: 6 }}>Herzfrequenz</div>
                <ZoneBar seconds={session.hrZoneSeconds} />
              </div>
            )}
            {session.pwZoneSeconds && (
              <div style={{ marginTop: 10 }}>
                <div style={{ fontSize: 12.5, color: C.sub, marginBottom: 6 }}>Leistung</div>
                <ZoneBar seconds={session.pwZoneSeconds} />
              </div>
            )}
          </div>
        </Panel>
      )}
    </div>
  );
}
