// Backup als gzip-komprimierte Textdatei: erste Zeile Kopfdaten, danach eine
// Einheit je Zeile, zuletzt eine Original-FIT-Datei (Base64) je Zeile. Zeilenweise, damit auch große Bestände nicht als ein
// einziger riesiger String im Speicher liegen. Der API-Key ist nie enthalten.

import { localDay } from '../metrics/utils';
import { addFitFiles, db, replaceAllSessions, saveSessions } from './db';

const FORMAT = 'paceon-backup';
const VERSION = 2; // 1: ohne Originaldateien
const STORAGE_KEY = 'trainingsanalyse:backup';
const REMIND_AFTER_MS = 30 * 24 * 60 * 60 * 1000;

function toBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

const fromBase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer;

async function readFitLine(id) {
  const { name, sessions, data } = await db.fitFiles.get(id);
  return { name, sessions, data: toBase64(data) };
}

/** Erstellt das Backup und liefert { blob, fileName }. */
export async function createBackup(athlete) {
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
  };
  const encoder = new TextEncoder();
  const rows = [() => header, ...ids.map((id) => () => db.sessions.get(id)), ...fileIds.map((id) => () => readFitLine(id))];
  let next = 0;
  const lines = new ReadableStream({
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

const isFitFile = (f) =>
  typeof f?.name === 'string' && f.data?.byteLength > 0 && Array.isArray(f.sessions) && f.sessions.every((s) => isDate(s?.startTime));

/** Liest und prüft eine Backup-Datei, ohne vorhandene Daten zu verändern. */
export async function readBackup(blob) {
  let header = null;
  const sessions = [];
  const fitFiles = [];
  try {
    for await (const line of readLines(blob)) {
      const value = JSON.parse(line);
      if (!header) header = value;
      else if (sessions.length < header.sessionCount) sessions.push(value);
      else fitFiles.push({ ...value, data: fromBase64(value.data) });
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
    fitFiles.length === (header.fitFileCount ?? 0) &&
    fitFiles.every(isFitFile) &&
    Array.isArray(deletedSessions) &&
    deletedSessions.every((d) => isDate(d?.startTime));
  if (!isComplete) throw new Error('Das Backup ist unvollständig oder beschädigt.');
  const days = sessions.map((s) => localDay(s.startTime)).sort();
  return { sessions, deletedSessions, fitFiles, athlete: header.athlete, from: days[0], to: days[days.length - 1] };
}

/**
 * 'merge' ergänzt fehlende Einheiten und lässt alles Vorhandene bestehen.
 * 'replace' ersetzt den gesamten Bestand.
 */
export async function restoreBackup(backup, mode) {
  if (mode === 'replace') {
    await replaceAllSessions(backup.sessions, backup.deletedSessions, backup.fitFiles);
    return { added: backup.sessions.length, updated: 0, skipped: 0 };
  }
  return db.transaction('rw', db.sessions, db.deletedSessions, db.fitFiles, async () => {
    const result = await saveSessions(backup.sessions);
    await addFitFiles(backup.fitFiles);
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
