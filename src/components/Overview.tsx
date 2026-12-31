import { useState } from 'react';
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ReferenceLine, Cell, ComposedChart, Area, PieChart, Pie,
} from 'recharts';
import type { BodyMeasurement, DailyLoad, Day, DerivedSession, PmcDay } from '../types';
import { C, Chart, Stat, Panel, Legend, MiniSport, SPORT_COLORS, tipStyle, shortDate, fmtLoad, Empty } from './ui';
import BodyTrends from './BodyTrends';
import IntensityOverview from './IntensityOverview';
import LatestRoute from './LatestRoute';
import LoadOutlook from './LoadOutlook';
import PeriodOverview from './PeriodOverview';
import { groupBricks } from '../metrics/brick';
import { MIN_CTL_HISTORY_DAYS } from '../metrics/load';

const SPORT_ICONS: Record<string, string> = { cycling: ' 🚲', running: ' 🏃', strength: ' 🏋️' };
const DEFAULT_RANGE_DAYS = 10;
const MIN_RANGE_DAYS = 7;
const MAX_RANGE_DAYS = 180;

interface OverviewProps {
  sessions: DerivedSession[];
  pmc: PmcDay[];
  dailyLoad: DailyLoad;
  measurements: BodyMeasurement[];
  today: Day;
  onOpenSession: (id: number) => void;
  onSaveMeasurement: (measurement: BodyMeasurement) => Promise<void>;
  onDeleteMeasurement: (date: Day) => Promise<void>;
}

