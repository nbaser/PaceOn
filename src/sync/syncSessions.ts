// Ablauf des Abgleichs mit Intervals.icu: Liste abfragen, unbekannte
// Aktivitäten nacheinander laden und über denselben Parser wie der manuelle
// Upload importieren.

import type { Day, ImportCounts, ParsedSession, SyncOutcome, SyncStatusEntry } from '../types';
import { localDay } from '../metrics/utils';
import { IMPORT_VERSION, isStrength } from '../parsing/normalize';
import { getSyncStatuses, setSyncStatus } from '../store/db';
import { importFit } from '../store/fitImport';
import { IntervalsError, downloadFit, listActivities, type IntervalsActivity } from './intervals';

const STORAGE_KEY = 'trainingsanalyse:intervals-sync';
const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_RANGE_DAYS = 90;
const OVERLAP_DAYS = 7; // fängt verspätete Uploads auf
const AUTO_INTERVAL_MS = 15 * 60 * 1000;
// Strava-Aktivitäten liefert die API nur als leere Hülle.
const SOURCES = ['ZEPP', 'UPLOAD'];
const isSupported = (s: ParsedSession) => s.sport === 'cycling' || s.sport === 'running' || isStrength(s);

export interface SyncState {
  startDate: Day;
  /** Letzter vollständig durchgelaufener Abgleich (ms). */
  lastSyncAt: number | null;
  lastAttemptAt: number | null;
}

export interface SyncProgress {
  current: number;
  total: number;
}

export type SyncResult = ImportCounts & { failed: number; error: Error | null };

interface SyncOptions {
  apiKey: string;
  state: Pick<SyncState, 'startDate' | 'lastSyncAt'>;
  full: boolean;
  isCancelled: () => boolean;
  onProgress: (progress: SyncProgress) => void;
}

export function loadSyncState(): SyncState {
  const defaults: SyncState = {
    startDate: localDay(new Date(Date.now() - DEFAULT_RANGE_DAYS * DAY_MS)),
    lastSyncAt: null,
    lastAttemptAt: null,
  };
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') };
  } catch {
    return defaults;
  }
}

export function saveSyncState(state: SyncState) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function clearSyncState() {
  localStorage.removeItem(STORAGE_KEY);
}

export function isAutoSyncDue({ lastAttemptAt }: SyncState) {
  return !lastAttemptAt || Math.abs(Date.now() - lastAttemptAt) >= AUTO_INTERVAL_MS;
}

/**
 * Fehlgeschlagen, mit einer älteren Import-Version geladen oder übersprungen (neuere
 * Versionen kennen mehr Sportarten) oder noch ohne Ablage der Originaldatei.
 */
function needsImport({ status, importVersion, fileStored }: SyncStatusEntry) {
  return status === 'failed' || (importVersion ?? 1) < IMPORT_VERSION || (status === 'done' && !fileStored);
}

function oldestDate({ startDate, lastSyncAt }: SyncOptions['state'], statuses: SyncStatusEntry[], full: boolean) {
  if (full || !lastSyncAt) return startDate;
  const candidates = [
    localDay(new Date(lastSyncAt - OVERLAP_DAYS * DAY_MS)),
    ...statuses.flatMap((s) => (needsImport(s) && s.startDate ? [s.startDate] : [])),
  ];
  const oldest = candidates.sort()[0];
  return oldest > startDate ? oldest : startDate;
}

async function importActivity(apiKey: string, activity: IntervalsActivity): Promise<{ status: SyncOutcome; added?: number; updated?: number }> {
  if (activity.file_type && activity.file_type !== 'fit') return { status: 'skipped' };
  const buffer = await downloadFit(apiKey, activity.id);
  const imported = await importFit(buffer, `intervals-${activity.id}.fit`, { accepts: isSupported, fromSync: true });
  if (!imported) return { status: 'skipped' };
  return { status: 'done', added: imported.added, updated: imported.updated };
}

/**
 * Führt einen Abgleich durch. `full` prüft den ganzen Zeitraum ab startDate,
 * sonst nur ab dem letzten Abgleich. Einzelne fehlerhafte Aktivitäten werden
 * vermerkt und beim nächsten Mal erneut versucht. Probleme, die alle betreffen
 * (Netz, Key, Rate-Limit), brechen ab; `result.error` enthält dann den Fehler
 * und die bis dahin importierten Einheiten bleiben erhalten.
 */
export async function runSync({ apiKey, state, full, isCancelled, onProgress }: SyncOptions): Promise<SyncResult> {
  const result: SyncResult = { added: 0, updated: 0, skipped: 0, failed: 0, error: null };
  try {
    const statuses = await getSyncStatuses();
    const finished = new Set(statuses.filter((s) => !needsImport(s)).map((s) => s.activityId));
    const activities = await listActivities(apiKey, oldestDate(state, statuses, full));
    const open = activities.filter((a) => SOURCES.includes(a.source ?? '') && !finished.has(a.id));

    for (const [index, activity] of open.entries()) {
      if (isCancelled()) break;
      onProgress({ current: index + 1, total: open.length });
      let status: SyncOutcome = 'failed';
      try {
        const imported = await importActivity(apiKey, activity);
        status = imported.status;
        result.added += imported.added ?? 0;
        result.updated += imported.updated ?? 0;
      } catch (err) {
        if (err instanceof IntervalsError && err.code !== 'server') throw err;
      }
      if (status !== 'done') result[status] += 1;
      await setSyncStatus({
        activityId: activity.id,
        status,
        importVersion: IMPORT_VERSION,
        fileStored: status === 'done',
        startDate: activity.start_date_local?.slice(0, 10) ?? null,
      });
    }
  } catch (err) {
    result.error = err instanceof Error ? err : new Error(String(err));
  }
  return result;
}
