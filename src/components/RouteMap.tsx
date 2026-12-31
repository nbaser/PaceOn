import { memo, useMemo, useState, type PointerEvent } from 'react';
import type { RouteTimelinePoint } from '../types';
import { C, Panel, Segmented, fmtPace, fmtTime } from './ui';
import RouteProfile from './RouteProfile';
import { useSize } from './useSize';
import { hasRouteProfile, niceStep, pointAt, projectRoute, routePath, totalMeters, type RoutePoint } from '../metrics/route';

const PADDING = 44; // Platz für Beschriftung, Maßstab und Nordpfeil
const MAX_KM_MARKS = 12;
const MAX_SCALE_BAR = 130;
const HOVER_RADIUS = 40;
const BADGE = '#1d1630';
const TIP = { width: 176, height: 62 };
// Eine Farbe, von dunkel (niedrig bzw. langsam) nach hell (hoch bzw. schnell)
const RAMP = ['#6549ad', '#8460dc', '#a98bff', '#cbb8ff', '#ffffff'];
type ColorKey = 'hr' | 'pace' | 'power';
type Point = { x: number; y: number };

const round = (v: number) => `${Math.round(v)}`;
const COLORINGS: Record<ColorKey, { label: string; unit: string; format: (v: number) => string; lowIsBright?: boolean }> = {
  hr: { label: 'Herzfrequenz', unit: 'bpm', format: round },
  pace: { label: 'Pace', unit: 'min/km', format: fmtPace, lowIsBright: true },
  power: { label: 'Leistung', unit: 'W', format: round },
};

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** Jede Farbe deckt ein Fünftel der Einheit ab, damit Einlaufen und Pausen die Skala nicht stauchen. */
function colorScale(timeline: RouteTimelinePoint[], key: ColorKey) {
  const values = timeline.map((p) => p[key]).filter((v) => v != null).sort((a, b) => a - b);
  const limits = [0.2, 0.4, 0.6, 0.8].map((share) => values[Math.floor((values.length - 1) * share)]);
  const { lowIsBright, format } = COLORINGS[key];
  const shade = (step: number) => RAMP[lowIsBright ? RAMP.length - 1 - step : step];
  const steps = RAMP.map((_, step) => ({
    color: shade(step),
    text:
      step === 0 ? `bis ${format(limits[0])}`
      : step === limits.length ? `über ${format(limits[step - 1])}`
      : `${format(limits[step - 1])}–${format(limits[step])}`,
  }));
  return {
    color: (v: number | null) => (v == null ? C.sub : shade(limits.filter((limit) => v > limit).length)),
    steps: lowIsBright ? steps.reverse() : steps, // Legende immer von dunkel nach hell
  };
}

const Grid = memo(function Grid({ width, height, size }: { width: number; height: number; size: number }) {
  const lines = (length: number) => Array.from({ length: Math.floor(length / size) }, (_, i) => (i + 1) * size);
  return (
    <g stroke="rgba(255,255,255,0.05)">
      {lines(width).map((x) => <line key={`x${x}`} x1={x} x2={x} y1={0} y2={height} />)}
      {lines(height).map((y) => <line key={`y${y}`} x1={0} x2={width} y1={y} y2={y} />)}
    </g>
  );
});

interface TrackProps {
  points: (RoutePoint | null)[];
  timeline: RouteTimelinePoint[];
  colorKey?: ColorKey;
  color: (v: number | null) => string;
}

const Track = memo(function Track({ points, timeline, colorKey, color }: TrackProps) {
  const path = routePath(points);
  return (
    <>
      <path d={path} fill="none" stroke={C.accent} strokeOpacity={0.5} strokeWidth={12} style={{ filter: 'blur(7px)' }} />
      <path d={path} fill="none" stroke="#120d1f" strokeWidth={9} strokeLinejoin="round" strokeLinecap="round" />
      {points.slice(1).map((point, i) => {
        const before = points[i];
        if (!point || !before) return null;
        return (
          <line key={point.t} x1={before.x} y1={before.y} x2={point.x} y2={point.y} stroke={color(colorKey ? timeline[i + 1][colorKey] : null)} strokeWidth={5} strokeLinecap="round" />
        );
      })}
    </>
  );
});

