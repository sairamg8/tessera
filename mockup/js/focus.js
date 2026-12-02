/** FlexPomo Single-Task Focus Lock, Overtime Ticker (+MM:SS OT) & Active Focus Pill. */
import { AudioEngine } from "./audio.js";
import { openAppDialog } from "./dialogs.js";
import { bus, formatTime, showToast } from "./dom.js";
import { formatTimerDisplay } from "./filters.js";
import { getCardById, saveState, state } from "./state.js";

export function renderActiveFocusPill() {
  const pill = document.getElementById("activeFocusPill");
  if (!pill) return;
  if (!state.activeFocus) {
    pill.classList.add("hidden");
    pill.classList.remove("overtime");
    return;
  }
  const card = getCardById(state.activeFocus.cardId);
  if (!card) {
    state.activeFocus = null;
    pill.classList.add("hidden");
    pill.classList.remove("overtime");
    return;
  }
  pill.classList.remove("hidden");
  pill.classList.toggle("overtime", !!state.activeFocus.isOvertime);
  document.getElementById("activeFocusLabel").textContent = `${card.key || "TES"} · ${card.title || "Untitled"}`;
  document.getElementById("activeFocusClock").textContent = formatTimerDisplay(state.activeFocus);
  document.getElementById("activeFocusPauseBtn").textContent = state.activeFocus.running ? "Pause" : "Resume";
}

export async function startTaskFocus(cardId) {
  const card = getCardById(cardId);
  if (!card) return;
  if (state.activeFocus && state.activeFocus.cardId === cardId) {
    toggleActiveFocusPause();
    return;
  }
  if (state.activeFocus && state.activeFocus.cardId !== cardId) {
    const cur = getCardById(state.activeFocus.cardId);
    const res = await openAppDialog({
      title: "One Task at a Time",
      message: `Currently focusing on "${cur ? cur.title : "another task"}" (${formatTimerDisplay(state.activeFocus)}). Switch focus to "${card.title || "Untitled"}"?`,
      confirmText: "Switch Focus"
    });
    if (!res) return;
    if (cur) {
      const elapsedMin = Math.floor((state.activeFocus.totalElapsedSec || (state.activeFocus.plannedSec - state.activeFocus.remainingSec)) / 60);
      if (elapsedMin > 0) cur.loggedMin = (cur.loggedMin || 0) + elapsedMin;
    }
  }
  const mins = Math.max(1, parseInt(card.estimatedMin, 10) || 25);
  state.activeFocus = {
    cardId: card.id,
    plannedSec: mins * 60,
    remainingSec: mins * 60,
    overtimeSec: 0,
    totalElapsedSec: 0,
    isOvertime: false,
    completedSoundPlayed: false,
    running: true,
    pauseCount: 0
  };
  if (card.vitality === "spark") card.vitality = "active";
  if (card.status === "todo") card.status = "inprogress";
  card.updatedAt = Date.now();
  AudioEngine.playPop(620, 0.07);
  saveState();
  bus.renderAll();
  showToast(`Focusing on ${card.key || "task"} (${mins}m)`);
}

export function toggleActiveFocusPause() {
  if (!state.activeFocus) return;
  state.activeFocus.running = !state.activeFocus.running;
  if (!state.activeFocus.running) state.activeFocus.pauseCount = (state.activeFocus.pauseCount || 0) + 1;
  AudioEngine.playPop(state.activeFocus.running ? 600 : 420, 0.05);
  saveState();
  bus.renderAll();
}

export function extendActiveFocus(extraMinutes = 15) {
  if (!state.activeFocus) return;
  const addSec = extraMinutes * 60;
  state.activeFocus.plannedSec = (state.activeFocus.plannedSec || 0) + addSec;
  if (state.activeFocus.isOvertime) {
    state.activeFocus.isOvertime = false;
    state.activeFocus.remainingSec = addSec;
    state.activeFocus.completedSoundPlayed = false;
  } else {
    state.activeFocus.remainingSec = (state.activeFocus.remainingSec || 0) + addSec;
  }
  AudioEngine.playPop(660, 0.06);
  saveState();
  bus.renderAll();
  showToast(`Added +${extraMinutes}m to focus block`);
}

