// Gemeinsame Design-Bausteine im Stil "Aurora Glass": dunkler Grund mit
// Lichtflächen (index.css), halbtransparente Karten, Lila als leuchtender Akzent.

import { useLayoutEffect, useRef, useState } from 'react';
import { ResponsiveContainer } from 'recharts';

const VIOLET = '#9b6bff';
const TURQUOISE = '#1fa3b8';
const AMBER = '#d9822b';

export const C = {
  panel: 'rgba(255,255,255,0.065)',
  field: 'rgba(0,0,0,0.28)',
  popover: 'rgba(29,22,48,0.94)',
  ink: '#f4f0ff',
  sub: '#b5abcf',
  line: 'rgba(255,255,255,0.14)',
  grid: 'rgba(255,255,255,0.08)',
  accent: VIOLET,
  accentText: '#c4b2ff',
  accentDim: '#7b66b8',
  amber: AMBER,
  load: 'rgba(190,175,230,0.3)', // neutrale Balken hinter den Linien
  good: '#6fd3b0',
  warn: '#ff8095',
  // Feste Farbe je Sportart bzw. Kennzahl
  cyc: VIOLET,
  run: TURQUOISE,
  brick: AMBER,
  fitness: VIOLET,
  fatigue: TURQUOISE,
  form: AMBER,
};

// Eine Farbe, von dunkel (locker) nach hell (intensiv)
export const ZONE_COLORS = ['#4b3a7d', '#6549ad', '#8460dc', '#a98bff', '#ddd0ff'];
export const ZONE_LABELS = ['Z1 Erholung', 'Z2 Grundlage', 'Z3 Tempo', 'Z4 Schwelle', 'Z5 VO2max'];

const glass = {
  background: C.panel,
  border: `1px solid ${C.line}`,
  borderRadius: 20,
  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.12), 0 12px 40px rgba(0,0,0,0.35)',
};

const heroGlow = {
  borderColor: 'rgba(170,125,255,0.5)',
  background: 'linear-gradient(120deg, rgba(124,77,255,0.34), rgba(124,77,255,0.1))',
  boxShadow: `${glass.boxShadow}, 0 0 34px rgba(145,90,255,0.28)`,
};

export const activeGlow = {
  background: 'linear-gradient(135deg, #7440f5, #964aff)',
  color: '#fff',
  boxShadow: '0 0 24px rgba(145,90,255,0.55)',
};

export const buttonStyle = {
  background: C.panel,
  border: `1px solid ${C.line}`,
  borderRadius: 12,
  color: C.ink,
  padding: '9px 16px',
  cursor: 'pointer',
  fontSize: 13,
  fontWeight: 600,
};

export const primaryButtonStyle = { ...buttonStyle, ...activeGlow, borderColor: 'transparent', fontWeight: 700 };

export const inputStyle = {
  background: C.field,
  border: `1px solid ${C.line}`,
  borderRadius: 10,
  color: C.ink,
  padding: '8px 10px',
  fontSize: 14,
};

export const tipStyle = {
  background: C.popover,
  border: `1px solid ${C.line}`,
  borderRadius: 12,
  fontSize: 12.5,
  color: C.ink,
  padding: '8px 10px',
  boxShadow: '0 8px 24px rgba(0,0,0,0.45)',
};

export function fmtPace(p) {
  if (p == null) return '–';
  return fmtTime(p * 60);
}

