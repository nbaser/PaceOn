// Lokale Persistenz via Dexie (IndexedDB-Wrapper). Kein Backend, keine Cloud -
// alle Trainingsdaten bleiben im Browser des Nutzers.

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

// Upload und Sync können für dieselbe Einheit leicht abweichende Startzeiten liefern.
const DUPLICATE_TOLERANCE_MS = 60 * 1000;

function findDuplicate(session) {
  const start = new Date(session.startTime).getTime();
  const iso = (ms) => new Date(ms).toISOString();
  return db.sessions
    .where('startTime')
    .between(iso(start - DUPLICATE_TOLERANCE_MS), iso(start + DUPLICATE_TOLERANCE_MS), true, true)
    .filter((s) => s.sport === session.sport || s.startTime === session.startTime)
    .first();
}

/**
 * Fügt Sessions ein, überspringt aber Duplikate (gleiche Sportart, Start höchstens
 * 60 Sekunden auseinander). Liefert { added, skipped } für die UI-Rückmeldung.
 */
export async function addSessionsIfNew(sessions) {
  if (sessions.some((s) => !s.startTime)) throw new Error('Startzeit fehlt in der Datei.');
  return db.transaction('rw', db.sessions, async () => {
    const added = [];
    const skipped = [];
    for (const session of sessions) {
      if (await findDuplicate(session)) {
        skipped.push(session);
        continue;
      }
      const id = await db.sessions.add(session);
      added.push({ ...session, id });
    }
    return { added, skipped };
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

export async function deleteSession(id) {
  return db.sessions.delete(id);
}

export async function clearAllSessions() {
  return db.sessions.clear();
}

export async function exportAllSessions() {
  return db.sessions.toArray();
}

/** Importiert einen zuvor exportierten JSON-Datensatz (überschreibt vorhandene Daten). */
export async function importSessions(sessions) {
  await db.sessions.clear();
  await db.sessions.bulkAdd(sessions.map(({ id: _id, ...rest }) => rest));
}
