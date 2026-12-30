// Feld-Mapping der rohen fit-file-parser-v5-Ausgabe auf ein stabiles,
// UI-unabhängiges Session-Format. Kapselt alle Zepp/Amazfit-Eigenheiten
// aus PROJEKT-SPEC.md Abschnitt 6.

// Erhöhen, sobald der Import mehr oder andere Felder speichert. Erneuter Upload
// oder Sync aktualisiert dann Einheiten mit älterer Version.
// 1 (oder fehlend): ohne Runden, GPS und Schrittlänge
export const IMPORT_VERSION = 2;

/** Koppeleinheiten (Duathlon) enthalten eine 'transition'-Session dazwischen. */
export function isSkippableSport(sport) {
  return sport === 'transition';
}

function toIso(value) {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

/**
 * Baut aus den (verschachtelten) Lap-Records einer Session eine flache,
 * nach Zeit sortierte Zeitreihe. `t` ist die Sekunde seit Session-Start,
 * berechnet aus dem Timestamp (nicht aus den unzuverlässigen
 * elapsed_time/timer_time-Feldern pro Record).
 */
function buildRecordSeries(session, startIso) {
  const startMs = new Date(startIso).getTime();
  const isRun = session.sport === 'running';
  const records = [];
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

function buildLaps(session) {
  return (session.laps || []).map((lap) => ({
    startTime: toIso(lap.start_time),
    durationSec: lap.total_timer_time ?? null,
    distanceM: lap.total_distance ?? null,
    avgHr: lap.avg_heart_rate ?? null,
  }));
}

/** Normalisiert eine einzelne rohe FIT-Session in unser Session-Format. */
export function normalizeSession(rawSession, sourceFileName) {
  const startTime = toIso(rawSession.start_time);
  const endTime = toIso(rawSession.timestamp);

  const isRun = rawSession.sport === 'running';

  return {
    importVersion: IMPORT_VERSION,
    sourceFile: sourceFileName,
    sport: rawSession.sport,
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
    hrZoneSecondsRaw: rawSession.time_in_hr_zone || [],
    laps: buildLaps(rawSession),
    records: buildRecordSeries(rawSession, startTime),
  };
}
