import { describe, expect, it } from 'vitest';
import { groupBricks, transitionMinutes } from '../src/metrics/brick';
import { deriveSession } from '../src/metrics/deriveSession';
import { decoupling, efCycling, efRunning } from '../src/metrics/efficiency';
import { ftpCheck } from '../src/metrics/ftp';
import { hrTss, hrZoneSeconds, trimp } from '../src/metrics/heartrate';
import { computeDailyLoad, computePMC, rampCheck } from '../src/metrics/load';
import { intensityFactor, normalizedPower, powerCurve, tss, variabilityIndex } from '../src/metrics/power';
import { correctedCadence, paceMinPerKm } from '../src/metrics/running';
import { addDays, localDay } from '../src/metrics/utils';
import type { StoredSession } from '../src/types';
import { ATHLETE, derived, range, rawSession } from './helpers';

describe('Leistung', () => {
  it('NP entspricht bei konstanter Leistung dieser Leistung', () => {
    expect(normalizedPower(range(3600, () => 200))).toBeCloseTo(200);
  });
  it('NP liegt bei wechselnder Leistung über dem Durchschnitt', () => {
    const series = range(3600, (i) => (Math.floor(i / 300) % 2 ? 300 : 100));
    expect(normalizedPower(series)).toBeGreaterThan(220);
  });
  it('eine Stunde an der FTP ergibt IF 1 und TSS 100', () => {
    expect(intensityFactor(200, 200)).toBe(1);
    expect(tss(3600, 200, 200)).toBe(100);
    expect(variabilityIndex(210, 200)).toBe(1.05);
  });
  it('Power-Kurve findet das beste Fenster und lässt zu lange Fenster offen', () => {
    const series = range(400, (i) => (i >= 100 && i < 160 ? 400 : 100));
    const curve = powerCurve(series);
    expect(curve[60]).toBe(400);
    expect(curve[300]).toBe(160);
    expect(curve[1200]).toBeNull();
  });
  it('verträgt leere Zeitreihen', () => {
    expect(normalizedPower([])).toBe(0);
    expect(powerCurve([])[5]).toBeNull();
    expect(tss(0, 200, 200)).toBeNull();
    expect(intensityFactor(200, 0)).toBeNull();
  });
});

describe('Herzfrequenz', () => {
  it('TRIMP folgt der Banister-Formel', () => {
    // hrr = 0,5 -> 60 × 0,5 × 0,64 × e^0,96
    expect(trimp(60, 120, 50, 190)).toBeCloseTo(50.14, 1);
    expect(trimp(60, null, 50, 190)).toBe(0);
    expect(trimp(60, 45, 50, 190)).toBe(0);
  });
  it('eine Stunde an der Schwelle ergibt 100 Punkte', () => {
    expect(hrTss(60, 170, ATHLETE)).toBe(100);
    // ohne eigenen Wert gelten 90 % der Max-HF
    expect(hrTss(60, 171, { ...ATHLETE, thresholdHr: null })).toBe(100);
  });
  it('ohne HF ist keine HF-Belastung berechenbar', () => {
    expect(hrTss(60, null, ATHLETE)).toBeNull();
  });
  it('Zonenzeit zählt Pausen nicht voll', () => {
    const records = [
      { t: 0, heartRate: 120 },
      { t: 1, heartRate: 150 },
      { t: 301, heartRate: 180 },
      { t: 302, heartRate: null },
    ];
    expect(hrZoneSeconds(records, ATHLETE.hrZones)).toEqual([1, 0, 10, 0, 1]);
    expect(hrZoneSeconds([], ATHLETE.hrZones)).toEqual([0, 0, 0, 0, 0]);
  });
});

