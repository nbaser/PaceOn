// Strecke als Linie, ohne Kartendienst.

/**
 * Rechnet GPS-Punkte der Zeitreihe in Bildkoordinaten um. Längengrade liegen
 * weiter nördlich enger zusammen, daher die Korrektur über den Breitengrad.
 * null ohne brauchbares GPS (Indoor).
 */
export function projectRoute(timeline, width, height, padding = 14) {
  const located = timeline.filter((p) => p.lat != null && p.lng != null);
  if (located.length < 2) return null;
  const lats = located.map((p) => p.lat);
  const lngs = located.map((p) => p.lng);
  const [minLat, maxLat] = [Math.min(...lats), Math.max(...lats)];
  const [minLng, maxLng] = [Math.min(...lngs), Math.max(...lngs)];
  const squeeze = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180);
  const spanX = (maxLng - minLng) * squeeze;
  const spanY = maxLat - minLat;
  if (!spanX && !spanY) return null;
  const scale = Math.min(spanX ? (width - 2 * padding) / spanX : Infinity, spanY ? (height - 2 * padding) / spanY : Infinity);
  const left = (width - spanX * scale) / 2;
  const top = (height - spanY * scale) / 2;
  return timeline.map((p) =>
    p.lat == null || p.lng == null
      ? null
      : { t: p.t, x: left + (p.lng - minLng) * squeeze * scale, y: top + (maxLat - p.lat) * scale }
  );
}
