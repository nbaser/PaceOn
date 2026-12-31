// FIT-Datei -> normalisierte Session-Objekte, komplett im Browser (ArrayBuffer).
// fit-file-parser v5 folgt strikt dem Garmin-SDK-Profil (Breaking Release
// gegenüber v4) - siehe normalize.js für das Feld-Mapping.

import FitParser from 'fit-file-parser';
import type { ParsedSession } from '../types.ts';
import { normalizeSession, isSkippableSport, type FitSession, type FitSet } from './normalize.ts';

type ParsedFit = Awaited<ReturnType<FitParser['parseAsync']>>;

export function parseFitBuffer(arrayBuffer: ArrayBuffer): Promise<ParsedFit> {
  return new Promise((resolve, reject) => {
    const parser = new FitParser({
      force: true,
      speedUnit: 'm/s',
      lengthUnit: 'm',
      mode: 'both',
    });
    parser.parse(arrayBuffer, (error, data) => {
      if (error || !data) {
        reject(new Error(String(error ?? 'Die Datei enthält keine Daten.')));
        return;
      }
      resolve(data);
    });
  });
}

/**
 * Liest den Inhalt einer .fit-Datei und liefert alle enthaltenen Sessions
 * (Rad, Lauf, Kraft …), normalisiert. 'transition'-Sessions (Koppeleinheiten) werden
 * übersprungen.
 */
export async function extractSessionsFromBuffer(buffer: ArrayBuffer, sourceName: string): Promise<ParsedSession[]> {
  const raw = await parseFitBuffer(buffer);
  // Das Paket typisiert Aufzählungen und Zahlen enger, als Zepp-Dateien sie liefern.
  const sets = (raw.sets ?? []) as unknown as FitSet[];
  const sessions = ((raw.sessions ?? []) as unknown as FitSession[])
    .filter((s) => !isSkippableSport(s.sport))
    .map((s) => normalizeSession(s, sourceName, sets));
  return sessions;
}
