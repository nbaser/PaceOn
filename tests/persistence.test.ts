import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadAthlete, sanitizeAthlete, saveAthlete } from '../src/config/athlete';
import { createBackup, readBackup, restoreBackup } from '../src/store/backup';
import { countSessionsWithFile, db, deleteSession, getAllSessions, saveSessions } from '../src/store/db';
import { importFit, refreshOutdatedSessions } from '../src/store/fitImport';
import { loadApiKey } from '../src/sync/intervals';
import { loadSyncState, runSync } from '../src/sync/syncSessions';
import type { StoredSession } from '../src/types';
import { ATHLETE, rawSession } from './helpers';

vi.mock('../src/parsing/fitParser', () => ({ extractSessionsFromBuffer: vi.fn() }));
const extractSessionsFromBuffer = vi.mocked((await import('../src/parsing/fitParser')).extractSessionsFromBuffer);

const START = '2026-05-04T08:00:00.000Z';
const shifted = (sec: number) => new Date(Date.parse(START) + sec * 1000).toISOString();
const small = (extra: Parameters<typeof rawSession>[0] = {}) => rawSession({ seconds: 5, start: START, ...extra });
const DATA = Uint8Array.from({ length: 70000 }, (_, i) => i % 256).buffer;
const bytes = (buffer: ArrayBuffer) => Array.from(new Uint8Array(buffer));
const importAs = (...sessions: StoredSession[]) => {
  extractSessionsFromBuffer.mockResolvedValueOnce(sessions);
  return importFit(DATA, 'a.fit');
};

beforeEach(async () => {
  if (!db.isOpen()) await db.open();
  await Promise.all(db.tables.map((t) => t.clear()));
  extractSessionsFromBuffer.mockReset();
});
afterEach(() => vi.unstubAllGlobals());

describe('Update der App', () => {
  it('Datenbank der Vorversion bleibt erhalten', async () => {
    db.close();
    await Dexie.delete('trainingsanalyse');
    const old = new Dexie('trainingsanalyse');
    old.version(1).stores({ sessions: '++id, &startTime, sport, date' });
    old.version(2).stores({ syncStatus: 'activityId' });
    old.version(3).stores({ deletedSessions: '&startTime' });
    await old.table('sessions').add(small({ notes: 'windig' }));
    await old.table('deletedSessions').add({ startTime: shifted(9000), sport: 'running' });
    await old.table('syncStatus').add({ activityId: 'x', status: 'done' });
    old.close();

    await db.open();
    expect((await getAllSessions())[0]).toMatchObject(small({ notes: 'windig' }));
    expect(await db.deletedSessions.count()).toBe(1);
    expect(await db.syncStatus.count()).toBe(1);
    expect(await db.fitFiles.count()).toBe(0);
  });

  it('Speicherschlüssel der persönlichen Werte bleiben gleich', () => {
    const store: Record<string, string> = {
      'trainingsanalyse:athlete': JSON.stringify({ ftp: 222, maxHr: 191, restHr: 48, weightKg: 71 }),
      'trainingsanalyse:intervals-key': 'test-key',
      'trainingsanalyse:intervals-sync': JSON.stringify({ startDate: '2026-02-03' }),
    };
    vi.stubGlobal('localStorage', { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => (store[k] = v) });
    expect(loadAthlete()).toMatchObject({ ftp: 222, maxHr: 191, restHr: 48, weightKg: 71 });
    expect(loadApiKey()).toBe('test-key');
    expect(loadSyncState().startDate).toBe('2026-02-03');
    saveAthlete(sanitizeAthlete(ATHLETE));
    expect(loadAthlete()).toMatchObject(ATHLETE);
  });

  it('liest ältere Einheiten aus der gespeicherten Datei neu ein', async () => {
    await importAs(small({ importVersion: 1, notes: 'windig' }), small({ sport: 'cycling', start: shifted(7200) }));
    const ride = (await getAllSessions())[1];
    await deleteSession(ride.id);
    extractSessionsFromBuffer.mockResolvedValue([small({ avgHr: 151 }), small({ sport: 'cycling', start: shifted(7200) })]);
    expect(await refreshOutdatedSessions(await getAllSessions())).toBe(1);
    expect(bytes(extractSessionsFromBuffer.mock.lastCall![0])).toEqual(bytes(DATA));
    const all = await getAllSessions();
    expect(all).toHaveLength(1); // die gelöschte Radeinheit bleibt gelöscht
    expect(all[0]).toMatchObject({ avgHr: 151, notes: 'windig', importVersion: 2 });
  });

  it('lässt Einheiten ohne oder mit unlesbarer Datei unverändert', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await importAs(small({ importVersion: 1 }));
    await saveSessions([small({ importVersion: 1, start: shifted(7200) })]);
    const before = await getAllSessions();
    extractSessionsFromBuffer.mockRejectedValue(new Error('defekt'));
    expect(await refreshOutdatedSessions(before)).toBe(0);
    expect(await getAllSessions()).toEqual(before);
  });
});

