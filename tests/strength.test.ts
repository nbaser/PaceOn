import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { deriveSession } from '../src/metrics/deriveSession';
import { exerciseSummaries, restBefore, strengthWeeks } from '../src/metrics/strength';
import { IMPORT_VERSION, normalizeSession, type FitSet } from '../src/parsing/normalize';
import { db, getAllSessions, saveWeight, getBodyMeasurements } from '../src/store/db';
import { runSync } from '../src/sync/syncSessions';
import type { RawSession, StoredSession } from '../src/types';
import { ATHLETE, derived } from './helpers';

vi.mock('../src/parsing/fitParser', () => ({ extractSessionsFromBuffer: vi.fn() }));
const extractSessionsFromBuffer = vi.mocked((await import('../src/parsing/fitParser')).extractSessionsFromBuffer);

const START = '2026-05-04T08:00:00.000Z';
const at = (sec: number) => new Date(Date.parse(START) + sec * 1000);

// Aufbau wie in Dateien von Zepp, Werte erfunden.
const SETS: FitSet[] = [
  { start_time: at(60), duration: 40, set_type: 'active', category: ['unknown'], repetitions: 10, weight: 20 },
  { start_time: at(190), duration: 30, set_type: 'active', category: ['squat'], repetitions: 8, weight: 40 },
  { start_time: at(300), duration: 50, set_type: 'active', category: ['unknown'], repetitions: 15 },
  { start_time: at(580), duration: 25, set_type: 'active', category: ['unknown'] }, // Rest vom Beenden
];
const parse = (subSport = 'strength_training', sets = SETS) =>
  normalizeSession(
    { sport: 'training', sub_sport: subSport, start_time: at(0), timestamp: at(600), total_timer_time: 600, avg_heart_rate: 100, total_distance: 0 },
    'kraft.fit',
    sets
  ) as RawSession;
const derive = (raw: RawSession) => deriveSession({ ...raw, id: 1 } as StoredSession, ATHLETE);

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
  vi.unstubAllGlobals();
});

describe('Krafttraining', () => {
  it('liest Sätze mit Beginn, Wiederholungen, Gewicht und Übung', () => {
    const { sets } = parse();
    expect(sets).toHaveLength(4);
    expect(sets?.[0]).toEqual({ t: 60, durationSec: 40, reps: 10, weightKg: 20, exercise: null });
    expect(sets?.[1].exercise).toBe('squat');
    expect(sets?.[2].weightKg).toBeNull();
  });

  it('lässt Pausen und Sätze anderer Sessions weg', () => {
    const foreign: FitSet[] = [
      { start_time: at(-100), set_type: 'active', repetitions: 5 },
      { start_time: at(100), set_type: 'rest', duration: 60 },
      { start_time: at(900), set_type: 'active', repetitions: 5 },
    ];
    expect(parse('strength_training', foreign).sets).toEqual([]);
  });

  it('berechnet bewegtes Gewicht, Wiederholungen und Pausen ohne den leeren Satz', () => {
    const s = derive(parse());
    expect(s).toMatchObject({ sport: 'strength', totalReps: 33, volumeKg: 520, avgRestSec: 85, loadMethod: 'hrTSS' });
    expect(s.sets).toHaveLength(3);
    expect(restBefore(s.sets!)).toEqual([null, 90, 80]);
  });

  it('kommt ohne Satzdaten und ohne Gewichte aus', () => {
    const { sets: _s, ...old } = parse();
    expect(derive(old)).toMatchObject({ sport: 'strength', sets: [], volumeKg: null, avgRestSec: null });
    expect(derive(parse('strength_training', [SETS[2]]))).toMatchObject({ totalReps: 15, volumeKg: null });
  });

  it('behandelt andere Trainingsarten nicht als Kraft', () => {
    const yoga = parse('yoga');
    expect(yoga.sets).toBeUndefined();
    expect(derive(yoga).sport).toBe('training');
  });

  it('summiert je Woche und fasst erkannte Übungen zusammen', () => {
    const a = derive(parse());
    const b = derived({ ...a, date: '2026-05-12', sets: [{ t: 0, durationSec: 30, reps: 5, weightKg: 50, exercise: 'squat' }], volumeKg: 250 });
    const weeks = strengthWeeks([a, b], '2026-05-13', 2);
    expect(weeks.map((w) => [w.start, w.sessions, w.sets, w.volumeKg])).toEqual([
      ['2026-05-04', 1, 3, 520],
      ['2026-05-11', 1, 1, 250],
    ]);
    expect(exerciseSummaries([a, b])).toEqual({
      exercises: [{ exercise: 'squat', sets: 2, best: { weightKg: 50, reps: 5, date: '2026-05-12' }, lastDate: '2026-05-12' }],
      unknownSets: 2,
    });
  });

  it('Sync holt früher übersprungene Krafteinheiten einmal nach, Yoga nicht', async () => {
    for (const activityId of ['kraft', 'yoga']) await db.syncStatus.put({ activityId, status: 'skipped', importVersion: 2, startDate: '2026-05-04' });
    let downloads = 0;
    vi.stubGlobal('fetch', async (url: string) => {
      if (url.includes('/activities')) return Response.json(['kraft', 'yoga'].map((id) => ({ id, source: 'ZEPP', file_type: 'fit' })));
      downloads += 1;
      return new Response(new TextEncoder().encode('........\u002eFIT....'));
    });
    extractSessionsFromBuffer.mockImplementation(async (_b, name) => [parse(name.includes('yoga') ? 'yoga' : undefined)]);
    const sync = () =>
      runSync({ apiKey: 'test', state: { startDate: '2026-01-01', lastSyncAt: null }, full: true, isCancelled: () => false, onProgress: () => {} });
    expect(await sync()).toMatchObject({ added: 1, skipped: 1, failed: 0, error: null });
    await sync();
    expect(downloads).toBe(2);
    expect(await getAllSessions()).toMatchObject([{ subSport: 'strength_training', importVersion: IMPORT_VERSION }]);
  });
});

it('trägt ein Gewicht für einen früheren Tag nach, ohne andere Tage zu ändern', async () => {
  await saveWeight('2026-05-10', 70);
  await saveWeight('2026-04-01', 72);
  expect((await getBodyMeasurements()).map((m) => [m.date, m.weightKg])).toEqual([
    ['2026-04-01', 72],
    ['2026-05-10', 70],
  ]);
});
