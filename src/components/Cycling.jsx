import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ComposedChart, Bar } from 'recharts';
import FtpCheck from './FtpCheck';
import HrTrend from './HrTrend';
import { FtpHistory, PowerCurveComparison } from './PowerTrends';
import { C, Stat, Panel, ZoneBar, ZoneLegend, tipStyle, shortDate, fmtDateTime, fmtDuration, fmtLoad, Empty } from './ui';

/** Werte, die jede Fahrt liefert, auch ohne Leistungsmesser. */
function RideSummary({ rides }) {
  const sum = (pick) => rides.reduce((a, s) => a + (pick(s) || 0), 0);
  const withHr = rides.filter((s) => s.avgHr);
  const withHrZones = rides.filter((s) => s.hrZoneSeconds.some((v) => v > 0));
  const longest = rides.reduce((best, s) => (s.durationMin > (best?.durationMin ?? 0) ? s : best), null);
  const km = sum((s) => s.distanceKm);

  return (
    <>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 18 }}>
        <Stat label="Fahrten" value={rides.length} accent={C.cyc} info="Alle Rad-Einheiten, mit und ohne Leistungsdaten." />
        <Stat label="Gesamtdauer" value={(sum((s) => s.durationMin) / 60).toFixed(1)} unit="h" info="Summierte Dauer aller Fahrten." />
        {km > 0 && (
          <Stat label="Gesamt-Distanz" value={km.toFixed(1)} unit="km" info="Summe aller Kilometer. Fahrten auf der Rolle können ohne Distanz gespeichert sein." />
        )}
        <Stat
          label="Belastung"
          value={Math.round(sum((s) => s.loadValue))}
          unit="Punkte"
          info="100 Punkte entsprechen einer Stunde an der Schwelle – aus der Leistung, sonst aus der Herzfrequenz."
        />
        {withHr.length > 0 && (
          <Stat
            label="Ø Herzfrequenz"
            value={Math.round(withHr.reduce((a, s) => a + s.avgHr, 0) / withHr.length)}
            unit="bpm"
            info="Mittelwert der Durchschnitts-HF aller Fahrten."
          />
        )}
        {longest && (
          <Stat label="Längste Fahrt" value={fmtDuration(longest.durationMin)} hint={shortDate(longest.date)} info="Die Fahrt mit der längsten Dauer." />
        )}
      </div>

      {withHrZones.length > 0 && (
        <Panel title="Herzfrequenz-Zonen" note="Grundlagenfahrten sollten überwiegend in Z1–Z2 liegen.">
          <ZoneLegend />
          {withHrZones.map((s) => (
            <div key={s.id} style={{ marginBottom: 10 }}>
              <div style={{ fontSize: 12.5, color: C.sub, marginBottom: 4 }}>
                {fmtDateTime(s.startTime)} · {fmtDuration(s.durationMin)}
                {s.distanceKm > 0 && ` · ${s.distanceKm} km`} · {fmtLoad(s)}
              </div>
              <ZoneBar seconds={s.hrZoneSeconds} showLegend={false} />
            </div>
          ))}
        </Panel>
      )}
    </>
  );
}

export default function Cycling({ sessions, athlete, today, onFtpChange }) {
  const rides = sessions.filter((s) => s.sport === 'cycling');
  if (!rides.length) return <Empty t="Keine Rad-Einheiten in diesem Bestand." />;
  const withPower = rides.filter((s) => s.hasPower);
  const { ftp } = athlete;

  return (
    <div>
      <RideSummary rides={rides} />
      {withPower.length > 0 && (
        <>
          <HrTrend sessions={sessions} sport="cycling" zoneBounds={athlete.hrZones} today={today} />
          <PowerCurveComparison sessions={sessions} today={today} />
          <FtpHistory sessions={sessions} history={athlete.history} today={today} />
          <PowerAnalysis cyc={withPower} ftp={ftp} weightKg={athlete.weightKg} />
        </>
      )}
      <FtpCheck sessions={sessions} ftp={ftp} today={today} onApply={onFtpChange} />
    </div>
  );
}

