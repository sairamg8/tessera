import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import { useCallback } from "react";
import type { ActiveFocusState, AppPreferences, TesseraItem, TesseraSnapshot, TaskStatus } from "@tessera/core";
import { computeActiveElapsedMs, finalizeFocusSession, pauseActiveFocus, updateActiveFocusDuration } from "@tessera/core";

interface ItemUpdateDependencies {
  prefs: AppPreferences;
  snapshotRef: MutableRefObject<TesseraSnapshot>;
  activeFocusRef: MutableRefObject<ActiveFocusState | null>;
  setActiveFocus: Dispatch<SetStateAction<ActiveFocusState | null>>;
  setSnapshot: Dispatch<SetStateAction<TesseraSnapshot>>;
  showToast: (message: string) => void;
}

export function useItemUpdate({ prefs, snapshotRef, activeFocusRef, setActiveFocus, setSnapshot, showToast }: ItemUpdateDependencies) {
  const applyItemUpdateWithWip = useCallback(
    (id: string, patch: Partial<TesseraItem>) => {
      const latestItems = snapshotRef.current.items;
      const existingItem = latestItems.find((item) => item.id === id && !item.deletedAt);
      if (!existingItem) return;
      const now = Date.now();
      const singleWip = prefs.singleWipMode !== false;
      const autoHeld =
        singleWip && patch.status === "inprogress"
          ? latestItems.filter((it) => it.id !== id && !it.deletedAt && it.status === "inprogress")
          : [];
      const autoHeldIds = new Set(autoHeld.map((it) => it.id));

      const curFocus = activeFocusRef.current;
      let loggedSession: ReturnType<typeof finalizeFocusSession> | null = null;
      let extraLoggedMin = 0;

      if (curFocus && curFocus.itemId === id) {
        if (patch.status === "done") {
          const item = latestItems.find((i) => i.id === id);
          const elapsedSec = Math.floor(computeActiveElapsedMs(curFocus, now) / 1000);
          if (item && elapsedSec >= 15) {
            loggedSession = finalizeFocusSession(curFocus, item, true, now);
            extraLoggedMin = loggedSession.actualMinutes;
          }
          setActiveFocus(null);
        } else {
          if (patch.estimatedMin !== undefined) {
            const targetItem = latestItems.find((i) => i.id === id);
            setActiveFocus((cur) =>
              cur ? updateActiveFocusDuration(cur, patch.estimatedMin!, targetItem?.loggedMin ?? 0, now) : cur
            );
          }
          if (patch.status === "on_hold" || patch.status === "blocked" || patch.status === "todo") {
            setActiveFocus((cur) => (cur ? pauseActiveFocus(cur, now) : cur));
          }
        }
      } else if (curFocus && autoHeldIds.has(curFocus.itemId) && curFocus.running) {
        setActiveFocus((cur) => (cur ? pauseActiveFocus(cur, now) : cur));
      }

      setSnapshot((prev) => ({
        ...prev,
        updatedAt: now,
        sessions: loggedSession ? [loggedSession, ...prev.sessions] : prev.sessions,
        items: prev.items.map((it) => {
          if (it.id === id) {
            return {
              ...it,
              ...patch,
              loggedMin: it.loggedMin + extraLoggedMin,
              updatedAt: now
            };
          }
          if (autoHeldIds.has(it.id)) {
            return { ...it, status: "on_hold" as TaskStatus, updatedAt: now };
          }
          return it;
        })
      }));

      if (patch.status === "done") {
        const loggedText = loggedSession ? ` · ${loggedSession.actualMinutes}m logged` : "";
        showToast(`Completed ${existingItem.key}${loggedText}`);
      }

      if (autoHeld.length > 0) {
        const pausedMsg = curFocus && autoHeldIds.has(curFocus.itemId) ? " (timer paused)" : "";
        showToast(`Single WIP: moved ${autoHeld.map((i) => i.key).join(", ")} to On Hold${pausedMsg}`);
      }
    },
    [prefs.singleWipMode, snapshotRef, activeFocusRef, showToast]
  );

  return applyItemUpdateWithWip;
}
