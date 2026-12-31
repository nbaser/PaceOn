// Spike S01: prüft mit dem eigenen Konto, was Intervals.icu tatsächlich liefert.
//   node scripts/intervals-check.mjs [Tage]      Standard: 365
// Braucht Node ab 22.18, weil es den TypeScript-Parser der App direkt lädt.
// Nur lesend. Der API-Key wird verdeckt abgefragt und nicht gespeichert,
// Aktivitätsdateien bleiben im Arbeitsspeicher. Die Ausgabe enthält bewusst
// weder Datum, Namen, IDs noch Positionen und kann ins Issue kopiert werden.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { parseFitBuffer } from '../src/parsing/fitParser.ts';

const BASE_URL = 'https://intervals.icu/api/v1';
const DAY = 86400e3;
const BRICK_GAP = 15 * 60e3;
const days = Number(process.argv[2] ?? 365);
if (!(days > 0)) throw new Error('Tage muss eine positive Zahl sein.');

async function askKey() {
  process.stdout.write('API-Key (Eingabe bleibt unsichtbar): ');
  const muted = new Writable({ write: (_chunk, _enc, done) => done() });
  const rl = createInterface({ input: process.stdin, output: muted, terminal: Boolean(process.stdin.isTTY) });
  rl.on('SIGINT', () => process.exit(130));
  const key = (await rl.question('')).trim();
  rl.close();
  console.log('\n');
  return key;
}

const key = await askKey();
const headers = { Authorization: `Basic ${Buffer.from(`API_KEY:${key}`).toString('base64')}` };

async function get(path) {
  const res = await fetch(`${BASE_URL}${path}`, { headers, signal: AbortSignal.timeout(60000) });
  if (res.status === 401 || res.status === 403) throw new Error('API-Key ungültig.');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res;
}

const count = (items) => {
  const n = {};
  for (const i of items) n[i ?? 'ohne Angabe'] = (n[i ?? 'ohne Angabe'] ?? 0) + 1;
  return Object.entries(n).map(([k, v]) => `${k}: ${v}`).join(', ') || 'keine';
};

/** Packt gzip aus und bestimmt das Format an den ersten Bytes. */
function unpack(bytes) {
  let buf = Buffer.from(bytes);
  const gzip = buf[0] === 0x1f && buf[1] === 0x8b;
  if (gzip) buf = gunzipSync(buf);
  let format = 'unbekannt';
  if (buf.toString('latin1', 8, 12) === '.FIT') format = 'FIT';
  else if (buf.toString('latin1', 0, 2) === 'PK') format = 'ZIP';
  else if (buf.toString('utf8', 0, 2000).includes('<TrainingCenterDatabase')) format = 'TCX';
  else if (buf.toString('utf8', 0, 2000).includes('<gpx')) format = 'GPX';
  return { buf, gzip, format };
}

async function summarize(buf) {
  const arrayBuffer = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const raw = await parseFitBuffer(arrayBuffer);
  return (raw.sessions ?? []).map((s) => {
    const laps = s.laps ?? [];
    const records = laps.flatMap((l) => l.records ?? []);
    const pct = (field) => (records.length ? Math.round((100 * records.filter((r) => r[field] != null).length) / records.length) : 0);
    const names = [...new Set(records.flatMap((r) => Object.keys(r)))].sort();
    return {
      sport: s.sport,
      // Nur Feldnamen und Abdeckung, keine Werte.
      recordFields: names.map((n) => `${n} ${pct(n)} %`).join(', ') || 'keine',
      sessionFields: Object.keys(s).filter((k) => s[k] != null && k !== 'laps').sort().join(', '),
      start: new Date(s.start_time).getTime(),
      text: `${records.length} Datenpunkte, ${laps.length} Runde(n), HF ${pct('heart_rate')} %, Leistung ${pct('power')} %, Kadenz ${pct('cadence')} %, Tempo ${Math.max(pct('speed'), pct('enhanced_speed'))} %, GPS ${pct('position_lat')} %`,
    };
  });
}