/** Kilometerpunkte und Pfeile. Was sich überdecken würde (Wendestrecke, Runden), entfällt. */
const Waypoints = memo(function Waypoints({ points, timeline, start, finish }: Omit<TrackProps, 'colorKey' | 'color'> & { start: Point; finish: Point }) {
  const meters = totalMeters(timeline);
  if (!meters) return null;
  const step = niceStep(meters / 1000, MAX_KM_MARKS);
  const taken: Point[] = [start, finish];
  const free = (p: Point, gap: number) => taken.every((other) => distance(p, other) >= gap);
  const marks: (Point & { km: number })[] = [];
  for (let km = step; km * 1000 <= meters; km += step) {
    const point = pointAt(points, timeline, km * 1000);
    if (!point || !free(point, 24)) continue;
    taken.push(point);
    marks.push({ km, ...point });
  }
  const arrows: (Point & { km: number; angle: number })[] = [];
  for (let km = step / 2; km * 1000 <= meters; km += step) {
    const point = pointAt(points, timeline, km * 1000);
    if (!point) continue;
    const side = ((point.angle + 90) * Math.PI) / 180;
    const arrow = { km, angle: point.angle, x: point.x + 15 * Math.cos(side), y: point.y + 15 * Math.sin(side) };
    // Nicht auf einen anderen Teil der Strecke zeichnen
    if (!free(arrow, 20) || points.some((p) => p && distance(p, arrow) < 10)) continue;
    taken.push(arrow);
    arrows.push(arrow);
  }
  return (
    <>
      {arrows.map((a) => (
        <path key={a.km} d="M-4 -5L4 0L-4 5" transform={`translate(${a.x} ${a.y}) rotate(${a.angle})`} fill="none" stroke={C.sub} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      ))}
      {marks.map((m) => (
        <g key={m.km}>
          <circle cx={m.x} cy={m.y} r={10.5} fill={BADGE} stroke={C.sub} strokeWidth={1.5} />
          <text x={m.x} y={m.y + 4} textAnchor="middle" fontSize={m.km > 99 ? 9.5 : 11.5} fontWeight={700} fill={C.ink}>{m.km}</text>
        </g>
      ))}
    </>
  );
});

const Marker = ({ point, fill }: { point: Point; fill: string }) => <circle cx={point.x} cy={point.y} r={8} fill={fill} stroke={BADGE} strokeWidth={2.5} />;

const Label = ({ point, below, text }: { point: Point; below?: boolean; text: string }) => (
  <text x={point.x} y={point.y + (below ? 26 : -16)} textAnchor="middle" fontSize={13} fontWeight={700} fill={C.ink} stroke={BADGE} strokeWidth={4} paintOrder="stroke" strokeLinejoin="round">
    {text}
  </text>
);

function Ends({ start, finish }: { start: Point; finish: Point }) {
  const together = distance(start, finish) < 50; // Rundkurs: zwei Namen würden sich überdecken
  const startBelow = start.y >= finish.y;
  return (
    <>
      <Marker point={finish} fill={C.warn} />
      <Marker point={start} fill={C.good} />
      {together ? (
        <Label point={startBelow ? start : finish} below text="Start / Ziel" />
      ) : (
        <>
          <Label point={start} below={startBelow} text="Start" />
          <Label point={finish} below={!startBelow} text="Ziel" />
        </>
      )}
    </>
  );
}

/** Nordpfeil und Maßstab */
function Orientation({ width, height, meters, pxPerMeter }: { width: number; height: number; meters: number; pxPerMeter: number }) {
  const length = meters * pxPerMeter;
  return (
    <>
      <g transform={`translate(${width - 26} 30)`}>
        <path d="M0 -16L7 6L0 1L-7 6Z" fill={C.ink} />
        <text y={22} textAnchor="middle" fontSize={12} fontWeight={700} fill={C.sub}>N</text>
      </g>
      <g transform={`translate(18 ${height - 16})`}>
        <path d={`M0 -6V0H${length}V-6`} fill="none" stroke={C.sub} strokeWidth={1.5} />
        <text x={length / 2} y={-9} textAnchor="middle" fontSize={12} fill={C.sub}>{meters >= 1000 ? `${meters / 1000} km` : `${meters} m`}</text>
      </g>
    </>
  );
}

function Position({ point, title, detail, width, height }: { point: Point; title: string; detail: string; width: number; height: number }) {
  // Schmale Karte: am Rand gegenüber, sonst verdeckt das Feld die Strecke.
  const narrow = width < 500;
  const right = point.x > width / 2;
  const lower = point.y > height / 2;
  const besideX = right ? point.x - TIP.width - 20 : point.x + 20;
  const besideY = lower ? point.y - TIP.height - 18 : point.y + 18;
  const x = narrow ? (lower ? 6 : width - TIP.width - 6) : besideX;
  const y = narrow ? (lower ? 6 : height - TIP.height - 6) : besideY;
  return (
    <g pointerEvents="none">
      <circle cx={point.x} cy={point.y} r={17} fill={C.amber} opacity={0.3} />
      <circle data-testid="route-position" cx={point.x} cy={point.y} r={9} fill={C.amber} stroke="#fff" strokeWidth={2.5} />
      <g transform={`translate(${x} ${y})`}>
        <rect width={TIP.width} height={TIP.height} rx={12} fill={C.popover} stroke={C.line} />
        <text x={14} y={25} fontSize={14} fontWeight={700} fill={C.ink}>{title}</text>
        <text x={14} y={46} fontSize={12} fill={C.sub}>{detail}</text>
      </g>
    </g>
  );
}

interface RouteMapProps {
  sport: string;
  timeline: RouteTimelinePoint[];
  hoverIndex: number | null;
  onHover: (index: number | null) => void;
}

