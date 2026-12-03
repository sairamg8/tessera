import type { Dispatch, SetStateAction } from "react";
import type { ActiveFocusState, TesseraItem } from "@tessera/core";
import { formatFocusDisplay, toggleFocusPause } from "@tessera/core";
import { Check, ChevronUp, Pause, Play, X } from "lucide-react";

interface FocusBarProps {
  activeFocus: ActiveFocusState | null;
  activeFocusItem: TesseraItem | null;
  setActiveFocus: Dispatch<SetStateAction<ActiveFocusState | null>>;
  handleHoldOrBlockFocus: (status: "on_hold" | "blocked") => void;
  handleCompleteFocus: () => void;
  handleExtendFocus: () => void;
  handleStopFocus: () => void;
  androidUi?: boolean;
  focusSheetOpen?: boolean;
  setFocusSheetOpen?: Dispatch<SetStateAction<boolean>>;
}

export function FocusBar({
  activeFocus, activeFocusItem, setActiveFocus, handleHoldOrBlockFocus,
  handleCompleteFocus, handleExtendFocus, handleStopFocus,
  androidUi = false, focusSheetOpen = false, setFocusSheetOpen
}: FocusBarProps) {
  if (!activeFocus || !activeFocusItem) return null;

  const isTimeUp = Boolean(activeFocus.completedSoundPlayed && activeFocus.remainingSec === 0 && !activeFocus.isOvertime);
  const isWarning = activeFocus.isOvertime || isTimeUp;
  const isPaused = !activeFocus.running;
  const pauseActionLabel = activeFocus.running
    ? "Pause"
    : isTimeUp
      ? "Continue OT"
      : "Resume";

  if (androidUi) {
    const closeSheet = () => setFocusSheetOpen?.(false);
    const statusText = activeFocus.isOvertime
      ? "OVERTIME"
      : activeFocus.running
        ? "FOCUSING"
        : isTimeUp
          ? "TIME UP"
          : "PAUSED";
    const toneClass = activeFocus.isOvertime ? "overtime" : isTimeUp ? "time-up" : "";

    return (
      <>
        <div
          className={`android-focus-mini ${toneClass}`}
          role="region"
          aria-label="Active Focus Session"
        >
          <button
            type="button"
            className="android-focus-mini-trigger"
            aria-label={`Open focus controls for ${activeFocusItem.key} ${activeFocusItem.title}`}
            onClick={() => setFocusSheetOpen?.(true)}
          >
            <span className={`android-focus-dot ${toneClass} ${isPaused ? "paused" : ""}`} />
            <span className="android-focus-mini-text">
              <span className="android-focus-mini-title">
                {activeFocusItem.key} · {activeFocusItem.title}
              </span>
              <span className="android-focus-mini-sub">
                <span className={`android-focus-mini-time ${toneClass}`}>
                  {formatFocusDisplay(activeFocus)}
                </span>
                <span className="android-focus-mini-hint">· {statusText}</span>
                <ChevronUp size={13} className="android-focus-mini-chevron" />
              </span>
            </span>
          </button>

          <div className="android-focus-mini-actions">
            <button
              type="button"
              className={`android-focus-mini-btn ${isTimeUp ? "time-up-cta" : ""}`}
              aria-label={pauseActionLabel}
              title={pauseActionLabel}
              onClick={() => setActiveFocus((cur) => (cur ? toggleFocusPause(cur, Date.now()) : cur))}
            >
              {activeFocus.running ? <Pause size={16} /> : <Play size={16} />}
              {isTimeUp && <span className="android-focus-ot-tag">OT</span>}
            </button>
            <button
              type="button"
              className="android-focus-mini-btn primary"
              aria-label="Complete active focus task"
              title="Complete task"
              onClick={() => {
                closeSheet();
                handleCompleteFocus();
              }}
            >
              <Check size={16} />
            </button>
          </div>
        </div>

        {focusSheetOpen && (
          <div
            className="android-sheet-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="Focus Controls"
            onClick={closeSheet}
          >
            <div className="android-sheet-panel android-focus-sheet" onClick={(e) => e.stopPropagation()}>
              <div className="android-sheet-handle" aria-hidden="true" />
              <div className="android-focus-sheet-hero">
                <span className={`android-focus-badge ${isWarning ? "overtime" : ""}`}>
                  {statusText}
                </span>
                <div className={`android-focus-sheet-clock ${isWarning ? "overtime" : ""}`}>
                  {formatFocusDisplay(activeFocus)}
                </div>
                <div className="android-focus-sheet-task">
                  {activeFocusItem.key} · {activeFocusItem.title}
                </div>
              </div>

              <div className="android-focus-sheet-grid">
                <button
                  type="button"
                  className="pill-btn android-focus-action-btn"
                  onClick={() => setActiveFocus((cur) => (cur ? toggleFocusPause(cur, Date.now()) : cur))}
                >
                  {pauseActionLabel}
                </button>
                <button
                  type="button"
                  className="pill-btn android-focus-action-btn"
                  disabled={activeFocusItem.estimatedMin >= 480}
                  title={activeFocusItem.estimatedMin >= 480 ? "Task estimate is at the 480m limit" : "Increase the timer and task estimate"}
                  onClick={handleExtendFocus}
                >
                  Extend
                </button>
                <button
                  type="button"
                  className="pill-btn android-focus-action-btn"
                  style={{ color: "var(--spark)" }}
                  onClick={() => {
                    closeSheet();
                    handleHoldOrBlockFocus("on_hold");
                  }}
                >
                  Hold
                </button>
                <button
                  type="button"
                  className="pill-btn android-focus-action-btn"
                  style={{ color: "var(--danger)" }}
                  onClick={() => {
                    closeSheet();
                    handleHoldOrBlockFocus("blocked");
                  }}
                >
                  Blocked
                </button>
              </div>

              <div className="android-focus-sheet-footer">
                <button
                  type="button"
                  className="primary-btn android-focus-complete-btn"
                  onClick={() => {
                    closeSheet();
                    handleCompleteFocus();
                  }}
                >
                  <Check size={16} />
                  <span>Complete Task</span>
                </button>
                <button
                  type="button"
                  className="pill-btn android-focus-stop-btn"
                  aria-label="Stop Focus and log partial time"
                  onClick={() => {
                    closeSheet();
                    handleStopFocus();
                  }}
                >
                  <X size={16} />
                  <span>Stop</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  return (
    <>
        {/* Active focus controls: extend estimate, pause, hold, block, complete, or stop */}
          <div className={`active-focus-pill ${activeFocus.isOvertime ? "overtime" : ""}`}>
            <div className="focus-pill-info">
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: "50%",
                  flexShrink: 0,
                  background: activeFocus.isOvertime ? "var(--spark)" : "var(--crystal)"
                }}
              />
              <span className="focus-pill-title">
                {activeFocusItem.key} · {activeFocusItem.title}
              </span>
              <span
                className="focus-pill-time"
                style={{
                  fontFamily: "var(--font-mono)",
                  fontWeight: 700,
                  color: activeFocus.isOvertime ? "var(--spark)" : "var(--crystal)"
                }}
              >
                {formatFocusDisplay(activeFocus)}
              </span>
            </div>
            <div className="focus-pill-actions">
              <button
                type="button"
                className="pill-btn"
                disabled={activeFocusItem.estimatedMin >= 480}
                title={activeFocusItem.estimatedMin >= 480 ? "Task estimate is at the 480m limit" : "Increase the timer and task estimate"}
                onClick={handleExtendFocus}
              >
                Extend
              </button>
              <button
                type="button"
                className="pill-btn"
                onClick={() => setActiveFocus((cur) => (cur ? toggleFocusPause(cur, Date.now()) : cur))}
              >
                {pauseActionLabel}
              </button>
              <button
                type="button"
                className="pill-btn"
                style={{ color: "var(--spark)" }}
                onClick={() => handleHoldOrBlockFocus("on_hold")}
                title="Pause timer and put task On Hold"
              >
                Hold
              </button>
              <button
                type="button"
                className="pill-btn"
                style={{ color: "var(--danger)" }}
                onClick={() => handleHoldOrBlockFocus("blocked")}
                title="Pause timer and mark task Blocked"
              >
                Blocked
              </button>
              <button
                type="button"
                className="primary-btn"
                style={{ padding: "4px 10px" }}
                onClick={handleCompleteFocus}
                title="Complete task and log this focus session when it has run for at least 15 seconds"
              >
                Complete
              </button>
              <button type="button" className="pill-btn" onClick={handleStopFocus} title="Stop Focus & log partial time">
                ✕
              </button>
            </div>
          </div>
    </>
  );
}
