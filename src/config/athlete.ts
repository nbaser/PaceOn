// Athleten-Konfiguration: FTP, MaxHF, RestHF, HF-Zonen, Geburtsdatum, Geschlecht.
// Editierbar auf der Seite „Einstellungen“, persistiert in localStorage.
//
// `history` enthält die Werte mit „gültig ab“-Datum, älteste zuerst. Der erste
// Eintrag hat validFrom null und gilt für alles davor. Die Felder auf oberster
// Ebene sind immer die heute gültigen Werte.

import type { Athlete, AthleteEntry, AthleteValues, Day, Sex } from '../types';
import { isDay, localDay } from '../metrics/utils';

const STORAGE_KEY = 'trainingsanalyse:athlete';

export const DEFAULT_ATHLETE: AthleteValues & Pick<Athlete, 'hrZones'> = {
  ftp: 190, // Watt — GESCHÄTZT, siehe FTP-Realitätscheck im Rad-Tab
  maxHr: 185, // gemessener Höchstwert im Training
  restHr: 60, // für die HF-basierte Belastung
  thresholdHr: null, // null = Schätzung, 90 % der Max-HF
  weightKg: null, // Rückfall, solange keine Messung vorliegt
  hrZones: [0, 129, 148, 163, 176], // untere Grenzen, deckt sich mit Zepp-App
};

export const SEXES: [Sex, string][] = [
  ['female', 'Weiblich'],
  ['male', 'Männlich'],
  ['diverse', 'Divers'],
];

/** Ungeprüfte Werte aus Speicher, Backup oder älteren Versionen. */
type EntryInput = { [K in keyof AthleteEntry]?: AthleteEntry[K] };

const isPositive = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;

function datedValues(value: EntryInput | null | undefined): AthleteValues {
  const pick = <K extends keyof AthleteValues>(key: K): AthleteValues[K] => {
    const candidate = value?.[key];
    return isPositive(candidate) ? candidate : DEFAULT_ATHLETE[key];
  };
  return {
    ftp: pick('ftp'),
    maxHr: pick('maxHr'),
    restHr: pick('restHr'),
    thresholdHr: pick('thresholdHr'),
    weightKg: pick('weightKg'),
  };
}

const entryAt = (history: AthleteEntry[], day: Day) => history.findLast((e) => !e.validFrom || e.validFrom <= day) ?? history[0];

/** Eintrag, der an `day` (JJJJ-MM-TT) gilt, samt der undatierten Werte. */
export function athleteAt(athlete: Athlete, day: Day): Athlete {
  if (!athlete.history?.length) return athlete;
  return { ...athlete, ...datedValues(entryAt(athlete.history, day)) };
}

/** Setzt die Historie und zieht die heute gültigen Werte nach. */
export function withHistory(
  athlete: Pick<Athlete, 'hrZones' | 'birthDate' | 'sex'>,
  history: EntryInput[],
  today = localDay(new Date())
): Athlete {
  const sorted = [...history]
    .sort((a, b) => (a.validFrom ?? '').localeCompare(b.validFrom ?? ''))
    .map((e, i): AthleteEntry => ({ ...datedValues(e), validFrom: i ? e.validFrom ?? null : null }));
  return { ...athlete, ...datedValues(entryAt(sorted, today)), history: sorted };
}

/** Neue Werte ab `day`; ein Eintrag mit demselben Datum wird ersetzt. */
export function addValues(athlete: Athlete, day: Day, values: Partial<AthleteValues>): Athlete {
  const rest = athlete.history.filter((e) => e.validFrom !== day);
  return withHistory(athlete, [...rest, { ...entryAt(athlete.history, day), ...values, validFrom: day }]);
}

/**
 * Übernimmt aus Speicher oder Backup nur bekannte, plausible Werte. Ohne
 * Historie (ältere Version) gelten die Werte für alle bisherigen Einheiten.
 */
export function sanitizeAthlete(value: Partial<Athlete> | null | undefined): Athlete {
  const zones = value?.hrZones;
  const hasZones = Array.isArray(zones) && zones.length === 5 && zones.every(Number.isFinite);
  const dated = Array.isArray(value?.history) ? value.history.filter((e) => e && (e.validFrom == null || isDay(e.validFrom))) : [];
  return withHistory(
    {
      hrZones: hasZones ? zones : DEFAULT_ATHLETE.hrZones,
      birthDate: isDay(value?.birthDate) ? value.birthDate : null,
      sex: SEXES.find(([key]) => key === value?.sex)?.[0] ?? null,
    },
    dated.length ? dated : [{ ...datedValues(value), validFrom: null }]
  );
}

export function loadAthlete(): Athlete {
  try {
    return sanitizeAthlete(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'));
  } catch {
    return sanitizeAthlete(null);
  }
}

export function saveAthlete(athlete: Athlete) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(athlete));
}
