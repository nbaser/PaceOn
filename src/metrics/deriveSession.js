// Verknüpft die Rohdaten einer Session mit der aktuellen Athleten-Konfiguration
// zu allen abgeleiteten Kennzahlen. Wird bei jeder FTP-/HF-Änderung neu ausgeführt
// (die Rohdaten in der DB bleiben unverändert - nur die Ableitung ist dynamisch).

import { localDay, mean, round1, round2 } from './utils';
import { normalizedPower, intensityFactor, tss, variabilityIndex, powerCurve, powerZonesForFtp, timeInZones } from './power';
import { hrTss, hrZoneSeconds } from './heartrate';
import { efCycling, efRunning, decoupling } from './efficiency';
import { paceMinPerKm, correctedCadence } from './running';

/** Belastung einer Einheit; `method` ist 'TSS', 'hrTSS' oder null (nicht berechenbar). */
function load(tssValue, hrTssValue) {
  if (tssValue != null) return { loadValue: tssValue, loadMethod: 'TSS' };
  if (hrTssValue != null) return { loadValue: hrTssValue, loadMethod: 'hrTSS' };
  return { loadValue: null, loadMethod: null };
}

export function deriveSession(raw, athlete) {
  const durationMin = raw.durationSec / 60;
  const records = raw.records || [];
  const hrLoad = hrTss(durationMin, raw.avgHr, athlete);

  const base = {
    id: raw.id,
    sourceFile: raw.sourceFile,
    sport: raw.sport,
    subSport: raw.subSport,
    date: raw.startTime ? localDay(raw.startTime) : raw.date,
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
      decoupling: decoupling(records, 'power'),
      ...load(TSS, hrLoad),
    };
  }

  if (raw.sport === 'running') {
    const paceMinKm = paceMinPerKm(raw.distanceM, raw.durationSec);
    const cadenceSpm = correctedCadence(raw.avgCadenceRaw);
    const avgSpeedMs = raw.durationSec ? raw.distanceM / raw.durationSec : null;
    return {
      ...base,
      paceMinKm,
      cadenceSpm,
      // Von der Uhr geschätzt; bis Import-Version 1 lag der Wert in avgPowerRaw.
      avgEstimatedRunPower: raw.avgEstimatedRunPower ?? raw.avgPowerRaw ?? null,
      ef: efRunning(avgSpeedMs, raw.avgHr),
      decoupling: decoupling(records, 'speedMs'),
      ...load(null, hrLoad),
    };
  }

  return { ...base, ...load(null, hrLoad) };
}

export function deriveSessions(rawSessions, athlete) {
  return rawSessions.map((raw) => deriveSession(raw, athlete));
}