export default function Overview({
  sessions, pmc, dailyLoad, measurements, today, onOpenSession, onSaveMeasurement, onDeleteMeasurement,
}: OverviewProps) {
  const [rangeDays, setRangeDays] = useState(DEFAULT_RANGE_DAYS);

  const bodyTrends = <BodyTrends measurements={measurements} today={today} onSave={onSaveMeasurement} onDelete={onDeleteMeasurement} />;

  if (!sessions.length) {
    return (
      <>
        <Empty t="Noch keine Einheiten importiert. Verbinde Intervals.icu in den Einstellungen oder ziehe FIT-Dateien ins Fenster." />
        {bodyTrends}
      </>
    );
  }

  const last = pmc[pmc.length - 1] || { ctl: 0, atl: 0, tsb: 0 };
  const totTss = sessions.reduce((a, s) => a + (s.loadValue || 0), 0);
  const totHrs = sessions.reduce((a, s) => a + s.durationMin, 0) / 60;
  const brickGroups = groupBricks(sessions);
  const inBrick = new Set(brickGroups.flat());
  const cyc = sessions.filter((s) => s.sport === 'cycling' && !inBrick.has(s));
  const run = sessions.filter((s) => s.sport === 'running' && !inBrick.has(s));
  const strength = sessions.filter((s) => s.sport === 'strength');
  const brick = {
    n: brickGroups.length,
    tss: brickGroups.reduce((a, g) => a + g.reduce((b, s) => b + (s.loadValue || 0), 0), 0),
    hrs: brickGroups.reduce((a, g) => a + g.reduce((b, s) => b + s.durationMin, 0), 0) / 60,
    km: brickGroups.reduce((a, g) => a + g.reduce((b, s) => b + (s.distanceKm || 0), 0), 0),
  };

  const yearCutoff = new Date();
  yearCutoff.setDate(yearCutoff.getDate() - 365);
  const withinLastYear = (day: Day) => new Date(day) >= yearCutoff;

  const distribution = [
    { name: 'Rennrad', value: cyc.filter((s) => withinLastYear(s.date)).length, color: C.cyc },
    { name: 'Laufen', value: run.filter((s) => withinLastYear(s.date)).length, color: C.run },
    { name: 'Brick', value: brickGroups.filter((g) => withinLastYear(g[0].date)).length, color: C.brick },
    { name: 'Kraft', value: strength.filter((s) => withinLastYear(s.date)).length, color: C.strength },
  ].filter((d) => d.value > 0);

  const tsbState =
    last.tsb < -30 ? 'Stark ermüdet'
    : last.tsb < -10 ? 'Produktive Belastung'
    : last.tsb < 5 ? 'Frisch'
    : 'Sehr frisch / Formspitze';

  const maxRangeDays = Math.max(MIN_RANGE_DAYS, Math.min(MAX_RANGE_DAYS, pmc.length));
  const clampedRangeDays = Math.min(rangeDays, maxRangeDays);
  const loadByDay = pmc.slice(-clampedRangeDays).map((d) => ({ ...d, d: shortDate(d.date) }));

  return (
    <div>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 18 }}>
        <Stat
          label="Fitness (CTL)"
          value={last.ctl}
          hint={
            pmc.length < MIN_CTL_HISTORY_DAYS
              ? `Noch nicht belastbar: erst ${pmc.length} von ${MIN_CTL_HISTORY_DAYS} Tagen Historie`
              : '42-Tage-Belastung – dein Formaufbau'
          }
          accent={C.fitness}
          hero
          info="Chronic Training Load – gleitender 42-Tage-Schnitt deiner Trainingsbelastung. Steigt stetig, wenn du dein aerobes Fundament ausbaust."
        />
        <Stat
          label="Ermüdung (ATL)"
          value={last.atl}
          hint="7-Tage-Belastung – akute Last"
          accent={C.fatigue}
          info="Acute Training Load – gleitender 7-Tage-Schnitt deiner Belastung. Zeigt die kurzfristige, akute Ermüdung."
        />
        <Stat
          label="Form (TSB)"
          value={last.tsb}
          hint={tsbState}
          warn={last.tsb < -30}
          accent={C.form}
          info="Training Stress Balance = CTL − ATL. Negative Werte bedeuten produktive Belastung, stark negative Werte ein Übertrainings-Risiko."
        />
        <Stat
          label="Gesamt-Load"
          value={Math.round(totTss)}
          unit="Punkte"
          hint={`${sessions.length} Einheiten · ${totHrs.toFixed(1)} h`}
          info="Summe über alle Einheiten. 100 Punkte entsprechen einer Stunde an der Schwelle – beim Rad aus der Leistung (TSS), bei Läufen, Krafttraining und Fahrten ohne Leistungsmesser aus der Herzfrequenz (hrTSS)."
        />
      </div>

      <div className="charts">
        <Panel
          size="major"
          title="Fitness · Ermüdung · Form"
          note="Der Kern der Belastungssteuerung. CTL (Fitness) soll beim Grundlagenaufbau stetig steigen, ohne dass ATL (Ermüdung) dauerhaft davonrennt. TSB unter 0 heißt: du trainierst produktiv – zu tief und zu lang ist aber ein Übertrainings-Warnsignal."
          right={
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 200 }}>
              <span style={{ fontSize: 12, color: C.sub, whiteSpace: 'nowrap' }}>
              Zeitraum: {clampedRangeDays} Tage
              </span>
              <input
                type="range"
                min={MIN_RANGE_DAYS}
                max={maxRangeDays}
                value={clampedRangeDays}
                onChange={(e) => setRangeDays(Number(e.target.value))}
                style={{ width: 140, accentColor: C.accent }}
              />
            </div>
          }
        >
          <Chart height={260}>
            <ComposedChart data={loadByDay} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
              <defs>
                <linearGradient id="fitness-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={C.fitness} stopOpacity={0.38} />
                  <stop offset="100%" stopColor={C.fitness} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke={C.grid} vertical={false} />
              <XAxis dataKey="d" tick={{ fontSize: 11, fill: C.sub }} interval="preserveStartEnd" />
              <YAxis tick={{ fontSize: 11, fill: C.sub }} />
              <Tooltip contentStyle={tipStyle} />
              <ReferenceLine y={0} stroke={C.sub} strokeDasharray="3 3" />
              <Area className="glow" dataKey="ctl" name="Fitness (CTL)" stroke={C.fitness} strokeWidth={3} fill="url(#fitness-fill)" dot={false} />
              <Line dataKey="atl" name="Ermüdung (ATL)" stroke={C.fatigue} strokeWidth={2} dot={false} />
              <Line dataKey="tsb" name="Form (TSB)" stroke={C.form} strokeWidth={2} dot={false} />
            </ComposedChart>
          </Chart>
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginTop: 6, fontSize: 11.5, color: C.sub }}>
            <Legend c={C.fitness} t="Fitness (CTL)" />
            <Legend c={C.fatigue} t="Ermüdung (ATL)" />
            <Legend c={C.form} t="Form (TSB)" />
          </div>
        </Panel>

        <LatestRoute sessions={sessions} onOpen={onOpenSession} />
      </div>

      <LoadOutlook dailyLoad={dailyLoad} pmc={pmc} today={today} />

      {bodyTrends}

      <div className="charts">
        <PeriodOverview sessions={sessions} dailyLoad={dailyLoad} today={today} />

        <IntensityOverview sessions={sessions} today={today} />

        <Panel title="Sportart-Verteilung" note="Anzahl Einheiten der letzten 365 Tage, aufgeteilt nach Sportart. Brick zählt Rad und Lauf als eine Einheit.">
          <Chart height={170}>
            <PieChart>
              <Pie data={distribution} dataKey="value" nameKey="name" innerRadius={48} outerRadius={72} paddingAngle={3} stroke="none">
                {distribution.map((d, i) => (
                  <Cell key={i} fill={d.color} />
                ))}
              </Pie>
              <Tooltip contentStyle={tipStyle} formatter={(v: number, n: string) => [`${v} Einheiten`, n]} />
            </PieChart>
          </Chart>
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', justifyContent: 'center', margin: '-4px 0 14px', fontSize: 11.5, color: C.sub }}>
            {distribution.map((d, i) => (
              <Legend key={i} c={d.color} t={d.name} />
            ))}
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <MiniSport
              label="Rennrad"
              n={cyc.length}
              tss={cyc.reduce((a, s) => a + (s.loadValue || 0), 0)}
              hrs={cyc.reduce((a, s) => a + s.durationMin, 0) / 60}
              km={cyc.reduce((a, s) => a + s.distanceKm, 0)}
              color={C.cyc}
              info="Alle reinen Rad-Einheiten, ohne Brick-Anteile."
            />
            <MiniSport
              label="Laufen"
              n={run.length}
              tss={run.reduce((a, s) => a + (s.loadValue || 0), 0)}
              hrs={run.reduce((a, s) => a + s.durationMin, 0) / 60}
              km={run.reduce((a, s) => a + s.distanceKm, 0)}
              color={C.run}
              info="Alle reinen Lauf-Einheiten, ohne Brick-Anteile."
            />
            {brick.n > 0 && (
              <MiniSport
                label="Brick"
                n={brick.n}
                tss={brick.tss}
                hrs={brick.hrs}
                km={brick.km}
                color={C.brick}
                info="Koppel-Einheiten aus Rad + Lauf (Lauf beginnt höchstens 15 Minuten nach dem Rad), Rad- und Laufanteil zusammen gezählt."
              />
            )}
            {strength.length > 0 && (
              <MiniSport
                label="Kraft"
                n={strength.length}
                tss={strength.reduce((a, s) => a + (s.loadValue || 0), 0)}
                hrs={strength.reduce((a, s) => a + s.durationMin, 0) / 60}
                color={C.strength}
                info="Alle Krafteinheiten. Die Punkte stammen aus der Herzfrequenz und unterschätzen die Belastung der Muskeln."
              />
            )}
          </div>
        </Panel>
        <Panel title="Load pro Einheit" note="Trainingsbelastung je Einheit, 100 Punkte = eine Stunde an der Schwelle.">
          <Chart height={150}>
            <BarChart
              data={sessions.map((s) => ({
                d: shortDate(s.date) + (SPORT_ICONS[s.sport] ?? ''),
                tss: s.loadValue || 0,
                sport: s.sport,
                text: fmtLoad(s),
              }))}
              margin={{ top: 4, right: 8, left: -22, bottom: 0 }}
            >
              <CartesianGrid stroke={C.grid} vertical={false} />
              <XAxis dataKey="d" tick={{ fontSize: 10, fill: C.sub }} />
              <YAxis tick={{ fontSize: 11, fill: C.sub }} />
              <Tooltip contentStyle={tipStyle} formatter={(_v: number, name: string, item) => [item.payload.text, name]} />
              <Bar dataKey="tss" name="Load" radius={[4, 4, 0, 0]} maxBarSize={40}>
                {sessions.map((s, i) => (
                  <Cell key={i} fill={SPORT_COLORS[s.sport] ?? C.sub} />
                ))}
              </Bar>
            </BarChart>
          </Chart>
        </Panel>
      </div>
    </div>
  );
}
