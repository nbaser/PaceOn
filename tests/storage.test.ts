import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { IMPORT_VERSION, normalizeSession } from '../src/parsing/normalize';
import { createBackup, readBackup, restoreBackup } from '../src/store/backup';
import { db, deleteSession, getAllSessions, saveSessions } from '../src/store/db';
import type { IntervalsActivity } from '../src/sync/intervals';
import { runSync, type SyncState } from '../src/sync/syncSessions';
import type { StoredSession } from '../src/types';
import { ATHLETE, rawSession } from './helpers';

vi.mock('../src/parsing/fitParser', () => ({ extractSessionsFromBuffer: vi.fn() }));
const extractSessionsFromBuffer = vi.mocked((await import('../src/parsing/fitParser')).extractSessionsFromBuffer);

const START = '2026-05-04T08:00:00.000Z';
const shifted = (sec: number) => new Date(Date.parse(START) + sec * 1000).toISOString();
const small = (extra: Parameters<typeof rawSession>[0] = {}) => rawSession({ seconds: 30, start: START, ...extra });

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
  vi.unstubAllGlobals();
});

describe('Duplikate', () => {
  it.each([
    [0, 'running', 0],
    [60, 'running', 0],
    [-60, 'running', 0],
    [61, 'running', 1],
    [30, 'cycling', 1],
  ])('Abstand %i s, %s -> %i neu', async (sec, sport, added) => {
    await saveSessions([small()]);
    expect((await saveSessions([small({ start: shifted(sec), sport })])).added).toBe(added);
  });
  it('zwei Läufe am selben Tag bleiben zwei Einheiten', async () => {
    await saveSessions([small(), small({ start: shifted(6 * 3600) })]);
    expect(await db.sessions.count()).toBe(2);
  });
});

describe('Import-Version', () => {
  it('aktualisiert ältere Einheiten und erhält eigene Eingaben', async () => {
    const lap = { startTime: START, durationSec: 30, distanceM: 100, avgHr: 140 };
    const { importVersion: _v, ...old } = small({ notes: 'windig' });
    await saveSessions([old]);
    const [before] = await getAllSessions();
    expect(await saveSessions([small({ laps: [lap] })])).toEqual({ added: 0, updated: 1, skipped: 0 });
    const [after] = await getAllSessions();
    expect(after).toMatchObject({ id: before.id, notes: 'windig', importVersion: 2, laps: [lap] });
    expect((await saveSessions([small()])).skipped).toBe(1);
  });
  it('speichert Runden, GPS, Schrittlänge und kennzeichnet Laufleistung', () => {
    const at = (sec: number) => new Date(Date.parse(START) + sec * 1000);
    const fit = (sport: string) => ({
      sport,
      start_time: at(0),
      timestamp: at(60),
      avg_power: 240,
      laps: [
        {
          start_time: at(0),
          total_timer_time: 60,
          total_distance: 200,
          avg_heart_rate: 140,
          records: [{ timestamp: at(1), power: 240, position_lat: 1.5, position_long: 2.5, step_length: 1010, enhanced_speed: 3.3 }],
        },
      ],
    });
    const run = normalizeSession(fit('running'), 'x.fit');
    expect(run).toMatchObject({ importVersion: IMPORT_VERSION, avgPowerRaw: null, avgEstimatedRunPower: 240 });
    expect(run.laps).toEqual([{ startTime: START, durationSec: 60, distanceM: 200, avgHr: 140 }]);
    expect(run.records[0]).toMatchObject({ t: 1, lat: 1.5, lng: 2.5, stepLengthMm: 1010, speedMs: 3.3, power: null, estimatedRunPower: 240 });
    const ride = normalizeSession(fit('cycling'), 'x.fit');
    expect(ride.records[0]).toMatchObject({ power: 240, estimatedRunPower: null });
  });
});

describe('Löschen', () => {
  it('Sync holt gelöschte Einheiten nicht zurück, manueller Upload schon', async () => {
    await saveSessions([small()]);
    await deleteSession((await getAllSessions())[0].id);
    expect((await saveSessions([small({ start: shifted(5) })], { fromSync: true })).added).toBe(0);
    expect((await saveSessions([small()])).added).toBe(1);
    expect(await db.deletedSessions.count()).toBe(0);
  });
});

