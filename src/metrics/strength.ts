// Krafttraining: Sätze, bewegtes Gewicht und Pausen aus den Satzdaten der Uhr.

import type { Day, DerivedSession, StrengthMetrics, StrengthSet } from '../types';
import { periodStart } from './periods';
import { addDays, mean } from './utils';

/** Beim Beenden legt die Uhr einen leeren Satz an. Er zählt nicht mit. */
const isRealSet = (s: StrengthSet) => Boolean(s.reps || s.weightKg || s.exercise);

export const setVolume = (s: StrengthSet) => (s.reps && s.weightKg ? s.reps * s.weightKg : null);

/** Pause vor jedem Satz in Sekunden; null beim ersten oder ohne Zeitangaben. */
export function restBefore(sets: StrengthSet[]): (number | null)[] {
  return sets.map((set, i) => {
    const previous = sets[i - 1];
    if (!previous || previous.durationSec == null) return null;
    return Math.max(0, Math.round(set.t - previous.t - previous.durationSec));
  });
}

export function strengthMetrics(allSets: StrengthSet[] = []): StrengthMetrics {
  const sets = allSets.filter(isRealSet);
  const volumes = sets.map(setVolume).filter((v) => v != null);
  const rests = restBefore(sets).filter((v) => v != null);
  return {
    sets,
    totalReps: sets.reduce((sum, s) => sum + (s.reps ?? 0), 0),
    volumeKg: volumes.length ? volumes.reduce((a, b) => a + b, 0) : null,
    avgRestSec: rests.length ? Math.round(mean(rests)) : null,
  };
}

/** Einheiten, Sätze und bewegtes Gewicht je Woche, älteste zuerst. */
export function strengthWeeks(sessions: DerivedSession[], today: Day, weeks = 12) {
  const monday = periodStart(today, 'week');
  return Array.from({ length: weeks }, (_, i) => {
    const start = addDays(monday, -7 * (weeks - 1 - i));
    const end = addDays(start, 6);
    const own = sessions.filter((s) => s.sport === 'strength' && s.date >= start && s.date <= end);
    return {
      start,
      end,
      sessions: own.length,
      sets: own.reduce((sum, s) => sum + (s.sets?.length ?? 0), 0),
      volumeKg: own.reduce((sum, s) => sum + (s.volumeKg ?? 0), 0),
    };
  });
}

export interface ExerciseSummary {
  exercise: string;
  sets: number;
  /** Schwerster Satz; null bei Übungen ohne Gewicht. */
  best: { weightKg: number; reps: number | null; date: Day } | null;
  lastDate: Day;
}

/** Von der Uhr erkannte Übungen, häufigste zuerst, und die Zahl der Sätze ohne Übung. */
export function exerciseSummaries(sessions: DerivedSession[]): { exercises: ExerciseSummary[]; unknownSets: number } {
  const byExercise = new Map<string, ExerciseSummary>();
  let unknownSets = 0;
  sessions.forEach((session) =>
    (session.sets ?? []).forEach(({ exercise, weightKg, reps }) => {
      if (!exercise) {
        unknownSets += 1;
        return;
      }
      const entry = byExercise.get(exercise) ?? { exercise, sets: 0, best: null, lastDate: session.date };
      entry.sets += 1;
      if (session.date > entry.lastDate) entry.lastDate = session.date;
      if (weightKg && (!entry.best || weightKg > entry.best.weightKg || (weightKg === entry.best.weightKg && (reps ?? 0) > (entry.best.reps ?? 0)))) {
        entry.best = { weightKg, reps, date: session.date };
      }
      byExercise.set(exercise, entry);
    })
  );
  return { exercises: [...byExercise.values()].sort((a, b) => b.sets - a.sets), unknownSets };
}
