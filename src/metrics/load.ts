// Performance Management Chart: Tages-Load, CTL/ATL/TSB.

import type { DailyLoad, Day, DerivedSession, PmcDay } from '../types';
import { periodStart } from './periods';
import { addDays, daysBetween } from './utils';

/** Darunter ist der 42-Tage-Schnitt (CTL) noch nicht eingeschwungen. */
export const MIN_CTL_HISTORY_DAYS = 42;

/** Summiert loadValue (TSS bzw. hrTSS) pro Kalendertag über alle Sessions. */
export function computeDailyLoad(derivedSessions: Pick<DerivedSession, 'date' | 'loadValue'>[]): DailyLoad {
  const map: DailyLoad = new Map();
  derivedSessions.forEach((s) => {
    const load = s.loadValue || 0;
    map.set(s.date, (map.get(s.date) || 0) + load);
  });
  return map;
}

/**
 * CTL_heute = CTL_gestern + (Load_heute - CTL_gestern) / 42
 * ATL_heute = ATL_gestern + (Load_heute - ATL_gestern) / 7
 * TSB_heute = CTL_heute - ATL_heute
 * Iteriert Tag für Tag vom ersten Trainingstag bis `today` (JJJJ-MM-TT);
 * Ruhetage zählen mit Load 0.
 */
export function computePMC(dailyLoadMap: DailyLoad, today: Day): PmcDay[] {
  const dates = [...dailyLoadMap.keys()].sort();
  if (!dates.length) return [];
  const last = dates[dates.length - 1];
  const end = last > today ? last : today;
  const days: PmcDay[] = [];
  let ctl = 0;
  let atl = 0;
  for (let iso = dates[0]; iso <= end; iso = addDays(iso, 1)) {
    const load = dailyLoadMap.get(iso) || 0;
    ctl = ctl + (load - ctl) / 42;
    atl = atl + (load - atl) / 7;
    const tsb = ctl - atl;
    days.push({
      date: iso,
      load: Math.round(load),
      ctl: Math.round(ctl * 10) / 10,
      atl: Math.round(atl * 10) / 10,
      tsb: Math.round(tsb * 10) / 10,
    });
  }
  return days;
}

const MIN_WARNING_HISTORY_DAYS = 28;
const WARNING_RATIO = 1.5;

/**
 * Faustregel gegen zu schnelle Steigerung: Belastung der letzten 7 Tage im
 * Verhältnis zum Wochenschnitt der letzten 28 Tage. null bei zu kurzer Historie
 * oder ohne Belastung.
 */
export function rampCheck(dailyLoadMap: DailyLoad, today: Day) {
  const first = [...dailyLoadMap.keys()].sort()[0];
  if (!first || daysBetween(first, today) + 1 < MIN_WARNING_HISTORY_DAYS) return null;
  const sumOfLast = (n: number) => {
    let sum = 0;
    for (let i = 0; i < n; i++) sum += dailyLoadMap.get(addDays(today, -i)) || 0;
    return sum;
  };
  const weeklyAverage = sumOfLast(28) / 4;
  if (!weeklyAverage) return null;
  const last7 = sumOfLast(7);
  const ratio = last7 / weeklyAverage;
  return { last7, weeklyAverage, ratio, warn: ratio > WARNING_RATIO };
}

/** Änderung der Fitness (CTL) in den letzten 7 Tagen; null, solange CTL noch nicht eingeschwungen ist. */
export function ctlRamp(pmc: PmcDay[]) {
  if (pmc.length < MIN_CTL_HISTORY_DAYS + 7) return null;
  return Math.round((pmc[pmc.length - 1].ctl - pmc[pmc.length - 8].ctl) * 10) / 10;
}

const CORRIDOR = [0.8, 1.3];

/**
 * Faustregel für die laufende Woche: 80 bis 130 % des Wochenschnitts der vier
 * Wochen davor. `ctl` ist die Fitness am Sonntag, wenn der Rest bis zur unteren
 * bzw. oberen Grenze gleichmäßig auf die übrigen Tage verteilt wird.
 */
export function weekCorridor(dailyLoadMap: DailyLoad, pmc: PmcDay[], today: Day) {
  const monday = periodStart(today, 'week');
  const start = addDays(monday, -28);
  const first = [...dailyLoadMap.keys()].sort()[0];
  if (!first || first > start) return null;
  const sumOf = (from: Day, n: number) => {
    let sum = 0;
    for (let i = 0; i < n; i++) sum += dailyLoadMap.get(addDays(from, i)) || 0;
    return sum;
  };
  const average = sumOf(start, 28) / 4;
  const now = pmc.find((d) => d.date === today);
  if (!average || !now) return null;
  const done = sumOf(monday, daysBetween(monday, today) + 1);
  const daysLeft = 6 - daysBetween(monday, today);
  const [low, high] = CORRIDOR.map((factor) => Math.round(average * factor));
  const sundayCtl = (target: number) => {
    let { ctl } = now;
    for (let i = 0; i < daysLeft; i++) ctl += (Math.max(0, target - done) / daysLeft - ctl) / 42;
    return Math.round(ctl * 10) / 10;
  };
  return { average, done, low, high, daysLeft, ctl: daysLeft ? [sundayCtl(low), sundayCtl(high)] : null };
}
