// Feld-Mapping der rohen fit-file-parser-v5-Ausgabe auf ein stabiles,
// UI-unabhängiges Session-Format. Kapselt alle Zepp/Amazfit-Eigenheiten
// aus PROJEKT-SPEC.md Abschnitt 6.

import type { ActivityRecord, Lap, ParsedSession, RawSession, StrengthSet } from '../types.ts';

// Erhöhen, sobald der Import mehr oder andere Felder speichert. Erneuter Upload
// oder Sync aktualisiert dann Einheiten mit älterer Version.
// 1 (oder fehlend): ohne Runden, GPS und Schrittlänge, 2: ohne Sätze im Krafttraining
export const IMPORT_VERSION = 3;

/** Rohe Session aus fit-file-parser, nur die hier genutzten Felder. */
export interface FitSession {
  sport?: string;
  sub_sport?: string;
  start_time?: Date | string;
  timestamp?: Date | string;
  total_timer_time?: number;
  total_distance?: number;
  avg_heart_rate?: number;
  max_heart_rate?: number;
  total_ascent?: number;
  total_calories?: number;
  total_training_effect?: number;
  total_anaerobic_training_effect?: number;
  avg_power?: number;
  max_power?: number;
  total_work?: number;
  avg_cadence?: number;
  time_in_hr_zone?: (number | null)[];
  laps?: FitLap[];
}

interface FitLap {
  start_time?: Date | string;
  total_timer_time?: number;
  total_distance?: number;
  avg_heart_rate?: number;
  records?: FitRecord[];
}

interface FitRecord {
  timestamp?: Date | string;
  heart_rate?: number;
  power?: number;
  speed?: number;
  enhanced_speed?: number;
  cadence?: number;
  altitude?: number;
  enhanced_altitude?: number;
  position_lat?: number;
  position_long?: number;
  step_length?: number;
}

/** Satz im Krafttraining. Sätze stehen in der Datei neben den Sessions, nicht darin. */
export interface FitSet {
  start_time?: Date | string;
  duration?: number;
  set_type?: string | number;
  repetitions?: number;
  weight?: number;
  category?: (string | number | null)[];
}

/** Koppeleinheiten (Duathlon) enthalten eine 'transition'-Session dazwischen. */
export function isSkippableSport(sport: string | undefined) {
  return sport === 'transition';
}

/** FIT kennt Krafttraining nur als Unterart von „training“, neben Yoga, Mobilität usw. */
export const isStrength = (s: Pick<RawSession, 'sport' | 'subSport'>) => s.sport === 'training' && s.subSport === 'strength_training';

function toIso(value: Date | string | undefined) {
  if (!value) return null;
  return new Date(value).toISOString();
}

/**
 * Baut aus den (verschachtelten) Lap-Records einer Session eine flache,
 * nach Zeit sortierte Zeitreihe. `t` ist die Sekunde seit Session-Start,
 * berechnet aus dem Timestamp (nicht aus den unzuverlässigen
 * elapsed_time/timer_time-Feldern pro Record).
 */
function buildRecordSeries(session: FitSession, startIso: string | null) {
  const startMs = startIso ? Date.parse(startIso) : 0;
  const isRun = session.sport === 'running';
  const records: ActivityRecord[] = [];
  (session.laps || []).forEach((lap) => {
    (lap.records || []).forEach((r) => {
      if (!r.timestamp) return;
      const t = Math.round((new Date(r.timestamp).getTime() - startMs) / 1000);
      records.push({
        t,
        heartRate: r.heart_rate ?? null,
        // Laufleistung schätzt die Uhr nur. Eigenes Feld, damit sie nie mit
        // gemessener Radleistung vermischt wird.
        power: isRun ? null : r.power ?? null,
        estimatedRunPower: isRun ? r.power ?? null : null,
        // Dateien über Intervals.icu enthalten nur die enhanced_*-Felder.
        speedMs: r.speed ?? r.enhanced_speed ?? null,
        cadence: r.cadence ?? null,
        altitude: r.altitude ?? r.enhanced_altitude ?? null,
        lat: r.position_lat ?? null,
        lng: r.position_long ?? null,
        stepLengthMm: r.step_length || null,
      });
    });
  });
  records.sort((a, b) => a.t - b.t);
  return records;
}

