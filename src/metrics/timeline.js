// Zeitreihe einer Einheit für die Diagramme der Detailansicht.

const MAX_POINTS = 500;
const PACE_SMOOTHING_SEC = 20;
const MIN_MOVING_SPEED = 0.5; // m/s; darunter ist Pace nicht sinnvoll

function smoothSpeed(records) {
  const half = PACE_SMOOTHING_SEC / 2;
  let from = 0;
  let to = 0;
  let sum = 0;
  let count = 0;
  return records.map((r) => {
    while (to < records.length && records[to].t <= r.t + half) {
      if (records[to].speedMs != null) {
        sum += records[to].speedMs;
        count += 1;
      }
      to += 1;
    }
    while (records[from].t < r.t - half) {
      if (records[from].speedMs != null) {
        sum -= records[from].speedMs;
        count -= 1;
      }
      from += 1;
    }
    return r.speedMs == null || !count ? null : sum / count;
  });
}

/** Häufigster Abstand zwischen zwei Datenpunkten (Median), mindestens 1 Sekunde. */
function typicalInterval(records) {
  const gaps = records.slice(1).map((r, i) => r.t - records[i].t).sort((a, b) => a - b);
  return Math.max(1, gaps[Math.floor(gaps.length / 2)] ?? 1);
}

/**
 * Fasst die Messpunkte zu höchstens 500 gleich langen Abschnitten zusammen.
 * Abschnitte ohne Messwert (Pause, Sensorausfall) bleiben null, damit das
 * Diagramm eine Lücke statt einer 0 zeigt.
 */
export function buildTimeline(records) {
  if (!records?.length) return [];
  const duration = records[records.length - 1].t + 1;
  const width = Math.max(Math.ceil(duration / MAX_POINTS), typicalInterval(records));
  const speeds = smoothSpeed(records);
  const buckets = Array.from({ length: Math.ceil(duration / width) }, () => ({}));

  const collect = (bucket, key, value) => {
    if (value == null) return;
    const entry = (bucket[key] ??= { sum: 0, n: 0 });
    entry.sum += value;
    entry.n += 1;
  };
  records.forEach((r, i) => {
    const bucket = buckets[Math.floor(r.t / width)];
    if (!bucket) return; // Messpunkt vor dem Start
    collect(bucket, 'hr', r.heartRate || null);
    collect(bucket, 'altitude', r.altitude);
    collect(bucket, 'power', r.power);
    collect(bucket, 'speed', speeds[i]);
    collect(bucket, 'cadence', r.cadence || null);
    collect(bucket, 'stepLength', r.stepLengthMm ?? null);
    // Kein Mittelwert: Position muss auf der Strecke liegen. 0/0 heißt „kein GPS“.
    if (r.lat && r.lng) Object.assign(bucket, { lat: r.lat, lng: r.lng });
  });

  const avg = (entry) => (entry ? entry.sum / entry.n : null);
  return buckets.map((b, i) => {
    const speed = avg(b.speed);
    return {
      t: i * width,
      hr: avg(b.hr),
      altitude: avg(b.altitude),
      power: avg(b.power),
      cadence: b.cadence ? avg(b.cadence) * 2 : null, // Uhr zählt nur ein Bein
      stepLength: b.stepLength ? avg(b.stepLength) / 1000 : null,
      lat: b.lat ?? null,
      lng: b.lng ?? null,
      pace: speed != null && speed >= MIN_MOVING_SPEED ? 1000 / speed / 60 : null,
    };
  });
}