describe('Effizienz und Pace', () => {
  it('Entkopplung bezieht sich auf die erste Hälfte', () => {
    const records = range(3000, (t) => ({ t, power: 200, heartRate: t < 1800 ? 100 : 125 }));
    // Effizienz 2,0 -> 1,6: 20 % Verlust
    expect(decoupling(records, 'power')).toBe(20);
  });
  it('Entkopplung ignoriert Einlaufen und Stillstand', () => {
    const records = range(3000, (t) => ({ t, speedMs: 3, heartRate: t < 600 ? 100 : 150 }));
    expect(decoupling(records, 'speedMs')).toBe(0);
    const withStop = records.map((r) => (r.t > 2500 && r.t < 2800 ? { ...r, speedMs: 0 } : r));
    expect(decoupling(withStop, 'speedMs')).toBe(0);
    expect(decoupling(records.slice(0, 1100), 'speedMs')).toBeNull();
  });
  it('Entkopplung gibt es beim Rad nur für gleichmäßige Fahrten', () => {
    const ride = (power: (t: number) => number) => {
      const raw = rawSession({ sport: 'cycling' });
      return deriveSession({ ...raw, records: raw.records.map((r) => ({ ...r, power: power(r.t) })) }, ATHLETE);
    };
    expect(ride(() => 200).decoupling).toBe(0);
    expect(ride((t) => (Math.floor(t / 300) % 2 ? 350 : 80)).decoupling).toBeNull();
  });
  it('Entkopplung braucht genug Daten und HF', () => {
    expect(decoupling(range(10, (t) => ({ t, power: 200, heartRate: 100 })), 'power')).toBeNull();
    expect(decoupling(range(3000, (t) => ({ t, power: 200, heartRate: null })), 'power')).toBeNull();
    expect(decoupling([], 'power')).toBeNull();
  });
  it('EF, Pace und Kadenz', () => {
    expect(efCycling(180, 120)).toBe(1.5);
    expect(efRunning(3, 150)).toBe(1.2);
    expect(efRunning(null, 150)).toBeNull();
    expect(paceMinPerKm(10000, 3000)).toBe(5);
    expect(paceMinPerKm(0, 3000)).toBeNull();
    expect(correctedCadence(80)).toBe(160);
    expect(correctedCadence(null)).toBeNull();
  });
});

describe('Belastung je Einheit', () => {
  it('Rad mit Leistung nutzt TSS', () => {
    const s = deriveSession(rawSession({ sport: 'cycling', record: { power: 200 } }), ATHLETE);
    expect(s).toMatchObject({ loadMethod: 'TSS', loadValue: 100, np: 200 });
  });
  it('Rad ohne Leistung und Lauf nutzen die Herzfrequenz', () => {
    const ride = deriveSession(rawSession({ sport: 'cycling', avgHr: 170 }), ATHLETE);
    const run = deriveSession(rawSession({ avgHr: 170 }), ATHLETE);
    expect(ride).toMatchObject({ hasPower: false, loadMethod: 'hrTSS', loadValue: 100 });
    expect(run).toMatchObject({ loadMethod: 'hrTSS', loadValue: 100 });
  });
  it('ohne HF und Leistung ist die Belastung unbekannt statt 0', () => {
    const s = deriveSession(rawSession({ sport: 'cycling', avgHr: null, records: [] }), ATHLETE);
    expect(s).toMatchObject({ loadValue: null, loadMethod: null });
  });
  it('verträgt sehr kurze Einheiten und Bestandsdaten ohne neue Felder', () => {
    const { importVersion: _v, ...old } = rawSession({ seconds: 5, distanceM: null });
    const s = deriveSession(old, ATHLETE);
    expect(s).toMatchObject({ laps: [], distanceKm: 0, paceMinKm: null, decoupling: null });
  });
  it('Laufleistung bleibt von Radleistung getrennt', () => {
    const s = deriveSession(rawSession({ avgEstimatedRunPower: 250, record: { estimatedRunPower: 250 } }), ATHLETE);
    expect(s.avgEstimatedRunPower).toBe(250);
    expect(s.np).toBeUndefined();
  });
  it('ordnet Einheiten dem lokalen Kalendertag zu', () => {
    // 00:30 Uhr Sommerzeit in Berlin = 22:30 UTC am Vortag
    const s = deriveSession(rawSession({ start: '2026-07-10T22:30:00.000Z', date: '2026-07-10' }), ATHLETE);
    expect(s.date).toBe('2026-07-11');
  });
});

