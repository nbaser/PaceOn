// Backup als gzip-komprimierte Textdatei: erste Zeile Kopfdaten, danach eine
// Einheit je Zeile. Zeilenweise, damit auch große Bestände nicht als ein
// einziger riesiger String im Speicher liegen. Der API-Key ist nie enthalten.

import { localDay } from '../metrics/utils';
import { db, replaceAllSessions, saveSessions } from './db';

const FORMAT = 'paceon-backup';
const VERSION = 1;
const STORAGE_KEY = 'trainingsanalyse:backup';
const REMIND_AFTER_MS = 30 * 24 * 60 * 60 * 1000;

/** Erstellt das Backup und liefert { blob, fileName }. */
export async function createBackup(athlete) {
  const ids = await db.sessions.orderBy('startTime').primaryKeys();
  const header = {
    format: FORMAT,
    version: VERSION,
    createdAt: new Date().toISOString(),
    sessionCount: ids.length,
    athlete,
    deletedSessions: await db.deletedSessions.toArray(),
  };
  const encoder = new TextEncoder();
  let next = -1;
  const lines = new ReadableStream({
    async pull(controller) {
      if (next >= ids.length) {
        controller.close();
        return;
      }
      const value = next < 0 ? header : await db.sessions.get(ids[next]);
      next += 1;
      controller.enqueue(encoder.encode(`${JSON.stringify(value)}\n`));
    },
  });
  const blob = await new Response(lines.pipeThrough(new CompressionStream('gzip'))).blob();
  return { blob, fileName: `paceon-backup-${localDay(new Date())}.jsonl.gz` };
}

async function* readLines(blob) {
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
    rest = parts.pop();
    yield* parts;
  }
  if (rest) yield rest;
}

const isDate = (value) => typeof value === 'string' && !Number.isNaN(Date.parse(value));
const isSession = (s) =>
  s && isDate(s.startTime) && typeof s.sport === 'string' && Number.isFinite(s.durationSec) && Array.isArray(s.records);

/** Liest und prüft eine Backup-Datei, ohne vorhandene Daten zu verändern. */
export async function readBackup(blob) {
  let header = null;
  const sessions = [];
  try {
    for await (const line of readLines(blob)) {
      const value = JSON.parse(line);
      if (header) sessions.push(value);
      else header = value;
      if (header.format !== FORMAT) break;
    }
  } catch {
    throw new Error('Die Datei ist beschädigt oder kein PaceOn-Backup.');
  }
  if (header?.format !== FORMAT) throw new Error('Die Datei ist kein PaceOn-Backup.');
  if (!(header.version <= VERSION)) {
    throw new Error('Das Backup stammt aus einer neueren PaceOn-Version. Bitte lade die App neu und versuche es noch einmal.');
  }
  const deletedSessions = header.deletedSessions ?? [];
  const isComplete =
    sessions.length === header.sessionCount &&
    sessions.every(isSession) &&
    Array.isArray(deletedSessions) &&
    deletedSessions.every((d) => isDate(d?.startTime));
  if (!isComplete) throw new Error('Das Backup ist unvollständig oder beschädigt.');
  const days = sessions.map((s) => localDay(s.startTime)).sort();
  return { sessions, deletedSessions, athlete: header.athlete, from: days[0], to: days[days.length - 1] };
}

/**
 * 'merge' ergänzt fehlende Einheiten und lässt alles Vorhandene bestehen.
 * 'replace' ersetzt den gesamten Bestand.
 */
export async function restoreBackup(backup, mode) {
  if (mode === 'replace') {
    await replaceAllSessions(backup.sessions, backup.deletedSessions);
    return { added: backup.sessions.length, updated: 0, skipped: 0 };
  }
  return db.transaction('rw', db.sessions, db.deletedSessions, async () => {
    const result = await saveSessions(backup.sessions);
    for (const deleted of backup.deletedSessions) {
      const stillThere = await db.sessions.where('startTime').equals(deleted.startTime).count();
      if (!stillThere) await db.deletedSessions.put(deleted);
    }
    return result;
  });
}

/** { at: ms, done: bool } – `at` ist das letzte Backup oder der erste Start mit Daten. */
function loadBackupState() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
}

export function markBackupDone() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ at: Date.now(), done: true }));
}

/** Liefert { due, lastBackupAt }. Die Frist beginnt beim ersten Aufruf mit Daten. */
export function checkBackupReminder() {
  let state = loadBackupState();
  if (!state) {
    state = { at: Date.now(), done: false };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }
  return { due: Date.now() - state.at > REMIND_AFTER_MS, lastBackupAt: state.done ? state.at : null };
}
