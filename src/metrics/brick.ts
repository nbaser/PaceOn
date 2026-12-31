// Koppeleinheiten (Rad -> Wechsel -> Lauf). Je nach Quelle liegen beide Teile in
// einer gemeinsamen Datei (gleiches sourceFile) oder in zwei getrennten.

import type { DerivedSession } from '../types';

const MAX_TRANSITION_MIN = 15;
const MAX_OVERLAP_MIN = 1; // Ungenauigkeit zwischen Rad-Ende und Lauf-Start

const startMs = (s: DerivedSession) => new Date(s.startTime).getTime();
const endMs = (s: DerivedSession) => (s.endTime ? new Date(s.endTime).getTime() : startMs(s) + s.durationMin * 60000);
const gapMinutes = (bike: DerivedSession, run: DerivedSession) => (startMs(run) - endMs(bike)) / 60000;

/** Liefert je Koppeleinheit die zugehörigen Sessions, nach Startzeit sortiert. */
export function groupBricks(sessions: DerivedSession[]): DerivedSession[][] {
  const sorted = [...sessions].sort((a, b) => startMs(a) - startMs(b));
  const bySource = new Map<string, DerivedSession[]>();
  sorted.forEach((s) => bySource.set(s.sourceFile, [...(bySource.get(s.sourceFile) ?? []), s]));
  const groups = [...bySource.values()].filter(
    (group) => group.some((s) => s.sport === 'cycling') && group.some((s) => s.sport === 'running')
  );

  const used = new Set(groups.flat());
  sorted.forEach((bike) => {
    if (bike.sport !== 'cycling' || used.has(bike)) return;
    const run = sorted.find((s) => {
      if (s.sport !== 'running' || used.has(s)) return false;
      const gap = gapMinutes(bike, s);
      return gap >= -MAX_OVERLAP_MIN && gap <= MAX_TRANSITION_MIN;
    });
    if (!run) return;
    used.add(bike).add(run);
    groups.push([bike, run]);
  });
  return groups.sort((a, b) => startMs(a[0]) - startMs(b[0]));
}

export function transitionMinutes(group: DerivedSession[]) {
  const bike = group.find((s) => s.sport === 'cycling');
  const run = group.find((s) => s.sport === 'running');
  if (!bike || !run) return null;
  return Math.max(0, gapMinutes(bike, run));
}
