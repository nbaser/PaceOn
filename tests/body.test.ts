import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { beforeEach, describe, expect, it } from 'vitest';
import { addValues, sanitizeAthlete } from '../src/config/athlete';
import { ageOn, latestValue } from '../src/metrics/body';
import { createBackup, readBackup, restoreBackup } from '../src/store/backup';
import { db, deleteBodyMeasurement, getBodyMeasurements, saveBodyMeasurement, saveSessions, saveWeight } from '../src/store/db';
import type { BodyMeasurement } from '../src/types';
import { ATHLETE, rawSession } from './helpers';

const entry = (date: string, values: Partial<BodyMeasurement> = {}): BodyMeasurement => ({
  date, weightKg: null, fatPct: null, musclePct: null, waterPct: null, ...values,
});
const gzip = (lines: unknown[]) =>
  new Response(
    new Blob([lines.map((l) => `${JSON.stringify(l)}\n`).join('')]).stream().pipeThrough(new CompressionStream('gzip'))
  ).blob();

beforeEach(async () => {
  if (!db.isOpen()) await db.open();
  await Promise.all(db.tables.map((t) => t.clear()));
});

describe('Körperwerte', () => {
  it('ein Eintrag je Tag, nach Datum sortiert', async () => {
    await saveBodyMeasurement(entry('2026-06-02', { weightKg: 72 }));
    await saveBodyMeasurement(entry('2026-06-01', { weightKg: 73 }));
    await saveBodyMeasurement(entry('2026-06-02', { weightKg: 71.5, fatPct: 15 }));
    expect(await getBodyMeasurements()).toEqual([entry('2026-06-01', { weightKg: 73 }), entry('2026-06-02', { weightKg: 71.5, fatPct: 15 })]);
    await deleteBodyMeasurement('2026-06-01');
    expect(await db.bodyMeasurements.count()).toBe(1);
  });

  it('Gewicht aus den Einstellungen lässt andere Werte des Tages stehen', async () => {
    await saveBodyMeasurement(entry('2026-06-01', { weightKg: 73, fatPct: 15 }));
    await saveWeight('2026-06-01', 72);
    await saveWeight('2026-06-02', 71);
    expect(await getBodyMeasurements()).toEqual([entry('2026-06-01', { weightKg: 72, fatPct: 15 }), entry('2026-06-02', { weightKg: 71 })]);
  });

  it('neuester Wert überspringt Tage ohne diese Messgröße', () => {
    const list = [entry('2026-06-01', { weightKg: 73 }), entry('2026-06-02', { weightKg: 72, fatPct: 15 }), entry('2026-06-03', { fatPct: 14 })];
    expect(latestValue(list, 'weightKg')).toEqual({ value: 72, date: '2026-06-02', change: -1 });
    expect(latestValue(list.slice(0, 1), 'weightKg')?.change).toBeNull();
    expect(latestValue(list, 'waterPct')).toBeNull();
  });

  it('Datenbank von 1.1.1 bleibt beim Update erhalten', async () => {
    db.close();
    await Dexie.delete('trainingsanalyse');
    const old = new Dexie('trainingsanalyse');
    old.version(4).stores({
      sessions: '++id, &startTime, sport, date', syncStatus: 'activityId', deletedSessions: '&startTime', fitFiles: '++id, *startTimes',
    });
    await old.table('sessions').add(rawSession({ seconds: 5 }));
    old.close();
    await db.open();
    expect(await db.sessions.count()).toBe(1);
    expect(await getBodyMeasurements()).toEqual([]);
  });
});

describe('Backup mit Körperwerten', () => {
  const local = entry('2026-06-01', { weightKg: 80 });
  const backupOf = async (...entries: BodyMeasurement[]) => {
    await Promise.all(entries.map(saveBodyMeasurement));
    const backup = await readBackup((await createBackup(ATHLETE)).blob);
    await db.bodyMeasurements.clear();
    await saveBodyMeasurement(local);
    return backup;
  };

  it('Ersetzen übernimmt den Stand des Backups, auch ohne Einheiten', async () => {
    const saved = entry('2026-06-02', { weightKg: 72, waterPct: 58 });
    await restoreBackup(await backupOf(saved), 'replace');
    expect(await getBodyMeasurements()).toEqual([saved]);
  });

  it('Zusammenführen ergänzt nur fehlende Tage', async () => {
    const added = entry('2026-06-02', { fatPct: 15 });
    await restoreBackup(await backupOf(entry('2026-06-01', { weightKg: 72 }), added), 'merge');
    expect(await getBodyMeasurements()).toEqual([local, added]);
  });

  it('ein Backup ohne Körperwerte löscht vorhandene nicht', async () => {
    await saveSessions([rawSession({ seconds: 5 })]);
    await saveBodyMeasurement(local);
    await restoreBackup(await readBackup(await gzip([{ format: 'paceon-backup', version: 2, sessionCount: 0 }])), 'replace');
    expect(await db.sessions.count()).toBe(0);
    expect(await getBodyMeasurements()).toEqual([local]);
  });

  it('lehnt unbrauchbare Körperwerte ab', async () => {
    for (const bad of [{ date: 'x' }, entry('2026-06-01'), { ...local, fatPct: '15' }]) {
      const file = await gzip([{ format: 'paceon-backup', version: 3, sessionCount: 0, bodyMeasurements: [bad] }]);
      await expect(readBackup(file)).rejects.toThrow(/Backup/);
    }
  });
});

describe('Angaben zur Person', () => {
  it('Alter zählt erst ab dem Geburtstag', () => {
    expect(ageOn('1990-06-17', '2026-06-16')).toBe(35);
    expect(ageOn('1990-06-17', '2026-06-17')).toBe(36);
  });

  it('bleiben beim Speichern und bei neuen Leistungswerten erhalten', () => {
    const athlete = sanitizeAthlete({ ...ATHLETE, birthDate: '1990-06-17', sex: 'female' });
    const next = sanitizeAthlete(JSON.parse(JSON.stringify(addValues(athlete, '2026-06-01', { ftp: 250 }))));
    expect(next).toMatchObject({ birthDate: '1990-06-17', sex: 'female' });
    expect(next.history).toHaveLength(2);
  });

  it('unbekannte Angaben werden verworfen', () => {
    expect(sanitizeAthlete({ birthDate: 'gestern', sex: 'x' as 'male' })).toMatchObject({ birthDate: null, sex: null });
  });
});
