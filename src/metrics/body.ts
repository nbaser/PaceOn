// Körperwerte: Gewicht, Körperfett, Muskel- und Wasseranteil im Verlauf.

import type { BodyMeasurement, Day } from '../types';

export const BODY_KEYS = ['weightKg', 'fatPct', 'musclePct', 'waterPct'] as const;
export type BodyKey = (typeof BODY_KEYS)[number];

export interface LatestValue {
  value: number;
  date: Day;
  /** Unterschied zum ersten Wert der Liste; null, wenn es nur einen gibt. */
  change: number | null;
}

/** Neuester Wert einer Messgröße; an manchen Tagen wird nur ein Teil gemessen. */
export function latestValue(measurements: BodyMeasurement[], key: BodyKey): LatestValue | null {
  const values = measurements
    .flatMap((m) => {
      const value = m[key];
      return value == null ? [] : [{ date: m.date, value }];
    })
    .sort((a, b) => a.date.localeCompare(b.date));
  const last = values.at(-1);
  if (!last) return null;
  return { ...last, change: values.length > 1 ? last.value - values[0].value : null };
}

/** Alter in vollen Jahren am Tag `today`. */
export function ageOn(birthDate: Day, today: Day): number {
  const years = Number(today.slice(0, 4)) - Number(birthDate.slice(0, 4));
  return today.slice(5) < birthDate.slice(5) ? years - 1 : years;
}
