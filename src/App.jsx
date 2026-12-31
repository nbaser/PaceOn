import { useCallback, useEffect, useMemo, useState } from 'react';
import { C, activeGlow, buttonStyle, fmtDate } from './components/ui';
import { UploadButton, UploadStatus } from './components/Upload';
import { useFitUpload } from './components/useFitUpload';
import Settings from './components/Settings';
import IntervalsSync from './components/IntervalsSync';
import SyncStatus from './components/SyncStatus';
import Overview from './components/Overview';
import Cycling from './components/Cycling';
import Running from './components/Running';
import Brick from './components/Brick';
import Sessions from './components/Sessions';
import Backup from './components/Backup';
import { ReleaseNotesPage, UpdateDialog } from './components/ReleaseNotes';
import { APP_VERSION, takeUnseenReleases } from './store/appVersion';
import { checkBackupReminder } from './store/backup';
import { deleteSession, getAllSessions } from './store/db';
import { refreshOutdatedSessions } from './store/fitImport';
import { requestPersistence } from './store/persistence';
import { useIntervalsSync } from './sync/useIntervalsSync';
import { addValues, loadAthlete, sanitizeAthlete, saveAthlete } from './config/athlete';
import { deriveSessions } from './metrics/deriveSession';
import { computeDailyLoad, computePMC } from './metrics/load';
import { localDay } from './metrics/utils';

const TABS = [
  ['overview', 'Übersicht'],
  ['sessions', 'Einheiten'],
  ['cycling', 'Rennrad'],
  ['running', 'Laufen'],
  ['brick', 'Brick'],
];