/** Sekunden -> m:ss bzw. h:mm:ss */
export function fmtTime(sec) {
  const total = Math.round(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

export function shortDate(d) {
  if (!d) return '–';
  return `${d.slice(8, 10)}.${d.slice(5, 7)}.`;
}

/** JJJJ-MM-TT -> TT.MM.JJJJ */
export function fmtDate(d) {
  return d ? `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}` : '–';
}

export function fmtDateTime(iso) {
  return `${new Date(iso).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })} Uhr`;
}

export function fmtDuration(min) {
  const total = Math.round(min);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')} h`;
}

const METHOD_LABELS = { TSS: 'aus Leistung', hrTSS: 'aus Herzfrequenz' };

/** Belastung einer Einheit samt Berechnungsmethode. */
export function fmtLoad({ loadValue, loadMethod }) {
  if (loadValue == null) return 'keine Belastung berechenbar';
  return `${loadValue} Punkte (${METHOD_LABELS[loadMethod]})`;
}

export const SPORT_COLORS = { cycling: C.cyc, running: C.run };
const SPORT_LABELS = { cycling: 'Rad', running: 'Lauf', training: 'Training', swimming: 'Schwimmen', walking: 'Gehen', hiking: 'Wandern' };
export const sportLabel = (sport) => SPORT_LABELS[sport] ?? 'Andere Sportart';

const INFO_POPOVER_WIDTH = 200;

/** Kleines "i"-Icon, das per Klick einen Infotext daneben einblendet. */
export function InfoIcon({ text }) {
  const [open, setOpen] = useState(false);
  const [left, setLeft] = useState(0);
  const wrapRef = useRef(null);

  useLayoutEffect(() => {
    if (!open || !wrapRef.current) return;
    const rect = wrapRef.current.getBoundingClientRect();
    // Rechtsbündig zum Icon, aber nie über den Fensterrand hinaus
    setLeft(Math.max(8, rect.right - INFO_POPOVER_WIDTH) - rect.left);
  }, [open]);

  if (!text) return null;
  return (
    <span ref={wrapRef} style={{ position: 'relative', display: 'inline-flex', flexShrink: 0 }}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        aria-label="Info"
        style={{
          width: 15,
          height: 15,
          borderRadius: '50%',
          border: `1px solid ${C.sub}`,
          background: 'transparent',
          color: C.sub,
          fontSize: 9.5,
          fontWeight: 700,
          lineHeight: '13px',
          padding: 0,
          cursor: 'pointer',
        }}
      >
        i
      </button>
      {open && (
        <div
          style={{
            position: 'absolute',
            top: 20,
            left,
            zIndex: 20,
            width: INFO_POPOVER_WIDTH,
            background: C.popover,
            backdropFilter: 'blur(14px)',
            border: `1px solid ${C.line}`,
            borderRadius: 12,
            padding: '8px 10px',
            fontSize: 11.5,
            color: C.ink,
            lineHeight: 1.4,
            boxShadow: '0 6px 18px rgba(0,0,0,0.35)',
          }}
        >
          {text}
        </div>
      )}
    </span>
  );
}

/** `accent` färbt den Leuchtpunkt, `hero` hebt die wichtigste Kachel hervor. */
export function Stat({ label, value, unit, hint, accent, info, hero = false, warn = false }) {
  return (
    <div style={{ ...glass, ...(hero && heroGlow), padding: '16px 18px', flex: 1, minWidth: 130, position: 'relative' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 6, marginBottom: 6 }}>
        <div style={{ fontSize: 12.5, color: C.sub, fontWeight: 600 }}>
          {accent && (
            <span
              style={{
                display: 'inline-block',
                width: 8,
                height: 8,
                marginRight: 7,
                borderRadius: '50%',
                background: accent,
                boxShadow: `0 0 10px ${accent}`,
              }}
            />
          )}
          {label}
        </div>
        <InfoIcon text={info} />
      </div>
      <div style={{ fontSize: 28, fontWeight: 700, color: C.ink, lineHeight: 1, textShadow: hero ? '0 0 22px rgba(165,115,255,0.9)' : 'none' }}>
        {value ?? '–'}
        <span style={{ fontSize: 14, fontWeight: 600, color: C.sub, marginLeft: 3 }}>{unit}</span>
      </div>
      {hint && <div style={{ fontSize: 11.5, color: warn ? C.warn : C.sub, marginTop: 6 }}>{hint}</div>}
    </div>
  );
}

/** Diagrammfläche: volle Breite, mindestens `height` hoch. Im Raster wächst sie mit der Zeile. */
export const Chart = ({ height, children }) => (
  <div style={{ position: 'relative', flex: `1 0 ${height}px`, minHeight: height }}>
    <div style={{ position: 'absolute', inset: 0 }}>
      <ResponsiveContainer width="100%" height="100%">
        {children}
      </ResponsiveContainer>
    </div>
  </div>
);

/** `size` gewichtet zwei Panels in einer Zeile des Rasters: 'major' (60 %) neben 'minor' (40 %). */
export function Panel({ title, note, children, right, size = '' }) {
  return (
    <div className={`panel ${size}`} style={glass}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: '4px 16px', marginBottom: 4 }}>
        <h3 style={{ margin: 0, fontSize: 16, color: C.ink, fontWeight: 700 }}>{title}</h3>
        {right}
      </div>
      {note && <div style={{ fontSize: 12.5, color: C.sub, marginBottom: 14, maxWidth: 620 }}>{note}</div>}
      {children}
    </div>
  );
}

