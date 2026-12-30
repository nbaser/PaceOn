// Umfang je Kalenderwoche (Montag bis Sonntag) oder Monat.

import { addDays } from './utils';

const emptyTotals = () => ({ hours: 0, km: 0, load: 0 });

/** Erster Tag der Woche bzw. des Monats, in dem `day` liegt. */
export function periodStart(day, unit) {
  if (unit === 'month') return `${day.slice(0, 7)}-01`;
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay(); // 0 = Sonntag
  return addDays(day, -((weekday + 6) % 7));
}

function nextPeriod(start, unit) {
  // Tag 1 + 31 liegt immer im Folgemonat.
  return unit === 'month' ? periodStart(addDays(start, 31), 'month') : addDays(start, 7);
}

/**
 * Lückenlose Zeiträume vom ersten Training bis heute, älteste zuerst. Zeiträume
 * ohne Training haben Nullwerte, der laufende ist als `incomplete` markiert.
 */
export function aggregatePeriods(sessions, unit, today) {
  const dated = sessions.filter((s) => s.date);
  if (!dated.length) return [];
  const byStart = new Map();
  const first = dated.reduce((min, s) => (s.date < min ? s.date : min), today);
  for (let start = periodStart(first, unit); start <= today; start = nextPeriod(start, unit)) {
    byStart.set(start, {
      start,
      end: addDays(nextPeriod(start, unit), -1),
      cycling: emptyTotals(),
      running: emptyTotals(),
      total: emptyTotals(),
    });
  }
  dated.forEach((s) => {
    const period = byStart.get(periodStart(s.date, unit));
    if (!period || !period[s.sport]) return;
    [period[s.sport], period.total].forEach((t) => {
      t.hours += s.durationMin / 60;
      t.km += s.distanceKm || 0;
      t.load += s.loadValue || 0;
    });
  });
  return [...byStart.values()].map((p) => ({ ...p, incomplete: p.end >= today }));
}
