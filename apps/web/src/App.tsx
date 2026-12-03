import { useEffect, useMemo, useRef } from "react";
import { createInitialSnapshot } from "@tessera/core";
import { AudioEngine } from "./services/audio";
import { createLocalId } from "./services/createLocalId";
import { useFocusActions } from "./hooks/useFocusActions";
import { useAppState, DEFAULT_TONES } from "./hooks/useAppState";
import { useItemUpdate } from "./hooks/useItemUpdate";
import { useItemCreation } from "./hooks/useItemCreation";
import { useZenDraftActions } from "./hooks/useZenDraftActions";
import { useWorkspaceData } from "./hooks/useWorkspaceData";
import { useAppPersistence } from "./hooks/useAppPersistence";
import { useFocusTicker } from "./hooks/useFocusTicker";
import { useAppShortcuts } from "./hooks/useAppShortcuts";
import { useDriveSync } from "./hooks/useDriveSync";
import { useDriveSyncEffects } from "./hooks/useDriveSyncEffects";
import { useDeviceCodePolling } from "./hooks/useDeviceCodePolling";
import { useFocusPlatform } from "./hooks/useFocusPlatform";
import { useAndroidBackHandler } from "./hooks/useAndroidBackHandler";
import { useAndroidUi } from "./hooks/useAndroidUi";
import { useWorkspaceReset } from "./hooks/useWorkspaceReset";
import { SyncOverlays } from "./components/SyncOverlays";
import { AppStage } from "./components/AppStage";
import { AppChrome } from "./components/AppChrome";
import { AndroidBottomNav } from "./components/AndroidBottomNav";
import { AndroidFab } from "./components/AndroidFab";
import { ConflictOverlay } from "./components/ConflictOverlay";
import { AttachmentPreviewModal, CommandPaletteModal, NewBoardWizardModal, ToneSettingsModal } from "./components/Modals";

