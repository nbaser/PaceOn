// Verbindung zu Intervals.icu. Aufrufe gehen direkt aus dem Browser an die API
// (CORS ist dort freigegeben) und nur, wenn ein API-Key hinterlegt ist oder
// gerade geprüft wird. Der Key gehört ausschließlich in den Authorization-
// Header: nie in URLs, Logs, Fehlermeldungen oder Backups.

import type { Day } from '../types';
import { localDay } from '../metrics/utils';

const STORAGE_KEY = 'trainingsanalyse:intervals-key';
const BASE_URL = 'https://intervals.icu/api/v1';
const TIMEOUT_MS = 15000;
const DOWNLOAD_TIMEOUT_MS = 60000;

type IntervalsErrorCode = 'invalid-key' | 'network' | 'rate-limit' | 'server';

export class IntervalsError extends Error {
  readonly code: IntervalsErrorCode;

  constructor(code: IntervalsErrorCode, message: string) {
    super(message);
    this.name = 'IntervalsError';
    this.code = code;
  }
}

export const isNetworkError = (err: unknown) => err instanceof IntervalsError && err.code === 'network';

/** Aktivität aus der API, nur die hier genutzten Felder. */
export interface IntervalsActivity {
  id: string;
  source?: string;
  file_type?: string | null;
  start_date_local?: string;
}

const invalidKey = () =>
  new IntervalsError('invalid-key', 'Der API-Key ist ungültig. Bitte prüfe, ob du ihn vollständig kopiert hast.');

export function loadApiKey() {
  try {
    return localStorage.getItem(STORAGE_KEY) || null;
  } catch {
    return null;
  }
}

export function saveApiKey(key: string) {
  localStorage.setItem(STORAGE_KEY, key);
}

export function clearApiKey() {
  localStorage.removeItem(STORAGE_KEY);
}

/** `read` liest den Inhalt; Abbrüche dabei gelten ebenfalls als Netzwerkfehler. */
async function request<T>(path: string, apiKey: string, read: (response: Response) => Promise<T>, timeoutMs = TIMEOUT_MS): Promise<T> {
  // Andere Zeichen kommen in Keys nicht vor und würden btoa scheitern lassen.
  if (!/^[\x21-\x7e]+$/.test(apiKey)) throw invalidKey();

  const networkError = () =>
    new IntervalsError('network', 'Intervals.icu ist nicht erreichbar. Bitte prüfe deine Internetverbindung.');

  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      headers: { Authorization: `Basic ${btoa(`API_KEY:${apiKey}`)}` },
      credentials: 'omit',
      cache: 'no-store',
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw networkError();
  }

  if (response.status === 401 || response.status === 403) throw invalidKey();
  if (response.status === 429) {
    throw new IntervalsError('rate-limit', 'Zu viele Anfragen an Intervals.icu. Bitte versuche es später erneut.');
  }
  if (!response.ok) {
    throw new IntervalsError('server', `Intervals.icu meldet einen Fehler (HTTP ${response.status}). Bitte versuche es später erneut.`);
  }
  try {
    return await read(response);
  } catch (err) {
    if (err instanceof SyntaxError) {
      throw new IntervalsError('server', 'Intervals.icu hat unerwartet geantwortet. Bitte versuche es später erneut.');
    }
    throw networkError();
  }
}

/** Prüft den Key mit einem kleinen Lesezugriff; wirft bei Misserfolg IntervalsError. */
export async function testConnection(apiKey: string) {
  // Athlet "0" steht für den Inhaber des Keys.
  await listActivities(apiKey, localDay(new Date()));
}

/** Aktivitäten ab `oldest` (JJJJ-MM-TT), neueste zuerst. */
export async function listActivities(apiKey: string, oldest: Day): Promise<IntervalsActivity[]> {
  return request(`/athlete/0/activities?oldest=${oldest}`, apiKey, (r) => r.json());
}

/** Lädt die Originaldatei einer Aktivität als FIT-Inhalt (ArrayBuffer). */
export async function downloadFit(apiKey: string, activityId: string): Promise<ArrayBuffer> {
  const path = `/activity/${encodeURIComponent(activityId)}/file`;
  const buffer = await request(path, apiKey, (r) => r.arrayBuffer(), DOWNLOAD_TIMEOUT_MS);
  const bytes = new Uint8Array(buffer);
  // Üblicherweise entpackt der Browser gzip selbst (Content-Encoding).
  const isGzip = bytes[0] === 0x1f && bytes[1] === 0x8b;
  const fit = isGzip
    ? await new Response(new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
    : buffer;
  if (String.fromCharCode(...new Uint8Array(fit).subarray(8, 12)) !== '.FIT') {
    throw new Error('Datei ist keine FIT-Datei.');
  }
  return fit;
}
