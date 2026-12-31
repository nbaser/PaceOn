import { describe, expect, it } from 'vitest';
import { aggregatePeriods, periodStart } from '../src/metrics/periods';
import { buildTimeline } from '../src/metrics/timeline';
import { range } from './helpers';

const session = (date: string, sport = 'running', extra: { loadValue?: number | null } = {}) => ({ date, sport, durationMin: 60, distanceKm: 10, loadValue: 50, ...extra });

describe('Wochen und Monate', () => {
  it('Wochen beginnen am Montag, auch über den Jahreswechsel', () => {
    expect(periodStart('2027-01-03', 'week')).toBe('2026-12-28'); // Sonntag
    expect(periodStart('2026-12-28', 'week')).toBe('2026-12-28'); // Montag
    const weeks = aggregatePeriods([session('2026-12-30'), session('2027-01-01')], 'week', '2027-01-05');
    expect(weeks.map((w) => [w.start, w.end, w.running.hours])).toEqual([
      ['2026-12-28', '2027-01-03', 2],
      ['2027-01-04', '2027-01-10', 0],
    ]);
  });
  it('bleibt bei der Zeitumstellung lückenlos', () => {
    const weeks = aggregatePeriods([session('2026-03-24'), session('2026-10-27')], 'week', '2026-11-02');
    expect(weeks).toHaveLength(33);
    expect(weeks.every((w) => new Date(`${w.start}T00:00:00Z`).getUTCDay() === 1)).toBe(true);
  });
  it('trennt Sportarten, zeigt leere Monate und markiert den laufenden', () => {
    const months = aggregatePeriods(
      [session('2026-01-31'), session('2026-03-01', 'cycling', { loadValue: null })],
      'month',
      '2026-03-15'
    );
    expect(months.map((m) => m.start)).toEqual(['2026-01-01', '2026-02-01', '2026-03-01']);
    expect(months[1].total).toEqual({ hours: 0, km: 0, load: 0 });
    expect(months[2]).toMatchObject({ cycling: { km: 10, load: 0 }, running: { km: 0 }, incomplete: true });
    expect(months[0].incomplete).toBe(false);
  });
  it('bleibt ohne Einheiten leer', () => {
    expect(aggregatePeriods([], 'week', '2026-03-15')).toEqual([]);
  });
});

describe('Verlauf für die Detailansicht', () => {
  it('begrenzt die Punktzahl', () => {
    const records = range(3 * 3600, (t) => ({ t, heartRate: 140, speedMs: 3, altitude: 100, power: null }));
    const timeline = buildTimeline(records);
    expect(timeline.length).toBeLessThanOrEqual(500);
    expect(timeline[10]).toMatchObject({ hr: 140, altitude: 100, power: null });
    expect(timeline[10].pace).toBeCloseTo(5.56, 1);
  });
  it('zeigt Pausen und fehlende Werte als Lücke, nicht als 0', () => {
    const records = [
      ...range(100, (t) => ({ t, heartRate: 140, speedMs: 3 })),
      ...range(100, (i) => ({ t: 200 + i, heartRate: 0, speedMs: 0 })),
    ];
    const timeline = buildTimeline(records);
    expect(timeline[150]).toMatchObject({ hr: null, pace: null });
    expect(timeline[250]).toMatchObject({ hr: null, pace: null });
  });
  it('erzeugt bei seltenerer Aufzeichnung keine künstlichen Lücken', () => {
    const timeline = buildTimeline(range(50, (i) => ({ t: i * 4, heartRate: 140 })));
    expect(timeline.every((p) => p.hr === 140)).toBe(true);
  });
  it('verträgt leere Zeitreihen', () => {
    expect(buildTimeline([])).toEqual([]);
  });
});
