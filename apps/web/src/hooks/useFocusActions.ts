import { useCallback, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import type { ActiveFocusState, TesseraItem, TesseraSnapshot, Tether, ToneSettings, TaskStatus } from "@tessera/core";
import {
  computeActiveElapsedMs,
  createActiveFocus,
  extendActiveFocus,
  finalizeFocusSession,
  formatFocusDisplay,
  pauseActiveFocus,
  toggleFocusPause,
  updateActiveFocusDuration
} from "@tessera/core";
import { AudioEngine } from "../services/audio";
import { createLocalId } from "../services/createLocalId";
import { checkAndroidNotificationPermission, checkAndroidOverlayPermission, isAndroidNative, requestAndroidNotificationPermission, requestAndroidOverlayPermission } from "../services/storage";
import type { DialogConfig, DialogResult } from "../components/modalTypes";

interface FocusActionDependencies {
  snapshot: TesseraSnapshot;
  snapshotRef: MutableRefObject<TesseraSnapshot>;
  activeFocusRef: MutableRefObject<ActiveFocusState | null>;
  setActiveFocus: Dispatch<SetStateAction<ActiveFocusState | null>>;
  setSnapshot: Dispatch<SetStateAction<TesseraSnapshot>>;
  askDialog: (config: DialogConfig) => Promise<DialogResult | null>;
  applyItemUpdateWithWip: (id: string, patch: Partial<TesseraItem>) => void;
  showToast: (message: string) => void;
  toneSettings: ToneSettings;
}

export function useFocusActions({
  snapshot,
  snapshotRef,
  activeFocusRef,
  setActiveFocus,
  setSnapshot,
  askDialog,
  applyItemUpdateWithWip,
  showToast,
  toneSettings
}: FocusActionDependencies) {
  // FlexPomo Single-Active-Task Focus Lock (accepts id or fresh item object, enforces Auto-Hold)
  const handleStartFocus = useCallback(
    async (itemOrId: string | TesseraItem) => {
      let target =
        typeof itemOrId === "string"
          ? snapshot.items.find((i) => i.id === itemOrId && !i.deletedAt)
          : itemOrId;
      if (!target) return;
      const requestedTarget = target;

      const curFocus = activeFocusRef.current;
      if (curFocus?.itemId === requestedTarget.id) {
        const now = Date.now();
        setActiveFocus((cur) => {
          if (!cur) return cur;
          const synced = updateActiveFocusDuration(cur, requestedTarget.estimatedMin, requestedTarget.loggedMin, now);
          return toggleFocusPause(synced, now);
        });
        AudioEngine.playPop(curFocus.running ? 420 : 600, 0.05);
        return;
      }

      if (curFocus && curFocus.itemId !== requestedTarget.id) {
        const curItem = snapshot.items.find((i) => i.id === curFocus.itemId && !i.deletedAt);
        if (curItem) {
          const res = await askDialog({
            title: "Switch Active Focus?",
            message: curFocus.running
              ? `Currently focusing on "${curItem.title}" (${formatFocusDisplay(curFocus)}). Put "${curItem.key}" On Hold and start "${requestedTarget.title}"?`
              : `Focus on "${curItem.title}" is paused. Switch to "${requestedTarget.title}"?`,
            confirmText: curFocus.running ? "Hold & Switch" : "Switch Focus",
            cancelText: "Keep Current"
          });
          if (!res) return;

          const latestTarget = snapshotRef.current.items.find((i) => i.id === requestedTarget.id && !i.deletedAt);
          if (!latestTarget) return;
          target = latestTarget;
          const latestFocus = activeFocusRef.current ?? curFocus;
          const latestCurItem = snapshotRef.current.items.find((i) => i.id === latestFocus.itemId && !i.deletedAt) ?? curItem;
          const now = Date.now();
          const elapsedSec = Math.floor(computeActiveElapsedMs(latestFocus, now) / 1000);
          const sess = elapsedSec >= 15 ? finalizeFocusSession(latestFocus, latestCurItem, false, now) : null;
          let switchedFocusItem = false;
          setSnapshot((prev) => ({
            ...prev,
            updatedAt: now,
            sessions: sess ? [sess, ...prev.sessions] : prev.sessions,
            items: prev.items.map((it) => {
              if (it.id === latestCurItem.id) {
                switchedFocusItem = true;
                return {
                  ...it,
                  loggedMin: it.loggedMin + (sess?.actualMinutes ?? 0),
                  status: it.status === "inprogress" ? ("on_hold" as TaskStatus) : it.status,
                  updatedAt: now
                };
              }
              if (it.id === latestTarget.id && it.status !== "inprogress") {
                return { ...it, status: "inprogress" as TaskStatus, updatedAt: now };
              }
              return it;
            })
          }));
          if (switchedFocusItem) {
            setActiveFocus(createActiveFocus(target, Date.now(), "web"));
            AudioEngine.playPop(620, 0.07);
            showToast(`Focusing on ${target.key}: ${target.title}`);
            return;
          }
        }
      }

      if (target.status !== "inprogress") {
        applyItemUpdateWithWip(target.id, { status: "inprogress" });
      }
      setActiveFocus(createActiveFocus(target, Date.now(), "web"));
      AudioEngine.playPop(620, 0.07);
      showToast(`Focusing on ${target.key}: ${target.title}`);
      if (isAndroidNative()) {
        void checkAndroidNotificationPermission().then((notificationsGranted) => {
          if (!notificationsGranted) {
            showToast("Allow Focus Notifications to receive timer completion alerts");
            void requestAndroidNotificationPermission();
            return;
          }
          void checkAndroidOverlayPermission().then((overlayGranted) => {
            if (!overlayGranted) {
              showToast("Enable 'Display over other apps' for the floating timer bubble");
              void requestAndroidOverlayPermission();
            }
          });
        });
      }
    },
    [snapshot.items, snapshotRef, askDialog, applyItemUpdateWithWip, showToast]
  );

  const handleHoldOrBlockFocus = (nextStatus: "on_hold" | "blocked") => {
    const cur = activeFocusRef.current;
    if (!cur) return;
    const now = Date.now();
    const paused = pauseActiveFocus(cur, now);
    setActiveFocus(paused);
    applyItemUpdateWithWip(cur.itemId, { status: nextStatus });
    AudioEngine.playPop(400, 0.06);
    showToast(nextStatus === "on_hold" ? "Timer paused · Task set to On Hold" : "Timer paused · Task marked Blocked");
  };

  const handleCompleteFocus = () => {
    const cur = activeFocusRef.current;
    if (!cur) return;
    applyItemUpdateWithWip(cur.itemId, { status: "done" });
    AudioEngine.playCompletionTone(toneSettings);
  };

  const handleExtendFocus = async () => {
    const focus = activeFocusRef.current;
    const item = focus ? snapshotRef.current.items.find((candidate) => candidate.id === focus.itemId && !candidate.deletedAt) : null;
    if (!focus || !item) return;
    const maxExtension = Math.max(0, 480 - Math.max(1, item.estimatedMin || 25));
    if (maxExtension < 1) { showToast("Task estimate is already at the 480m limit"); return; }
    const result = await askDialog({
      title: "Extend task time",
      message: `Add minutes to ${item.key}. The timer and task estimate will both increase (up to 480m total).`,
      hasInput: true, inputType: "number", inputMin: 1, inputMax: maxExtension,
      autoFocusInput: false, quickMinuteOptions: [5, 15, 30].filter((minutes) => minutes <= maxExtension),
      defaultValue: String(Math.min(15, maxExtension)), placeholder: "15", confirmText: "Extend"
    });
    if (!result) return;
    const requestedMinutes = Math.floor(Number(result.value));
    if (!Number.isFinite(requestedMinutes) || requestedMinutes < 1) { showToast("Enter at least 1 minute to extend the task"); return; }
    const latestFocus = activeFocusRef.current;
    const latestItem = snapshotRef.current.items.find((candidate) => candidate.id === focus.itemId && !candidate.deletedAt);
    if (!latestFocus || latestFocus.itemId !== focus.itemId || !latestItem) return;
    const currentEstimate = Math.min(480, Math.max(1, latestItem.estimatedMin || 25));
    const minutesToAdd = Math.min(requestedMinutes, 480 - currentEstimate);
    if (minutesToAdd < 1) { showToast("Task estimate is already at the 480m limit"); return; }
    const now = Date.now();
    const resumeAfterExtension = !latestFocus.running && latestFocus.completedSoundPlayed && latestFocus.remainingSec === 0 && !latestFocus.isOvertime;
    setActiveFocus((current) => {
      if (current?.itemId !== latestItem.id) return current;
      const extended = extendActiveFocus(current, minutesToAdd, now);
      return resumeAfterExtension ? toggleFocusPause(extended, now) : extended;
    });
    setSnapshot((previous) => ({
      ...previous, updatedAt: now,
      items: previous.items.map((candidate) => candidate.id === latestItem.id
        ? { ...candidate, estimatedMin: Math.min(480, candidate.estimatedMin + minutesToAdd), updatedAt: now } : candidate)
    }));
    AudioEngine.playPop(660, 0.06);
    showToast(`Added ${minutesToAdd}m to ${latestItem.key} · ${Math.min(480, currentEstimate + minutesToAdd)}m estimate${resumeAfterExtension ? " · timer resumed" : ""}`);
  };

  const handleStopFocus = () => {
    const cur = activeFocusRef.current;
    if (!cur) return;
    const now = Date.now();
    const item = snapshotRef.current.items.find((i) => i.id === cur.itemId);
    const elapsedSec = Math.floor(computeActiveElapsedMs(cur, now) / 1000);
    if (item && elapsedSec >= 15) {
      const session = finalizeFocusSession(cur, item, false, now);
      setSnapshot((prev) => ({
        ...prev,
        updatedAt: now,
        sessions: [session, ...prev.sessions],
        items: prev.items.map((it) =>
          it.id === item.id
            ? { ...it, loggedMin: it.loggedMin + session.actualMinutes, updatedAt: now }
            : it
        )
      }));
      showToast(`Timer stopped · +${session.actualMinutes}m logged to River`);
    } else {
      showToast("Focus timer stopped");
    }
    setActiveFocus(null);
  };

  const handleCreateTether = async (fromId: string, toId: string) => {
    const res = await askDialog({
      title: "Label Synapse Tether",
      hasInput: true,
      defaultValue: "inspires",
      placeholder: "inspires, builds on, blocks…",
      confirmText: "Link"
    });
    if (!res) return;
    const fromItem = snapshotRef.current.items.find((i) => i.id === fromId);
    const tether: Tether = {
      id: createLocalId("t"),
      workspaceId: fromItem?.workspaceId ?? snapshotRef.current.workspaces[0]?.id ?? "ws_eng",
      from: fromId,
      to: toId,
      label: res.value.trim() || "linked",
      updatedAt: Date.now()
    };
    setSnapshot((prev) => ({ ...prev, updatedAt: Date.now(), tethers: [...prev.tethers, tether] }));
    AudioEngine.playPop(600, 0.06);
  };

  const handleEditTether = async (tether: Tether) => {
    const res = await askDialog({
      title: "Edit Synapse Tether",
      message: "Rename tether label (leave blank to keep, or clear & confirm to unlink):",
      hasInput: true,
      defaultValue: tether.label,
      confirmText: "Update"
    });
    if (!res) return;
    const trimmed = res.value.trim();
    const now = Date.now();
    setSnapshot((prev) => ({
      ...prev,
      updatedAt: now,
      tethers: prev.tethers.map((t) =>
        t.id === tether.id
          ? trimmed
            ? { ...t, label: trimmed, updatedAt: now }
            : { ...t, deletedAt: now, updatedAt: now }
          : t
      )
    }));
  };

  return {
    handleStartFocus,
    handleHoldOrBlockFocus,
    handleCompleteFocus,
    handleExtendFocus,
    handleStopFocus,
    handleCreateTether,
    handleEditTether
  };
}
