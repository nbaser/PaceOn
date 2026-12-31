import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import type { DerivedSession } from '../types';
import { C, Chart, Stat, Panel, ZoneBar, tipStyle, shortDate, fmtLoad, fmtPace, Empty } from './ui';
import { groupBricks, transitionMinutes } from '../metrics/brick';
import { compareAtHr } from '../metrics/hrTrend';

function average<T>(items: T[], pick: (item: T) => number | null | undefined) {
  const vals = items.map(pick).filter((v) => v != null);
  return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
}

export default function Brick({ sessions }: { sessions: DerivedSession[] }) {
  const bricks = groupBricks(sessions);
  if (!bricks.length) return <Empty t="Keine Brick-Einheiten in diesem Bestand. Rad und Lauf gelten als Brick, wenn der Lauf höchstens 15 Minuten nach dem Rad beginnt." />;

  const totalDurationMin = bricks.reduce((sum, g) => sum + g.reduce((a, s) => a + s.durationMin, 0), 0);
  const totalDistanceKm = bricks.reduce((sum, g) => sum + g.reduce((a, s) => a + (s.distanceKm || 0), 0), 0);
  const totalLoad = bricks.reduce((sum, g) => sum + g.reduce((a, s) => a + (s.loadValue || 0), 0), 0);

  const inBrick = new Set(bricks.flat());
  const brickBikes = bricks.map((g) => g.find((s) => s.sport === 'cycling')).filter((s) => s != null);
  const brickRuns = bricks.map((g) => g.find((s) => s.sport === 'running')).filter((s) => s != null);
  const pureCycling = sessions.filter((s) => s.sport === 'cycling' && s.hasPower !== false && !inBrick.has(s));
  const pureRunning = sessions.filter((s) => s.sport === 'running' && !inBrick.has(s));

  const brickAvgPower = average(
    brickBikes.filter((s) => s.hasPower !== false),
    (s) => s.avgPower
  );
  const pureAvgPower = average(pureCycling, (s) => s.avgPower);
  const powerDiff = brickAvgPower != null && pureAvgPower != null ? brickAvgPower - pureAvgPower : null;

  const brickAvgPace = average(brickRuns, (s) => s.paceMinKm);
  const pureAvgPace = average(pureRunning, (s) => s.paceMinKm);
  const paceDiff = brickAvgPace != null && pureAvgPace != null ? brickAvgPace - pureAvgPace : null;

  const hrDiffs = brickRuns.map((s) => compareAtHr(s, pureRunning)).filter((c) => c != null);
  const hrDiff = average(hrDiffs, (c) => c.diff);
  const hrDiffSec = hrDiff == null ? null : Math.round(hrDiff * 60);

  const transitions = bricks.flatMap((g) => {
    const min = transitionMinutes(g);
    return min == null ? [] : [{ date: g[0].date, min }];
  });
  const fastest = transitions.reduce<(typeof transitions)[number] | null>((best, t) => (best == null || t.min < best.min ? t : best), null);
  const transitionChartData = transitions.map((t) => ({ d: shortDate(t.date), min: t.min }));

  return (
    <div>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 18 }}>
        <Stat
          label="Brick-Einheiten"
          value={bricks.length}
          accent={C.brick}
          info="Anzahl erkannter Koppel-Einheiten (Lauf beginnt höchstens 15 Minuten nach dem Rad)."
        />
        <Stat
          label="Gesamtdauer"
          value={(totalDurationMin / 60).toFixed(1)}
          unit="h"
          info="Summierte Dauer aller Brick-Einheiten – Rad- und Laufanteil zusammen."
        />
        <Stat
          label="Gesamt-Distanz"
          value={totalDistanceKm.toFixed(1)}
          unit="km"
          info="Summierte Distanz aller Brick-Einheiten – Rad- und Laufanteil zusammen."
        />
        <Stat
          label="Gesamt-Belastung"
          value={Math.round(totalLoad)}
          unit="Punkte"
          accent={C.cyc}
          info="Summierte Belastung von Rad- und Laufanteil aller Brick-Einheiten."
        />
        {fastest && (
          <Stat
            label="Schnellste Wechselzeit"
            value={fmtPace(fastest.min)}
            unit="min"
            hint={shortDate(fastest.date)}
            accent={C.brick}
            info="Kürzeste Zeit zwischen Rad-Ende und Lauf-Start unter allen Brick-Einheiten."
          />
        )}
      </div>

      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 18 }}>
        {brickAvgPace != null && (
          <Stat
            label="Ø Pace Brick-Läufe"
            value={fmtPace(brickAvgPace)}
            unit="/km"
            hint={
              paceDiff != null
                ? `${fmtPace(pureAvgPace)}/km bei reinen Läufen (${paceDiff <= 0 ? '−' : '+'}${fmtPace(Math.abs(paceDiff))} /km)`
                : 'keine reinen Läufe zum Vergleich'
            }
            accent={C.run}
            info="Durchschnittspace der Laufanteile aus Brick-Einheiten, verglichen mit reinen Läufen."
          />
        )}
        {hrDiffSec != null && (
          <Stat
            label="Koppellauf bei gleicher HF"
            value={`${hrDiffSec > 0 ? '+' : hrDiffSec < 0 ? '−' : '±'}${Math.abs(hrDiffSec)}`}
            unit="s/km"
            hint={`gegenüber reinen Läufen · Basis: ${hrDiffs.length} ${hrDiffs.length === 1 ? 'Koppellauf' : 'Koppelläufe'}`}
            accent={C.run}
            info="Wie viel langsamer (+) oder schneller (−) du nach dem Rad bei gleicher Herzfrequenz läufst, verglichen mit reinen Läufen der 42 Tage davor. Je näher an 0, desto besser verträgst du den Wechsel."
          />
        )}
        {brickAvgPower != null && (
          <Stat
            label="Ø Leistung Brick-Rad"
            value={Math.round(brickAvgPower)}
            unit="W"
            hint={
              powerDiff != null && pureAvgPower != null
                ? `${Math.round(pureAvgPower)} W bei reinen Rad-Einheiten (${powerDiff >= 0 ? '+' : '−'}${Math.round(Math.abs(powerDiff))} W)`
                : 'keine reinen Rad-Einheiten zum Vergleich'
            }
            accent={C.cyc}
            info="Durchschnittliche Leistung der Radanteile aus Brick-Einheiten, verglichen mit reinen Rad-Einheiten."
          />
        )}
      </div>

      <div className="charts">
        {bricks.map((group, i) => {
          const bike = group.find((s) => s.sport === 'cycling');
          const run = group.find((s) => s.sport === 'running');
          const transitionMin = transitionMinutes(group);

          return (
            <Panel
              key={i}
              title={`${shortDate(group[0].date)} · Brick (Rad → Lauf)`}
              note={transitionMin != null ? `Wechselzeit ≈ ${Math.round(transitionMin)} min` : undefined}
            >
              <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap' }}>
                {bike && (
                  <div style={{ flex: 1, minWidth: 220, borderLeft: `3px solid ${C.cyc}`, paddingLeft: 12 }}>
                    <div style={{ fontWeight: 700, color: C.ink, marginBottom: 6 }}>Rad</div>
                    <div style={{ fontSize: 13, color: C.sub, lineHeight: 1.8 }}>
                      {bike.durationMin} min · {bike.distanceKm} km
                      {bike.hasPower !== false && (
                        <>
                          <br />
                        NP {bike.np} W · IF {bike.IF ?? '–'}
                        </>
                      )}
                      <br />
                      {fmtLoad(bike)}
                    </div>
                    <div style={{ marginTop: 10 }}>
                      <ZoneBar seconds={(bike.hasPower !== false ? bike.pwZoneSeconds : bike.hrZoneSeconds) || [0, 0, 0, 0, 0]} />
                    </div>
                  </div>
                )}
                {run && (
                  <div style={{ flex: 1, minWidth: 220, borderLeft: `3px solid ${C.run}`, paddingLeft: 12 }}>
                    <div style={{ fontWeight: 700, color: C.ink, marginBottom: 6 }}>Lauf</div>
                    <div style={{ fontSize: 13, color: C.sub, lineHeight: 1.8 }}>
                      {run.durationMin} min · {run.distanceKm} km · Pace {fmtPace(run.paceMinKm)}/km
                      <br />
                      {fmtLoad(run)}
                    </div>
                    <div style={{ marginTop: 10 }}>
                      <ZoneBar seconds={run.hrZoneSeconds || [0, 0, 0, 0, 0]} />
                    </div>
                  </div>
                )}
              </div>
            </Panel>
          );
        })}

        {transitionChartData.length > 0 && (
          <Panel title="Wechselzeiten" note="Zeit zwischen Rad-Ende und Lauf-Start je Brick-Einheit.">
            <Chart height={180}>
              <LineChart data={transitionChartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid stroke={C.grid} vertical={false} />
                <XAxis dataKey="d" tick={{ fontSize: 11, fill: C.sub }} />
                <YAxis tick={{ fontSize: 11, fill: C.sub }} tickFormatter={(v: number) => `${Math.round(v)} min`} />
                <Tooltip contentStyle={tipStyle} formatter={(v: number) => [`${fmtPace(v)} min`, 'Wechselzeit']} />
                <Line type="monotone" dataKey="min" name="Wechselzeit" stroke={C.brick} strokeWidth={2.5} dot={{ r: 4 }} />
              </LineChart>
            </Chart>
          </Panel>
        )}
      </div>
    </div>
  );
}