export default function App() {
  const [tab, setTab] = useState('overview');
  const [openedId, setOpenedId] = useState(null); // Einheit, die von der Übersicht aus geöffnet wurde
  const [rawSessions, setRawSessions] = useState([]);
  const [athlete, setAthlete] = useState(loadAthlete);
  const [showSettings, setShowSettings] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showNews, setShowNews] = useState(false); // Seite „Das ist neu“
  const [unseenReleases, setUnseenReleases] = useState([]); // einmaliger Hinweis nach einem Update

  const reload = useCallback(async () => {
    const all = await getAllSessions();
    setRawSessions(all);
    setLoading(false);
    const unseen = takeUnseenReleases(all.length > 0);
    if (unseen.length) setUnseenReleases(unseen);
    // Nach einem Update mit neuem Import-Format: aus den gespeicherten Dateien neu einlesen.
    if (await refreshOutdatedSessions(all)) setRawSessions(await getAllSessions());
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const sync = useIntervalsSync(reload);
  const upload = useFitUpload(reload);

  const sessions = useMemo(() => deriveSessions(rawSessions, athlete), [rawSessions, athlete]);
  const today = localDay(new Date());
  const dailyLoad = useMemo(() => computeDailyLoad(sessions), [sessions]);
  const pmc = useMemo(() => computePMC(dailyLoad, today), [dailyLoad, today]);

  const [backupInfo, setBackupInfo] = useState(null); // { due, lastBackupAt }
  const [persisted, setPersisted] = useState(null); // null = noch unbekannt oder nicht unterstützt
  const hasSessions = rawSessions.length > 0;
  useEffect(() => {
    if (!hasSessions) return;
    setBackupInfo(checkBackupReminder());
    requestPersistence().then(setPersisted);
  }, [hasSessions]);

  const updateAthlete = (next) => {
    setAthlete(next);
    saveAthlete(next);
  };

  const removeSession = async (id) => {
    await deleteSession(id);
    await reload();
  };

  const handleRestored = async (restoredAthlete) => {
    if (restoredAthlete) updateAthlete(sanitizeAthlete(restoredAthlete));
    await reload();
  };

  const openSession = (id) => {
    setOpenedId(id);
    setTab('sessions');
  };

  const returnToOverview = () => {
    setOpenedId(null);
    setTab('overview');
    window.scrollTo(0, 0);
  };

  const openNews = () => {
    setUnseenReleases([]);
    setShowSettings(false);
    setShowNews(true);
    window.scrollTo(0, 0);
  };

  const closeNews = () => {
    setShowNews(false);
    returnToOverview();
  };

  return (
    <div style={{ minHeight: '100vh', fontFamily: "'DM Sans', system-ui, sans-serif", color: C.ink }}>
      {unseenReleases.length > 0 && (
        <UpdateDialog releases={unseenReleases} onClose={() => setUnseenReleases([])} onShowAll={openNews} />
      )}
      <div className="page">
        <header style={{ marginBottom: 22, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <div style={{ fontSize: 13, color: C.accentText, fontWeight: 700, letterSpacing: 0.3 }}>Trainingsanalyse</div>
            <h1 style={{ margin: '2px 0 0', fontSize: 30, fontWeight: 800, letterSpacing: -0.5 }}>Athlete Dashboard</h1>
            <div style={{ fontSize: 13, color: C.sub, marginTop: 4 }}>
              {sessions.length
                ? `${sessions.length} Einheiten · ${fmtDate(sessions[0].date)} bis ${fmtDate(sessions[sessions.length - 1].date)} · alle Daten lokal im Browser`
                : 'Noch keine Daten'}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <UploadButton upload={upload} />
            <button
              onClick={() => setShowSettings((v) => !v)}
              style={buttonStyle}
            >
              ⚙ Einstellungen
            </button>
          </div>
        </header>

        <UploadStatus status={upload.status} />
        <SyncStatus sync={sync} />
        {hasSessions && backupInfo?.due && !showSettings && (
          <div style={{ marginBottom: 18, fontSize: 12.5, color: C.sub }}>
            {backupInfo.lastBackupAt ? 'Dein letztes Backup ist über 30 Tage alt.' : 'Du hast deine Daten noch nicht gesichert.'}{' '}
            <button
              type="button"
              onClick={() => setShowSettings(true)}
              style={{ background: 'none', border: 'none', padding: 0, color: C.accentText, fontSize: 12.5, cursor: 'pointer', textDecoration: 'underline' }}
            >
              Zur Datensicherung
            </button>
          </div>
        )}
        {showSettings && (
          <>
            <Settings key={JSON.stringify(athlete)} athlete={athlete} onChange={updateAthlete} onClose={() => setShowSettings(false)} />
            <IntervalsSync sync={sync} />
            <Backup
              athlete={athlete}
              sessions={rawSessions}
              uploadStatus={upload.status}
              persisted={persisted}
              lastBackupAt={backupInfo?.lastBackupAt}
              onBackup={() => setBackupInfo(checkBackupReminder())}
              onRestored={handleRestored}
            />
          </>
        )}

        {showNews ? (
          <ReleaseNotesPage onClose={closeNews} />
        ) : loading ? (
          <div style={{ color: C.sub, padding: 40, textAlign: 'center' }}>Lade …</div>
        ) : (
          <>
            <div style={{ display: 'flex', gap: 2, marginBottom: 22, background: C.panel, border: `1px solid ${C.line}`, padding: 5, borderRadius: 18, width: '100%' }}>
              {TABS.map(([k, l]) => (
                <button
                  key={k}
                  onClick={() => {
                    setOpenedId(null);
                    setTab(k);
                  }}
                  style={{
                    flex: '1 1 auto',
                    border: 'none',
                    cursor: 'pointer',
                    minWidth: 0,
                    padding: '10px 2px',
                    borderRadius: 13,
                    fontSize: 'clamp(10.5px, 3.2vw, 14px)',
                    fontWeight: 700,
                    background: 'transparent',
                    color: C.sub,
                    ...(tab === k && activeGlow),
                    transition: 'all .15s',
                  }}
                >
                  {l}
                </button>
              ))}
            </div>

            {tab === 'overview' && <Overview sessions={sessions} pmc={pmc} dailyLoad={dailyLoad} today={today} onOpenSession={openSession} />}
            {tab === 'sessions' && <Sessions sessions={sessions} today={today} onDelete={removeSession} initialOpenId={openedId} onReturn={returnToOverview} />}
            {tab === 'cycling' && (
              <Cycling sessions={sessions} athlete={athlete} today={today} onFtpChange={(ftp) => updateAthlete(addValues(athlete, today, { ftp }))} />
            )}
            {tab === 'running' && <Running sessions={sessions} zoneBounds={athlete.hrZones} today={today} />}
            {tab === 'brick' && <Brick sessions={sessions} />}
          </>
        )}

        <footer style={{ marginTop: 30, fontSize: 11.5, color: C.sub, textAlign: 'center', lineHeight: 1.6 }}>
          FTP {athlete.ftp} W · Max-HF {athlete.maxHr} · Zonen wie Zepp-App
          <br />
          Leistungswerte nach Coggan, Belastung ohne Leistungsmesser aus der Herzfrequenz (Banister). Auswertung lokal im
          Browser, kein eigener Server. Externe Aufrufe nur bei Verbindung mit Intervals.icu.
          <div style={{ marginTop: 10 }}>
            Version {APP_VERSION} ·{' '}
            <button
              type="button"
              onClick={openNews}
              style={{ background: 'none', border: 'none', padding: 0, color: 'inherit', fontSize: 'inherit', cursor: 'pointer', textDecoration: 'underline' }}
            >
              Das ist neu
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