describe('Originaldateien', () => {
  it('werden je Einheit einmal gespeichert, auch nachträglich', async () => {
    await saveSessions([small()]);
    expect(await countSessionsWithFile(await getAllSessions())).toBe(0);
    expect(await importAs(small())).toMatchObject({ skipped: 1 });
    await importAs(small({ start: shifted(20) }));
    expect(await db.fitFiles.count()).toBe(1);
    expect(await countSessionsWithFile(await getAllSessions())).toBe(1);
  });

  it('werden erst mit der letzten Einheit gelöscht', async () => {
    await importAs(small(), small({ sport: 'cycling', start: shifted(7200) }));
    const [a, b] = await getAllSessions();
    await deleteSession(a.id);
    expect(await db.fitFiles.count()).toBe(1);
    await deleteSession(b.id);
    expect(await db.fitFiles.count()).toBe(0);
  });

  it('Sync holt fehlende Dateien einmal nach, aber nicht zu gelöschten Einheiten', async () => {
    await saveSessions([small(), small({ start: shifted(7200) })]);
    await deleteSession((await getAllSessions())[1].id);
    for (const activityId of ['da', 'weg']) {
      await db.syncStatus.put({ activityId, status: 'done', importVersion: 2, startDate: '2026-05-04' });
    }
    let downloads = 0;
    vi.stubGlobal('fetch', async (url: string) => {
      if (url.includes('/activities')) return Response.json(['da', 'weg'].map((id) => ({ id, source: 'ZEPP', file_type: 'fit' })));
      downloads += 1;
      return new Response(new TextEncoder().encode('........\u002eFIT....'));
    });
    extractSessionsFromBuffer.mockImplementation(async (_b, name) => [small({ start: name.includes('weg') ? shifted(7200) : START })]);
    const sync = () =>
      runSync({ apiKey: 'test', state: { startDate: '2026-01-01', lastSyncAt: null }, full: true, isCancelled: () => false, onProgress: () => {} });
    expect(await sync()).toMatchObject({ added: 0, failed: 0, error: null });
    await sync();
    expect(downloads).toBe(2);
    expect(await db.fitFiles.count()).toBe(1);
    expect(await db.sessions.count()).toBe(1);
  });
});

describe('Backup mit Originaldateien', () => {
  it.each(['replace', 'merge'] as const)('stellt Dateien unverändert wieder her (%s)', async (mode) => {
    await importAs(small());
    const backup = await readBackup((await createBackup(ATHLETE)).blob);
    await db.sessions.clear();
    await db.fitFiles.clear();
    await restoreBackup(backup, mode);
    const [file] = await db.fitFiles.toArray();
    expect(file.name).toBe('a.fit');
    expect(bytes(file.data)).toEqual(bytes(DATA));
  });

  it('altes Backup ohne Dateien: passende lokale Dateien bleiben, andere gehen', async () => {
    await importAs(small());
    await importAs(small({ start: shifted(7200) }));
    const lines = [{ format: 'paceon-backup', version: 1, sessionCount: 1, athlete: ATHLETE }, small()];
    const text = lines.map((l) => `${JSON.stringify(l)}\n`).join('');
    const blob = await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).blob();
    await restoreBackup(await readBackup(blob), 'replace');
    expect((await db.fitFiles.toArray()).map((f) => f.startTimes)).toEqual([[START]]);
  });
});