/** Strecke als Linie mit Höhenprofil. Es wird nichts geladen und nichts versendet. */
export default function RouteMap({ sport, timeline, hoverIndex, onHover }: RouteMapProps) {
  const [chosen, setChosen] = useState<ColorKey>('hr');
  const [ref, { width }] = useSize();
  const height = Math.round(Math.max(280, Math.min(560, width * 0.66)));
  const hasGps = useMemo(() => projectRoute(timeline, 100, 100) != null, [timeline]);
  const route = useMemo(() => (width ? projectRoute(timeline, width, height, PADDING) : null), [timeline, width, height]);
  const options = (Object.keys(COLORINGS) as ColorKey[]).filter((key) => (key !== 'pace' || sport === 'running') && timeline.some((p) => p[key] != null));
  const colorKey: ColorKey | undefined = options.includes(chosen) ? chosen : options[0];
  const scale = useMemo(() => (colorKey ? colorScale(timeline, colorKey) : { color: () => RAMP[2], steps: [] }), [timeline, colorKey]);
  const ends = useMemo(() => {
    const located = route?.points.filter((p) => p != null);
    return located && { start: located[0], finish: located[located.length - 1] };
  }, [route]);
  if (!hasGps) return null;

  const coloring = colorKey && COLORINGS[colorKey];
  const hovered = hoverIndex != null ? timeline[hoverIndex] : null;
  const hoveredPoint = hoverIndex != null ? route?.points[hoverIndex] : null;

  const drawMap = ({ points, pxPerMeter }: NonNullable<typeof route>, { start, finish }: NonNullable<typeof ends>) => {
    // Größte runde Länge, die als Maßstab noch passt; das Gitter hat dieselbe Weite.
    const cell = niceStep(Math.max(width, height) / pxPerMeter, Math.max(width, height) / (MAX_SCALE_BAR / 2.5));
    const handlePointer = (e: PointerEvent<SVGSVGElement>) => {
      const box = e.currentTarget.getBoundingClientRect();
      const cursor = { x: e.clientX - box.left, y: e.clientY - box.top };
      let nearest: number | null = null;
      let best = HOVER_RADIUS;
      points.forEach((p, i) => {
        const gap = p ? distance(p, cursor) : Infinity;
        if (gap < best) [best, nearest] = [gap, i];
      });
      onHover(nearest);
    };
    const value = colorKey && hovered?.[colorKey];
    const detail = [
      coloring && value != null && `${coloring.format(value)} ${coloring.unit}`,
      hovered?.altitude != null && `${Math.round(hovered.altitude)} m Höhe`,
    ].filter(Boolean).join(' · ');
    return (
      <svg
        width={width}
        height={height}
        role="img"
        aria-label="Streckenverlauf mit Start und Ziel"
        onPointerMove={handlePointer}
        onPointerDown={handlePointer}
        onPointerLeave={() => onHover(null)}
        style={{ display: 'block', borderRadius: 14, background: C.field, touchAction: 'pan-y' }}
      >
        <Grid width={width} height={height} size={cell * pxPerMeter} />
        <Track points={points} timeline={timeline} colorKey={colorKey} color={scale.color} />
        <Waypoints points={points} timeline={timeline} start={start} finish={finish} />
        <Ends start={start} finish={finish} />
        <Orientation width={width} height={height} meters={cell} pxPerMeter={pxPerMeter} />
        {hovered && hoveredPoint && (
          <Position
            point={hoveredPoint}
            title={totalMeters(timeline) ? `Kilometer ${(hovered.d / 1000).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}` : fmtTime(hovered.t)}
            detail={detail}
            width={width}
            height={height}
          />
        )}
      </svg>
    );
  };

  return (
    <Panel
      title="Strecke"
      note="Ohne Karte: Dein Standort verlässt diesen Browser nicht."
      right={options.length > 1 && colorKey && <Segmented label="Farbe nach" options={options.map((key): [ColorKey, string] => [key, COLORINGS[key].label])} value={colorKey} onChange={setChosen} />}
    >
      <div ref={ref} style={{ minHeight: 280 }}>
        {route && ends && drawMap(route, ends)}
        {coloring && (
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '8px 16px', marginTop: 14, fontSize: 12, color: C.sub }}>
            {coloring.label} in {coloring.unit}
            <div style={{ display: 'flex', gap: 3, flex: '0 1 350px' }}>
              {scale.steps.map((step) => (
                <div key={step.color} style={{ flex: 1, fontSize: 11, textAlign: 'center', whiteSpace: 'nowrap' }}>
                  <div style={{ height: 7, borderRadius: 3, marginBottom: 5, background: step.color }} />
                  {step.text}
                </div>
              ))}
            </div>
          </div>
        )}
        {width > 0 && hasRouteProfile(timeline) && <RouteProfile timeline={timeline} width={width} hoverIndex={hoverIndex} onHover={onHover} />}
      </div>
    </Panel>
  );
}
