// HF-basierte Metriken: TRIMP (Banister) und Zonen-Aufbereitung.

import type { ActivityRecord, AthleteValues } from '../types';

/**
 * TRIMP (Banister), männliche Formel laut Spec:
 * hrr = (avgHR - restHR) / (maxHR - restHR)
 * TRIMP = Dauer_min × hrr × 0.64 × e^(1.92 × hrr)
 */
export function trimp(durationMin: number, avgHr: number | null, restHr: number, maxHr: number) {
  if (!avgHr || !maxHr || maxHr <= restHr) return 0;
  const hrr = Math.max(0, (avgHr - restHr) / (maxHr - restHr));
  return durationMin * hrr * 0.64 * Math.exp(1.92 * hrr);
}

/** Geschätzte Schwellen-HF, solange der Athlet keinen eigenen Wert einträgt. */
export function estimateThresholdHr(maxHr: number) {
  return Math.round(maxHr * 0.9);
}

/**
 * HF-basierte Belastung auf der TSS-Skala: TRIMP der Einheit im Verhältnis zu
 * einer Stunde an der Schwellen-HF (= 100). null, wenn nicht berechenbar.
 */
export function hrTss(
  durationMin: number,
  avgHr: number | null,
  { restHr, maxHr, thresholdHr }: Pick<AthleteValues, 'restHr' | 'maxHr' | 'thresholdHr'>
) {
  const reference = trimp(60, thresholdHr ?? estimateThresholdHr(maxHr), restHr, maxHr);
  if (!avgHr || !durationMin || !reference) return null;
  return Math.round((trimp(durationMin, avgHr, restHr, maxHr) / reference) * 100);
}

// Längere Lücken zwischen zwei Datenpunkten sind Pausen und zählen nicht voll.
const MAX_GAP_SEC = 10;

/**
 * Sekunden pro HF-Zone aus der HF-Zeitreihe und den Zonengrenzen des Athleten.
 * Bewusst nicht aus time_in_hr_zone der Uhr: Das Feld fehlt in Dateien über
 * Intervals.icu, nutzt andere Grenzen und beginnt mit der Zeit unterhalb von Z1.
 */
export function hrZoneSeconds(records: ActivityRecord[], zoneLowerBounds: number[]) {
  const seconds = zoneLowerBounds.map(() => 0);
  records.forEach((r, i) => {
    const hr = r.heartRate;
    if (!hr) return;
    const gap = i + 1 < records.length ? records[i + 1].t - r.t : 1;
    const zone = zoneLowerBounds.findLastIndex((lower) => hr >= lower);
    seconds[Math.max(zone, 0)] += Math.min(gap, MAX_GAP_SEC);
  });
  return seconds;
}
