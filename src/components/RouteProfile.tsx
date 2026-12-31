import { memo, useMemo, type PointerEvent } from 'react';
import type { RouteTimelinePoint } from '../types';
import { C } from './ui';
import { niceStep, totalMeters } from '../metrics/route';

const HEIGHT = 140;
const TOP = 10;
const BOTTOM = 112;
const LEFT = 38;
const RIGHT = 14;
const MIN_SPAN_M = 20; // flache Strecken sollen nicht bergig aussehen

interface ProfilePoint {
  t: number;
  d: number;
  altitude: number;
}

interface Geometry {
  low: number;
  high: number;
  km: number;
  segments: ProfilePoint[][];
  x: (meters: number) => number;
  y: (altitude: number) => number;
}

const Curve = memo(function Curve({ geometry, width }: { geometry: Geometry; width: number }) {
  const { x, y, low, high, km, segments } = geometry;
  const step = niceStep(high - low, 4);
  const heights: number[] = [];
  for (let value = Math.ceil(low / step) * step; value <= high; value += step) heights.push(value);
  const kmStep = niceStep(km, width < 500 ? 5 : 8);
  const marks = Array.from({ length: Math.floor(km / kmStep) + 1 }, (_, i) => i * kmStep);
  return (
    <>
      {heights.map((value) => (
        <g key={value}>
          <line x1={LEFT} x2={width - RIGHT} y1={y(value)} y2={y(value)} stroke={C.grid} />
          <text x={LEFT - 8} y={y(value) + 4} textAnchor="end" fontSize={11} fill={C.sub}>{value}</text>
        </g>
      ))}
      {marks.map((value) => (
        <text key={value} x={x(value * 1000)} y={132} textAnchor="middle" fontSize={11} fill={C.sub}>{value ? `${value} km` : '0'}</text>
      ))}
      {segments.map((points) => {
        const line = points.map((p) => `${x(p.d).toFixed(1)} ${y(p.altitude).toFixed(1)}`).join('L');
        return (
          <g key={points[0].t}>
            <path d={`M${x(points[0].d)} ${BOTTOM}L${line}L${x(points[points.length - 1].d)} ${BOTTOM}Z`} fill={C.sub} opacity={0.14} />
            <path d={`M${line}`} fill="none" stroke={C.sub} strokeWidth={2} strokeLinejoin="round" />
          </g>
        );
      })}
    </>
  );
});

interface RouteProfileProps {
  timeline: RouteTimelinePoint[];
  width: number;
  hoverIndex: number | null;
  onHover: (index: number | null) => void;
}

/** Höhe über die Distanz. Teilt sich die markierte Stelle mit der Strecke. */
export default function RouteProfile({ timeline, width, hoverIndex, onHover }: RouteProfileProps) {
  const geometry = useMemo((): Geometry => {
    const meters = totalMeters(timeline);
    const values = timeline.map((p) => p.altitude).filter((v) => v != null);
    const [min, max] = [Math.min(...values), Math.max(...values)];
    const margin = Math.max(max - min, MIN_SPAN_M) * 0.1;
    const middle = (min + max) / 2;
    const half = Math.max(max - min, MIN_SPAN_M) / 2 + margin;
    const [low, high] = [middle - half, middle + half];
    const segments: ProfilePoint[][] = [];
    timeline.forEach((p, i) => {
      if (p.altitude == null) return;
      if (timeline[i - 1]?.altitude == null) segments.push([]);
      segments[segments.length - 1].push({ t: p.t, d: p.d, altitude: p.altitude });
    });
    return {
      low,
      high,
      km: meters / 1000,
      segments,
      x: (d) => LEFT + (d / meters) * (width - LEFT - RIGHT),
      y: (value) => BOTTOM - ((value - low) / (high - low)) * (BOTTOM - TOP),
    };
  }, [timeline, width]);

  const handlePointer = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const share = (e.clientX - box.left - LEFT) / (width - LEFT - RIGHT);
    if (share < 0 || share > 1) return onHover(null);
    const index = timeline.findIndex((p) => p.d >= share * totalMeters(timeline));
    return onHover(index < 0 ? null : index);
  };

  const point = hoverIndex != null ? timeline[hoverIndex] : null;
  return (
    <div style={{ marginTop: 18 }}>
      <div style={{ fontSize: 12, fontWeight: 600, color: C.sub, marginBottom: 4 }}>Höhe in m</div>
      <svg
        width={width}
        height={HEIGHT}
        role="img"
        aria-label="Höhenprofil über die Distanz"
        onPointerMove={handlePointer}
        onPointerDown={handlePointer}
        onPointerLeave={() => onHover(null)}
        style={{ display: 'block', touchAction: 'pan-y' }}
      >
        <Curve geometry={geometry} width={width} />
        {point && <line x1={geometry.x(point.d)} x2={geometry.x(point.d)} y1={4} y2={BOTTOM} stroke="rgba(255,255,255,0.35)" />}
        {point?.altitude != null && <circle cx={geometry.x(point.d)} cy={geometry.y(point.altitude)} r={6} fill={C.amber} stroke="#fff" strokeWidth={2} />}
      </svg>
    </div>
  );
}
