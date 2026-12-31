// Strecke als Linie, ohne Kartendienst.

import type { ActivityRecord, RouteTimelinePoint, TimelinePoint, TrackPoint } from '../types';

/** Bildkoordinaten; null, wo GPS fehlt. */
export interface RoutePoint {
  t: number;
  x: number;
  y: number;
}
type Located = Pick<TimelinePoint, 't' | 'lat' | 'lng'>;
type Point = Pick<RoutePoint, 'x' | 'y'>;

const hasPosition = (p: Located): p is { t: number; lat: number; lng: number } => p.lat != null && p.lng != null;

const METERS_PER_DEGREE = 111320;
const NICE_STEPS = [1, 2, 5];

/**
 * Rechnet GPS-Punkte der Zeitreihe in Bildkoordinaten um. Längengrade liegen
 * weiter nördlich enger zusammen, daher die Korrektur über den Breitengrad.
 * null ohne brauchbares GPS (Indoor).
 */
export function projectRoute(timeline: Located[], width: number, height: number, padding = 14) {
  const located = timeline.filter(hasPosition);
  if (located.length < 2) return null;
  const lats = located.map((p) => p.lat);
  const lngs = located.map((p) => p.lng);
  const [minLat, maxLat] = [Math.min(...lats), Math.max(...lats)];
  const [minLng, maxLng] = [Math.min(...lngs), Math.max(...lngs)];
  const squeeze = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180);
  const spanX = (maxLng - minLng) * squeeze;
  const spanY = maxLat - minLat;
  if (!spanX && !spanY) return null;
  const scale = Math.min(spanX ? (width - 2 * padding) / spanX : Infinity, spanY ? (height - 2 * padding) / spanY : Infinity);
  const left = (width - spanX * scale) / 2;
  const top = (height - spanY * scale) / 2;
  return {
    pxPerMeter: scale / METERS_PER_DEGREE,
    points: timeline.map((p): RoutePoint | null =>
      hasPosition(p) ? { t: p.t, x: left + (p.lng - minLng) * squeeze * scale, y: top + (maxLat - p.lat) * scale } : null
    ),
  };
}

/** Ergänzt die Zeitreihe um die am Ende jedes Abschnitts zurückgelegten Meter `d`; dort liegt auch die Position. */
export function withDistance<T extends { t: number }>(timeline: T[], track: Pick<TrackPoint, 't' | 'd'>[]): (T & { d: number })[] {
  let next = 0;
  let d = 0;
  return timeline.map((p, i) => {
    const end = timeline[i + 1]?.t ?? Infinity;
    while (next < track.length && track[next].t < end) {
      d = track[next].d;
      next += 1;
    }
    return { ...p, d };
  });
}

export const totalMeters = (timeline: { d: number }[]) => timeline[timeline.length - 1]?.d ?? 0;

/** Höhenprofil über die Distanz: braucht GPS, Höhe und Tempo. */
export const hasRouteProfile = (timeline: RouteTimelinePoint[]) =>
  totalMeters(timeline) > 0 && timeline.some((p) => p.lat != null) && timeline.filter((p) => p.altitude != null).length > 1;

/** Kleinste runde Schrittweite (1, 2, 5, 10, 20 …), mit der `span` höchstens `maxSteps` Schritte braucht. */
export function niceStep(span: number, maxSteps: number): number {
  for (let power = 1; ; power *= 10) {
    for (const base of NICE_STEPS) if (span / (base * power) <= maxSteps) return base * power;
  }
}

/** Punkt und Laufrichtung (Grad) nach `meters`. null, wenn dort kein GPS vorliegt. */
export function pointAt(points: (Point | null)[], timeline: { d: number }[], meters: number) {
  const i = timeline.findIndex((p) => p.d >= meters);
  const [a, b] = [points[i - 1], points[i]];
  if (!a || !b) return null;
  const from = timeline[i - 1].d;
  const share = (meters - from) / (timeline[i].d - from);
  return {
    x: a.x + (b.x - a.x) * share,
    y: a.y + (b.y - a.y) * share,
    angle: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI,
  };
}

/** SVG-Pfad der Strecke; Lücken im GPS bleiben Lücken. */
export function routePath(points: (Point | null)[]) {
  return points.map((p, i) => (p ? `${points[i - 1] ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}` : '')).join('');
}

/** Neueste Einheit mit GPS. */
export function latestWithGps<T extends { startTime: string; records: ActivityRecord[] }>(sessions: T[]): T | null {
  return [...sessions].sort((a, b) => b.startTime.localeCompare(a.startTime)).find((s) => s.records.some((r) => r.lat && r.lng)) ?? null;
}
