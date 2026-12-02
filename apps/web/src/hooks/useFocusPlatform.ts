import { useEffect, useMemo, useRef, type Dispatch, type SetStateAction } from "react";
import type { ActiveFocusState, TesseraItem, TesseraSnapshot, ToneSettings } from "@tessera/core";
import { computeActiveElapsedMs, finalizeFocusSession, tickActiveFocus } from "@tessera/core";
import {
  dismissAndroidFocusAlarm,
  onAndroidFocusCompleted,
  syncAndroidFocusNotification,
  syncDesktopFocusNotification
} from "../services/storage";

export function useFocusPlatform(
  snapshot: TesseraSnapshot,
  activeFocus: ActiveFocusState | null,
  setActiveFocus: Dispatch<SetStateAction<ActiveFocusState | null>>,
  setSnapshot: Dispatch<SetStateAction<TesseraSnapshot>>,
  toneSettings: ToneSettings,
  showToast: (message: string) => void,
  storageHydrated = true
): TesseraItem | null {
  const androidAlarmFailureShownRef = useRef(false);
  const activeFocusItem = useMemo(
    () => (activeFocus ? snapshot.items.find((i) => i.id === activeFocus.itemId && !i.deletedAt) ?? null : null),
    [activeFocus, snapshot.items]
  );

  useEffect(() => {
    if (!storageHydrated || !activeFocus || activeFocusItem) return;
    const removedItem = snapshot.items.find((item) => item.id === activeFocus.itemId);
    const now = Date.now();
    const elapsedSec = Math.floor(computeActiveElapsedMs(activeFocus, now) / 1000);
    if (removedItem && elapsedSec >= 15) {
      const session = finalizeFocusSession(activeFocus, removedItem, false, now);
      setSnapshot((prev) => ({
        ...prev,
        updatedAt: now,
        sessions: prev.sessions.some((entry) => entry.id === session.id) ? prev.sessions : [session, ...prev.sessions],
        items: prev.items.map((item) => item.id === removedItem.id
          ? { ...item, loggedMin: item.loggedMin + session.actualMinutes, updatedAt: now }
          : item)
      }));
    }
    setActiveFocus(null);
  }, [storageHydrated, activeFocus, activeFocusItem, snapshot.items, setActiveFocus, setSnapshot]);

  useEffect(() => onAndroidFocusCompleted(() => {
    setActiveFocus((cur) => (cur && cur.running ? tickActiveFocus(cur, Date.now()).next : cur));
  }), []);

  useEffect(() => {
    void syncAndroidFocusNotification(activeFocus, activeFocusItem?.title, toneSettings.alarmDurationSec ?? 30).then((ok) => {
      if (ok) androidAlarmFailureShownRef.current = false;
      else if (!androidAlarmFailureShownRef.current) {
        androidAlarmFailureShownRef.current = true;
        showToast("Android could not start the background focus alarm. Check Focus Notifications in Settings.");
      }
    }).catch(() => {});
    syncDesktopFocusNotification(activeFocus, activeFocusItem?.title);
    if (!activeFocus || activeFocus.running) dismissAndroidFocusAlarm();
  }, [
    activeFocus?.itemId,
    activeFocus?.running,
    activeFocus?.isOvertime,
    activeFocus?.plannedSec,
    activeFocus?.accumulatedActiveMs,
    activeFocus?.lastResumedAt,
    activeFocusItem?.title,
    toneSettings.alarmDurationSec,
    showToast
  ]);
  return activeFocusItem;
}
