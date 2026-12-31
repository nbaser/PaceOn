// Gemeinsamer Import für Upload, Sync und das erneute Einlesen nach einem Update.

import type { ImportCounts, ParsedSession, StoredSession } from '../types';
import { extractSessionsFromBuffer } from '../parsing/fitParser';
import { IMPORT_VERSION } from '../parsing/normalize';
import { getFitFileFor, saveSessions } from './db';

/**
 * Liest eine FIT-Datei ein und speichert Einheiten samt Originaldatei.
 * `accepts` wählt aus, welche Einheiten der Datei gespeichert werden. Liefert null, wenn nichts Auswertbares enthalten ist.
 */
export async function importFit(
  data: ArrayBuffer,
  name: string,
  { accepts = () => true, fromSync = false }: { accepts?: (session: ParsedSession) => boolean; fromSync?: boolean } = {}
): Promise<ImportCounts | null> {
  const sessions = (await extractSessionsFromBuffer(data, name)).filter(accepts);
  if (!sessions.length) return null;
  return saveSessions(sessions, { fromSync, file: { name, data } });
}

/**
 * Liest Einheiten älterer Import-Versionen aus ihrer gespeicherten Datei neu
 * ein. Was sich nicht lesen lässt, bleibt unverändert. Liefert die Anzahl der
 * aktualisierten Einheiten.
 */
export async function refreshOutdatedSessions(sessions: StoredSession[]): Promise<number> {
  let updated = 0;
  for (const session of sessions.filter((s) => (s.importVersion ?? 1) < IMPORT_VERSION)) {
    try {
      const file = await getFitFileFor(session);
      if (!file) continue;
      const sports = file.sessions.map((s) => s.sport);
      // fromSync: Gelöschte Einheiten derselben Datei bleiben gelöscht.
      updated += (await importFit(file.data, file.name, { accepts: (s) => sports.includes(s.sport), fromSync: true }))?.updated ?? 0;
    } catch (err) {
      console.warn('Einheit konnte nicht neu eingelesen werden.', err);
    }
  }
  return updated;
}
