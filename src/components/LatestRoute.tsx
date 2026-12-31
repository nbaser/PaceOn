import { useMemo, type ReactNode } from 'react';
import type { DerivedSession } from '../types';
import { C, Panel, SPORT_COLORS, buttonStyle, fmtDateTime, fmtDuration, sportLabel } from './ui';
import { useSize } from './useSize';
import { latestWithGps, projectRoute, routePath } from '../metrics/route';
import { buildTimeline } from '../metrics/timeline';

const Fact = ({ label, children }: { label: string; children: ReactNode }) => (
  <div>
    <dt style={{ fontSize: 12, color: C.sub }}>{label}</dt>
    <dd style={{ margin: '3px 0 0', fontSize: 20, fontWeight: 700, whiteSpace: 'nowrap' }}>{children}</dd>
  </div>
);

/** Nur die Linie, so groß, wie die Fläche es zulässt. */
function RouteLine({ session, color }: { session: DerivedSession; color: string }) {
  const [ref, { width, height }] = useSize();
  const timeline = useMemo(() => buildTimeline(session.records), [session.records]);
  const points = useMemo(() => (width ? projectRoute(timeline, width, height, 24)?.points : undefined), [timeline, width, height]);
  const located = points?.filter((p) => p != null);
  return (
    <div ref={ref} style={{ position: 'relative', flex: '3 1 240px', minHeight: 230, borderRadius: 14, background: C.field, overflow: 'hidden' }}>
      {points && located && (
        <svg width={width} height={height} role="img" aria-label={`Streckenverlauf, ${sportLabel(session.sport)}`} style={{ position: 'absolute', inset: 0 }}>
          <path d={routePath(points)} fill="none" stroke={color} strokeOpacity={0.5} strokeWidth={10} style={{ filter: 'blur(6px)' }} />
          <path d={routePath(points)} fill="none" stroke={color} strokeWidth={3.5} strokeLinejoin="round" strokeLinecap="round" />
          <Marker point={located[located.length - 1]} fill={C.warn} label="Ziel" />
          <Marker point={located[0]} fill={C.good} label="Start" />
        </svg>
      )}
    </div>
  );
}

const Marker = ({ point, fill, label }: { point: { x: number; y: number }; fill: string; label: string }) => (
  <circle cx={point.x} cy={point.y} r={6.5} fill={fill} stroke="#1d1630" strokeWidth={2}>
    <title>{label}</title>
  </circle>
);

/** Kompakte Strecke der neuesten Einheit mit GPS, ohne Kartendienst. */
export default function LatestRoute({ sessions, onOpen }: { sessions: DerivedSession[]; onOpen: (id: number) => void }) {
  const session = useMemo(() => latestWithGps(sessions), [sessions]);
  if (!session) return null;

  const color = SPORT_COLORS[session.sport] ?? C.accentText;
  return (
    <Panel size="minor" title="Letzte Strecke" note={fmtDateTime(session.startTime)}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, flex: 1 }}>
        <RouteLine session={session} color={color} />
        <div style={{ flex: '1 1 180px', alignSelf: 'center' }}>
          <dl style={{ display: 'flex', flexWrap: 'wrap', gap: '14px 28px', margin: '0 0 16px' }}>
            <Fact label="Sportart">
              <span style={{ display: 'inline-block', width: 10, height: 10, marginRight: 8, borderRadius: '50%', background: color }} />
              {sportLabel(session.sport)}
            </Fact>
            {session.distanceKm > 0 && (
              <Fact label="Distanz">{session.distanceKm.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km</Fact>
            )}
            <Fact label="Zeit">{fmtDuration(session.durationMin)}</Fact>
          </dl>
          <button type="button" onClick={() => onOpen(session.id)} style={buttonStyle}>
            Details ansehen
          </button>
        </div>
      </div>
    </Panel>
  );
}