export function App() {
  const {
    snapshot, setRawSnapshot, syncState, setSyncState, prefs, setPrefs,
    activeFocus, setActiveFocus, driveMeta, setDriveMeta, ambientPlaying, setAmbientPlaying,
    zenTarget, setZenTarget, zenDirtyRef, saveSignal, setSaveSignal,
    cmdOpen, setCmdOpen, syncOpen, setSyncOpen, tonesOpen, setTonesOpen, syncing, setSyncing, syncError, setSyncError, storageHydrated, setStorageHydrated, oauthStatusReady, setOauthStatusReady,
    isOnline, setIsOnline, localOAuthConfigured, setLocalOAuthConfigured, localOAuthConfiguredRef,
    pendingDeviceAuth, setPendingDeviceAuth, devicePrompt, oauthTokenRef,
    syncStateRef, pendingSync, syncInFlightRef, pendingResyncRef, retryTimerRef, backoffAttemptRef,
    lastPullAtRef, activeFocusUpdatedAtRef, snapshotRef, pendingConflicts, setPendingConflicts,
    setSnapshot, previewAttachment, setPreviewAttachment, boardWizardPreset, setBoardWizardPreset,
    boardWizardOpen, setBoardWizardOpen, toast, setToast, dialogConfig, setDialogConfig,
    activeFocusRef, quotaWarnedRef, showToast, askDialog, closeDialog
  } = useAppState();

  const { lastSeenFocusSigRef } = useAppPersistence({
    snapshot, setRawSnapshot, syncState, setSyncState, prefs, setPrefs, storageHydrated, setStorageHydrated, setOauthStatusReady, activeFocus, setActiveFocus,
    driveMeta, setDriveMeta, syncStateRef, snapshotRef, activeFocusUpdatedAtRef,
    setLocalOAuthConfigured, oauthTokenRef, quotaWarnedRef, showToast
  });

  const toneSettings = prefs.toneSettings ?? DEFAULT_TONES;
  useFocusTicker(activeFocus, setActiveFocus, toneSettings, showToast, activeFocusRef);

  const attemptCloseZen = useAppShortcuts({
    zenDirtyRef, zenTarget, setZenTarget, setSaveSignal, setCmdOpen, setSyncOpen,
    setTonesOpen, setBoardWizardOpen, setPendingConflicts, setPreviewAttachment,
    setPrefs, dialogConfig, closeDialog, askDialog, cmdOpen, syncOpen, tonesOpen,
    boardWizardOpen, hasConflicts: pendingConflicts.length > 0,
    hasPreviewAttachment: Boolean(previewAttachment)
  });

  const { workspaceItems, workspaceClusters, workspaceSessions, filteredItems } = useWorkspaceData(snapshot, prefs);
  const applyItemUpdateWithWip = useItemUpdate({
    prefs, snapshotRef, activeFocusRef, setActiveFocus, setSnapshot, showToast
  });
  const { allocateNextKeyNum, buildItemObject, commitNewItem } = useItemCreation({
    snapshot, prefs, activeFocusRef, setPrefs, setActiveFocus, setSnapshot
  });
  const { openItemInZen, openNewDraftInZen, handleSaveZenDraft, duplicateDraftInZen, recoverDeletedDraft } = useZenDraftActions({
    snapshot, snapshotRef, prefs, activeFocusRef, zenDirtyRef, setActiveFocus, setPrefs, setSnapshot,
    setZenTarget, askDialog, showToast, allocateNextKeyNum, buildItemObject
  });

  const {
    handleStartFocus,
    handleHoldOrBlockFocus,
    handleCompleteFocus,
    handleExtendFocus,
    handleStopFocus,
    handleCreateTether,
    handleEditTether
  } = useFocusActions({
    snapshot,
    snapshotRef,
    activeFocusRef,
    setActiveFocus,
    setSnapshot,
    askDialog,
    applyItemUpdateWithWip,
    showToast,
    toneSettings
  });

  const driveConnectedRef = useRef(driveMeta.connected);
  driveConnectedRef.current = driveMeta.connected;
  const drivePolicyRef = useRef(driveMeta.conflictPolicy ?? "auto");
  drivePolicyRef.current = driveMeta.conflictPolicy ?? "auto";
  const isOnlineRef = useRef(isOnline);
  isOnlineRef.current = isOnline;

  const initialCloudPullStartedRef = useRef(false);
  const { runDriveSync, handleSyncNow } = useDriveSync({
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
  });

  useEffect(() => {
    if (initialCloudPullStartedRef.current || !storageHydrated || !oauthStatusReady || !driveMeta.connected || !isOnline) return;
    initialCloudPullStartedRef.current = true;
    void runDriveSync({ silent: true, uploadIfClean: syncStateRef.current.localSeq > syncStateRef.current.lastSyncedSeq });
  }, [driveMeta.connected, isOnline, oauthStatusReady, runDriveSync, storageHydrated]);

  useDriveSyncEffects({
    pendingSync, syncState, driveConnected: driveMeta.connected, hasPendingDeviceAuth: Boolean(pendingDeviceAuth), isOnline, setIsOnline,
    setActiveFocus, driveConnectedRef, syncStateRef, backoffAttemptRef, lastPullAtRef,
    retryTimerRef, runDriveSync
  });

  const pollDeviceOnceRef = useDeviceCodePolling({
    pendingDeviceAuth, setPendingDeviceAuth, setSyncOpen, oauthTokenRef,
    driveConnectedRef, setDriveMeta, runDriveSync, showToast
  });

  const activeFocusItem = useFocusPlatform(snapshot, activeFocus, setActiveFocus, setSnapshot, toneSettings, showToast, storageHydrated);
  const {
    androidUi,
    moreSheetOpen,
    setMoreSheetOpen,
    focusSheetOpen,
    setFocusSheetOpen
  } = useAndroidUi(Boolean(activeFocus && activeFocusItem), Boolean(zenTarget));

  useAndroidBackHandler({
    dialogConfig, closeDialog, previewAttachment, setPreviewAttachment, pendingConflicts,
    setPendingConflicts, boardWizardOpen, setBoardWizardOpen, tonesOpen, setTonesOpen,
    syncOpen, setSyncOpen, cmdOpen, setCmdOpen,
    focusSheetOpen, setFocusSheetOpen, moreSheetOpen, setMoreSheetOpen,
    zenTarget, attemptCloseZen
  });

  // Sync live Zen target item when snapshot updates externally
  const liveZenItem = useMemo(() => {
    if (!zenTarget) return null;
    if (zenTarget.isNew) return zenTarget.item;
    return snapshot.items.find((i) => i.id === zenTarget.item.id && !i.deletedAt) ?? null;
  }, [zenTarget, snapshot.items]);

  const boardTabs = snapshot.boardTabs ?? createInitialSnapshot().boardTabs!;
  const deskTabs = snapshot.deskTabs ?? createInitialSnapshot().deskTabs!;
  const activeConflict = pendingConflicts[0] ?? null;

  const handleWorkspaceReset = useWorkspaceReset({
    snapshot, syncState, setSnapshot, setSyncState, setPendingConflicts,
    activeFocusUpdatedAtRef, zenDirtyRef, setActiveFocus, setZenTarget, setPrefs, askDialog, showToast
  });

  return (
    <div className={`app-root ${androidUi ? "is-android-ui" : ""} ${prefs.controlsHidden ? "has-hidden-controls" : ""} ${activeFocus && activeFocusItem ? "has-active-focus" : ""} ${zenTarget ? "has-zen-editor" : ""}`}>
      <AppChrome
        prefs={prefs}
        setPrefs={setPrefs}
        workspaces={snapshot.workspaces}
        items={snapshot.items}
        filteredCount={filteredItems.length}
        totalInWorkspace={workspaceItems.length}
        isOnline={isOnline}
        pendingSync={pendingSync}
        driveConnected={driveMeta.connected}
        syncing={syncing}
        syncError={syncError}
        setCmdOpen={setCmdOpen}
        setSyncOpen={setSyncOpen}
        showToast={showToast}
        askDialog={askDialog}
        setSnapshot={setSnapshot}
      />

      <AppStage {...{
        prefs, setPrefs, snapshot, filteredItems, workspaceClusters, boardTabs, activeFocus,
        androidUi, focusSheetOpen, setFocusSheetOpen,
        askDialog, commitNewItem, showToast, openNewDraftInZen, applyItemUpdateWithWip,
        openItemInZen, handleStartFocus, setSnapshot, workspaceItems, deskTabs, zenTarget,
        handleCreateTether, handleEditTether, workspaceSessions, boardWizardPreset,
        setBoardWizardPreset, boardWizardOpen, setBoardWizardOpen, toneSettings, driveMeta,
        isOnline, ambientPlaying, setAmbientPlaying, setSyncOpen, snapshotRef, syncStateRef,
        setSyncState, setPendingConflicts, activeFocusUpdatedAtRef, setActiveFocus,
        setZenTarget, allocateNextKeyNum, handleWorkspaceReset, item: liveZenItem, saveSignal,
        zenDirtyRef, activeFocusRef, setPreviewAttachment, handleSaveZenDraft,
        attemptCloseZen, duplicateDraftInZen, recoverDeletedDraft,
        activeFocusItem, handleHoldOrBlockFocus, handleCompleteFocus, handleExtendFocus,
        handleStopFocus
      }} />

      {androidUi && !zenTarget && (
        <>
          <AndroidFab
            visible={prefs.view === "table" || prefs.view === "board"}
            label={prefs.view === "board" ? "New Card" : "New Note"}
            onClick={() => void openNewDraftInZen({ status: "todo", vitality: "spark" })}
          />
          <AndroidBottomNav
            prefs={prefs}
            setPrefs={setPrefs}
            moreSheetOpen={moreSheetOpen}
            setMoreSheetOpen={setMoreSheetOpen}
            setSyncOpen={setSyncOpen}
          />
        </>
      )}

      <SyncOverlays
        dialogConfig={dialogConfig}
        closeDialog={closeDialog}
        syncOpen={syncOpen}
        setSyncOpen={setSyncOpen}
        driveMeta={driveMeta}
        setDriveMeta={setDriveMeta}
        snapshot={snapshot}
        syncing={syncing}
        localOAuthConfigured={localOAuthConfigured}
        setLocalOAuthConfigured={setLocalOAuthConfigured}
        devicePrompt={devicePrompt}
        oauthTokenRef={oauthTokenRef}
        setPendingDeviceAuth={setPendingDeviceAuth}
        pollDeviceOnceRef={pollDeviceOnceRef}
        setPendingConflicts={setPendingConflicts}
        handleSyncNow={handleSyncNow}
        showToast={showToast}
      />

      <ConflictOverlay
        activeConflict={activeConflict}
        setPendingConflicts={setPendingConflicts}
        setSnapshot={setSnapshot}
        setSyncState={setSyncState}
        commitNewItem={commitNewItem}
        showToast={showToast}
      />

      <ToneSettingsModal
        open={tonesOpen}
        settings={toneSettings}
        onClose={() => setTonesOpen(false)}
        onUpdate={(next) => setPrefs((p) => ({ ...p, toneSettings: next }))}
        onPreview={(next) => AudioEngine.playCompletionTone(next)}
      />

      <AttachmentPreviewModal attachment={previewAttachment} onClose={() => setPreviewAttachment(null)} />

      <NewBoardWizardModal
        open={boardWizardOpen}
        workspaces={snapshot.workspaces}
        items={snapshot.items}
        preset={boardWizardPreset}
        onClose={() => setBoardWizardOpen(false)}
        onCreate={({ title, workspaceId, mode, taskId, taskKey, newTaskPriority, newTaskMinutes, keepOpen }) => {
          let resolvedTaskId = taskId;
          let resolvedTaskKey = taskKey;
          if (mode === "new_task") {
            const created = commitNewItem({
              title,
              workspaceId,
              priority: newTaskPriority,
              estimatedMin: newTaskMinutes,
              tags: ["whiteboard"]
            });
            resolvedTaskId = created.id;
            resolvedTaskKey = created.key;
          }
          const now = Date.now();
          const newBoardId = createLocalId("wb");
          setSnapshot((prev) => ({
            ...prev,
            updatedAt: now,
            whiteboards: [
              ...prev.whiteboards,
              {
                id: newBoardId,
                workspaceId,
                taskId: resolvedTaskId,
                taskKey: resolvedTaskKey,
                name: title,
                sceneJson: JSON.stringify({ elements: [], appState: { viewBackgroundColor: "#ffffff" }, files: {} }),
                updatedAt: now
              }
            ]
          }));
          setPrefs((p) => ({
            ...p,
            activeWhiteboardId: newBoardId,
            view: "whiteboard",
            wbCollapsedFolders: { ...(p.wbCollapsedFolders ?? {}), [workspaceId]: false }
          }));
          if (!keepOpen) {
            setBoardWizardOpen(false);
          }
          showToast(resolvedTaskKey ? `Linked board to ${resolvedTaskKey}` : `Created standalone board "${title}"`);
        }}
      />

      <CommandPaletteModal
        open={cmdOpen}
        items={snapshot.items}
        onClose={() => setCmdOpen(false)}
        onSelectItem={(item) => void openItemInZen(item.id)}
        onCreateDraft={() => void openNewDraftInZen({ status: "todo", vitality: "spark" })}
        onSetView={(view) => setPrefs((p) => ({ ...p, view }))}
        onToggleTheme={() => setPrefs((p) => ({ ...p, theme: p.theme === "warm" ? "obsidian" : "warm" }))}
        onToggleControls={() => setPrefs((p) => ({ ...p, controlsHidden: !p.controlsHidden }))}
        onOpenSync={() => setSyncOpen(true)}
        onOpenTones={() => setTonesOpen(true)}
        onFactoryReset={() => void handleWorkspaceReset("blank")}
      />

      {toast && <div className="toast-pill">{toast}</div>}
    </div>
  );
}