describe('Sync', () => {
  const FIT = new TextEncoder().encode('........\u002eFIT....');
  const activity = (id: string, extra: Partial<IntervalsActivity> = {}) => ({ id, source: 'ZEPP', file_type: 'fit', start_date_local: '2026-05-04T10:00:00', ...extra });
  const sync = (state: Partial<SyncState> = {}) =>
    runSync({
      apiKey: 'test',
      state: { startDate: '2026-01-01', lastSyncAt: null, ...state },
      full: false,
      isCancelled: () => false,
      onProgress: () => {},
    });
  const stubApi = (activities: IntervalsActivity[]) => {
    const calls: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      calls.push(url);
      return url.includes('/activities') ? Response.json(activities) : new Response(FIT);
    });
    return calls;
  };

  it('lädt neue Einheiten einmal und überspringt andere Sportarten und Strava', async () => {
    const calls = stubApi([activity('lauf'), activity('kraft'), activity('strava', { source: 'STRAVA' })]);
    extractSessionsFromBuffer.mockImplementation(async (_b, name) => [small({ sport: name.includes('kraft') ? 'training' : 'running' })]);
    expect(await sync()).toMatchObject({ added: 1, skipped: 1, failed: 0, error: null });
    expect(calls).toHaveLength(3);
    expect(await sync()).toMatchObject({ added: 0, skipped: 0 });
    expect(calls).toHaveLength(4);
  });
  it('versucht fehlgeschlagene Einheiten erneut', async () => {
    stubApi([activity('kaputt')]);
    extractSessionsFromBuffer.mockRejectedValueOnce(new Error('defekt')).mockResolvedValueOnce([small()]);
    expect(await sync()).toMatchObject({ failed: 1, error: null });
    expect(await sync()).toMatchObject({ added: 1, failed: 0 });
  });
  it('lädt Einheiten älterer Import-Version auch außerhalb des kurzen Zeitraums neu', async () => {
    await db.syncStatus.put({ activityId: 'alt', status: 'done', startDate: '2026-02-01' });
    await saveSessions([small({ importVersion: 1 })]);
    const calls = stubApi([activity('alt')]);
    extractSessionsFromBuffer.mockResolvedValue([small()]);
    expect(await sync({ lastSyncAt: Date.parse('2026-06-01') })).toMatchObject({ updated: 1, added: 0 });
    expect(calls[0]).toContain('oldest=2026-02-01');
  });
});

describe('Backup', () => {
  const gzip = (text: string) => new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).blob();

  it('stellt Einheiten, Athletenwerte und Löschungen wieder her', async () => {
    await saveSessions([small(), small({ start: shifted(7200) }), small({ start: shifted(90000) })]);
    await deleteSession((await getAllSessions())[1].id);
    const { blob, fileName } = await createBackup(ATHLETE);
    expect(fileName).toMatch(/^paceon-backup-\d{4}-\d\d-\d\d\.jsonl\.gz$/);
    const before = await getAllSessions();
    const backup = await readBackup(blob);
    expect(backup).toMatchObject({ athlete: ATHLETE, from: '2026-05-04', to: '2026-05-05' });

    await db.sessions.clear();
    await db.deletedSessions.clear();
    await saveSessions([small({ start: shifted(500000) })]);
    await restoreBackup(backup, 'replace');
    const strip = (list: StoredSession[]) => list.map(({ id: _id, ...s }) => s);
    expect(strip(await getAllSessions())).toEqual(strip(before));
    expect(await db.deletedSessions.count()).toBe(1);
  });
  it('Zusammenführen ergänzt nur fehlende Einheiten', async () => {
    await saveSessions([small(), small({ start: shifted(7200) })]);
    const backup = await readBackup((await createBackup(ATHLETE)).blob);
    await deleteSession((await getAllSessions())[1].id);
    await saveSessions([small({ start: shifted(500000) })]);
    expect(await restoreBackup(backup, 'merge')).toEqual({ added: 1, updated: 0, skipped: 1 });
    expect(await db.sessions.count()).toBe(3);
  });
  it('enthält den API-Key nicht', async () => {
    vi.stubGlobal('localStorage', { getItem: () => 'geheimer-key', setItem: () => {} });
    const { blob } = await createBackup(ATHLETE);
    const text = await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).text();
    expect(text).not.toContain('geheimer-key');
  });
  it('lehnt fremde, beschädigte, unvollständige und neuere Dateien ab', async () => {
    await saveSessions([small(), small({ start: shifted(7200) })]);
    const { blob } = await createBackup(ATHLETE);
    const header = { format: 'paceon-backup', version: 1, sessionCount: 1 };
    const bad = [
      new Blob(['kein gzip']),
      await gzip('{"foo":1}\n'),
      await gzip('kein json'),
      await gzip(''),
      blob.slice(0, blob.size - 20),
      await gzip(`${JSON.stringify(header)}\n`),
      await gzip(`${JSON.stringify(header)}\n{"startTime":"x"}\n`),
      await gzip(`${JSON.stringify({ ...header, version: 99, sessionCount: 0 })}\n`),
    ];
    for (const file of bad) await expect(readBackup(file)).rejects.toThrow(/Backup/);
    expect(await db.sessions.count()).toBe(2);
  });
  it('ein Fehler beim Ersetzen lässt den Bestand unverändert', async () => {
    await saveSessions([small()]);
    const doubled = { sessions: [small({ start: shifted(9000) }), small({ start: shifted(9000) })], deletedSessions: [], fitFiles: [], bodyMeasurements: null };
    await expect(restoreBackup(doubled, 'replace')).rejects.toThrow();
    expect((await getAllSessions()).map((s) => s.startTime)).toEqual([START]);
  });
});
