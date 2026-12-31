// Verknüpft die Rohdaten einer Session mit der aktuellen Athleten-Konfiguration
// zu allen abgeleiteten Kennzahlen. Wird bei jeder FTP-/HF-Änderung neu ausgeführt
// (die Rohdaten in der DB bleiben unverändert - nur die Ableitung ist dynamisch).

import type { Athlete, DerivedSession, StoredSession } from '../types';
import { localDay, mean, round1, round2 } from './utils';
import { normalizedPower, intensityFactor, tss, variabilityIndex, powerCurve, durability, powerZonesForFtp, timeInZones } from './power';
import { hrTss, hrZoneSeconds } from './heartrate';
import { efCycling, efRunning, decoupling } from './efficiency';
import { paceMinPerKm, correctedCadence } from './running';
import { bestTime, buildTrack, gradeAdjustedPace } from './track';
import { valuesByHrZone } from './hrTrend';
import { strengthMetrics } from './strength';
import { isStrength } from '../parsing/normalize';
import { athleteAt } from '../config/athlete';

/** Bei stark wechselnder Leistung sagt die Entkopplung nichts über die Ausdauer. */
const MAX_STEADY_VI = 1.1;

/** Belastung einer Einheit; `method` ist 'TSS', 'hrTSS' oder null (nicht berechenbar). */
function load(tssValue: number | null, hrTssValue: number | null): Pick<DerivedSession, 'loadValue' | 'loadMethod'> {
  if (tssValue != null) return { loadValue: tssValue, loadMethod: 'TSS' };
  if (hrTssValue != null) return { loadValue: hrTssValue, loadMethod: 'hrTSS' };
  return { loadValue: null, loadMethod: null };
}

/** Jede Einheit wird mit den Athletenwerten ihres Tages berechnet. */
export function deriveSession(raw: StoredSession, athleteWithHistory: Athlete): DerivedSession {
  const date = localDay(raw.startTime);
  const athlete = athleteAt(athleteWithHistory, date);
  const durationMin = raw.durationSec / 60;
  const records = raw.records;
  const track = buildTrack(records, raw.distanceM);
  const hrLoad = hrTss(durationMin, raw.avgHr, athlete);

  const base = {
    id: raw.id,
    sourceFile: raw.sourceFile,
    sport: raw.sport,
    subSport: raw.subSport,
    date,
    startTime: raw.startTime,
    endTime: raw.endTime,
    durationMin: round1(durationMin),
    distanceKm: round2((raw.distanceM || 0) / 1000),
    avgHr: raw.avgHr,
    maxHr: raw.maxHr,
    ascent: raw.ascent,
    calories: raw.calories,
    teAerobic: raw.teAerobic,
    teAnaerobic: raw.teAnaerobic,
    hrZoneSeconds: hrZoneSeconds(records, athlete.hrZones),
    laps: raw.laps || [],
    records,
    track,
  };

  if (raw.sport === 'cycling') {
    const powerSeries = records.map((r) => r.power ?? 0);
    const hasPower = powerSeries.some((p) => p > 0);
    if (!hasPower) {
      return { ...base, hasPower: false, ...load(null, hrLoad) };
    }
    const np = Math.round(normalizedPower(powerSeries));
    const avgPower = raw.avgPowerRaw ?? Math.round(mean(powerSeries));
    const IF = intensityFactor(np, athlete.ftp);
    const TSS = tss(raw.durationSec, np, athlete.ftp);
    const VI = variabilityIndex(np, avgPower);
    const workKj = raw.totalWorkKj ?? Math.round(powerSeries.reduce((a, b) => a + b, 0) / 1000);
    const pwZones = powerZonesForFtp(athlete.ftp);
    return {
      ...base,
      hasPower: true,
      ftp: athlete.ftp,
      hrZoneValues: valuesByHrZone(track, 'cycling', athlete.hrZones),
      durability: durability(powerSeries),
      np,
      avgPower,
      IF,
      TSS,
      VI,
      workKj,
      powerCurve: powerCurve(powerSeries),
      pwZones,
      pwZoneSeconds: timeInZones(powerSeries, pwZones),
      ef: efCycling(np, raw.avgHr),
      decoupling: VI != null && VI <= MAX_STEADY_VI ? decoupling(records, 'power') : null,
      ...load(TSS, hrLoad),
    };
  }

  if (raw.sport === 'running') {
    const paceMinKm = paceMinPerKm(raw.distanceM, raw.durationSec);
    const cadenceSpm = correctedCadence(raw.avgCadenceRaw);
    const avgSpeedMs = raw.durationSec ? (raw.distanceM ?? 0) / raw.durationSec : null;
    return {
      ...base,
      paceMinKm,
      gradeAdjustedPace: gradeAdjustedPace(track, raw.durationSec),
      bestTimes: { 1000: bestTime(track, 1000), 5000: bestTime(track, 5000) },
      hrZoneValues: valuesByHrZone(track, 'running', athlete.hrZones),
      cadenceSpm,
      // Von der Uhr geschätzt; bis Import-Version 1 lag der Wert in avgPowerRaw.
      avgEstimatedRunPower: raw.avgEstimatedRunPower ?? raw.avgPowerRaw ?? null,
      ef: efRunning(avgSpeedMs, raw.avgHr),
      decoupling: decoupling(records, 'speedMs'),
      ...load(null, hrLoad),
    };
  }

  if (isStrength(raw)) {
    return { ...base, sport: 'strength', ...strengthMetrics(raw.sets), ...load(null, hrLoad) };
  }

  return { ...base, ...load(null, hrLoad) };
}

export function deriveSessions(rawSessions: StoredSession[], athlete: Athlete) {
  return rawSessions.map((raw) => deriveSession(raw, athlete));
}
