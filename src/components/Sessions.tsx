import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Day, DerivedSession } from '../types';
import { C, Empty, Panel, Segmented, SPORT_COLORS, buttonStyle, fmtDateTime, fmtDuration, fmtKg, fmtLoad, fmtPace, sportLabel } from './ui';
import SessionDetail from './SessionDetail';
import { addDays } from '../metrics/utils';

const PAGE_SIZE = 50;
type SportFilter = 'all' | 'cycling' | 'running' | 'strength';

const SPORTS: [SportFilter, string][] = [
  ['all', 'Alle'],
  ['cycling', 'Rad'],
  ['running', 'Lauf'],
  ['strength', 'Kraft'],
];
const PERIODS: [number, string][] = [
  [30, '30 Tage'],
  [90, '90 Tage'],
  [365, '1 Jahr'],
  [0, 'Gesamt'],
];

const intensity = (s: DerivedSession) => {
  if (s.sport === 'running') return `${fmtPace(s.paceMinKm)} /km`;
  if (s.sport === 'strength') {
    return [s.sets?.length && `${s.sets.length} Sätze`, s.volumeKg && fmtKg(s.volumeKg)].filter(Boolean).join(' · ');
  }
  return s.np ? `NP ${s.np} W` : null;
};

function Row({ session, onOpen, onDelete }: { session: DerivedSession; onOpen: () => void; onDelete: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const facts = [
    fmtDuration(session.durationMin),
    session.distanceKm ? `${session.distanceKm.toFixed(1)} km` : null,
    session.avgHr ? `Ø ${session.avgHr} bpm` : null,
    intensity(session),
  ].filter(Boolean);

  return (
    <li style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 12px', padding: '6px 0', borderTop: `1px solid ${C.grid}` }}>
      <button
        type="button"
        onClick={onOpen}
        style={{ flex: '1 1 180px', minWidth: 0, background: 'none', border: 'none', borderRadius: 10, padding: '8px 4px', color: C.ink, textAlign: 'left', cursor: 'pointer' }}
      >
        <span style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 10px', alignItems: 'baseline', fontSize: 14, fontWeight: 700 }}>
          <span>
            <span
              style={{
                display: 'inline-block',
                width: 8,
                height: 8,
                marginRight: 8,
                borderRadius: '50%',
                background: SPORT_COLORS[session.sport] ?? C.sub,
              }}
            />
            {sportLabel(session.sport)}
          </span>
          <span style={{ fontWeight: 500, color: C.sub, fontSize: 12.5 }}>{fmtDateTime(session.startTime)}</span>
        </span>
        <span style={{ display: 'block', marginTop: 4, fontSize: 12.5, color: C.sub, lineHeight: 1.5 }}>
          {facts.join(' · ')}
          <span style={{ display: 'block' }}>{fmtLoad(session)}</span>
        </span>
      </button>
      {confirming ? (
        <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5 }}>
          Endgültig löschen?
          <button type="button" onClick={onDelete} style={{ ...buttonStyle, padding: '7px 12px', color: C.warn, borderColor: C.warn }}>
            Löschen
          </button>
          <button type="button" autoFocus onClick={() => setConfirming(false)} style={{ ...buttonStyle, padding: '7px 12px' }}>
            Abbrechen
          </button>
        </span>
      ) : (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          aria-label={`${sportLabel(session.sport)} vom ${fmtDateTime(session.startTime)} löschen`}
          style={{ ...buttonStyle, padding: '7px 12px', color: C.sub }}
        >
          Löschen
        </button>
      )}
    </li>
  );
}

interface SessionsProps {
  sessions: DerivedSession[];
  today: Day;
  onDelete: (id: number) => void;
  initialOpenId?: number | null;
  onReturn: () => void;
}

export default function Sessions({ sessions, today, onDelete, initialOpenId = null, onReturn }: SessionsProps) {
  const [sport, setSport] = useState<SportFilter>('all');
  const [days, setDays] = useState(0);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [openId, setOpenId] = useState(initialOpenId);
  const scrollY = useRef(0);

  const filtered = useMemo(() => {
    const since = days ? addDays(today, -days + 1) : '';
    return sessions
      .filter((s) => (sport === 'all' || s.sport === sport) && s.date >= since)
      .sort((a, b) => b.startTime.localeCompare(a.startTime));
  }, [sessions, sport, days, today]);

  // Öffnen beginnt oben, „Zurück“ landet wieder an der alten Stelle der Liste.
  const hasOpened = useRef(false);
  useLayoutEffect(() => {
    if (openId != null) hasOpened.current = true;
    if (hasOpened.current) window.scrollTo(0, openId != null ? 0 : scrollY.current);
  }, [openId]);

  if (!sessions.length) {
    return <Empty t="Noch keine Einheiten importiert. Verbinde Intervals.icu in den Einstellungen oder ziehe FIT-Dateien ins Fenster." />;
  }

  const open = sessions.find((s) => s.id === openId);
  if (open) return <SessionDetail key={open.id} session={open} sessions={sessions} onBack={() => (open.id === initialOpenId ? onReturn() : setOpenId(null))} />;

  const changeFilter = <T,>(setter: (value: T) => void) => (value: T) => {
    setter(value);
    setLimit(PAGE_SIZE);
  };

  return (
    <Panel
      title="Einheiten"
      note={`${filtered.length} von ${sessions.length}. Gelöschte Einheiten kommen beim Sync nicht zurück; per Datei-Upload kannst du sie wieder hinzufügen.`}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
        <Segmented label="Sportart" options={SPORTS} value={sport} onChange={changeFilter(setSport)} />
        <Segmented label="Zeitraum" options={PERIODS} value={days} onChange={changeFilter(setDays)} />
      </div>
      {filtered.length ? (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {filtered.slice(0, limit).map((s) => (
            <Row
              key={s.id}
              session={s}
              onOpen={() => {
                scrollY.current = window.scrollY;
                setOpenId(s.id);
              }}
              onDelete={() => onDelete(s.id)}
            />
          ))}
        </ul>
      ) : (
        <Empty t="Keine Einheiten für diesen Filter." />
      )}
      {filtered.length > limit && (
        <button type="button" onClick={() => setLimit(limit + PAGE_SIZE)} style={{ ...buttonStyle, display: 'block', margin: '14px auto 0' }}>
          Weitere anzeigen ({filtered.length - limit})
        </button>
      )}
    </Panel>
  );
}