async function loadManualExports() {
  const result = [];
  for (const dir of ['zepp data', 'testdata']) {
    const path = fileURLToPath(new URL(`../${dir}/`, import.meta.url));
    if (!existsSync(path)) continue;
    for (const file of readdirSync(path).filter((f) => f.toLowerCase().endsWith('.fit'))) {
      try {
        result.push(...(await summarize(readFileSync(path + file))));
      } catch {
        console.log('! Eine manuell exportierte Datei war nicht lesbar.');
      }
    }
  }
  return result;
}

const oldest = new Date(Date.now() - days * DAY).toISOString().slice(0, 10);
const activities = await (await get(`/athlete/0/activities?oldest=${oldest}`)).json();
console.log(`Aktivitäten der letzten ${days} Tage: ${activities.length}`);
console.log(`Quellen:    ${count(activities.map((a) => a.source))}`);
console.log(`Sportarten: ${count(activities.map((a) => a.type))}`);
console.log(`Dateitypen: ${count(activities.map((a) => a.file_type))}\n`);

const startOf = (a) => new Date(a.start_date).getTime();
const usable = activities.filter((a) => a.source !== 'STRAVA' && a.start_date).sort((a, b) => startOf(b) - startOf(a));
const isRun = (a) => /run/i.test(a.type ?? '');
const isRide = (a) => /ride/i.test(a.type ?? '');

const manual = await loadManualExports();
// Einheiten mit manuellem Export bevorzugen, damit ein Vergleich möglich ist.
const hasManual = (a) => manual.some((m) => Math.abs(m.start - startOf(a)) <= 60e3);
const pick = (test) => usable.find((a) => test(a) && hasManual(a)) ?? usable.find(test);

let brick = null;
for (const run of usable.filter(isRun)) {
  const ride = usable.find((r) => {
    if (!isRide(r)) return false;
    const gap = startOf(run) - (startOf(r) + (r.elapsed_time ?? r.moving_time ?? 0) * 1000);
    return gap > -60e3 && gap <= BRICK_GAP;
  });
  if (ride) {
    brick = { ride, run };
    break;
  }
}

const samples = [
  ['Lauf', pick((a) => a.type === 'Run') ?? pick(isRun)],
  ['Radfahrt', pick(isRide)],
  ['Lauf drinnen', usable.find((a) => a.type === 'VirtualRun')],
  ['Krafttraining', usable.find((a) => a.type === 'WeightTraining')],
  ['Koppeleinheit, Rad', brick?.ride],
  ['Koppeleinheit, Lauf', brick?.run],
];

for (const [label, activity] of samples) {
  console.log(`== ${label}`);
  if (!activity) {
    console.log('  keine passende Aktivität gefunden\n');
    continue;
  }
  try {
    const res = await get(`/activity/${encodeURIComponent(activity.id)}/file`);
    const { buf, gzip, format } = unpack(await res.arrayBuffer());
    console.log(`  Quelle ${activity.source}, Format ${format}, gzip im Inhalt: ${gzip ? 'ja' : 'nein'}, Content-Encoding: ${res.headers.get('content-encoding') ?? 'keins'}`);
    if (format === 'FIT') {
      for (const s of await summarize(buf)) {
        console.log(`  Session ${s.sport}: ${s.text}`);
        console.log(`    Felder je Datenpunkt: ${s.recordFields}`);
        console.log(`    Felder der Session: ${s.sessionFields}`);
        const match = manual
          .filter((m) => m.sport === s.sport && Math.abs(m.start - s.start) <= 5 * 60e3)
          .sort((a, b) => Math.abs(a.start - s.start) - Math.abs(b.start - s.start))[0];
        console.log(match ? `    manueller Export: ${match.text}\n    Abweichung Startzeit: ${(s.start - match.start) / 1000} s` : '    kein manueller Export zum Vergleich vorhanden');
      }
    }
  } catch (err) {
    console.log(`  Fehler: ${err.message}`);
  }
  console.log();
}
