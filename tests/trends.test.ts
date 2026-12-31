import { describe, expect, it } from 'vitest';
import { addValues, athleteAt, sanitizeAthlete, withHistory } from '../src/config/athlete';
import { comparePowerCurves, ftpTrend, sessionBests } from '../src/metrics/bests';
import { deriveSession } from '../src/metrics/deriveSession';
import { compareAtHr, hrTrend, valuesByHrZone } from '../src/metrics/hrTrend';
import { intensityDistribution } from '../src/metrics/intensity';
import { computePMC, ctlRamp, weekCorridor } from '../src/metrics/load';
import { durability } from '../src/metrics/power';
import { hasRouteProfile, latestWithGps, niceStep, pointAt, projectRoute, routePath, withDistance } from '../src/metrics/route';
import { buildTimeline } from '../src/metrics/timeline';
import { bestTime, buildSplits, buildTrack, gradeAdjustedPace, gradeCost } from '../src/metrics/track';
import { addDays, linearTrend } from '../src/metrics/utils';
import type { ActivityRecord, AthleteEntry, TrackPoint } from '../src/types';
import { ATHLETE, derived, range, rawSession } from './helpers';

const TODAY = '2026-06-17'; // Mittwoch
const records = (n: number, fn?: (t: number) => Partial<ActivityRecord>): ActivityRecord[] => range(n, (t) => ({ t, heartRate: 140, speedMs: 2.5, power: null, altitude: 100, ...fn?.(t) }));

describe('Strecke und Abschnitte', () => {
  it('gleicht die Strecke an die Gesamtdistanz an, aber nicht bei unplausibler Abweichung', () => {
    const last = (track: TrackPoint[]) => track.at(-1)!.d + (track.at(-1)!.speed ?? 0);
    expect(last(buildTrack(records(1000), 2750))).toBeCloseTo(2750);
    expect(last(buildTrack(records(1000), 9000))).toBeCloseTo(2500);
  });
  it('teilt in volle Kilometer und einen angebrochenen Rest', () => {
    const splits = buildSplits(buildTrack(records(1000, (t) => ({ heartRate: t < 400 ? 130 : 150 })), 2500), 1000);
    expect(splits.map((s) => Math.round(s.sec))).toEqual([400, 400, 200]);
    expect(splits.map((s) => s.partial)).toEqual([false, false, true]);
    expect(splits.map((s) => s.avgHr)).toEqual([130, 150, 150]);
  });
  it('zählt Pausen nicht als Bewegungszeit und lässt Einheiten ohne Tempo leer', () => {
    const paused = records(400).map((r) => (r.t >= 200 ? { ...r, t: r.t + 600 } : r));
    expect(buildSplits(buildTrack(paused, 1000), 1000)[0].sec).toBeLessThanOrEqual(410);
    expect(buildSplits(buildTrack(records(100, () => ({ speedMs: null })), 1000), 1000)).toEqual([]);
    expect(buildSplits(buildTrack([], 0), 1000)).toEqual([]);
  });
  it('summiert Anstieg ohne Messrauschen', () => {
    const climb = buildTrack(records(400, (t) => ({ altitude: 100 + t / 10 + (t % 2) * 0.5 })), 1000);
    expect(buildSplits(climb, 1000)[0].ascent).toBeGreaterThan(36);
    expect(buildSplits(climb, 1000)[0].ascent).toBeLessThan(42);
    const flat = buildTrack(records(400, (t) => ({ altitude: 100 + (t % 2) })), 1000);
    expect(buildSplits(flat, 1000)[0].ascent).toBe(0);
  });
  it('findet die schnellsten 1.000 Meter', () => {
    const track = buildTrack(records(1200, (t) => ({ speedMs: t >= 400 && t < 600 ? 5 : 2.5 })), 3500);
    expect(bestTime(track, 1000)).toBe(200);
    expect(bestTime(track, 5000)).toBeNull();
  });
  it('steigungsbereinigte Pace ist bergauf schneller, in der Ebene gleich', () => {
    expect(gradeCost(0)).toBe(1);
    expect(gradeAdjustedPace(buildTrack(records(1000), 2500), 1000)).toBeCloseTo(6.67, 1);
    const uphill = buildTrack(records(1000, (t) => ({ altitude: 100 + t * 0.125 })), 2500);
    expect(gradeAdjustedPace(uphill, 1000)).toBeLessThan(5.5);
    expect(gradeAdjustedPace(buildTrack(records(1000, () => ({ altitude: null })), 2500), 1000)).toBeNull();
  });
});

