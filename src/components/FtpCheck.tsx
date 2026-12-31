import type { Day, DerivedSession } from '../types';
import { Panel, fmtDate, primaryButtonStyle } from './ui';
import { FTP_WINDOW_DAYS, ftpCheck } from '../metrics/ftp';

type FtpCheckProps = { sessions: DerivedSession[]; ftp: number; today: Day; onApply: (ftp: number) => void };

/** Vergleicht die eingestellte FTP mit der besten 20-Minuten-Leistung. */
export default function FtpCheck({ sessions, ftp, today, onApply }: FtpCheckProps) {
  const check = ftpCheck(sessions, ftp, today);
  if (check.status === 'none') {
    return (
      <Panel
        title="FTP-Realitätscheck"
        note={`Für einen Vorschlag fehlt eine Fahrt mit Leistungsdaten über mindestens 20 Minuten aus den letzten ${FTP_WINDOW_DAYS} Tagen.`}
      />
    );
  }

  const { status, best20, suggestion, session } = check;
  const basis = `Beste 20 Minuten: ${best20} W am ${fmtDate(session.date)} (${session.distanceKm} km). 95 % davon sind ${suggestion} W.`;
  const text = {
    raise: `${basis} Das liegt über deiner eingestellten FTP von ${ftp} W. Eine Erhöhung ist sinnvoll, damit Zonen und Belastung stimmen.`,
    ok: `${basis} Deine eingestellte FTP von ${ftp} W passt dazu.`,
    lower: `${basis} Das liegt unter deiner eingestellten FTP von ${ftp} W, ist aber nur ein Hinweis: Lockere Fahrten zeigen keine Maximalleistung. Aussagekräftig wird der Vergleich erst nach 20 Minuten mit voller Anstrengung.`,
  }[status];

  return (
    <Panel title="FTP-Realitätscheck" note={text}>
      {status === 'raise' && (
        <button type="button" onClick={() => onApply(suggestion)} style={{ ...primaryButtonStyle, alignSelf: 'flex-start' }}>
          Ab heute übernehmen: {suggestion} W
        </button>
      )}
    </Panel>
  );
}
