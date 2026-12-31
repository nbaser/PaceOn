// Efficiency Factor & aerobe Entkopplung (Decoupling).

import type { ActivityRecord } from '../types';
import { mean } from './utils';

/** EF Rad = NP / Ø-HF */
export function efCycling(np: number | null, avgHr: number | null) {
  if (!avgHr || !np) return null;
  return Math.round((np / avgHr) * 100) / 100;
}

/** EF Lauf = (Ø-Geschwindigkeit_m/s × 60) / Ø-HF */
export function efRunning(avgSpeedMs: number | null, avgHr: number | null) {
  if (!avgHr || !avgSpeedMs) return null;
  return Math.round(((avgSpeedMs * 60) / avgHr) * 100) / 100;
}

type Metric = 'power' | 'speedMs';

function halfEfficiency(records: ActivityRecord[], metricKey: Metric) {
  const valid = records.flatMap((r) => {
    const value = r[metricKey];
    return r.heartRate && r.heartRate > 0 && value != null ? [{ hr: r.heartRate, value }] : [];
  });
  if (!valid.length) return null;
  const avgMetric = mean(valid.map((r) => r.value));
  const avgHr = mean(valid.map((r) => r.hr));
  return avgHr ? avgMetric / avgHr : null;
}

/** Beim Einlaufen steigt die HF noch und würde die erste Hälfte zu gut aussehen lassen. */
export const WARMUP_SEC = 600;
const MIN_STEADY_SEC = 600;
const MIN_MOVING_SPEED = 0.5; // m/s

/** Beide Hälften ohne die ersten 10 Minuten und ohne Stillstand; null, wenn zu kurz. */
export function steadyHalves(records: ActivityRecord[]) {
  const steady = records.filter((r) => r.t >= WARMUP_SEC && (r.speedMs == null || r.speedMs >= MIN_MOVING_SPEED));
  if (steady.length < 20 || steady[steady.length - 1].t - steady[0].t < MIN_STEADY_SEC) return null;
  const mid = Math.floor(steady.length / 2);
  return [steady.slice(0, mid), steady.slice(mid)];
}

/**
 * Aerobe Entkopplung: Einheit nach dem Einlaufen in zwei Hälften teilen, je
 * Hälfte (Metrik/HF) bilden, dann Decoupling% = (Eff_1 - Eff_2) / Eff_1 × 100
 * (übliche Definition, Bezug ist die erste Hälfte).
 * metricKey: 'power' (Rad) oder 'speedMs' (Lauf).
 */
export function decoupling(records: ActivityRecord[], metricKey: Metric) {
  const halves = steadyHalves(records);
  if (!halves) return null;
  const [e1, e2] = halves.map((half) => halfEfficiency(half, metricKey));
  if (e1 == null || e2 == null || e1 === 0) return null;
  return Math.round(((e1 - e2) / e1) * 1000) / 10;
}
