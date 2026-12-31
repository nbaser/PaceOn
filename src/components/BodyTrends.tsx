import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CartesianGrid, Line, LineChart, Tooltip, XAxis, YAxis } from 'recharts';
import type { AxisDomain } from 'recharts/types/util/types';
import type { BodyMeasurement, Day } from '../types';
import { C, Chart, Panel, Segmented, buttonStyle, errorText, fmtDate, inputStyle, labelStyle, primaryButtonStyle, shortDate, tipStyle } from './ui';
import { BODY_KEYS, latestValue, type BodyKey } from '../metrics/body';
import { addDays, daysBetween } from '../metrics/utils';

interface Series {
  label: string;
  unit: 'kg' | '%';
  color: string;
  min: number;
  max: number;
}

// Farben auf Unterscheidbarkeit bei Farbfehlsichtigkeit geprüft, in dieser Reihenfolge.
const SERIES: Record<BodyKey, Series> = {
  weightKg: { label: 'Gewicht', unit: 'kg', color: '#9b6bff', min: 20, max: 400 },
  fatPct: { label: 'Körperfett', unit: '%', color: '#d9822b', min: 1, max: 99 },
  musclePct: { label: 'Muskelanteil', unit: '%', color: '#c93f6e', min: 1, max: 99 },
  waterPct: { label: 'Wasseranteil', unit: '%', color: '#1fa3b8', min: 1, max: 99 },
};
const PERIODS: [number, string][] = [
  [90, '3 Monate'],
  [365, '1 Jahr'],
  [0, 'Alles'],
];

// Runde Achsenenden mit etwas Luft
const KG_DOMAIN: AxisDomain = [(min: number) => Math.floor(min - 0.5), (max: number) => Math.ceil(max + 0.5)];
const PERCENT_DOMAIN: AxisDomain = [(min: number) => Math.floor((min - 1) / 10) * 10, (max: number) => Math.ceil((max + 1) / 10) * 10];

const number = (v: number) => v.toLocaleString('de-DE', { maximumFractionDigits: 1 });
const signed = (v: number) => {
  const rounded = Math.round(v * 10) / 10;
  return `${rounded > 0 ? '+' : rounded < 0 ? '−' : '±'}${number(Math.abs(rounded))}`;
};

interface MeasurementDialogProps {
  measurements: BodyMeasurement[];
  today: Day;
  onSave: (measurement: BodyMeasurement) => Promise<void>;
  onDelete: (date: Day) => Promise<void>;
  onClose: () => void;
}

/** Neue Messung eintragen. Ein Tag mit Eintrag zeigt dessen Werte zum Ändern oder Löschen. */
function MeasurementDialog({ measurements, today, onSave, onDelete, onClose }: MeasurementDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const weightRef = useRef<HTMLInputElement>(null);
  const [date, setDate] = useState(today);
  const [draft, setDraft] = useState<Partial<Record<BodyKey, string>>>({});
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const existing = measurements.find((m) => m.date === date);
  const textOf = (key: BodyKey) => draft[key] ?? existing?.[key]?.toString() ?? '';

  useEffect(() => {
    if (ref.current && !ref.current.open) ref.current.showModal();
    weightRef.current?.focus(); // sonst liegt der Fokus auf dem Datum
  }, []);

  const run = async (action: () => Promise<void>) => {
    try {
      await action();
      ref.current?.close();
    } catch (err) {
      setError(`Nicht gespeichert: ${errorText(err)}`);
    }
  };

  const save = (event: FormEvent) => {
    event.preventDefault();
    const valueOf = (key: BodyKey) => (textOf(key) === '' ? null : Number(textOf(key)));
    if (BODY_KEYS.every((key) => valueOf(key) === null)) {
      setError('Nicht gespeichert: Trage mindestens einen Wert ein.');
      return;
    }
    run(() =>
      onSave({ date, weightKg: valueOf('weightKg'), fatPct: valueOf('fatPct'), musclePct: valueOf('musclePct'), waterPct: valueOf('waterPct') })
    );
  };

  return (
    <dialog ref={ref} className="dialog" aria-labelledby="body-title" onClose={onClose}>
      <h2 id="body-title" style={{ margin: '0 0 14px', fontSize: 20, fontWeight: 800 }}>
        Körperwerte eintragen
      </h2>
      <form onSubmit={save}>
        <label style={labelStyle} htmlFor="body-date">
          Datum
        </label>
        <input
          id="body-date"
          type="date"
          required
          max={today}
          value={date}
          onChange={(e) => {
            setDate(e.target.value);
            setConfirming(false);
          }}
          style={{ ...inputStyle, width: 160 }}
        />
        <div style={{ minHeight: 18, margin: '6px 0 10px', fontSize: 12, color: C.sub }}>
          {existing ? 'Für diesen Tag gibt es schon Werte. Speichern überschreibt sie.' : 'Für frühere Messungen wählst du hier den Tag.'}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 14, marginBottom: 16 }}>
          {BODY_KEYS.map((key) => (
            <div key={key}>
              <label style={labelStyle} htmlFor={`body-${key}`}>
                {SERIES[key].label} ({SERIES[key].unit})
              </label>
              <input
                id={`body-${key}`}
                type="number"
                inputMode="decimal"
                step="any"
                min={SERIES[key].min}
                max={SERIES[key].max}
                ref={key === 'weightKg' ? weightRef : undefined}
                value={textOf(key)}
                onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
                style={{ ...inputStyle, width: '100%' }}
              />
            </div>
          ))}
        </div>
        {error && (
          <div role="alert" style={{ color: C.warn, fontSize: 13, marginBottom: 12 }}>
            {error}
          </div>
        )}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <button type="submit" style={primaryButtonStyle}>
            Speichern
          </button>
          <button type="button" onClick={() => ref.current?.close()} style={buttonStyle}>
            Abbrechen
          </button>
          {existing && (
            <button
              type="button"
              onClick={() => (confirming ? run(() => onDelete(date)) : setConfirming(true))}
              style={{ ...buttonStyle, marginLeft: 'auto', color: C.warn, ...(confirming && { borderColor: C.warn }) }}
            >
              {confirming ? 'Wirklich löschen?' : 'Eintrag löschen'}
            </button>
          )}
        </div>
      </form>
    </dialog>
  );
}

