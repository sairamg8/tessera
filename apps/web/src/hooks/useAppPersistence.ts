import { useEffect, useRef, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import type { ActiveFocusState, AppPreferences, DriveSyncMeta, PersistedSyncState, TesseraSnapshot } from "@tessera/core";
import { sanitizeSnapshot } from "@tessera/core";
import {
  FOCUS_STORAGE_KEY,
  fetchLocalOAuthStatus,
  loadActiveFocus,
  loadPreferencesFromIdb,
  loadPreferencesUpdatedAt,
  loadSnapshotFromIdb,
  loadSyncStateFromIdb,
  refreshLocalOAuthToken,
  saveActiveFocus,
  saveActiveFocusUpdatedAt,
  saveDriveMeta,
  savePreferences,
  saveSnapshot,
  saveSyncState,
  syncAndroidSystemBarTheme
} from "../services/storage";

interface AppPersistenceDependencies {
  snapshot: TesseraSnapshot;
  setRawSnapshot: Dispatch<SetStateAction<TesseraSnapshot>>;
  syncState: PersistedSyncState;
  setSyncState: Dispatch<SetStateAction<PersistedSyncState>>;
  prefs: AppPreferences;
  setPrefs: Dispatch<SetStateAction<AppPreferences>>;
  storageHydrated: boolean;
  setStorageHydrated: Dispatch<SetStateAction<boolean>>;
  setOauthStatusReady: Dispatch<SetStateAction<boolean>>;
  activeFocus: ActiveFocusState | null;
  setActiveFocus: Dispatch<SetStateAction<ActiveFocusState | null>>;
  driveMeta: DriveSyncMeta;
  setDriveMeta: Dispatch<SetStateAction<DriveSyncMeta>>;
  syncStateRef: MutableRefObject<PersistedSyncState>;
  snapshotRef: MutableRefObject<TesseraSnapshot>;
  activeFocusUpdatedAtRef: MutableRefObject<number>;
  setLocalOAuthConfigured: Dispatch<SetStateAction<boolean>>;
  oauthTokenRef: MutableRefObject<{ accessToken: string; expiresAt: number } | null>;
  quotaWarnedRef: MutableRefObject<boolean>;
  showToast: (message: string) => void;
}

export function useAppPersistence(deps: AppPersistenceDependencies) {
  const {
    snapshot, setRawSnapshot, syncState, setSyncState, prefs, setPrefs, storageHydrated, setStorageHydrated, setOauthStatusReady, activeFocus, setActiveFocus,
    driveMeta, setDriveMeta, syncStateRef, snapshotRef, activeFocusUpdatedAtRef,
    setLocalOAuthConfigured, oauthTokenRef, quotaWarnedRef, showToast
  } = deps;
  const mountPrefsRef = useRef(prefs);
  const prefsDirtyBeforeHydrationRef = useRef(false);
  useEffect(() => {
    if (!storageHydrated && prefs !== mountPrefsRef.current) {
      prefsDirtyBeforeHydrationRef.current = true;
    }
    document.documentElement.setAttribute("data-theme", prefs.theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute("content", prefs.theme === "obsidian" ? "#0a0d14" : "#f5f7f2");
    }
    syncAndroidSystemBarTheme(prefs.theme);
    if (storageHydrated) savePreferences(prefs);
  }, [prefs, storageHydrated]);

  useEffect(() => {
    const res = saveSnapshot(snapshot);
    if (!res.ok && res.quotaExceeded && !quotaWarnedRef.current) {
      quotaWarnedRef.current = true;
      showToast("Snapshot exceeds 5MB localStorage — safely persisted in IndexedDB.");
    } else if (res.ok) {
      quotaWarnedRef.current = false;
    }
  }, [snapshot, showToast]);

  useEffect(() => {
    saveSyncState(syncState);
  }, [syncState]);

  const focusActionSig = activeFocus
    ? `${activeFocus.itemId}:${activeFocus.running}:${activeFocus.plannedSec}:${activeFocus.interruptions.length}`
    : "none";
  const lastSeenFocusSigRef = useRef(focusActionSig);

  useEffect(() => {
    saveActiveFocus(activeFocus);
  }, [activeFocus]);

  useEffect(() => {
    if (focusActionSig === lastSeenFocusSigRef.current) return;
    lastSeenFocusSigRef.current = focusActionSig;
    activeFocusUpdatedAtRef.current = Date.now();
    saveActiveFocusUpdatedAt(activeFocusUpdatedAtRef.current);
    setSyncState((s) => ({ ...s, localSeq: s.localSeq + 1 }));
  }, [focusActionSig]);

  // Hydrate larger/newer snapshot or syncState from IndexedDB on initial mount
  useEffect(() => {
    let active = true;
    const mountSeq = syncStateRef.current.localSeq;
    void (async () => {
      try {
        const [idbSnap, idbSync, idbPrefs] = await Promise.all([
          loadSnapshotFromIdb(), loadSyncStateFromIdb(), loadPreferencesFromIdb()
        ]);
        if (!active) return;
        if (idbPrefs && !prefsDirtyBeforeHydrationRef.current && idbPrefs.updatedAt > loadPreferencesUpdatedAt()) setPrefs(idbPrefs.prefs);
        if (idbSync && idbSync.localSeq > syncStateRef.current.localSeq) setSyncState(idbSync);
        if (idbSnap && idbSnap.updatedAt > snapshotRef.current.updatedAt && syncStateRef.current.localSeq === mountSeq) {
          setRawSnapshot(sanitizeSnapshot(idbSnap));
          if ((idbSnap.activeFocusUpdatedAt ?? 0) > activeFocusUpdatedAtRef.current) {
            activeFocusUpdatedAtRef.current = idbSnap.activeFocusUpdatedAt ?? 0;
            saveActiveFocusUpdatedAt(activeFocusUpdatedAtRef.current);
          }
        }
      } catch {
        // Fallback to localStorage-hydrated state when IndexedDB read fails
      } finally {
        if (active) setStorageHydrated(true);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Sync activeFocus across open browser tabs via localStorage storage event
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === FOCUS_STORAGE_KEY) {
        const nextFocus = loadActiveFocus();
        lastSeenFocusSigRef.current = nextFocus
          ? `${nextFocus.itemId}:${nextFocus.running}:${nextFocus.plannedSec}:${nextFocus.interruptions.length}`
          : "none";
        setActiveFocus(nextFocus);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    saveDriveMeta(driveMeta);
  }, [driveMeta]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const status = await fetchLocalOAuthStatus();
        if (!active) return;
        setLocalOAuthConfigured(status.configured);
        if (status.clientId) setDriveMeta((m) => (m.clientId === status.clientId ? m : { ...m, clientId: status.clientId || m.clientId }));
        if (status.hasRefreshToken) {
          const refreshed = await refreshLocalOAuthToken();
          if (!active || !refreshed) return;
          oauthTokenRef.current = { accessToken: refreshed.accessToken, expiresAt: refreshed.expiresAt };
          setDriveMeta((m) => ({ ...m, connected: true, accountEmail: refreshed.email ?? m.accountEmail }));
        }
      } catch {
        // Ignore OAuth startup probe failure in offline/static mode
      } finally {
        if (active) setOauthStatusReady(true);
      }
    })();
    return () => {
      active = false;
    };
  }, []);


  return { lastSeenFocusSigRef };
}
