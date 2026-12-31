import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Athlete, BodyMeasurement, Day, StoredSession } from './types';
import { usePage, type Page } from './usePage';
import { C, activeGlow, buttonStyle, fmtDate, headerButtonStyle } from './components/ui';
import { UploadButton, UploadStatus } from './components/Upload';
import { useToday } from './components/useToday';
import { useFitUpload } from './components/useFitUpload';
import Settings from './components/Settings';
import IntervalsSync from './components/IntervalsSync';
import SyncStatus from './components/SyncStatus';
import Overview from './components/Overview';
import Cycling from './components/Cycling';
import Running from './components/Running';
import Brick from './components/Brick';
import Strength from './components/Strength';
import Sessions from './components/Sessions';
import Backup from './components/Backup';
import { ReleaseNotesPage, UpdateDialog } from './components/ReleaseNotes';
import { APP_VERSION, takeUnseenReleases } from './store/appVersion';
import { checkBackupReminder, type BackupInfo } from './store/backup';
import { deleteBodyMeasurement, deleteSession, getAllSessions, getBodyMeasurements, saveBodyMeasurement, saveWeight } from './store/db';
import { refreshOutdatedSessions } from './store/fitImport';
import { requestPersistence } from './store/persistence';
import { useIntervalsSync } from './sync/useIntervalsSync';
import { addValues, loadAthlete, sanitizeAthlete, saveAthlete } from './config/athlete';
import type { Release } from './config/releaseNotes';
import { latestValue } from './metrics/body';
import { deriveSessions } from './metrics/deriveSession';
import { computeDailyLoad, computePMC } from './metrics/load';

type Tab = 'overview' | 'sessions' | 'cycling' | 'running' | 'brick' | 'strength';

const TABS: [Tab, string][] = [
  ['overview', 'Übersicht'],
  ['sessions', 'Einheiten'],
  ['cycling', 'Rennrad'],
  ['running', 'Laufen'],
  ['brick', 'Brick'],
  ['strength', 'Kraft'],
];

/** Eigene Seite neben dem Dashboard, mit Überschrift und Rückweg. */
function SubPage({ title, onBack, children }: { title: string; onBack: () => void; children: ReactNode }) {
  return (
    <main style={{ maxWidth: 860, margin: '0 auto' }}>
      <button type="button" onClick={onBack} style={{ ...buttonStyle, marginBottom: 18 }}>
        ← Zurück
      </button>
      <h2 style={{ margin: '0 0 16px', fontSize: 22, fontWeight: 800 }}>{title}</h2>
      {children}
    </main>
  );
}

