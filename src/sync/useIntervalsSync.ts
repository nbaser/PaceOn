import { useCallback, useEffect, useRef, useState } from 'react';
import type { Day } from '../types';
import { clearApiKey, isNetworkError, loadApiKey, saveApiKey, testConnection } from './intervals';
import { clearSyncState, isAutoSyncDue, loadSyncState, runSync, saveSyncState, type SyncProgress, type SyncResult, type SyncState } from './syncSessions';

export type IntervalsConnection = ReturnType<typeof useIntervalsSync>;

/** Hält Verbindung und Sync-Zustand; gleicht beim Öffnen der App automatisch ab. */
export function useIntervalsSync(onImported: () => Promise<void>) {
  const [apiKey, setApiKey] = useState(loadApiKey);
  const [state, setState] = useState(loadSyncState);
  const [progress, setProgress] = useState<SyncProgress | null>(null); // null = kein Abgleich aktiv
  const [result, setResult] = useState<SyncResult | null>(null);
  const running = useRef(false);

  const updateState = useCallback((patch: Partial<SyncState>) => {
    const next = { ...loadSyncState(), ...patch };
    saveSyncState(next);
    setState(next);
  }, []);

  const sync = useCallback(
    async ({ full = false } = {}) => {
      const key = loadApiKey();
      if (!key || running.current) return;
      running.current = true;
      const startedAt = Date.now();
      const isCancelled = () => loadApiKey() !== key;
      setResult(null);
      setProgress({ current: 0, total: 0 });
      try {
        const outcome = await runSync({ apiKey: key, state: loadSyncState(), full, isCancelled, onProgress: setProgress });
        if (outcome.added + outcome.updated > 0) await onImported();
        if (isCancelled()) return;
        setResult(outcome);
        if (!outcome.error) updateState({ lastSyncAt: startedAt, lastAttemptAt: startedAt });
        // Ohne Netz soll das nächste Öffnen sofort einen neuen Versuch starten.
        else if (!isNetworkError(outcome.error)) updateState({ lastAttemptAt: startedAt });
      } finally {
        running.current = false;
        setProgress(null);
      }
    },
    [onImported, updateState]
  );

  useEffect(() => {
    // Eine installierte App bleibt oft im Hintergrund offen: Zurückkehren zählt als Öffnen.
    const autoSync = () => {
      if (document.visibilityState === 'visible' && isAutoSyncDue(loadSyncState())) sync();
    };
    autoSync();
    document.addEventListener('visibilitychange', autoSync);
    return () => document.removeEventListener('visibilitychange', autoSync);
  }, [sync]);

  /** Prüft den Key, speichert ihn und startet den ersten Abgleich. Wirft bei Misserfolg. */
  const connect = async (key: string, startDate: Day) => {
    await testConnection(key);
    saveApiKey(key);
    setApiKey(key);
    updateState({ startDate });
    sync({ full: true });
  };

  const disconnect = () => {
    clearApiKey();
    clearSyncState();
    setApiKey(null);
    setState(loadSyncState());
    setResult(null);
  };

  return {
    connected: Boolean(apiKey),
    startDate: state.startDate,
    lastSyncAt: state.lastSyncAt,
    progress,
    result,
    connect,
    disconnect,
    test: () => testConnection(apiKey ?? ''),
    setStartDate: (startDate: Day) => updateState({ startDate }),
    sync,
  };
}
