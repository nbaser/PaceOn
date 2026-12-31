// Backup als gzip-komprimierte Textdatei: erste Zeile Kopfdaten, danach eine
// Einheit je Zeile, zuletzt eine Original-FIT-Datei (Base64) je Zeile. Zeilenweise, damit auch große Bestände nicht als ein
// einziger riesiger String im Speicher liegen. Der API-Key ist nie enthalten.

import type { Athlete, BodyMeasurement, Day, ImportCounts, RawSession, SessionKey } from '../types';
import { BODY_KEYS } from '../metrics/body';
import { isDay, localDay } from '../metrics/utils';
import { addFitFiles, db, getBodyMeasurements, type FitFileInput, replaceAllSessions, saveSessions } from './db';

const FORMAT = 'paceon-backup';
const VERSION = 3; // 1: ohne Originaldateien, 2: ohne Körperwerte
const STORAGE_KEY = 'trainingsanalyse:backup';
const REMIND_AFTER_MS = 30 * 24 * 60 * 60 * 1000;

function toBase64(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer;

async function readFitLine(id: number) {
  const file = await db.fitFiles.get(id);
  if (!file) throw new Error('Eine Originaldatei fehlt. Bitte versuche es noch einmal.');
  const { name, sessions, data } = file;
  return { name, sessions, data: toBase64(data) };
}

/** Erstellt das Backup und liefert { blob, fileName }. */
export async function createBackup(athlete: Athlete) {
  const ids = await db.sessions.orderBy('startTime').primaryKeys();
  const fileIds = await db.fitFiles.toCollection().primaryKeys();
  const header = {
    format: FORMAT,
    version: VERSION,
    createdAt: new Date().toISOString(),
    sessionCount: ids.length,
    fitFileCount: fileIds.length,
    athlete,
    deletedSessions: await db.deletedSessions.toArray(),
    bodyMeasurements: await getBodyMeasurements(),
  };
  const encoder = new TextEncoder();
  const rows: (() => unknown)[] = [() => header, ...ids.map((id) => () => db.sessions.get(id)), ...fileIds.map((id) => () => readFitLine(id))];
  let next = 0;
  const lines = new ReadableStream<Uint8Array<ArrayBuffer>>({
    async pull(controller) {
      if (next >= rows.length) {
        controller.close();
        return;
      }
      const value = await rows[next]();
      next += 1;
      controller.enqueue(encoder.encode(`${JSON.stringify(value)}\n`));
    },
  });
  const blob = await new Response(lines.pipeThrough(new CompressionStream('gzip'))).blob();
  return { blob, fileName: `paceon-backup-${localDay(new Date())}.jsonl.gz` };
}

async function* readLines(blob: Blob) {
  const reader = blob
    .stream()
    .pipeThrough(new DecompressionStream('gzip'))
    .pipeThrough(new TextDecoderStream())
    .getReader();
  let rest = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const parts = (rest + value).split('\n');
    rest = parts.pop() ?? '';
    yield* parts;
  }
  if (rest) yield rest;
}

const isDate = (value: unknown): value is string => typeof value === 'string' && !Number.isNaN(Date.parse(value));
const isSession = (s: Partial<RawSession> | null): s is RawSession =>
  s != null && isDate(s.startTime) && typeof s.sport === 'string' && Number.isFinite(s.durationSec) && Array.isArray(s.records);

const isFitFile = (f: Partial<FitFileInput>): f is FitFileInput =>
  typeof f.name === 'string' && (f.data?.byteLength ?? 0) > 0 && Array.isArray(f.sessions) && f.sessions.every((s) => isDate(s?.startTime));

const isMeasurement = (m: Partial<BodyMeasurement> | null): m is BodyMeasurement =>
  m != null && isDay(m.date) && BODY_KEYS.every((key) => m[key] === null || Number.isFinite(m[key])) && BODY_KEYS.some((key) => m[key] !== null);

interface BackupHeader {
  format: string;
  version: number;
  sessionCount: number;
  fitFileCount?: number;
  athlete?: Partial<Athlete>;
  deletedSessions?: SessionKey[];
  bodyMeasurements?: BodyMeasurement[];
}