function buildLaps(session: FitSession): Lap[] {
  return (session.laps || []).map((lap) => ({
    startTime: toIso(lap.start_time),
    durationSec: lap.total_timer_time ?? null,
    distanceM: lap.total_distance ?? null,
    avgHr: lap.avg_heart_rate ?? null,
  }));
}

function buildSets(sets: FitSet[], startIso: string | null, endIso: string | null): StrengthSet[] {
  if (!startIso) return [];
  const startMs = Date.parse(startIso);
  const endMs = endIso ? Date.parse(endIso) : Infinity;
  return sets
    .flatMap((set) => {
      const ms = set.start_time ? new Date(set.start_time).getTime() : NaN;
      if (set.set_type === 'rest' || !(ms >= startMs && ms <= endMs)) return [];
      const exercise = set.category?.find((c) => typeof c === 'string' && c !== 'unknown');
      return [
        {
          t: Math.round((ms - startMs) / 1000),
          durationSec: set.duration ?? null,
          reps: set.repetitions || null,
          weightKg: set.weight || null, // laut FIT-Profil immer in kg
          exercise: typeof exercise === 'string' ? exercise : null,
        },
      ];
    })
    .sort((a, b) => a.t - b.t);
}

/** Normalisiert eine einzelne rohe FIT-Session in unser Session-Format. */
export function normalizeSession(rawSession: FitSession, sourceFileName: string, sets: FitSet[] = []): ParsedSession {
  const startTime = toIso(rawSession.start_time);
  const endTime = toIso(rawSession.timestamp);

  const isRun = rawSession.sport === 'running';
  const hasSets = isStrength({ sport: rawSession.sport ?? '', subSport: rawSession.sub_sport });

  return {
    importVersion: IMPORT_VERSION,
    sourceFile: sourceFileName,
    sport: rawSession.sport ?? 'generic',
    subSport: rawSession.sub_sport || '',
    startTime,
    endTime,
    date: startTime ? startTime.slice(0, 10) : null,
    durationSec: rawSession.total_timer_time ?? 0,
    distanceM: rawSession.total_distance ?? 0,
    avgHr: rawSession.avg_heart_rate ?? null,
    maxHr: rawSession.max_heart_rate ?? null,
    ascent: rawSession.total_ascent ?? 0,
    calories: rawSession.total_calories ?? 0,
    teAerobic: rawSession.total_training_effect ?? null,
    teAnaerobic: rawSession.total_anaerobic_training_effect ?? null,
    // avg_power vom Gerät wird nur als Fallback genutzt; NP wird immer selbst
    // aus der Watt-Zeitreihe berechnet (Gerät liefert kein normalized_power).
    avgPowerRaw: isRun ? null : rawSession.avg_power ?? null,
    maxPower: isRun ? null : rawSession.max_power ?? null,
    avgEstimatedRunPower: isRun ? rawSession.avg_power ?? null : null,
    totalWorkKj: rawSession.total_work ?? null,
    // Rad-Kadenz fehlt durchgängig bei Zepp-Dateien -> hier bewusst nicht gemappt.
    avgCadenceRaw: isRun ? rawSession.avg_cadence ?? null : null,
    // Rohwerte der Uhr: [unter Z1, Z1, …, Z5]. Nur gespeichert, nicht ausgewertet,
    // siehe hrZoneSeconds in metrics/heartrate.js.
    hrZoneSecondsRaw: (rawSession.time_in_hr_zone ?? []).map((v) => v ?? 0),
    laps: buildLaps(rawSession),
    ...(hasSets && { sets: buildSets(sets, startTime, endTime) }),
    records: buildRecordSeries(rawSession, startTime),
  };
}
