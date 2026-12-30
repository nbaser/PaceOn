// Athleten-Konfiguration: FTP, MaxHF, RestHF, HF-Zonen. Editierbar im UI
// (Settings-Bereich), persistiert in localStorage (kein Backend nötig).
//
// `history` enthält die Werte mit „gültig ab“-Datum, älteste zuerst. Der erste
// Eintrag hat validFrom null und gilt für alles davor. Die Felder auf oberster
// Ebene sind immer die heute gültigen Werte.

import { localDay } from '../metrics/utils';

const STORAGE_KEY = 'trainingsanalyse:athlete';

export const DEFAULT_ATHLETE = {
  ftp: 190, // Watt — GESCHÄTZT, siehe FTP-Realitätscheck im Rad-Tab
  maxHr: 185, // gemessener Höchstwert im Training
  restHr: 60, // für die HF-basierte Belastung
  thresholdHr: null, // null = Schätzung, 90 % der Max-HF
  weightKg: null, // optional, für Watt pro Kilo
  hrZones: [0, 129, 148, 163, 176], // untere Grenzen, deckt sich mit Zepp-App
};

const DATED_KEYS = ['ftp', 'maxHr', 'restHr', 'thresholdHr', 'weightKg'];
const isPositive = (n) => Number.isFinite(n) && n > 0;
const isDay = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));

function datedValues(value) {
  return Object.fromEntries(DATED_KEYS.map((key) => [key, isPositive(value?.[key]) ? value[key] : DEFAULT_ATHLETE[key]]));
}

/** Eintrag, der an `day` (JJJJ-MM-TT) gilt, samt der undatierten Werte. */
export function athleteAt(athlete, day) {
  if (!athlete.history?.length) return athlete;
  const entry = athlete.history.findLast((e) => !e.validFrom || e.validFrom <= day) ?? athlete.history[0];
  return { ...athlete, ...entry };
}

/** Setzt die Historie und zieht die heute gültigen Werte nach. */
export function withHistory(athlete, history, today = localDay(new Date())) {
  const sorted = [...history]
    .sort((a, b) => (a.validFrom ?? '').localeCompare(b.validFrom ?? ''))
    .map((e, i) => ({ ...datedValues(e), validFrom: i ? e.validFrom : null }));
  const { validFrom: _validFrom, ...current } = athleteAt({ history: sorted }, today);
  return { ...athlete, ...current, history: sorted };
}

/** Neue Werte ab `day`; ein Eintrag mit demselben Datum wird ersetzt. */
export function addValues(athlete, day, values) {
  const { history: _history, hrZones: _hrZones, ...base } = athleteAt(athlete, day);
  const rest = athlete.history.filter((e) => e.validFrom !== day);
  return withHistory(athlete, [...rest, { ...base, ...values, validFrom: day }]);
}

/**
 * Übernimmt aus Speicher oder Backup nur bekannte, plausible Werte. Ohne
 * Historie (ältere Version) gelten die Werte für alle bisherigen Einheiten.
 */
export function sanitizeAthlete(value) {
  const hasZones = value?.hrZones?.length === 5 && value.hrZones.every(Number.isFinite);
  const dated = Array.isArray(value?.history) ? value.history.filter((e) => e && (e.validFrom == null || isDay(e.validFrom))) : [];
  return withHistory(
    { hrZones: hasZones ? value.hrZones : DEFAULT_ATHLETE.hrZones },
    dated.length ? dated : [{ ...datedValues(value), validFrom: null }]
  );
}

export function loadAthlete() {
  try {
    return sanitizeAthlete(JSON.parse(localStorage.getItem(STORAGE_KEY)));
  } catch {
    return sanitizeAthlete(null);
  }
}

export function saveAthlete(athlete) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(athlete));
}
