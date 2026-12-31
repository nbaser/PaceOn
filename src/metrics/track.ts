// Strecke über die Zeit: Splits, Bestzeiten, steigungsbereinigte Pace.

import type { ActivityRecord, TrackPoint } from '../types';
import { round2 } from './utils';

const MAX_GAP_SEC = 10; // längere Lücken sind Pausen
const MIN_CLIMB_M = 2; // kleinere Schwankungen sind Messrauschen
const GRADE_WINDOW_M = 25;
const MAX_GRADE = 0.3;

const ALTITUDE_HALF_WINDOW = 15; // Messpunkte

/** Gleitender Mittelwert der Höhe; Wind und Druckschwankungen täuschen sonst Anstiege vor. */
function smoothAltitude(records: ActivityRecord[]) {
  const sums = [0];
  const counts = [0];
  records.forEach((r, i) => {
    sums.push(sums[i] + (r.altitude ?? 0));
    counts.push(counts[i] + (r.altitude != null ? 1 : 0));
  });
  return records.map((r, i) => {
    if (r.altitude == null) return null;
    const from = Math.max(0, i - ALTITUDE_HALF_WINDOW);
    const to = Math.min(records.length, i + ALTITUDE_HALF_WINDOW + 1);
    return (sums[to] - sums[from]) / (counts[to] - counts[from]);
  });
}

const seconds = (records: ActivityRecord[], i: number) => (i + 1 < records.length ? Math.min(Math.max(records[i + 1].t - records[i].t, 0), MAX_GAP_SEC) : 1);

/**
 * Messpunkte mit Dauer `dt` und zurückgelegter Strecke `d` (Meter am Beginn des
 * Punktes). Das aufgezeichnete Tempo ergibt bei Läufen einige Prozent zu wenig
 * Strecke, deshalb wird auf die Gesamtdistanz der Uhr skaliert.
 */
export function buildTrack(records: ActivityRecord[], distanceM: number | null): TrackPoint[] {
  const raw = records.reduce((sum, r, i) => sum + (r.speedMs || 0) * seconds(records, i), 0);
  const ratio = (distanceM ?? 0) / raw;
  const scale = ratio > 0.8 && ratio < 1.25 ? ratio : 1;
  const altitudes = smoothAltitude(records);
  let d = 0;
  return records.map((r, i) => {
    const dt = seconds(records, i);
    const speed = r.speedMs == null ? null : r.speedMs * scale;
    const point = { t: r.t, dt, d, speed, hr: r.heartRate, power: r.power, altitude: altitudes[i] };
    d += (speed || 0) * dt;
    return point;
  });
}

const totalDistance = (track: TrackPoint[]) => {
  const last = track[track.length - 1];
  return last.d + (last.speed || 0) * last.dt;
};

/** Schnellste Zeit in Sekunden für `meters` am Stück, Pausen eingerechnet. null, wenn zu kurz. */
export function bestTime(track: TrackPoint[], meters: number): number | null {
  let best: number | null = null;
  let to = 0;
  for (let from = 0; from < track.length; from++) {
    while (to < track.length && track[to].d - track[from].d < meters) to += 1;
    if (to === track.length) break;
    // Zeitpunkt, an dem die Strecke genau erreicht war
    const over = track[to].d - track[from].d - meters;
    const speed = track[to - 1].speed;
    const time = track[to].t - track[from].t - (speed ? over / speed : 0);
    if (best == null || time < best) best = time;
  }
  return best == null ? null : Math.round(best);
}

export interface Split {
  from: number;
  meters: number;
  sec: number;
  speed: number | null;
  avgHr: number | null;
  avgPower: number | null;
  ascent: number | null;
  partial: boolean;
}

/**
 * Abschnitte von `lengthM` Metern mit Bewegungszeit, Ø-HF, Ø-Leistung und
 * Anstieg. Der letzte, kürzere Abschnitt ist mit `partial` markiert.
 */