export function completeActiveFocus() {
  if (!state.activeFocus) return;
  const card = getCardById(state.activeFocus.cardId);
  const totalSec = state.activeFocus.totalElapsedSec || (state.activeFocus.plannedSec - state.activeFocus.remainingSec);
  const elapsedMin = Math.max(1, Math.round(totalSec / 60));
  const pauses = state.activeFocus.pauseCount || 0;
  if (card) {
    card.loggedMin = (card.loggedMin || 0) + elapsedMin;
    card.vitality = "crystallized";
    card.status = "done";
    card.updatedAt = Date.now();
  }
  state.activeFocus = null;
  AudioEngine.playCompletionTone();
  saveState();
  bus.renderAll();
  showToast(`Completed! +${elapsedMin}m logged (${pauses} silent pauses)`);
}

export function stopActiveFocus() {
  if (!state.activeFocus) return;
  const card = getCardById(state.activeFocus.cardId);
  const totalSec = state.activeFocus.totalElapsedSec || (state.activeFocus.plannedSec - state.activeFocus.remainingSec);
  const elapsedMin = Math.floor(totalSec / 60);
  if (card && elapsedMin > 0) card.loggedMin = (card.loggedMin || 0) + elapsedMin;
  state.activeFocus = null;
  saveState();
  bus.renderAll();
  showToast("Focus timer stopped");
}

export function bindFocusLoop() {
  document.getElementById("activeFocusPlusBtn")?.addEventListener("click", () => extendActiveFocus(15));
  document.getElementById("activeFocusPauseBtn")?.addEventListener("click", toggleActiveFocusPause);
  document.getElementById("activeFocusDoneBtn")?.addEventListener("click", completeActiveFocus);
  document.getElementById("activeFocusStopBtn")?.addEventListener("click", stopActiveFocus);

  setInterval(() => {
    let anyChanged = false;
    if (state.activeFocus && state.activeFocus.running) {
      state.activeFocus.totalElapsedSec = (state.activeFocus.totalElapsedSec || 0) + 1;
      if (state.activeFocus.isOvertime) {
        state.activeFocus.overtimeSec = (state.activeFocus.overtimeSec || 0) + 1;
        if (state.toneSettings?.overtimeNudge15m && state.activeFocus.overtimeSec > 0 && state.activeFocus.overtimeSec % 900 === 0) {
          AudioEngine.playCompletionTone();
          showToast(`Overtime checkpoint: +${Math.round(state.activeFocus.overtimeSec / 60)}m extra focused`);
        }
      } else {
        state.activeFocus.remainingSec = Math.max(0, (state.activeFocus.remainingSec || 0) - 1);
        if (state.activeFocus.remainingSec === 0) {
          state.activeFocus.isOvertime = true;
          state.activeFocus.overtimeSec = 0;
          if (!state.activeFocus.completedSoundPlayed) {
            state.activeFocus.completedSoundPlayed = true;
            AudioEngine.playCompletionTone();
          }
          showToast("Target focus reached! Continuing in Overtime — click Done when finished.");
          renderActiveFocusPill();
        }
      }
      const txt = formatTimerDisplay(state.activeFocus);
      const clockEl = document.getElementById("activeFocusClock");
      if (clockEl) clockEl.textContent = txt;
      [document.querySelector(`[data-focus-card="${state.activeFocus.cardId}"]`), document.querySelector(`[data-bfocus="${state.activeFocus.cardId}"]`)].forEach((b) => {
        if (b) {
          b.textContent = b.dataset.focusCard ? `⏱ ${txt}` : txt;
          b.classList.toggle("overtime", !!state.activeFocus.isOvertime);
        }
      });
      anyChanged = true;
    }

    state.cards.forEach((c) => {
      if (c.type === "timer" && c.timerRunning) {
        c.timerRemaining = Math.max(0, (c.timerRemaining ?? 1500) - 1);
        document.querySelectorAll(`[data-timer-id="${c.id}"]`).forEach((el) => { el.textContent = formatTime(c.timerRemaining); });
        if (c.timerRemaining === 0) {
          c.timerRunning = false;
          AudioEngine.playCompletionTone();
          showToast(`Timer "${c.title}" complete!`);
          bus.renderAll();
        }
        anyChanged = true;
      }
    });
    if (anyChanged) saveState();
  }, 1000);
}
