// Zentrale Datentypen der App.
//
// Gespeicherte Einheiten können aus älteren Versionen stammen. Felder, die erst
// später dazukamen, sind deshalb optional, auch wenn der heutige Import sie immer füllt.

/** Kalendertag als JJJJ-MM-TT. */
export type Day = string;

/** Ein Messpunkt der Aufzeichnung; `t` ist die Sekunde seit dem Start. */
export interface ActivityRecord {
  t: number;
  heartRate?: number | null;
  power?: number | null;
  estimatedRunPower?: number | null;
  speedMs?: number | null;
  cadence?: number | null;
  altitude?: number | null;
  lat?: number | null;
  lng?: number | null;
  stepLengthMm?: number | null;
}

export interface Lap {
  startTime: string | null;
  durationSec: number | null;
  distanceM: number | null;
  avgHr: number | null;
}

/** Ein Satz im Krafttraining; `t` ist der Beginn in Sekunden seit dem Start der Einheit. */
export interface StrengthSet {
  t: number;
  durationSec: number | null;
  reps: number | null;
  weightKg: number | null;
  /** FIT-Kategorie wie 'squat'; null, wenn die Uhr die Übung nicht kennt. */
  exercise: string | null;
}

/** Einheit, wie sie in der Datenbank und im Backup liegt. */
export interface RawSession {
  id?: number;
  importVersion?: number;
  sourceFile: string;
  sport: string;
  subSport?: string;
  startTime: string;
  endTime?: string | null;
  date?: Day | null;
  durationSec: number;
  distanceM: number | null;
  avgHr: number | null;
  maxHr: number | null;
  ascent?: number | null;
  calories?: number | null;
  teAerobic?: number | null;
  teAnaerobic?: number | null;
  avgPowerRaw?: number | null;
  maxPower?: number | null;
  avgEstimatedRunPower?: number | null;
  totalWorkKj?: number | null;
  avgCadenceRaw?: number | null;
  hrZoneSecondsRaw?: number[];
  laps?: Lap[];
  /** Nur bei Krafttraining. */
  sets?: StrengthSet[];
  records: ActivityRecord[];
}

export type StoredSession = RawSession & { id: number };

/** Frisch eingelesen: Die Startzeit kann in der Datei fehlen, dann wird nicht gespeichert. */
export type ParsedSession = Omit<RawSession, 'startTime'> & { startTime: string | null };

/** Reicht, um eine Einheit wiederzuerkennen. */
export type SessionKey = Pick<RawSession, 'startTime' | 'sport'>;

export interface FitFile {
  id?: number;
  name: string;
  data: ArrayBuffer;
  sessions: SessionKey[];
  startTimes: string[];
}

export type SyncOutcome = 'done' | 'skipped' | 'failed';

export interface SyncStatusEntry {
  activityId: string;
  status: SyncOutcome;
  importVersion?: number;
  fileStored?: boolean;
  startDate?: Day | null;
}

/** Messung der Körperwerte, höchstens eine je Tag. */
export interface BodyMeasurement {
  date: Day;
  weightKg: number | null;
  fatPct: number | null;
  musclePct: number | null;
  waterPct: number | null;
}

export type Sex = 'female' | 'male' | 'diverse';

/** Werte mit „gültig ab“-Datum. */
export interface AthleteValues {
  ftp: number;
  maxHr: number;
  restHr: number;
  thresholdHr: number | null;
  /** Bis 1.1.1 hier gepflegt. Heute zählt die neueste Messung, dieser Wert ist nur Rückfall. */
  weightKg: number | null;
}

export type AthleteEntry = AthleteValues & { validFrom: Day | null };

export interface Athlete extends AthleteValues {
  hrZones: number[];
  birthDate: Day | null;
  sex: Sex | null;
  history: AthleteEntry[];
}

/** Messpunkt mit Dauer `dt` und Strecke `d` (Meter am Beginn des Punktes). */
export interface TrackPoint {
  t: number;
  dt: number;
  d: number;
  speed: number | null;
  hr?: number | null;
  power?: number | null;
  altitude: number | null;
}

export type CurveKey = 'hr' | 'altitude' | 'power' | 'cadence' | 'stepLength' | 'pace';

/** Zusammengefasster Abschnitt für die Diagramme der Detailansicht. */
export type TimelinePoint = { t: number; lat: number | null; lng: number | null } & Record<CurveKey, number | null>;

export type RouteTimelinePoint = TimelinePoint & { d: number };

/** Beste Durchschnittsleistung je Zeitfenster in Sekunden. */
export type PowerCurve = Record<number, number | null>;

export interface Durability {
  fresh: number;
  tired: number;
  change: number;
}

export type LoadMethod = 'TSS' | 'hrTSS';

interface SessionBase {
  id: number;
  sourceFile: string;
  /** Wie in der Datei, außer 'strength' für Krafttraining. */
  sport: string;
  subSport?: string;
  date: Day;
  startTime: string;
  endTime?: string | null;
  durationMin: number;
  distanceKm: number;
  avgHr: number | null;
  maxHr: number | null;
  ascent?: number | null;
  calories?: number | null;
  teAerobic?: number | null;
  teAnaerobic?: number | null;
  hrZoneSeconds: number[];
  laps: Lap[];
  records: ActivityRecord[];
  track: TrackPoint[];
  loadValue: number | null;
  loadMethod: LoadMethod | null;
}

/** Nur bei Fahrten mit Leistungsmesser. */
interface PowerMetrics {
  hasPower: boolean;
  ftp: number;
  durability: Durability | null;
  np: number;
  avgPower: number;
  IF: number | null;
  TSS: number | null;
  VI: number | null;
  workKj: number;
  powerCurve: PowerCurve;
  pwZones: number[];
  pwZoneSeconds: number[];
}

interface RunMetrics {
  paceMinKm: number | null;
  gradeAdjustedPace: number | null;
  bestTimes: Record<number, number | null>;
  cadenceSpm: number | null;
  avgEstimatedRunPower: number | null;
}

export interface StrengthMetrics {
  sets: StrengthSet[];
  totalReps: number;
  /** Summe aus Wiederholungen × Gewicht; null, wenn kein Satz ein Gewicht hat. */
  volumeKg: number | null;
  avgRestSec: number | null;
}

interface TrendMetrics {
  hrZoneValues: (number | null)[];
  ef: number | null;
  decoupling: number | null;
}

/** Einheit mit allen berechneten Kennzahlen; je nach Sportart fehlen einzelne. */
export type DerivedSession = SessionBase & Partial<PowerMetrics & RunMetrics & StrengthMetrics & TrendMetrics>;

/** Fahrt mit Leistungsdaten. */
export type PowerRide = SessionBase & PowerMetrics & TrendMetrics;

export const isPowerRide = (s: DerivedSession): s is DerivedSession & PowerRide => s.hasPower === true;

/** Belastung je Kalendertag. */
export type DailyLoad = Map<Day, number>;

export interface PmcDay {
  date: Day;
  load: number;
  ctl: number;
  atl: number;
  tsb: number;
}

export interface ImportCounts {
  added: number;
  updated: number;
  skipped: number;
}
