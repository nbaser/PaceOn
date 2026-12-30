// Ablauf des Abgleichs mit Intervals.icu: Liste abfragen, unbekannte
// Aktivitäten nacheinander laden und über denselben Parser wie der manuelle
// Upload importieren.

import { extractSessionsFromBuffer } from '../parsing/fitParser';
import { localDay } from '../metrics/utils';
import { IMPORT_VERSION } from '../parsing/normalize';
import { saveSessions, getSyncStatuses, setSyncStatus } from '../store/db';
import { IntervalsError, downloadFit, listActivities } from './intervals';

const STORAGE_KEY = 'trainingsanalyse:intervals-sync';
const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_RANGE_DAYS = 90;
const OVERLAP_DAYS = 7; // fängt verspätete Uploads auf
const AUTO_INTERVAL_MS = 15 * 60 * 1000;
// Strava-Aktivitäten liefert die API nur als leere Hülle.
const SOURCES = ['ZEPP', 'UPLOAD'];
const SPORTS = ['cycling', 'running'];

/**
 * { startDate: 'JJJJ-MM-TT', lastSyncAt: ms|null, lastAttemptAt: ms|null }
 * lastSyncAt = letzter vollständig durchgelaufener Abgleich.
 */
export function loadSyncState() {
  const defaults = {
    startDate: localDay(new Date(Date.now() - DEFAULT_RANGE_DAYS * DAY_MS)),
    lastSyncAt: null,
    lastAttemptAt: null,
  };
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(STORAGE_KEY)) };
  } catch {
    return defaults;
  }
}

export function saveSyncState(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function clearSyncState() {
  localStorage.removeItem(STORAGE_KEY);
}

export function isAutoSyncDue({ lastAttemptAt }) {
  return !lastAttemptAt || Math.abs(Date.now() - lastAttemptAt) >= AUTO_INTERVAL_MS;
}

/** Fehlgeschlagen oder mit einer älteren Import-Version geladen. */
function needsImport({ status, importVersion }) {
  return status === 'failed' || (status === 'done' && (importVersion ?? 1) < IMPORT_VERSION);
}

function oldestDate({ startDate, lastSyncAt }, statuses, full) {
  if (full || !lastSyncAt) return startDate;
  const candidates = [
    localDay(new Date(lastSyncAt - OVERLAP_DAYS * DAY_MS)),
    ...statuses.filter((s) => needsImport(s) && s.startDate).map((s) => s.startDate),
  ];
  const oldest = candidates.sort()[0];
  return oldest > startDate ? oldest : startDate;
}

async function importActivity(apiKey, activity) {
  if (activity.file_type && activity.file_type !== 'fit') return { status: 'skipped' };
  const buffer = await downloadFit(apiKey, activity.id);
  const sessions = (await extractSessionsFromBuffer(buffer, `intervals-${activity.id}.fit`)).filter((s) =>
    SPORTS.includes(s.sport)
  );
  if (!sessions.length) return { status: 'skipped' };
  const { added, updated } = await saveSessions(sessions, { fromSync: true });
  return { status: 'done', added, updated };
}

/**
 * Führt einen Abgleich durch. `full` prüft den ganzen Zeitraum ab startDate,
 * sonst nur ab dem letzten Abgleich. Einzelne fehlerhafte Aktivitäten werden
 * vermerkt und beim nächsten Mal erneut versucht. Probleme, die alle betreffen
 * (Netz, Key, Rate-Limit), brechen ab; `result.error` enthält dann den Fehler
 * und die bis dahin importierten Einheiten bleiben erhalten.
 */
export async function runSync({ apiKey, state, full, isCancelled, onProgress }) {
  const result = { added: 0, updated: 0, skipped: 0, failed: 0, error: null };
  try {
    const statuses = await getSyncStatuses();
    const finished = new Set(statuses.filter((s) => !needsImport(s)).map((s) => s.activityId));
    const activities = await listActivities(apiKey, oldestDate(state, statuses, full));
    const open = activities.filter((a) => SOURCES.includes(a.source) && !finished.has(a.id));

    for (const [index, activity] of open.entries()) {
      if (isCancelled()) break;
      onProgress({ current: index + 1, total: open.length });
      let status = 'failed';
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
        startDate: activity.start_date_local?.slice(0, 10) ?? null,
      });
    }
  } catch (err) {
    result.error = err;
  }
  return result;
}