describe('Fortschritt bei gleicher HF', () => {
  const zones = ATHLETE.hrZones;
  it('zählt nur Zeit im Bereich nach 10 Minuten und ohne Stillstand', () => {
    const track = buildTrack(
      records(1500, (t) => ({ speedMs: t < 600 ? 5 : t < 700 ? 0.1 : 2.5, heartRate: t < 1200 ? 140 : 155 })),
      0
    );
    const values = valuesByHrZone(track, 'running', zones);
    expect(values[1]).toBeCloseTo(1000 / 2.5 / 60);
    expect(values[2]).toBeCloseTo(1000 / 2.5 / 60); // genau 5 Minuten
    expect(values[3]).toBeNull();
  });
  it('unter 5 Minuten im Bereich gibt es keinen Wert', () => {
    expect(valuesByHrZone(buildTrack(records(890), 0), 'running', zones)[1]).toBeNull();
  });
  it('nutzt beim Rad die Leistung, auch auf der Rolle ohne Tempo', () => {
    const track = buildTrack(records(1200, () => ({ speedMs: null, power: 180 })), 0);
    expect(valuesByHrZone(track, 'cycling', zones)[1]).toBeCloseTo(180);
  });

  const run = (day: string, value: number) => derived({
    id: Date.parse(day), sport: 'running', date: day, startTime: `${day}T08:00:00.000Z`, hrZoneValues: [null, value, null, null, null], hrZoneSeconds: [0, 900, 0, 0, 0],
  });
  it('zeigt die Trendlinie erst ab 5 Läufen und beachtet den Zeitraum', () => {
    const runs = range(5, (i) => run(addDays(TODAY, -40 + i * 10), 7 - i * 0.1));
    expect(hrTrend(runs.slice(0, 4), 'running', 1, 0, TODAY)).toMatchObject({ trend: null });
    const { trend, points } = hrTrend(runs, 'running', 1, 0, TODAY);
    expect(points).toHaveLength(5);
    expect(trend!.change).toBeCloseTo(-0.4);
    expect(hrTrend(runs, 'running', 1, 28, TODAY).points).toHaveLength(3);
    expect(hrTrend(runs, 'cycling', 1, 0, TODAY).points).toEqual([]);
  });
  it('vergleicht mit den 42 Tagen davor, erst ab 3 Einheiten', () => {
    const before = [run('2026-06-01', 7), run('2026-06-03', 6.8), run('2026-06-05', 6.9)];
    const old = run('2026-01-01', 3);
    const current = run('2026-06-10', 6.7);
    expect(compareAtHr(current, [...before, old, current])).toMatchObject({ zone: 1, count: 3 });
    expect(compareAtHr(current, [...before, old, current])!.diff).toBeCloseTo(-0.2);
    expect(compareAtHr(current, before.slice(1))).toBeNull();
  });
});

describe('Bestwerte und Leistungskurve', () => {
  const ride = (day: string, best20: number) => derived({ sport: 'cycling', ftp: 200, date: day, startTime: `${day}T08:00:00.000Z`, powerCurve: { 5: 500, 60: 300, 300: 250, 600: 230, 1200: best20 } });
  it('Rang zählt nur Einheiten der 90 Tage bis zum Datum', () => {
    const current = ride('2026-06-01', 200);
    const sessions = [ride('2026-01-01', 300), ride('2026-05-01', 210), current, ride('2026-06-10', 250)];
    expect(sessionBests(current, sessions).find((b) => b.label === '20 min')).toMatchObject({ rank: 2, of: 2 });
  });
  it('beim Laufen ist die kürzere Zeit besser', () => {
    const run = (day: string, sec: number) => derived({ sport: 'running', date: day, startTime: day, bestTimes: { 1000: sec, 5000: null } });
    const fast = run('2026-06-02', 280);
    expect(sessionBests(fast, [run('2026-06-01', 300), fast])).toEqual([{ label: '1 km', value: 280, unit: 'sec', rank: 1, of: 2 }]);
  });
  it('trennt die letzten 6 Wochen von den 6 Wochen davor', () => {
    const rides = [ride(TODAY, 220), ride(addDays(TODAY, -42), 200), ride(addDays(TODAY, -84), 400)];
    const { rows, currentRides, previousRides } = comparePowerCurves(rides, TODAY);
    expect([currentRides, previousRides]).toEqual([1, 1]);
    expect(rows.at(-1)).toEqual({ window: 1200, current: 220, previous: 200 });
    expect(comparePowerCurves([], TODAY).rows[0].current).toBeNull();
  });
  it('FTP-Ausblick braucht 4 harte Fahrten über 4 Wochen; lockere zählen nicht', () => {
    const hard = range(4, (i) => ride(addDays(TODAY, -30 + i * 10), 200 + i * 10));
    const { estimates, forecast } = ftpTrend([...hard, ride(TODAY, 120)], TODAY);
    expect(estimates).toHaveLength(4);
    expect(forecast!.perMonth).toBeCloseTo(28.5, 0);
    expect(forecast!.low).toBeLessThanOrEqual(forecast!.high);
    expect(ftpTrend(hard.slice(1), TODAY).forecast).toBeNull();
    expect(ftpTrend(hard.map((r) => ({ ...r, date: TODAY })), TODAY).forecast).toBeNull();
  });
  it('Ermüdungsresistenz vergleicht vor und nach 1.000 kJ', () => {
    expect(durability(range(8000, (t) => (t < 5000 ? 200 : 180)))).toEqual({ fresh: 200, tired: 180, change: -10 });
    expect(durability(range(1000, () => 200))).toBeNull();
  });
  it('Ausgleichsgerade', () => {
    const trend = linearTrend([{ x: 0, y: 1 }, { x: 1, y: 3 }, { x: 2, y: 5 }]);
    expect(trend).toMatchObject({ slope: 2, spread: 0 });
    expect(trend!.at(3)).toBe(7);
    expect(linearTrend([{ x: 1, y: 1 }, { x: 1, y: 2 }])).toBeNull();
  });
});