describe('CTL, ATL, TSB', () => {
  it('rechnet den ersten Tag nach Definition', () => {
    const [day] = computePMC(new Map([['2026-05-04', 84]]), '2026-05-04');
    expect(day).toEqual({ date: '2026-05-04', load: 84, ctl: 2, atl: 12, tsb: -10 });
  });
  it('läuft bis heute und baut Ermüdung in Pausen ab', () => {
    const loads = new Map(range(30, (i): [string, number] => [addDays('2026-05-01', i), 80]));
    const atLastDay = computePMC(loads, '2026-05-30').at(-1)!;
    const afterBreak = computePMC(loads, '2026-06-13').at(-1)!;
    expect(afterBreak.date).toBe('2026-06-13');
    expect(afterBreak.atl).toBeLessThan(atLastDay.atl * 0.2);
    expect(afterBreak.tsb).toBeGreaterThan(0);
  });
  it('überspringt bei der Zeitumstellung keinen Tag', () => {
    const days = computePMC(new Map([['2026-03-27', 50]]), '2026-03-31').map((d) => d.date);
    expect(days).toEqual(['2026-03-27', '2026-03-28', '2026-03-29', '2026-03-30', '2026-03-31']);
  });
  it('bleibt ohne Einheiten leer und zählt unbekannte Belastung als 0', () => {
    expect(computePMC(new Map(), '2026-05-04')).toEqual([]);
    expect(computeDailyLoad([{ date: '2026-05-04', loadValue: null }]).get('2026-05-04')).toBe(0);
  });
});

describe('Belastungswarnung', () => {
  const steady = (n: number) => new Map(range(n, (i): [string, number] => [addDays('2026-05-28', -i), 50]));
  it('warnt erst ab 28 Tagen Historie', () => {
    expect(rampCheck(steady(27), '2026-05-28')).toBeNull();
    expect(rampCheck(steady(28), '2026-05-28')).toMatchObject({ ratio: 1, warn: false });
    expect(rampCheck(new Map(), '2026-05-28')).toBeNull();
  });
  it('warnt bei mehr als dem 1,5-Fachen des Wochenschnitts', () => {
    const loads = steady(28);
    range(7, (i) => loads.set(addDays('2026-05-28', -i), 150));
    expect(rampCheck(loads, '2026-05-28')).toMatchObject({ ratio: 2, warn: true });
  });
});

describe('FTP-Check', () => {
  const ride = (best20: number | null, date = '2026-05-01') => derived({ sport: 'cycling', date, powerCurve: { 1200: best20 } });
  it.each([
    [220, 'raise', 209],
    [212, 'ok', 201],
    [203, 'lower', 193],
  ])('beste 20 Minuten %i W -> %s', (best20, status, suggestion) => {
    expect(ftpCheck([ride(150), ride(best20)], 200, '2026-05-10')).toMatchObject({ status, suggestion, best20 });
  });
  it('ignoriert alte Fahrten, zu kurze Fahrten und Läufe', () => {
    const sessions = [ride(300, '2026-01-01'), ride(null), derived({ sport: 'running', date: '2026-05-01' })];
    expect(ftpCheck(sessions, 200, '2026-05-10')).toEqual({ status: 'none' });
  });
});

describe('Koppeleinheiten', () => {
  const bike = (extra: Partial<StoredSession> = {}) => deriveSession(rawSession({ sport: 'cycling', start: '2026-05-04T08:00:00.000Z', ...extra }), ATHLETE);
  const run = (start: string, extra: Partial<StoredSession> = {}) => deriveSession(rawSession({ start, seconds: 1200, ...extra }), ATHLETE);

  it('erkennt getrennte Dateien bis 15 Minuten Wechselzeit', () => {
    const [group] = groupBricks([run('2026-05-04T09:15:00.000Z'), bike()]);
    expect(group.map((s) => s.sport)).toEqual(['cycling', 'running']);
    expect(transitionMinutes(group)).toBe(15);
    expect(groupBricks([bike(), run('2026-05-04T09:16:00.000Z')])).toEqual([]);
    expect(groupBricks([bike(), run('2026-05-04T07:00:00.000Z')])).toEqual([]);
  });
  it('erkennt weiterhin gemeinsame Dateien', () => {
    const file = { sourceFile: 'koppel.fit' };
    expect(groupBricks([bike(file), run('2026-05-04T09:30:00.000Z', file)])).toHaveLength(1);
  });
  it('ordnet jeden Lauf nur einer Einheit zu; zwei Läufe sind keine Koppeleinheit', () => {
    const runs = [run('2026-05-04T09:02:00.000Z'), run('2026-05-04T09:10:00.000Z')];
    expect(groupBricks([bike(), ...runs])).toHaveLength(1);
    expect(groupBricks(runs)).toEqual([]);
  });
});

describe('Kalendertage', () => {
  it('rechnet über Zeitumstellung und Jahreswechsel', () => {
    expect(localDay('2026-12-31T23:30:00.000Z')).toBe('2027-01-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-10-24', 2)).toBe('2026-10-26');
  });
});
