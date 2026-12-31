// Verteilung lockeres, mittleres und hartes Training aus den HF-Zonen.

import type { DerivedSession, Day } from '../types';
import { periodStart } from './periods';
import { addDays } from './utils';

/** Übliche Orientierung für den Grundlagenaufbau: 80 % der Zeit in Z1–Z2. */
export const EASY_SHARE = 0.8;

function summarize(sessions: DerivedSession[]) {
  const sum = { easy: 0, medium: 0, hard: 0, withoutHr: 0 };
  sessions.forEach(({ hrZoneSeconds: z }) => {
    if (!z.some((v) => v > 0)) {
      sum.withoutHr += 1;
      return;
    }
    sum.easy += z[0] + z[1];
    sum.medium += z[2];
    sum.hard += z[3] + z[4];
  });
  const total = sum.easy + sum.medium + sum.hard;
  const share = (v: number) => (total ? v / total : null);
  return { easy: share(sum.easy), medium: share(sum.medium), hard: share(sum.hard), withoutHr: sum.withoutHr };
}

/** Anteile je Woche (älteste zuerst) und über die letzten 28 Tage, Rad und Lauf zusammen. */
export function intensityDistribution(sessions: DerivedSession[], today: Day, weeks = 12) {
  const relevant = sessions.filter((s) => s.sport === 'cycling' || s.sport === 'running');
  const monday = periodStart(today, 'week');
  return {
    weeks: Array.from({ length: weeks }, (_, i) => {
      const start = addDays(monday, -7 * (weeks - 1 - i));
      const end = addDays(start, 6);
      return { start, end, ...summarize(relevant.filter((s) => s.date >= start && s.date <= end)) };
    }),
    last28: summarize(relevant.filter((s) => s.date > addDays(today, -28) && s.date <= today)),
  };
}
