import { memo, useMemo, useState } from 'react';
import { C, Panel, Segmented, fmtPace } from './ui';
import { projectRoute } from '../metrics/route';

const WIDTH = 640;
const HEIGHT = 340;
// Eine Farbe, von dunkel (niedrig bzw. langsam) nach hell (hoch bzw. schnell)
const RAMP = ['#6549ad', '#8460dc', '#a98bff', '#cbb8ff', '#ffffff'];
const COLORINGS = {
  hr: { label: 'Herzfrequenz', format: (v) => `${Math.round(v)} bpm` },
  pace: { label: 'Pace', format: (v) => `${fmtPace(v)} /km`, lowIsBright: true },
  power: { label: 'Leistung', format: (v) => `${Math.round(v)} W` },
};

/** Jede Farbe deckt ein Fünftel der Einheit ab, damit Einlaufen und Pausen die Skala nicht stauchen. */
function colorScale(timeline, key) {
  const values = timeline.map((p) => p[key]).filter((v) => v != null).sort((a, b) => a - b);
  const quantile = (share) => values[Math.floor((values.length - 1) * share)];
  const [low, high] = [quantile(0.05), quantile(0.95)];
  const limits = [0.2, 0.4, 0.6, 0.8].map(quantile);
  const { lowIsBright } = COLORINGS[key];
  const color = (v) => {
    if (v == null) return C.sub;
    const step = limits.filter((limit) => v > limit).length;
    return RAMP[lowIsBright ? RAMP.length - 1 - step : step];
  };
  return { color, dark: lowIsBright ? high : low, bright: lowIsBright ? low : high };
}

const Track = memo(function Track({ route, timeline, colorKey, color }) {
  return route.slice(1).map((point, i) => {
    const before = route[i];
    if (!point || !before) return null;
    return (
      <line key={point.t} x1={before.x} y1={before.y} x2={point.x} y2={point.y} stroke={color(timeline[i + 1][colorKey])} strokeWidth={3.5} strokeLinecap="round" />
    );
  });
});

const Marker = ({ point, fill, label }) => (
  <circle cx={point.x} cy={point.y} r={6} fill={fill} stroke="#1d1630" strokeWidth={2}>
    <title>{label}</title>
  </circle>
);

const Dot = ({ color, text }) => (
  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
    <span style={{ width: 9, height: 9, borderRadius: '50%', background: color }} />
    {text}
  </span>
);

/** Strecke als reine Linie. Es wird nichts geladen und nichts versendet. */
export default function RouteMap({ sport, timeline, hoverIndex }) {
  const [chosen, setChosen] = useState('hr');
  const route = useMemo(() => projectRoute(timeline, WIDTH, HEIGHT), [timeline]);
  const options = Object.keys(COLORINGS).filter((key) => (key !== 'pace' || sport === 'running') && timeline.some((p) => p[key] != null));
  const colorKey = options.includes(chosen) ? chosen : options[0];
  const scale = useMemo(() => (colorKey ? colorScale(timeline, colorKey) : { color: () => RAMP[2] }), [timeline, colorKey]);
  if (!route) return null;

  const located = route.filter(Boolean);
  const hovered = hoverIndex != null ? route[hoverIndex] : null;
  const coloring = COLORINGS[colorKey];
  return (
    <Panel title="Strecke" note="Nur die Form der Strecke, ohne Karte: Dein Standort verlässt diesen Browser nicht. Fahre über den Verlauf, um die Position zu sehen.">
      {options.length > 1 && (
        <div style={{ display: 'flex', marginBottom: 12 }}>
          <Segmented label="Farbe nach" options={options.map((key) => [key, COLORINGS[key].label])} value={colorKey} onChange={setChosen} />
        </div>
      )}
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label="Streckenverlauf mit Start und Ziel" style={{ width: '100%', maxHeight: 380, display: 'block' }}>
        <Track route={route} timeline={timeline} colorKey={colorKey} color={scale.color} />
        <Marker point={located[located.length - 1]} fill={C.warn} label="Ziel" />
        <Marker point={located[0]} fill={C.good} label="Start" />
        {hovered && <circle data-testid="route-position" cx={hovered.x} cy={hovered.y} r={8} fill={C.amber} stroke="#fff" strokeWidth={2.5} />}
      </svg>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 16px', marginTop: 10, fontSize: 11.5, color: C.sub }}>
        <Dot color={C.good} text="Start" />
        <Dot color={C.warn} text="Ziel" />
        {coloring && (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            {coloring.format(scale.dark)}
            <span style={{ width: 90, height: 6, borderRadius: 3, background: `linear-gradient(90deg, ${RAMP.join(', ')})` }} />
            {coloring.format(scale.bright)}
          </span>
        )}
      </div>
    </Panel>
  );
}