type BodyTrendsProps = Omit<MeasurementDialogProps, 'onClose'>;

/** Gewicht, Körperfett, Muskel- und Wasseranteil im Verlauf, je eine Linie. */
export default function BodyTrends({ measurements, today, onSave, onDelete }: BodyTrendsProps) {
  const [days, setDays] = useState(90);
  const [adding, setAdding] = useState(false);

  const since = days ? addDays(today, -days + 1) : '';
  const save = async (measurement: BodyMeasurement) => {
    await onSave(measurement);
    // Liegt der Eintrag vor dem gewählten Zeitraum, wäre er sonst nicht zu sehen.
    if (measurement.date < since) setDays(measurement.date >= addDays(today, -364) ? 365 : 0);
  };
  const visible = measurements.filter((m) => m.date >= since);
  const first = visible[0]?.date;
  const data = visible.map((m) => ({ ...m, x: daysBetween(first, m.date) }));
  const shown = BODY_KEYS.flatMap((key) => {
    const latest = latestValue(visible, key);
    return latest ? [{ key, latest, ...SERIES[key] }] : [];
  });
  const has = (unit: Series['unit']) => shown.some((s) => s.unit === unit);

  return (
    <Panel
      title="Körperwerte"
      note="Gewicht in kg an der linken Achse, Anteile in % an der rechten. Unter jedem Wert steht die Änderung im gewählten Zeitraum. Mit + trägst du neue Werte ein oder änderst die eines früheren Tages."
      right={
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
          {measurements.length > 0 && <Segmented label="Zeitraum" options={PERIODS} value={days} onChange={setDays} />}
          <button
            type="button"
            aria-label="Körperwerte eintragen"
            title="Körperwerte eintragen"
            onClick={() => setAdding(true)}
            style={{ ...primaryButtonStyle, width: 38, height: 38, padding: 0, fontSize: 22, lineHeight: 1 }}
          >
            +
          </button>
        </div>
      }
    >
      {adding && <MeasurementDialog measurements={measurements} today={today} onSave={save} onDelete={onDelete} onClose={() => setAdding(false)} />}
      {shown.length === 0 ? (
        <div style={{ fontSize: 13, color: C.sub }}>
          {measurements.length ? 'Keine Werte in diesem Zeitraum.' : 'Noch keine Werte. Trage mit + deine erste Messung ein.'}
        </div>
      ) : (
        <>
          <dl style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))', gap: '12px 16px', margin: '0 0 14px' }}>
            {shown.map(({ key, label, unit, color, latest }) => (
              <div key={key}>
                <dt style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: C.sub }}>
                  <span style={{ width: 14, height: 3, borderRadius: 2, background: color }} />
                  {label}
                </dt>
                <dd style={{ margin: '3px 0 0', fontSize: 20, fontWeight: 700 }}>
                  {number(latest.value)} {unit}
                  <span style={{ display: 'block', marginTop: 2, fontSize: 11.5, fontWeight: 500, color: C.sub }}>
                    {latest.change != null && `${signed(latest.change)} ${unit === '%' ? 'Punkte' : unit} · `}
                    {fmtDate(latest.date)}
                  </span>
                </dd>
              </div>
            ))}
          </dl>
          <Chart height={240}>
            <LineChart data={data} margin={{ top: 8, right: has('%') ? 0 : 14, left: has('kg') ? -8 : 14, bottom: 0 }}>
              <CartesianGrid stroke={C.grid} vertical={false} />
              <XAxis
                dataKey="x"
                type="number"
                domain={['dataMin', 'dataMax']}
                allowDecimals={false}
                tickFormatter={(x: number) => shortDate(addDays(first, x))}
                tick={{ fontSize: 11, fill: C.sub }}
              />
              {has('kg') && <YAxis yAxisId="kg" domain={KG_DOMAIN} tickFormatter={number} unit=" kg" width={68} tick={{ fontSize: 11, fill: C.sub }} />}
              {has('%') && <YAxis yAxisId="%" orientation="right" domain={PERCENT_DOMAIN} tickFormatter={number} unit=" %" width={52} tick={{ fontSize: 11, fill: C.sub }} />}
              <Tooltip
                contentStyle={tipStyle}
                labelFormatter={(_x, payload) => fmtDate(payload?.[0]?.payload.date)}
                formatter={(v: number, name: string, item: { dataKey?: unknown }) => [`${number(v)} ${SERIES[item.dataKey as BodyKey].unit}`, name]}
              />
              {shown.map(({ key, label, unit, color }) => (
                <Line key={key} yAxisId={unit} dataKey={key} name={label} stroke={color} strokeWidth={key === 'weightKg' ? 3 : 2} dot={{ r: 4, fill: color, stroke: 'none' }} connectNulls isAnimationActive={false} />
              ))}
            </LineChart>
          </Chart>
        </>
      )}
    </Panel>
  );
}
