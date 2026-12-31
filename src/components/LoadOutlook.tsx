import type { DailyLoad, Day, PmcDay } from '../types';
import { C, Panel } from './ui';
import { MIN_CTL_HISTORY_DAYS, ctlRamp, weekCorridor } from '../metrics/load';

const signed = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : '±'}${Math.abs(v).toFixed(1)}`;

const Fact = ({ label, value, hint }: { label: string; value: string; hint: string }) => (
  <div style={{ flex: '1 1 200px' }}>
    <div style={{ fontSize: 12.5, color: C.sub }}>{label}</div>
    <div style={{ fontSize: 20, fontWeight: 700, margin: '3px 0' }}>{value}</div>
    <div style={{ fontSize: 12, color: C.sub, lineHeight: 1.5 }}>{hint}</div>
  </div>
);

type Corridor = NonNullable<ReturnType<typeof weekCorridor>>;

function remainingText({ done, low, high, daysLeft }: Corridor) {
  const total = Math.round(done);
  if (total > high) return `Schon ${total} Punkte, also über dem Bereich. Ruhigere Tage helfen jetzt mehr als weitere Belastung.`;
  if (!daysLeft) return total >= low ? `${total} Punkte: Die Woche liegt im Bereich.` : `${total} Punkte: eine ruhigere Woche.`;
  if (total >= low) return `Bisher ${total} Punkte: Du bist im Bereich, bis zu ${high - total} sind noch drin.`;
  return `Bisher ${total} Punkte, noch ${low - total} bis ${high - total} übrig.`;
}

/** Wie viel Belastung diese Woche passt und wohin sich die Fitness bewegt. */
export default function LoadOutlook({ dailyLoad, pmc, today }: { dailyLoad: DailyLoad; pmc: PmcDay[]; today: Day }) {
  const corridor = weekCorridor(dailyLoad, pmc, today);
  const ramp = ctlRamp(pmc);
  return (
    <Panel title="Ausblick auf diese Woche" note="Üblicher Bereich: 80 bis 130 % deines Wochenschnitts der vier Wochen davor. Eine Faustregel, keine medizinische Aussage.">
      {corridor ? (
        <>
          <div style={{ position: 'relative', height: 14, margin: '6px 0 18px', borderRadius: 7, background: C.field, overflow: 'hidden' }} aria-hidden="true">
            {(() => {
              const max = Math.max(corridor.high * 1.25, corridor.done);
              const percent = (v: number) => `${(v / max) * 100}%`;
              return (
                <>
                  <div style={{ position: 'absolute', inset: 0, left: percent(corridor.low), width: percent(corridor.high - corridor.low), background: 'rgba(111,211,176,0.35)' }} />
                  <div style={{ position: 'absolute', top: 4, bottom: 4, left: 0, width: percent(corridor.done), borderRadius: 3, background: C.accent }} />
                </>
              );
            })()}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18 }}>
            <Fact label="Passende Wochenbelastung" value={`${corridor.low}–${corridor.high} Punkte`} hint={remainingText(corridor)} />
            {corridor.ctl && corridor.done <= corridor.high && (
              <Fact label="Fitness (CTL) am Sonntag" value={`${corridor.ctl[0]}–${corridor.ctl[1]}`} hint="Hochrechnung, wenn du in diesem Bereich landest." />
            )}
            {ramp != null && (
              <Fact label="Fitness, letzte 7 Tage" value={signed(ramp)} hint={ramp > 7 ? 'Sehr schneller Aufbau, achte auf Erholung.' : ramp < 0 ? 'Die Fitness geht leicht zurück.' : 'Ruhiger, gleichmäßiger Aufbau.'} />
            )}
          </div>
        </>
      ) : (
        <div style={{ fontSize: 13, color: C.sub }}>
          Dafür braucht die App vier volle Wochen Historie mit Training. Die Fitness-Änderung erscheint ab {MIN_CTL_HISTORY_DAYS + 7} Tagen.
        </div>
      )}
    </Panel>
  );
}