export interface BackupContent {
  sessions: RawSession[];
  deletedSessions: SessionKey[];
  fitFiles: FitFileInput[];
  /** null: Backup aus einer Version ohne Körperwerte. */
  bodyMeasurements: BodyMeasurement[] | null;
  athlete?: Partial<Athlete>;
  from?: Day;
  to?: Day;
}

export type RestoreMode = 'merge' | 'replace';

/** Liest und prüft eine Backup-Datei, ohne vorhandene Daten zu verändern. */
export async function readBackup(blob: Blob): Promise<BackupContent> {
  let header: BackupHeader | null = null;
  const sessions: RawSession[] = [];
  const fitFiles: FitFileInput[] = [];
  try {
    for await (const line of readLines(blob)) {
      const value = JSON.parse(line);
      if (!header) {
        header = value as BackupHeader;
        if (header.format !== FORMAT) break;
      } else if (sessions.length < header.sessionCount) sessions.push(value);
      else fitFiles.push({ ...value, data: fromBase64(value.data) });
    }
  } catch {
    throw new Error('Die Datei ist beschädigt oder kein PaceOn-Backup.');
  }
  if (header?.format !== FORMAT) throw new Error('Die Datei ist kein PaceOn-Backup.');
  if (!(header.version <= VERSION)) {
    throw new Error('Das Backup stammt aus einer neueren PaceOn-Version. Bitte lade die App neu und versuche es noch einmal.');
  }
  const deletedSessions = header.deletedSessions ?? [];
  const bodyMeasurements = header.bodyMeasurements ?? null;
  const isComplete =
    sessions.length === header.sessionCount &&
    sessions.every(isSession) &&
    fitFiles.length === (header.fitFileCount ?? 0) &&
    fitFiles.every(isFitFile) &&
    Array.isArray(deletedSessions) &&
    deletedSessions.every((d) => isDate(d?.startTime)) &&
    (bodyMeasurements === null || (Array.isArray(bodyMeasurements) && bodyMeasurements.every(isMeasurement)));
  if (!isComplete) throw new Error('Das Backup ist unvollständig oder beschädigt.');
  const days = sessions.map((s) => localDay(s.startTime)).sort();
  return { sessions, deletedSessions, fitFiles, bodyMeasurements, athlete: header.athlete, from: days[0], to: days[days.length - 1] };
}

/**
 * 'merge' ergänzt fehlende Einheiten und lässt alles Vorhandene bestehen.
 * 'replace' ersetzt den gesamten Bestand.
 */
export async function restoreBackup(backup: BackupContent, mode: RestoreMode): Promise<ImportCounts> {
  if (mode === 'replace') {
    await db.transaction('rw', db.tables, async () => {
      await replaceAllSessions(backup.sessions, backup.deletedSessions, backup.fitFiles);
      // Ältere Backups kennen keine Körperwerte: Dann bleiben die vorhandenen.
      if (backup.bodyMeasurements) {
        await db.bodyMeasurements.clear();
        await db.bodyMeasurements.bulkPut(backup.bodyMeasurements);
      }
    });
    return { added: backup.sessions.length, updated: 0, skipped: 0 };
  }
  return db.transaction('rw', db.sessions, db.deletedSessions, db.fitFiles, db.bodyMeasurements, async () => {
    const result = await saveSessions(backup.sessions);
    await addFitFiles(backup.fitFiles);
    for (const deleted of backup.deletedSessions) {
      const stillThere = await db.sessions.where('startTime').equals(deleted.startTime).count();
      if (!stillThere) await db.deletedSessions.put(deleted);
    }
    for (const measurement of backup.bodyMeasurements ?? []) {
      if (!(await db.bodyMeasurements.get(measurement.date))) await db.bodyMeasurements.put(measurement);
    }
    return result;
  });
}

/** { at: ms, done: bool } – `at` ist das letzte Backup oder der erste Start mit Daten. */
function loadBackupState(): { at: number; done: boolean } | null {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
  } catch {
    return null;
  }
}

export function markBackupDone() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ at: Date.now(), done: true }));
}

export interface BackupInfo {
  due: boolean;
  lastBackupAt: number | null;
}

/** Die Frist beginnt beim ersten Aufruf mit Daten. */
export function checkBackupReminder(): BackupInfo {
  let state = loadBackupState();
  if (!state) {
    state = { at: Date.now(), done: false };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }
  return { due: Date.now() - state.at > REMIND_AFTER_MS, lastBackupAt: state.done ? state.at : null };
}
