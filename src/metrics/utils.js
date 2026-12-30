// Kleine mathematische Helfer, die von mehreren Metrik-Modulen genutzt werden.

export function mean(values) {
  if (!values || !values.length) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

export function round1(n) {
  return n == null ? null : Math.round(n * 10) / 10;
}

export function round2(n) {
  return n == null ? null : Math.round(n * 100) / 100;
}

const pad = (n) => String(n).padStart(2, '0');

/** Lokaler Kalendertag als JJJJ-MM-TT (nicht der UTC-Tag). */
export function localDay(value) {
  const d = new Date(value);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Rechnet mit reinen Kalendertagen, daher unabhängig von der Zeitumstellung. */
export function addDays(day, n) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Anzahl Tage von `from` bis `to`. */
export function daysBetween(from, to) {
  return Math.round((new Date(`${to}T00:00:00Z`) - new Date(`${from}T00:00:00Z`)) / 86400000);
}
