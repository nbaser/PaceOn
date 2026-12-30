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

db.version(3).stores({
  // Vom Nutzer gelöschte Einheiten { startTime, sport }: Der Sync holt sie nicht zurück.
  deletedSessions: '&startTime',
});

// Upload und Sync können für dieselbe Einheit leicht abweichende Startzeiten liefern.
const DUPLICATE_TOLERANCE_MS = 60 * 1000;

function findSame(table, session) {
  const start = new Date(session.startTime).getTime();
  const iso = (ms) => new Date(ms).toISOString();
  return table
    .where('startTime')
    .between(iso(start - DUPLICATE_TOLERANCE_MS), iso(start + DUPLICATE_TOLERANCE_MS), true, true)
    .filter((s) => s.sport === session.sport || s.startTime === session.startTime)
    .first();
}

/**
 * Speichert Einheiten. Gleiche Sportart und höchstens 60 Sekunden Abstand beim
 * Start gelten als dieselbe Einheit: Sie wird aktualisiert, wenn sie mit einer
 * älteren Import-Version gespeichert wurde (eigene Eingaben bleiben erhalten),
 * sonst übersprungen. `fromSync` lässt gelöschte Einheiten gelöscht; ein
 * manueller Upload holt sie zurück.
 */
export async function saveSessions(sessions, { fromSync = false } = {}) {
  if (sessions.some((s) => !s.startTime)) throw new Error('Startzeit fehlt in der Datei.');
  return db.transaction('rw', db.sessions, db.deletedSessions, async () => {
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

/** Löscht eine Einheit und merkt sie vor, damit der Sync sie nicht zurückholt. */
export async function deleteSession(id) {
  return db.transaction('rw', db.sessions, db.deletedSessions, async () => {
    const session = await db.sessions.get(id);
    if (!session) return;
    await db.deletedSessions.put({ startTime: session.startTime, sport: session.sport });
    await db.sessions.delete(id);
  });
}

/** Ersetzt den gesamten Bestand. Schlägt etwas fehl, bleibt alles unverändert. */
export async function replaceAllSessions(sessions, deletedSessions) {
  return db.transaction('rw', db.sessions, db.deletedSessions, db.syncStatus, async () => {
    await db.sessions.clear();
    await db.deletedSessions.clear();
    // Der nächste Sync soll Einheiten nachladen, die im Backup noch fehlen.
    await db.syncStatus.clear();
    await db.sessions.bulkAdd(sessions.map(({ id: _id, ...rest }) => rest));
    await db.deletedSessions.bulkPut(deletedSessions);
  });
}
