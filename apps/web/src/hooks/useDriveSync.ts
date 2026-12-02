import { useCallback, useRef, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import type { ActiveFocusState, AppPreferences, DriveSyncMeta, PersistedSyncState, SyncConflict, TesseraItem, TesseraSnapshot, ToneSettings } from "@tessera/core";
import { ALL_WORKSPACES_ID, computeActiveElapsedMs, finalizeFocusSession, isSnapshotEquivalent, mergeSnapshots3Way, tickActiveFocus } from "@tessera/core";
import { saveActiveFocusUpdatedAt } from "../services/storage";
import { AudioEngine } from "../services/audio";
import { refreshLocalOAuthToken, syncWithGoogleDrive } from "../services/storage";

interface DriveSyncDependencies {
  localOAuthConfiguredRef: MutableRefObject<boolean>;
  snapshotRef: MutableRefObject<TesseraSnapshot>;
  syncStateRef: MutableRefObject<PersistedSyncState>;
  activeFocusRef: MutableRefObject<ActiveFocusState | null>;
  activeFocusUpdatedAtRef: MutableRefObject<number>;
  oauthTokenRef: MutableRefObject<{ accessToken: string; expiresAt: number } | null>;
  lastSeenFocusSigRef: MutableRefObject<string>;
  driveConnectedRef: MutableRefObject<boolean>;
  drivePolicyRef: MutableRefObject<NonNullable<DriveSyncMeta["conflictPolicy"]>>;
  isOnlineRef: MutableRefObject<boolean>;
  syncInFlightRef: MutableRefObject<boolean>;
  pendingResyncRef: MutableRefObject<boolean>;
  retryTimerRef: MutableRefObject<number | null>;
  backoffAttemptRef: MutableRefObject<number>;
  lastPullAtRef: MutableRefObject<number>;
  setSyncing: Dispatch<SetStateAction<boolean>>;
  setSyncError: Dispatch<SetStateAction<boolean>>;
  setSyncState: Dispatch<SetStateAction<PersistedSyncState>>;
  setPrefs: Dispatch<SetStateAction<AppPreferences>>;
  setRawSnapshot: Dispatch<SetStateAction<TesseraSnapshot>>;
  setSnapshot: Dispatch<SetStateAction<TesseraSnapshot>>;
  setActiveFocus: Dispatch<SetStateAction<ActiveFocusState | null>>;
  setDriveMeta: Dispatch<SetStateAction<DriveSyncMeta>>;
  setPendingConflicts: Dispatch<SetStateAction<SyncConflict[]>>;
  setSyncOpen: Dispatch<SetStateAction<boolean>>;
  allocateNextKeyNum: (items: TesseraItem[], currentNext: number) => number;
  toneSettings: ToneSettings;
  showToast: (message: string) => void;
}

export function useDriveSync({
  localOAuthConfiguredRef,
  snapshotRef,
  syncStateRef,
  activeFocusRef,
  activeFocusUpdatedAtRef,
  oauthTokenRef,
  lastSeenFocusSigRef,
  driveConnectedRef,
  drivePolicyRef,
  isOnlineRef,
  syncInFlightRef,
  pendingResyncRef,
  retryTimerRef,
  backoffAttemptRef,
  lastPullAtRef,
  setSyncing,
  setSyncError,
  setSyncState,
  setPrefs,
  setRawSnapshot,
  setSnapshot,
  setActiveFocus,
  setDriveMeta,
  setPendingConflicts,
  setSyncOpen,
  allocateNextKeyNum,
  toneSettings,
  showToast
}: DriveSyncDependencies) {
  const runDriveSync = useCallback(
    async ({ silent = false, uploadIfClean = true }: { silent?: boolean; uploadIfClean?: boolean } = {}) => {
      if (syncInFlightRef.current) {
        pendingResyncRef.current = true;
        return;
      }
      if (silent && (!driveConnectedRef.current || !isOnlineRef.current)) return;

      if (retryTimerRef.current) {
        window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }

      syncInFlightRef.current = true;
      setSyncing(true);

      const getFreshToken = async (): Promise<string | null> => {
        let token = oauthTokenRef.current?.accessToken ?? null;
        if (localOAuthConfiguredRef.current && (!token || Date.now() >= (oauthTokenRef.current?.expiresAt ?? 0) - 60_000)) {
          const refreshed = await refreshLocalOAuthToken();
          if (refreshed) {
            oauthTokenRef.current = { accessToken: refreshed.accessToken, expiresAt: refreshed.expiresAt };
            token = refreshed.accessToken;
          }
        }
        return token;
      };

      try {
        do {
          pendingResyncRef.current = false;
          const policy = drivePolicyRef.current;
          const token = await getFreshToken();
          if (silent && driveConnectedRef.current && isOnlineRef.current && !token) {
            throw new Error("Google Drive authorization is unavailable; retrying sync");
          }

          let resolved = false;
          for (let attempt = 0; attempt < 3; attempt++) {
            const capturedSeq = syncStateRef.current.localSeq;
            const localPayload: TesseraSnapshot = {
              ...snapshotRef.current,
              activeFocus: activeFocusRef.current,
              activeFocusUpdatedAt: activeFocusUpdatedAtRef.current || undefined
            };

            const res = await syncWithGoogleDrive({
              local: localPayload,
              syncState: syncStateRef.current,
              accessToken: token,
              refreshToken: async () => {
                if (!localOAuthConfiguredRef.current) return null;
                const refreshed = await refreshLocalOAuthToken();
                if (!refreshed) return null;
                oauthTokenRef.current = { accessToken: refreshed.accessToken, expiresAt: refreshed.expiresAt };
                return refreshed.accessToken;
              },
              policy,
              uploadIfClean: uploadIfClean || syncStateRef.current.localSeq > syncStateRef.current.lastSyncedSeq
            });

            lastPullAtRef.current = Date.now();

            if (res.status === "retry_conflict") {
              setSyncState((s) => ({
                ...s,
                lastSyncedFileId: res.remoteFileId ?? s.lastSyncedFileId,
                lastSyncedRevId: res.remoteRevId ?? s.lastSyncedRevId
              }));
              continue;
            }

            if (res.status === "local_preview") {
              if (!silent) {
                AudioEngine.playCompletionTone(toneSettings);
                showToast(`Local LWW snapshot validated (${res.merged.items.length} items · sign in to sync with Google Drive)`);
              }
              resolved = true;
              break;
            }

            if (res.status === "conflicts") {
              // Advance baseSnapshot to remoteSnapshot so user resolution won't re-trigger the same conflict
              setSyncState((s) => ({
                ...s,
                lastSyncedFileId: res.remoteFileId ?? s.lastSyncedFileId,
                lastSyncedRevId: res.remoteRevId ?? s.lastSyncedRevId,
                baseSnapshot: res.remoteSnapshot ?? s.baseSnapshot
              }));
              setSyncOpen(false);
              setPendingConflicts(res.conflicts);
              resolved = true;
              break;
            }

            // status === "synced"
            backoffAttemptRef.current = 0;
            setSyncError(false);

            setPrefs((p) => {
              const nextKey = allocateNextKeyNum(res.merged.items, p.nextKeyNum);
              const aliveWorkspaces = res.merged.workspaces.filter((w) => !w.deletedAt);
              const aliveClusters = (res.merged.clusters ?? []).filter((c) => !c.deletedAt);
              const aliveBoardTabs = (res.merged.boardTabs ?? []).filter((t) => !t.deletedAt);
              const aliveDeskTabs = (res.merged.deskTabs ?? []).filter((t) => !t.deletedAt);
              const aliveBoards = (res.merged.whiteboards ?? []).filter((b) => !b.deletedAt);
              const nextWorkspaceId = p.activeWorkspaceId === ALL_WORKSPACES_ID || aliveWorkspaces.some((w) => w.id === p.activeWorkspaceId)
                ? p.activeWorkspaceId : ALL_WORKSPACES_ID;
              const nextBoardTabId =
                p.activeBoardTabId === "workflow" || aliveBoardTabs.some((t) => t.id === p.activeBoardTabId)
                  ? p.activeBoardTabId
                  : (aliveBoardTabs[0]?.id ?? "workflow");
              const nextDeskTabId =
                p.activeDeskTabId === "desk_all" || aliveDeskTabs.some((t) => t.id === p.activeDeskTabId)
                  ? p.activeDeskTabId
                  : (aliveDeskTabs[0]?.id ?? "desk_all");
              const nextWbId =
                p.activeWhiteboardId && aliveBoards.some((b) => b.id === p.activeWhiteboardId)
                  ? p.activeWhiteboardId
                  : (aliveBoards[0]?.id ?? null);
              const nextDeskTab = aliveDeskTabs.find((t) => t.id === nextDeskTabId);
              const deskTabWasRemoved = nextDeskTabId !== p.activeDeskTabId;
              const nextClusterFilter = deskTabWasRemoved ? (nextDeskTab?.clusterId ?? "all")
                : p.clusterFilter === "all" || aliveClusters.some((c) => c.id === p.clusterFilter) ? p.clusterFilter : "all";
              if (
                nextKey === p.nextKeyNum &&
                nextWorkspaceId === p.activeWorkspaceId && nextClusterFilter === p.clusterFilter &&
                nextBoardTabId === p.activeBoardTabId &&
                nextDeskTabId === p.activeDeskTabId &&
                nextWbId === p.activeWhiteboardId
              ) {
                return p;
              }
              return {
                ...p,
                nextKeyNum: nextKey,
                activeWorkspaceId: nextWorkspaceId,
                clusterFilter: nextClusterFilter,
                activeBoardTabId: nextBoardTabId,
                activeDeskTabId: nextDeskTabId,
                activeWhiteboardId: nextWbId
              };
            });

            // Check if user edited locally while fetch was in flight (BUG-11 fix)
            if (syncStateRef.current.localSeq !== capturedSeq) {
              const latestLocal = snapshotRef.current;
              const reMerged = res.remoteSnapshot
                ? mergeSnapshots3Way(syncStateRef.current.baseSnapshot, latestLocal, res.remoteSnapshot, policy)
                : { merged: latestLocal, conflicts: [] };
              setRawSnapshot(reMerged.merged);
              setSyncState((s) => ({
                ...s,
                lastSyncedSeq: capturedSeq,
                lastSyncedFileId: res.remoteFileId,
                lastSyncedRevId: res.remoteRevId,
                baseSnapshot: res.remoteSnapshot ?? res.merged
              }));
              pendingResyncRef.current = true;
              resolved = true;
              break;
            }

            let mergedSnapshot = res.merged;
            let finalizedLocallyDeletedFocus = false;
            if ((res.merged.activeFocusUpdatedAt ?? 0) > activeFocusUpdatedAtRef.current) {
              activeFocusUpdatedAtRef.current = res.merged.activeFocusUpdatedAt ?? 0;
              saveActiveFocusUpdatedAt(activeFocusUpdatedAtRef.current);
              const rawRemoteFocus = res.merged.activeFocus ?? null;
              const remoteItemAlive = rawRemoteFocus ? res.merged.items.some((i) => i.id === rawRemoteFocus.itemId && !i.deletedAt) : false;
              const normalizedFocus = (remoteItemAlive ? rawRemoteFocus : null)?.running
                ? tickActiveFocus(rawRemoteFocus!, Date.now()).next : (remoteItemAlive ? rawRemoteFocus : null);
              lastSeenFocusSigRef.current = normalizedFocus
                ? `${normalizedFocus.itemId}:${normalizedFocus.running}:${normalizedFocus.plannedSec}:${normalizedFocus.interruptions.length}` : "none";
              setActiveFocus(normalizedFocus);
              const localFocus = activeFocusRef.current;
              const deletedLocalFocusItem = localFocus
                ? res.merged.items.find((item) => item.id === localFocus.itemId && Boolean(item.deletedAt)) : null;
              if (localFocus && deletedLocalFocusItem && localFocus.itemId !== normalizedFocus?.itemId) {
                const now = Date.now();
                const elapsedSec = Math.floor(computeActiveElapsedMs(localFocus, now) / 1000);
                if (elapsedSec >= 15) {
                  const session = finalizeFocusSession(localFocus, deletedLocalFocusItem, false, now);
                  mergedSnapshot = { ...res.merged, updatedAt: now, sessions: [session, ...res.merged.sessions],
                    items: res.merged.items.map((item) => item.id === deletedLocalFocusItem.id
                      ? { ...item, loggedMin: item.loggedMin + session.actualMinutes, updatedAt: now } : item) };
                  finalizedLocallyDeletedFocus = true;
                }
              }
            }

            if (!isSnapshotEquivalent(snapshotRef.current, mergedSnapshot)) {
              if (finalizedLocallyDeletedFocus) setSnapshot(mergedSnapshot);
              else setRawSnapshot(mergedSnapshot);
            }
            setSyncState((s) => ({
              ...s,
              lastSyncedSeq: capturedSeq,
              lastSyncedFileId: res.remoteFileId,
              lastSyncedRevId: res.remoteRevId,
              baseSnapshot: res.remoteSnapshot ?? res.merged
            }));
            const summaryParts: string[] = [];
            if (res.stats.cloudToLocal > 0) summaryParts.push(`${res.stats.cloudToLocal} ↓ cloud`);
            if (res.stats.localToCloud > 0) summaryParts.push(`${res.stats.localToCloud} ↑ local`);
            if (res.stats.autoResolved > 0) summaryParts.push(`${res.stats.autoResolved} auto-merged`);
            const summaryText = summaryParts.length > 0 ? summaryParts.join(" · ") : "Up to date";

            setDriveMeta((m) => ({
              ...m,
              connected: true,
              accountEmail: m.accountEmail || "Google User",
              lastSyncedAt: Date.now(),
              syncCount: res.uploaded ? m.syncCount + 1 : m.syncCount,
              lastSummary: summaryText
            }));

            if (!silent) {
              AudioEngine.playCompletionTone(toneSettings);
              showToast(`Synced ✓ (${summaryText})`);
            } else if (res.stats.cloudToLocal > 0) {
              showToast(`Synced from Cloud (${summaryText})`);
            }
            resolved = true;
            break;
          }

          if (!resolved && !silent) {
            showToast("Drive changed concurrently — please retry Sync Now");
          }
        } while (pendingResyncRef.current && driveConnectedRef.current && isOnlineRef.current);
      } catch (err) {
        setSyncError(true);
        if (driveConnectedRef.current && isOnlineRef.current) {
          const delayMs = Math.min(120_000, 5000 * Math.pow(3, backoffAttemptRef.current));
          backoffAttemptRef.current = Math.min(4, backoffAttemptRef.current + 1);
          retryTimerRef.current = window.setTimeout(() => {
            void runDriveSyncRef.current({ silent: true, uploadIfClean: true });
          }, delayMs);
        }
        if (!silent) showToast(err instanceof Error ? err.message : "Sync failed");
      } finally {
        syncInFlightRef.current = false;
        setSyncing(false);
      }
    },
    [allocateNextKeyNum, setSnapshot, setSyncError, setSyncing, toneSettings, showToast]
  );
  const runDriveSyncRef = useRef(runDriveSync);
  runDriveSyncRef.current = runDriveSync;
  const handleSyncNow = () => runDriveSync({ silent: false, uploadIfClean: true });
  return { runDriveSync, handleSyncNow };
}