describe('Wochenausblick und Intensität', () => {
  const steady = (days: number) => new Map(range(days, (i): [string, number] => [addDays(TODAY, -i), 50]));
  it('leitet den Bereich aus den vier vollen Wochen davor ab', () => {
    const loads = steady(60);
    const corridor = weekCorridor(loads, computePMC(loads, TODAY), TODAY);
    expect(corridor).toMatchObject({ average: 350, done: 150, low: 280, high: 455, daysLeft: 4 });
    expect(corridor!.ctl![0]).toBeLessThan(corridor!.ctl![1]);
  });
  it('braucht genug Historie und Belastung', () => {
    const loads = steady(20);
    expect(weekCorridor(loads, computePMC(loads, TODAY), TODAY)).toBeNull();
    expect(weekCorridor(new Map(), [], TODAY)).toBeNull();
    expect(ctlRamp(computePMC(steady(48), TODAY))).toBeNull();
    expect(ctlRamp(computePMC(steady(49), TODAY))).toBeGreaterThan(0);
  });
  it('am Sonntag gibt es keinen Ausblick auf übrige Tage', () => {
    const loads = steady(60);
    const pmc = computePMC(loads, '2026-06-21');
    expect(weekCorridor(loads, pmc, '2026-06-21')).toMatchObject({ daysLeft: 0, ctl: null });
  });
  it('verteilt die Zeit auf locker, mittel und hart und nennt Einheiten ohne HF', () => {
    const s = (date: string, z: number[]) => derived({ sport: 'running', date, hrZoneSeconds: z });
    const { weeks, last28 } = intensityDistribution(
      [s(TODAY, [300, 500, 100, 50, 50]), s(TODAY, [0, 0, 0, 0, 0]), s(addDays(TODAY, -28), [0, 0, 0, 0, 900])],
      TODAY
    );
    expect(last28).toEqual({ easy: 0.8, medium: 0.1, hard: 0.1, withoutHr: 1 });
    expect(weeks).toHaveLength(12);
    expect(weeks.at(-1)).toMatchObject({ start: '2026-06-15', easy: 0.8 });
    expect(weeks[0].easy).toBeNull();
  });
});

