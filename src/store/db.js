// Lokale Persistenz via Dexie (IndexedDB-Wrapper). Kein Backend, keine Cloud -
// alle Trainingsdaten bleiben im Browser des Nutzers.
//
// Update-Sicherheit: Der Datenbankname darf sich nie ändern und bestehende
// version()-Blöcke bleiben unangetastet. Neues kommt immer als höhere Version dazu.

import Dexie from 'dexie';

export const db = new Dexie('trainingsanalyse');

db.version(1).stores({
  // startTime ist eindeutig -> Basis für die Duplikat-Erkennung.
  sessions: '++id, &startTime, sport, date',
});

db.version(2).stores({
  // Stand je Intervals.icu-Aktivität: { activityId, status, startDate }
  // mit status 'done' | 'skipped' | 'failed'.
  syncStatus: 'activityId',
});

db.version(3).stores({
  // Vom Nutzer gelöschte Einheiten { startTime, sport }: Der Sync holt sie nicht zurück.
  deletedSessions: '&startTime',
});

db.version(4).stores({
  // Original-FIT-Dateien { name, data: ArrayBuffer, sessions: [{ startTime, sport }], startTimes }.
  // Daraus lassen sich Einheiten nach einem Update neu einlesen.
  fitFiles: '++id, *startTimes',
});

// Upload und Sync können für dieselbe Einheit leicht abweichende Startzeiten liefern.
const DUPLICATE_TOLERANCE_MS = 60 * 1000;

const isClose = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) <= DUPLICATE_TOLERANCE_MS;
const isSame = (a, b) => isClose(a.startTime, b.startTime) && (a.sport === b.sport || a.startTime === b.startTime);

function near(table, index, startTime) {
  const start = Date.parse(startTime);
  const iso = (ms) => new Date(ms).toISOString();
  return table.where(index).between(iso(start - DUPLICATE_TOLERANCE_MS), iso(start + DUPLICATE_TOLERANCE_MS), true, true);
}

function findSame(table, session) {
  return near(table, 'startTime', session.startTime)
    .filter((s) => isSame(s, session))
    .first();
}

const filesOf = (session) =>
  near(db.fitFiles, 'startTimes', session.startTime)
    .distinct()
    .filter((f) => f.sessions.some((s) => isSame(s, session)));

async function hasSession(file) {
  for (const s of file.sessions) if (await findSame(db.sessions, s)) return true;
  return false;
}

/** Legt eine Originaldatei ab, außer sie gehört zu keiner Einheit oder alle ihre Einheiten haben schon eine. */
async function storeFitFile({ name, data, sessions }) {
  const file = { name, data, sessions: sessions.map(({ startTime, sport }) => ({ startTime, sport })) };
  if (!(await hasSession(file))) return;
  for (const session of file.sessions) {
    if (!(await filesOf(session).first())) {
      await db.fitFiles.add({ ...file, startTimes: file.sessions.map((s) => s.startTime) });
      return;
    }
  }
}

/**
 * Speichert Einheiten. Gleiche Sportart und höchstens 60 Sekunden Abstand beim
 * Start gelten als dieselbe Einheit: Sie wird aktualisiert, wenn sie mit einer
 * älteren Import-Version gespeichert wurde (eigene Eingaben bleiben erhalten),
 * sonst übersprungen. `fromSync` lässt gelöschte Einheiten gelöscht; ein
 * manueller Upload holt sie zurück. `file` ({ name, data }) ist die zugehörige
 * Originaldatei; sie wird in derselben Transaktion abgelegt.
 */
export async function saveSessions(sessions, { fromSync = false, file = null } = {}) {
  if (sessions.some((s) => !s.startTime)) throw new Error('Startzeit fehlt in der Datei.');
  return db.transaction('rw', db.sessions, db.deletedSessions, db.fitFiles, async () => {
    const result = { added: 0, updated: 0, skipped: 0 };
    for (const { id: _id, ...session } of sessions) {
      const deleted = await findSame(db.deletedSessions, session);
      if (deleted && fromSync) {
        result.skipped += 1;
        continue;
      }
      if (deleted) await db.deletedSessions.delete(deleted.startTime);

      const existing = await findSame(db.sessions, session);
      if (!existing) {
        await db.sessions.add(session);
        result.added += 1;
      } else if ((existing.importVersion ?? 1) < (session.importVersion ?? 1)) {
        await db.sessions.put({ ...existing, ...session, id: existing.id });
        result.updated += 1;
      } else {
        result.skipped += 1;
      }
    }
    if (file) await storeFitFile({ ...file, sessions });
    return result;
  });
}

export async function getSyncStatuses() {
  return db.syncStatus.toArray();
}

export async function setSyncStatus(status) {
  return db.syncStatus.put(status);
}

export async function getAllSessions() {
  return db.sessions.orderBy('startTime').toArray();
}

export async function getFitFileFor(session) {
  return filesOf(session).first();
}

/** Anzahl der Einheiten, zu denen die Originaldatei gespeichert ist. */
export async function countSessionsWithFile(sessions) {
  const startTimes = await db.fitFiles.orderBy('startTimes').keys(); // ohne die Dateiinhalte zu laden
  return sessions.filter((s) => startTimes.some((t) => isClose(t, s.startTime))).length;
}

/**
 * Löscht eine Einheit und merkt sie vor, damit der Sync sie nicht zurückholt.
 * Die Originaldatei geht mit, sobald keine andere Einheit sie mehr braucht.
 */
export async function deleteSession(id) {
  return db.transaction('rw', db.sessions, db.deletedSessions, db.fitFiles, async () => {
    const session = await db.sessions.get(id);
    if (!session) return;
    await db.deletedSessions.put({ startTime: session.startTime, sport: session.sport });
    await db.sessions.delete(id);
    for (const file of await filesOf(session).toArray()) {
      if (!(await hasSession(file))) await db.fitFiles.delete(file.id);
    }
  });
}

/** Ergänzt Originaldateien aus einem Backup. */
export async function addFitFiles(files) {
  return db.transaction('rw', db.sessions, db.fitFiles, async () => {
    for (const file of files) await storeFitFile(file);
  });
}

/**
 * Ersetzt den gesamten Bestand. Schlägt etwas fehl, bleibt alles unverändert.
 * Vorhandene Originaldateien bleiben, wenn ihre Einheit auch im Backup steckt
 * (ältere Backups enthalten keine Dateien).
 */
export async function replaceAllSessions(sessions, deletedSessions, fitFiles = []) {
  return db.transaction('rw', db.sessions, db.deletedSessions, db.syncStatus, db.fitFiles, async () => {
    await db.sessions.clear();
    await db.deletedSessions.clear();
    // Der nächste Sync soll Einheiten nachladen, die im Backup noch fehlen.
    await db.syncStatus.clear();
    await db.sessions.bulkAdd(sessions.map(({ id: _id, ...rest }) => rest));
    await db.deletedSessions.bulkPut(deletedSessions);
    for (const id of await db.fitFiles.toCollection().primaryKeys()) {
      if (!(await hasSession(await db.fitFiles.get(id)))) await db.fitFiles.delete(id);
    }
    await addFitFiles(fitFiles);
  });
}