export function buildSplits(track: TrackPoint[], lengthM: number): Split[] {
  const total = track.length ? totalDistance(track) : 0;
  if (!total) return []; // keine Tempodaten
  const empty = () => ({ meters: 0, sec: 0, hrSum: 0, hrSec: 0, powerSum: 0, powerSec: 0, ascent: 0 });
  // Rundungsreste (z. B. 5000,3 m) ergeben keinen eigenen Abschnitt.
  const splits = Array.from({ length: Math.max(1, Math.ceil((total - 10) / lengthM)) }, empty);
  let reference: number | null = null;
  track.forEach((p) => {
    const meters = (p.speed || 0) * p.dt;
    const index = (d: number) => Math.min(Math.floor(d / lengthM), splits.length - 1);
    const first = index(p.d);
    const last = index(p.d + meters);
    if (p.altitude != null) {
      reference ??= p.altitude;
      const change = p.altitude - reference;
      if (Math.abs(change) >= MIN_CLIMB_M) {
        if (change > 0) splits[first].ascent += change;
        reference = p.altitude;
      }
    }
    // Ein Messpunkt auf der Grenze zählt anteilig zu beiden Abschnitten.
    for (let i = first; i <= last; i++) {
      const start = Math.max(p.d, i * lengthM);
      const end = i === splits.length - 1 ? p.d + meters : Math.min(p.d + meters, (i + 1) * lengthM);
      const share = meters ? (end - start) / meters : 1;
      const sec = p.dt * share;
      const split = splits[i];
      split.meters += meters * share;
      split.sec += sec;
      if (p.hr) {
        split.hrSum += p.hr * sec;
        split.hrSec += sec;
      }
      if (p.power != null) {
        split.powerSum += p.power * sec;
        split.powerSec += sec;
      }
    }
  });
  const hasAltitude = track.some((p) => p.altitude != null);
  return splits.map((s, i) => ({
    from: i * lengthM,
    meters: s.meters,
    sec: s.sec,
    speed: s.sec ? s.meters / s.sec : null,
    avgHr: s.hrSec ? Math.round(s.hrSum / s.hrSec) : null,
    avgPower: s.powerSec ? Math.round(s.powerSum / s.powerSec) : null,
    ascent: hasAltitude ? Math.round(s.ascent) : null,
    partial: s.meters < lengthM - 10,
  }));
}

/** Energiebedarf beim Laufen je Steigung relativ zur Ebene (Minetti et al. 2002). */
export function gradeCost(grade: number) {
  const g = Math.max(-MAX_GRADE, Math.min(MAX_GRADE, grade));
  return (155.4 * g ** 5 - 30.4 * g ** 4 - 43.3 * g ** 3 + 46.3 * g ** 2 + 19.5 * g + 3.6) / 3.6;
}

/** Pace in min/km, die in der Ebene gleich anstrengend gewesen wäre. null ohne Höhendaten. */
export function gradeAdjustedPace(track: TrackPoint[], durationSec: number) {
  const points = track.flatMap((p) => (p.altitude == null ? [] : [{ ...p, altitude: p.altitude }]));
  if (!durationSec || points.length < track.length * 0.8 || !points.length) return null;
  let from = 0;
  let to = 0;
  let meters = 0;
  points.forEach((p) => {
    while (points[from].d < p.d - GRADE_WINDOW_M) from += 1;
    while (to < points.length - 1 && points[to].d < p.d + GRADE_WINDOW_M) to += 1;
    const run = points[to].d - points[from].d;
    const grade = run >= GRADE_WINDOW_M ? (points[to].altitude - points[from].altitude) / run : 0;
    meters += (p.speed || 0) * p.dt * gradeCost(grade);
  });
  // Punkte ohne Höhe zählen wie der Rest der Strecke.
  const covered = points.reduce((sum, p) => sum + (p.speed || 0) * p.dt, 0);
  if (!covered) return null;
  return round2(durationSec / 60 / ((totalDistance(track) * (meters / covered)) / 1000));
}
