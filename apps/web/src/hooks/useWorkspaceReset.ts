import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import type { AppPreferences, PersistedSyncState, SyncConflict, TesseraItem, TesseraSnapshot } from "@tessera/core";
import { ALL_WORKSPACES_ID, buildResetSnapshot, createBlankSnapshot, createInitialSnapshot } from "@tessera/core";
import type { DialogConfig, DialogResult } from "../components/modalTypes";
import { saveActiveFocusUpdatedAt } from "../services/storage";

interface WorkspaceResetDependencies {
  snapshot: TesseraSnapshot;
  syncState: PersistedSyncState;
  setSnapshot: Dispatch<SetStateAction<TesseraSnapshot>>;
  setSyncState: Dispatch<SetStateAction<PersistedSyncState>>;
  setPendingConflicts: Dispatch<SetStateAction<SyncConflict[]>>;
  activeFocusUpdatedAtRef: MutableRefObject<number>;
  zenDirtyRef?: MutableRefObject<boolean>;
  setActiveFocus: Dispatch<SetStateAction<import("@tessera/core").ActiveFocusState | null>>;
  setZenTarget: Dispatch<SetStateAction<{ item: TesseraItem; isNew: boolean } | null>>;
  setPrefs: Dispatch<SetStateAction<AppPreferences>>;
  askDialog: (config: DialogConfig) => Promise<DialogResult | null>;
  showToast: (message: string) => void;
}

export function useWorkspaceReset({
  snapshot, syncState, setSnapshot, setSyncState, setPendingConflicts,
  activeFocusUpdatedAtRef, zenDirtyRef, setActiveFocus, setZenTarget, setPrefs, askDialog, showToast
}: WorkspaceResetDependencies) {
  const handleWorkspaceReset = async (mode: "demo" | "blank") => {
    const isBlank = mode === "blank";
    const res = await askDialog({
      title: isBlank ? "Factory Data Reset (Blank App)?" : "Reset Demo Workspace?",
      message: isBlank
        ? "Deletes all notes, tasks, boards, sessions, clusters, and extra workspaces, leaving 1 blank Personal workspace starting at TES-1. Syncs cleanly across devices."
        : "Restore default workspaces, 18 sample notes, and sample Excalidraw planning boards?",
      confirmText: isBlank ? "Factory Reset" : "Reset Demo",
      danger: true
    });
    if (!res) return;
    const now = Math.max(Date.now(), snapshot.updatedAt + 1);
    const targetSeed = isBlank ? createBlankSnapshot(now) : createInitialSnapshot(now);
    const resetSnap = buildResetSnapshot(targetSeed, snapshot, syncState.baseSnapshot, now);
    setSnapshot(resetSnap);
    setSyncState((s) => ({ ...s, baseSnapshot: null }));
    setPendingConflicts([]);
    activeFocusUpdatedAtRef.current = now;
    saveActiveFocusUpdatedAt(now);
    setActiveFocus(null);
    if (zenDirtyRef) zenDirtyRef.current = false;
    setZenTarget(null);
    setPrefs((p) => ({
      ...p,
      activeWorkspaceId: ALL_WORKSPACES_ID,
      clusterFilter: "all",
      vitalityFilter: "all",
      statusFilter: "all",
      activeBoardTabId: "workflow",
      activeDeskTabId: "desk_all",
      activeWhiteboardId: isBlank ? null : "wb_eng_1",
      wbCollapsedFolders: {},
      nextKeyNum: isBlank ? 1 : 19
    }));
    showToast(isBlank ? "Factory reset complete — blank workspace ready" : "Demo data restored");
  };

  return handleWorkspaceReset;
}