/** Auswertungen für Fahrten mit Leistungsdaten. */
function PowerAnalysis({ cyc, ftp, weightKg }) {
  const effData = cyc.map((s) => ({ d: shortDate(s.date), EF: s.ef, decoupling: s.decoupling }));
  const npData = cyc.map((s) => ({ d: shortDate(s.date), np: s.np, ftp: s.ftp }));
  const best20 = Math.max(...cyc.map((s) => s.powerCurve?.[1200] || 0));
  const bestKj = cyc.reduce((best, s) => (s.workKj != null && s.workKj > (best?.workKj ?? -Infinity) ? s : best), null);
  const bestDist = cyc.reduce((best, s) => (s.distanceKm != null && s.distanceKm > (best?.distanceKm ?? -Infinity) ? s : best), null);

  return (
    <div>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 18 }}>
        <Stat
          label="FTP (Basis)"
          value={ftp}
          unit="W"
          hint={weightKg ? `${(ftp / weightKg).toFixed(2)} W/kg` : 'Gewicht eintragen für W/kg'}
          accent={C.cyc}
          info="Deine aktuell hinterlegte Functional Threshold Power. Basis für IF, TSS und die Power-Zonen. In den Einstellungen anpassbar."
        />
        <Stat
          label="Ø NP letzte Einheit"
          value={cyc[cyc.length - 1].np}
          unit="W"
          accent={C.cyc}
          info="Normalized Power der zuletzt importierten Rad-Einheit – die um Leistungsspitzen bereinigte Durchschnittsleistung."
        />
        <Stat
          label="Beste 20-min-Leistung"
          value={best20 || '–'}
          unit="W"
          hint="≈ FTP-Indikator"
          info="Höchste Durchschnittsleistung über ein 20-Minuten-Fenster aus allen Rad-Einheiten – gängiger Schätzwert für die FTP."
        />
        <Stat
          label="Ø Entkopplung"
          value={
            cyc.some((s) => s.decoupling != null)
              ? (cyc.reduce((a, s) => a + (s.decoupling || 0), 0) / cyc.filter((s) => s.decoupling != null).length).toFixed(1)
              : '–'
          }
          unit="%"
          hint="niedriger = besser"
          accent={C.amber}
          info="Mittlere aerobe Entkopplung (Leistungs-/HF-Drift) über alle Rad-Einheiten. Niedrige Werte zeigen ein stabiles aerobes Fundament."
        />
        {bestKj && (
          <Stat
            label="Höchste Arbeit"
            value={bestKj.workKj}
            unit="kJ"
            hint={shortDate(bestKj.date)}
            accent={C.cyc}
            info="Die größte in einer einzelnen Rad-Einheit geleistete Arbeit in Kilojoule."
          />
        )}
        {bestDist && (
          <Stat
            label="Längste Distanz"
            value={bestDist.distanceKm}
            unit="km"
            hint={shortDate(bestDist.date)}
            accent={C.cyc}
            info="Die weiteste in einer einzelnen Einheit gefahrene Distanz."
          />
        )}
      </div>

      <Panel title="Normalized Power" note="NP je Fahrt im Vergleich zur FTP, die am jeweiligen Tag galt.">
        <ResponsiveContainer width="100%" height={220}>
          <LineChart data={npData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
            <CartesianGrid stroke={C.grid} vertical={false} />
            <XAxis dataKey="d" tick={{ fontSize: 11, fill: C.sub }} />
            <YAxis tick={{ fontSize: 11, fill: C.sub }} />
            <Tooltip contentStyle={tipStyle} formatter={(v, name) => [`${v} W`, name]} />
            <Line type="stepAfter" dataKey="ftp" name="FTP" stroke={C.amber} strokeDasharray="5 3" dot={false} />
            <Line type="monotone" className="glow" dataKey="np" name="NP" stroke={C.cyc} strokeWidth={2.5} dot={{ r: 4 }} />
          </LineChart>
        </ResponsiveContainer>
      </Panel>

      <Panel
        title="Power-Zonen-Verteilung"
        note="Grundlagenfahrten sollten überwiegend in Z1–Z2 liegen. Viel Z3 ('grauer Bereich') ist der klassische Base-Training-Fehler."
      >
        <ZoneLegend />
        {cyc.map((s, i) => (
          <div key={i} style={{ marginBottom: 10 }}>
            <div style={{ fontSize: 12.5, color: C.sub, marginBottom: 4 }}>
              {fmtDateTime(s.startTime)} · {s.distanceKm} km
            </div>
            <ZoneBar seconds={s.pwZoneSeconds || [0, 0, 0, 0, 0]} showLegend={false} />
          </div>
        ))}
      </Panel>

      <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: 300 }}>
          <Panel title="Aerobe Effizienz" note="Efficiency Factor (NP/HF) steigt und Entkopplung sinkt, wenn dein aerobes Fundament wächst – die zwei wichtigsten Grundlagen-Trends. Entkopplung gibt es nur für gleichmäßige Fahrten (VI bis 1,1), ohne die ersten 10 Minuten.">
            <ResponsiveContainer width="100%" height={200}>
              <ComposedChart data={effData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid stroke={C.grid} vertical={false} />
                <XAxis dataKey="d" tick={{ fontSize: 11, fill: C.sub }} />
                <YAxis yAxisId="l" tick={{ fontSize: 11, fill: C.sub }} />
                <YAxis yAxisId="r" orientation="right" tick={{ fontSize: 11, fill: C.sub }} />
                <Tooltip contentStyle={tipStyle} />
                <Bar yAxisId="r" dataKey="decoupling" name="Entkopplung %" fill={C.load} radius={[4, 4, 0, 0]} maxBarSize={40} />
                <Line yAxisId="l" dataKey="EF" className="glow" name="Efficiency Factor" stroke={C.cyc} strokeWidth={2.5} dot={{ r: 4 }} />
              </ComposedChart>
            </ResponsiveContainer>
          </Panel>
        </div>
      </div>
    </div>
  );
}
