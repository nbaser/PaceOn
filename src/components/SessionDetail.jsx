import { useMemo, useState } from 'react';
import { CartesianGrid, Line, LineChart, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { C, Panel, SPORT_COLORS, ZoneBar, buttonStyle, fmtDateTime, fmtDuration, fmtLoad, fmtPace, sportLabel, tipStyle } from './ui';
import { buildTimeline } from '../metrics/timeline';

const fmtElapsed = (sec) => {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return h ? `${h}:${String(m).padStart(2, '0')} h` : `${m} min`;
};

const CURVES = {
  hr: { label: 'Herzfrequenz', color: '#e36bb0', format: (v) => `${Math.round(v)} bpm` },
  power: { label: 'Leistung', color: SPORT_COLORS.cycling, format: (v) => `${Math.round(v)} W` },
  pace: { label: 'Pace', color: SPORT_COLORS.running, format: (v) => `${fmtPace(v)} /km` },
  altitude: { label: 'Höhe', color: '#a79fc0', format: (v) => `${Math.round(v)} m` },
};

function facts(s) {
  const unit = (value, suffix) => (value == null || value === '' ? null : `${value}${suffix}`);
  const common = [
    ['Dauer', fmtDuration(s.durationMin)],
    ['Distanz', s.distanceKm ? `${s.distanceKm.toFixed(2)} km` : null],
    ['Belastung', fmtLoad(s)],
    ['Ø HF', unit(s.avgHr, ' bpm')],
    ['Max. HF', unit(s.maxHr, ' bpm')],
  ];
  const bySport = {
    cycling: [
      ['Normalized Power', unit(s.np, ' W')],
      ['Ø Leistung', unit(s.avgPower, ' W')],
      ['Intensität (IF)', unit(s.IF, '')],
      ['Variabilität (VI)', unit(s.VI, '')],
      ['Arbeit', unit(s.workKj, ' kJ')],
    ],
    running: [
      ['Ø Pace', s.paceMinKm ? `${fmtPace(s.paceMinKm)} /km` : null],
      ['Kadenz', unit(s.cadenceSpm, ' spm')],
      ['Ø Laufleistung (geschätzt)', unit(s.avgEstimatedRunPower, ' W')],
    ],
  };
  const tail = [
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
function paceDomain(timeline) {
  const values = timeline.map((p) => p.pace).filter((v) => v != null).sort((a, b) => a - b);
  const median = values[Math.floor(values.length / 2)];
  return [Math.max(values[0], median * 0.6) - 0.1, Math.min(values[values.length - 1], median * 1.5) + 0.1];
}

function CurveTooltip({ active, payload, curves }) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div style={tipStyle}>
      <div style={{ fontWeight: 700, marginBottom: 4 }}>{fmtElapsed(point.t)}</div>
      {curves.map((key) => (
        <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 6, lineHeight: 1.7 }}>
          <span style={{ width: 10, height: 3, borderRadius: 2, background: CURVES[key].color }} />
          {CURVES[key].label}: {point[key] == null ? 'keine Daten' : CURVES[key].format(point[key])}
        </div>
      ))}
    </div>
  );
}

function CurveChart({ curve, timeline, curves, halfAt, showHalfLabels, isActive, onActivate }) {
  const { label, color } = CURVES[curve];
  const isPace = curve === 'pace';
  const end = timeline[timeline.length - 1].t;
  const halfLabel = (value) => (showHalfLabels ? { value, position: 'insideTop', fill: C.sub, fontSize: 11 } : undefined);
  return (
    <div onPointerEnter={onActivate} onPointerDown={onActivate} style={{ marginBottom: 10 }}>
      <div style={{ fontSize: 12, fontWeight: 600, color: C.sub, marginBottom: 4 }}>{label}</div>
      <ResponsiveContainer width="100%" height={curve === 'altitude' ? 110 : 160}>
        <LineChart data={timeline} syncId="session" margin={{ top: 6, right: 8, left: -16, bottom: 0 }}>
          <CartesianGrid stroke={C.grid} vertical={false} />
          <XAxis dataKey="t" type="number" domain={[0, end]} tickFormatter={fmtElapsed} tick={{ fontSize: 11, fill: C.sub }} />
          <YAxis
            reversed={isPace}
            domain={isPace ? paceDomain(timeline) : curve === 'power' ? [0, 'auto'] : ['auto', 'auto']}
            allowDataOverflow={isPace}
            tickFormatter={isPace ? fmtPace : Math.round}
            tick={{ fontSize: 11, fill: C.sub }}
          />
          {halfAt != null && <ReferenceArea x1={0} x2={halfAt} fill="transparent" label={halfLabel('1. Hälfte')} />}
          {halfAt != null && <ReferenceArea x1={halfAt} x2={end} fill={C.accent} fillOpacity={0.09} label={halfLabel('2. Hälfte')} />}
          {halfAt != null && <ReferenceLine x={halfAt} stroke={C.accentText} strokeDasharray="4 3" />}
          {/* Alle Diagramme zeigen denselben Zeitpunkt, das Infofenster nur das berührte. */}
          <Tooltip content={isActive ? <CurveTooltip curves={curves} /> : () => null} />
          <Line dataKey={curve} name={label} stroke={color} strokeWidth={2} dot={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export default function SessionDetail({ session, onBack }) {
  const timeline = useMemo(() => buildTimeline(session.records), [session.records]);
  const [hidden, setHidden] = useState([]);
  const [active, setActive] = useState(null);

  const available = ['hr', session.sport === 'running' ? 'pace' : 'power', 'altitude'].filter((key) =>
    timeline.some((p) => p[key] != null)
  );
  const visible = available.filter((key) => !hidden.includes(key));
  // Gleiche Teilung wie in metrics/efficiency.js: Mitte der Messpunkte.
  const halfAt = session.decoupling != null ? session.records[Math.floor(session.records.length / 2)].t : null;
  const hasHrZones = session.hrZoneSeconds.some((v) => v > 0);

  return (
    <div>
      <button type="button" onClick={onBack} style={{ ...buttonStyle, marginBottom: 14 }}>
        ← Zurück
      </button>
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

      <Panel
        title="Verlauf"
        note={
          halfAt != null
            ? 'Die Markierung zeigt beide Hälften, aus denen die Entkopplung berechnet wird. Lücken bedeuten Pause oder fehlende Messwerte.'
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
                halfAt={halfAt}
                showHalfLabels={i === 0}
                isActive={active === key}
                onActivate={() => setActive(key)}
              />
            ))}
          </>
        ) : (
          <div style={{ fontSize: 13, color: C.sub }}>Diese Einheit enthält keine Verlaufsdaten.</div>
        )}
      </Panel>

      {(hasHrZones || session.pwZoneSeconds) && (
        <Panel title="Zonenverteilung">
          {hasHrZones && (
            <div style={{ marginTop: 10 }}>
              <div style={{ fontSize: 12.5, color: C.sub, marginBottom: 6 }}>Herzfrequenz</div>
              <ZoneBar seconds={session.hrZoneSeconds} />
            </div>
          )}
          {session.pwZoneSeconds && (
            <div style={{ marginTop: 18 }}>
              <div style={{ fontSize: 12.5, color: C.sub, marginBottom: 6 }}>Leistung</div>
              <ZoneBar seconds={session.pwZoneSeconds} />
            </div>
          )}
        </Panel>
      )}
    </div>
  );
}