export default function App() {
  const { page, openPage } = usePage();
  const [tab, setTab] = useState<Tab>('overview');
  const [openedId, setOpenedId] = useState<number | null>(null); // Einheit, die von einem anderen Bereich aus geöffnet wurde
  const [returnTab, setReturnTab] = useState<Tab>('overview');
  const [rawSessions, setRawSessions] = useState<StoredSession[]>([]);
  const [measurements, setMeasurements] = useState<BodyMeasurement[]>([]);
  const [athlete, setAthlete] = useState(loadAthlete);
  const [loading, setLoading] = useState(true);
  const [unseenReleases, setUnseenReleases] = useState<Release[]>([]); // einmaliger Hinweis nach einem Update

  const reloadMeasurements = useCallback(async () => setMeasurements(await getBodyMeasurements()), []);

  const reload = useCallback(async () => {
    await reloadMeasurements();
    const all = await getAllSessions();
    setRawSessions(all);
    setLoading(false);
    const unseen = takeUnseenReleases(all.length > 0);
    if (unseen.length) setUnseenReleases(unseen);
    // Nach einem Update mit neuem Import-Format: aus den gespeicherten Dateien neu einlesen.
    if (await refreshOutdatedSessions(all)) setRawSessions(await getAllSessions());
  }, [reloadMeasurements]);

  useEffect(() => {
    reload();
  }, [reload]);

  const sync = useIntervalsSync(reload);
  const upload = useFitUpload(reload);

  const sessions = useMemo(() => deriveSessions(rawSessions, athlete), [rawSessions, athlete]);
  const today = useToday();
  const dailyLoad = useMemo(() => computeDailyLoad(sessions), [sessions]);
  const pmc = useMemo(() => computePMC(dailyLoad, today), [dailyLoad, today]);

  const [backupInfo, setBackupInfo] = useState<BackupInfo | null>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null); // null = noch unbekannt oder nicht unterstützt
  const hasData = rawSessions.length > 0 || measurements.length > 0;
  useEffect(() => {
    if (!hasData) return;
    setBackupInfo(checkBackupReminder());
    requestPersistence().then(setPersisted);
  }, [hasData]);

  const updateAthlete = (next: Athlete) => {
    setAthlete(next);
    saveAthlete(next);
  };

  const removeSession = async (id: number) => {
    await deleteSession(id);
    await reload();
  };

  const handleRestored = async (restoredAthlete: Partial<Athlete> | null) => {
    if (restoredAthlete) updateAthlete(sanitizeAthlete(restoredAthlete));
    await reload();
  };

  const openSession = (id: number) => {
    setOpenedId(id);
    setReturnTab(tab);
    setTab('sessions');
  };

  const returnFromSession = () => {
    setOpenedId(null);
    setTab(returnTab);
    window.scrollTo(0, 0);
  };

  const openNews = () => {
    setUnseenReleases([]);
    openPage('news');
  };

  const saveMeasurement = async (measurement: BodyMeasurement) => {
    await saveBodyMeasurement(measurement);
    await reloadMeasurements();
  };
  const removeMeasurement = async (date: Day) => {
    await deleteBodyMeasurement(date);
    await reloadMeasurements();
  };
  const weight = useMemo(() => latestValue(measurements, 'weightKg'), [measurements]);

  const navButton = (target: Page, label: string) => (
    <button
      type="button"
      aria-current={page === target ? 'page' : undefined}
      onClick={() => openPage(target)}
      style={{ ...headerButtonStyle, ...(page === target && activeGlow) }}
    >
      {label}
    </button>
  );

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
          <div style={{ display: 'flex', gap: 'clamp(6px, 2vw, 10px)', flexWrap: 'wrap' }}>
            <UploadButton upload={upload} />
            {navButton('settings', '⚙ Einstellungen')}
            {navButton('news', '✦ Das ist neu')}
          </div>
        </header>

        <UploadStatus status={upload.status} />
        <SyncStatus sync={sync} />
        {hasData && backupInfo?.due && page !== 'settings' && (
          <div style={{ marginBottom: 18, fontSize: 12.5, color: C.sub }}>
            {backupInfo.lastBackupAt ? 'Dein letztes Backup ist über 30 Tage alt.' : 'Du hast deine Daten noch nicht gesichert.'}{' '}
            <button
              type="button"
              onClick={() => openPage('settings')}
              style={{ background: 'none', border: 'none', padding: 0, color: C.accentText, fontSize: 12.5, cursor: 'pointer', textDecoration: 'underline' }}
            >
              Zur Datensicherung
            </button>
          </div>
        )}

        {page === 'settings' ? (
          <SubPage title="Einstellungen" onBack={() => openPage('dashboard')}>
            <Settings
              athlete={athlete}
              weight={weight}
              today={today}
              onChange={updateAthlete}
              onSaveWeight={async (date, weightKg) => {
                await saveWeight(date, weightKg);
                await reloadMeasurements();
              }}
            />
            <IntervalsSync sync={sync} />
            <Backup
              athlete={athlete}
              sessions={rawSessions}
              hasData={hasData}
              uploadStatus={upload.status}
              persisted={persisted}
              lastBackupAt={backupInfo?.lastBackupAt}
              onBackup={() => setBackupInfo(checkBackupReminder())}
              onRestored={handleRestored}
            />
          </SubPage>
        ) : page === 'news' ? (
          <SubPage title="Das ist neu" onBack={() => openPage('dashboard')}>
            <ReleaseNotesPage />
          </SubPage>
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

            {tab === 'overview' && (
              <Overview
                sessions={sessions}
                pmc={pmc}
                dailyLoad={dailyLoad}
                measurements={measurements}
                today={today}
                onOpenSession={openSession}
                onSaveMeasurement={saveMeasurement}
                onDeleteMeasurement={removeMeasurement}
              />
            )}
            {tab === 'sessions' && <Sessions sessions={sessions} today={today} onDelete={removeSession} initialOpenId={openedId} onReturn={returnFromSession} />}
            {tab === 'cycling' && (
              <Cycling sessions={sessions} athlete={athlete} weightKg={weight?.value ?? athlete.weightKg} today={today} onFtpChange={(ftp) => updateAthlete(addValues(athlete, today, { ftp }))} />
            )}
            {tab === 'running' && <Running sessions={sessions} zoneBounds={athlete.hrZones} today={today} />}
            {tab === 'brick' && <Brick sessions={sessions} />}
            {tab === 'strength' && <Strength sessions={sessions} today={today} onOpenSession={openSession} />}
          </>
        )}

        <footer style={{ marginTop: 30, fontSize: 11.5, color: C.sub, textAlign: 'center', lineHeight: 1.6 }}>
          FTP {athlete.ftp} W · Max-HF {athlete.maxHr} · Zonen wie Zepp-App
          <br />
          Leistungswerte nach Coggan, Belastung ohne Leistungsmesser aus der Herzfrequenz (Banister). Auswertung lokal im
          Browser, kein eigener Server. Externe Aufrufe nur bei Verbindung mit Intervals.icu.
          <div style={{ marginTop: 10 }}>Version {APP_VERSION}</div>
        </footer>
      </div>
    </div>
  );
}
