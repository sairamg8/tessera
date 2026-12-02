import { useEffect, useRef, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import type { ActiveFocusState, ToneSettings } from "@tessera/core";
import { tickActiveFocus } from "@tessera/core";
import { AudioEngine } from "../services/audio";
import { sendDesktopNotification } from "../services/storage";

export function useFocusTicker(
  activeFocus: ActiveFocusState | null,
  setActiveFocus: Dispatch<SetStateAction<ActiveFocusState | null>>,
  toneSettings: ToneSettings,
  showToast: (message: string) => void,
  activeFocusRef: MutableRefObject<ActiveFocusState | null>
) {
  // Pure wall-clock ticker (side effects separated into effect below for StrictMode safety)
  const lastOvertimeBeepedItemRef = useRef<string | null>(null);
  const lastCheckpointBucketRef = useRef<number>(0);

  useEffect(() => {
    if (!activeFocus?.running) return;
    const id = window.setInterval(() => {
      setActiveFocus((cur) => (cur && cur.running ? tickActiveFocus(cur, Date.now()).next : cur));
    }, 1000);
    return () => window.clearInterval(id);
  }, [activeFocus?.running]);

  useEffect(() => {
    if (!activeFocus) {
      lastOvertimeBeepedItemRef.current = null;
      lastCheckpointBucketRef.current = 0;
      return;
    }
    const key = `${activeFocus.itemId}:${activeFocus.plannedSec}`;
    if (
      activeFocus.completedSoundPlayed &&
      !activeFocus.running &&
      activeFocus.remainingSec === 0 &&
      !activeFocus.isOvertime &&
      lastOvertimeBeepedItemRef.current !== key
    ) {
      lastOvertimeBeepedItemRef.current = key;
      AudioEngine.playCompletionTone(toneSettings);
      showToast("Focus target reached. Choose Extend, Continue OT, or Complete task.");
    }
    const bucket = activeFocus.isOvertime ? Math.floor(activeFocus.overtimeSec / 900) : 0;
    if (bucket > 0 && bucket !== lastCheckpointBucketRef.current) {
      lastCheckpointBucketRef.current = bucket;
      if (toneSettings.overtimeNudge15m) {
        AudioEngine.playCompletionTone(toneSettings);
        const msg = `Overtime checkpoint: +${bucket * 15}m extra focused`;
        showToast(msg);
        sendDesktopNotification("Tessera Flow — Overtime", msg);
      }
    }
  }, [activeFocus?.itemId, activeFocus?.plannedSec, activeFocus?.completedSoundPlayed, activeFocus?.running, activeFocus?.remainingSec, activeFocus?.isOvertime, activeFocus?.overtimeSec, toneSettings, showToast]);


  useEffect(() => {
    type TauriEventApi = {
      listen: <T>(event: string, handler: (event: { payload: T }) => void) => Promise<() => void>;
    };
    const tauriEvent = (window as unknown as { __TAURI__?: { event?: TauriEventApi } }).__TAURI__?.event;
    if (!tauriEvent?.listen) return;
    let active = true;
    let unlisten: (() => void) | null = null;
    void tauriEvent.listen<string>("tessera-focus-complete", () => {
      if (!active) return;
      const focus = activeFocusRef.current;
      const completionKey = focus ? focus.itemId + ":" + focus.plannedSec : null;
      if (completionKey && lastOvertimeBeepedItemRef.current === completionKey) return;
      if (completionKey) lastOvertimeBeepedItemRef.current = completionKey;
      AudioEngine.playCompletionTone(toneSettings);
      showToast("Focus target reached. Choose Extend, Continue OT, or Complete task.");
    }).then((stopListening) => {
      if (active) unlisten = stopListening;
      else stopListening();
    }).catch(() => {});
    return () => {
      active = false;
      unlisten?.();
    };
  }, [activeFocusRef, showToast, toneSettings]);

}