describe('Streckenlinie', () => {
  it('korrigiert den Breitengrad und zeigt Norden oben', () => {
    // 60° Nord: Ein Längengrad ist halb so lang wie ein Breitengrad.
    const square = [{ t: 0, lat: 59.99, lng: 10 }, { t: 1, lat: 60.01, lng: 10.04 }];
    const [a, b] = projectRoute(square, 400, 400)!.points;
    expect((b!.x - a!.x) / (a!.y - b!.y)).toBeCloseTo(1, 1);
    expect(b!.y).toBeLessThan(a!.y);
  });
  it('behält Lücken und bleibt ohne GPS leer', () => {
    const line = [{ t: 0, lat: 50, lng: 7 }, { t: 1, lat: null, lng: null }, { t: 2, lat: 50.1, lng: 7 }];
    expect(projectRoute(line, 400, 300)!.points[1]).toBeNull();
    expect(projectRoute([{ t: 0, lat: null, lng: null }], 400, 300)).toBeNull();
    expect(projectRoute(buildTimeline(records(100, () => ({ lat: 0, lng: 0 }))), 400, 300)).toBeNull();
  });
  it('Maßstab entspricht der echten Länge', () => {
    // 0,1 Breitengrade sind rund 11,1 km
    const { points, pxPerMeter } = projectRoute([{ t: 0, lat: 50, lng: 7 }, { t: 1, lat: 50.1, lng: 7 }], 400, 300)!;
    expect((points[0]!.y - points[1]!.y) / pxPerMeter / 1000).toBeCloseTo(11.1, 1);
  });
  it('setzt Kilometerpunkte dort, wo der Kilometer erreicht ist', () => {
    // 2,5 m/s nach Norden, 2000 s: Kilometer 2,5 liegt genau in der Mitte.
    const recs = records(2000, (t) => ({ lat: 50 + t * 1e-5, lng: 7 }));
    const timeline = withDistance(buildTimeline(recs), buildTrack(recs, 5000));
    expect(hasRouteProfile(timeline)).toBe(true);
    const { points } = projectRoute(timeline, 400, 300, 0)!;
    const middle = pointAt(points, timeline, 2500);
    expect(Math.abs(middle!.y - 150)).toBeLessThan(1);
    expect(middle!.angle).toBeCloseTo(-90);
    expect(pointAt(points, timeline, 9000)).toBeNull();
  });
  it('wählt runde Schritte und lässt GPS-Lücken im Pfad offen', () => {
    expect([niceStep(10.2, 12), niceStep(42, 12), niceStep(180, 12)]).toEqual([1, 5, 20]);
    expect(routePath([{ x: 0, y: 0 }, { x: 1, y: 1 }, null, { x: 3, y: 3 }])).toBe('M0.0 0.0L1.0 1.0M3.0 3.0');
  });
  it('findet die neueste Einheit mit GPS', () => {
    const gps = { record: { lat: 50, lng: 7 }, seconds: 5 };
    const older = rawSession({ start: '2026-05-01T08:00:00.000Z', ...gps });
    const newer = rawSession({ start: '2026-05-02T08:00:00.000Z', ...gps });
    const indoor = rawSession({ start: '2026-05-03T08:00:00.000Z', seconds: 5 });
    expect(latestWithGps([older, newer, indoor])).toBe(newer);
    expect(latestWithGps([indoor])).toBeNull();
  });
  it('Zeitreihe enthält Position, Kadenz und Schrittlänge', () => {
    const [point] = buildTimeline(records(100, () => ({ lat: 50, lng: 7, cadence: 80, stepLengthMm: 1000 })));
    expect(point).toMatchObject({ lat: 50, lng: 7, cadence: 160, stepLength: 1 });
  });
});

describe('Athletenwerte mit Datum', () => {
  it('Werte ohne Historie gelten für alle bisherigen Einheiten', () => {
    const athlete = sanitizeAthlete({ ftp: 210, maxHr: 188, restHr: 52, thresholdHr: null });
    expect(athlete).toMatchObject({ ftp: 210, history: [{ validFrom: null, ftp: 210 }] });
    expect(athleteAt(athlete, '2020-01-01').ftp).toBe(210);
  });
  it('rechnet jede Einheit mit den Werten ihres Tages', () => {
    const athlete = addValues(sanitizeAthlete(ATHLETE), '2026-06-01', { ftp: 250 });
    const load = (start: string) => deriveSession(rawSession({ sport: 'cycling', start, record: { power: 200 } }), athlete);
    expect(load('2026-05-31T08:00:00.000Z')).toMatchObject({ ftp: 200, loadValue: 100 });
    expect(load('2026-06-01T08:00:00.000Z')).toMatchObject({ ftp: 250, loadValue: 64 });
  });
  it('gleiches Datum ersetzt, Zukünftiges gilt noch nicht, der erste Eintrag bleibt offen', () => {
    const base = sanitizeAthlete(ATHLETE);
    const twice = addValues(addValues(base, '2026-06-01', { ftp: 250 }), '2026-06-01', { ftp: 260 });
    expect(twice.history.map((e) => e.ftp)).toEqual([200, 260]);
    expect(withHistory(base, [...base.history, { ...ATHLETE, validFrom: '2026-07-01', ftp: 300 }], TODAY).ftp).toBe(200);
    expect(withHistory(base, [{ ...ATHLETE, validFrom: '2026-06-01' }], TODAY).history[0].validFrom).toBeNull();
  });
  it('übersteht Speichern und Backup und verwirft unbrauchbare Einträge', () => {
    const athlete = addValues(sanitizeAthlete(ATHLETE), '2026-06-01', { ftp: 250, weightKg: 72.5 });
    expect(sanitizeAthlete(JSON.parse(JSON.stringify(athlete)))).toEqual(athlete);
    expect(sanitizeAthlete({ ...athlete, history: [null, { validFrom: 'quatsch', ftp: 1 }] as unknown as AthleteEntry[] }).history).toHaveLength(1);
    expect(sanitizeAthlete(null).ftp).toBe(190);
  });
});