export function ZoneBar({ seconds, showLegend = true }) {
  const total = seconds.reduce((a, b) => a + b, 0) || 1;
  return (
    <div>
      <div style={{ display: 'flex', gap: 2, height: 20 }}>
        {seconds.map(
          (s, i) =>
            s > 0 && (
              <div
                key={i}
                title={`${ZONE_LABELS[i]}: ${Math.round((s / total) * 100)}%`}
                style={{
                  flex: `${s} 0 0`,
                  borderRadius: 4,
                  background: ZONE_COLORS[i],
                  boxShadow: i >= 3 ? `0 0 12px ${ZONE_COLORS[i]}80` : 'none',
                }}
              />
            )
        )}
      </div>
      {showLegend && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 14px', marginTop: 8 }}>
          {seconds.map((s, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: C.sub }}>
              <span style={{ width: 10, height: 10, borderRadius: 3, background: ZONE_COLORS[i], display: 'inline-block' }} />
              {ZONE_LABELS[i]} · {Math.round((s / total) * 100)}%
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Umschalter für wenige, sich ausschließende Optionen: [[wert, text], …] */
export function Segmented({ label, options, value, onChange }) {
  return (
    <div role="group" aria-label={label} style={{ display: 'flex', flexWrap: 'wrap', gap: 2, padding: 3, background: C.field, border: `1px solid ${C.line}`, borderRadius: 12 }}>
      {options.map(([key, text]) => (
        <button
          key={key}
          type="button"
          aria-pressed={key === value}
          onClick={() => onChange(key)}
          style={{
            border: 'none',
            borderRadius: 9,
            padding: '6px 11px',
            cursor: 'pointer',
            fontSize: 12.5,
            fontWeight: 600,
            background: key === value ? 'rgba(155,107,255,0.4)' : 'transparent',
            color: key === value ? C.ink : C.sub,
          }}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

/** Einmalige, geteilte Legende für eine Liste von ZoneBar-Zeilen (Zonenfarben ändern sich nicht pro Einheit). */
export function ZoneLegend() {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 14px', marginBottom: 14, fontSize: 11, color: C.sub }}>
      {ZONE_LABELS.map((label, i) => (
        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <span style={{ width: 10, height: 10, borderRadius: 3, background: ZONE_COLORS[i], display: 'inline-block' }} />
          {label}
        </div>
      ))}
    </div>
  );
}

export const Legend = ({ c, t }) => (
  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
    <span style={{ width: 14, height: 3, borderRadius: 2, background: c, display: 'inline-block' }} />
    {t}
  </span>
);

export function MiniSport({ label, n, tss, hrs, km, color, info }) {
  return (
    <div style={{ flex: 1, borderRadius: 14, background: 'rgba(255,255,255,0.03)', border: `1px solid ${C.line}`, padding: 14, borderLeft: `3px solid ${color}`, position: 'relative' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 6, marginBottom: 8 }}>
        <div style={{ fontWeight: 700, color: C.ink }}>{label}</div>
        <InfoIcon text={info} />
      </div>
      <div style={{ fontSize: 12.5, color: C.sub, lineHeight: 1.8 }}>
        <div>{n} Einheiten</div>
        <div>{Math.round(tss)} Punkte gesamt</div>
        <div>
          {hrs.toFixed(1)} h · {km.toFixed(1)} km
        </div>
      </div>
    </div>
  );
}

export const Empty = ({ t }) => <div style={{ padding: 40, textAlign: 'center', color: C.sub }}>{t}</div>;
