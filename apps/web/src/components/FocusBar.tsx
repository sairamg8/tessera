import type { Dispatch, SetStateAction } from "react";
import type { ActiveFocusState, TesseraItem } from "@tessera/core";
import { formatFocusDisplay, toggleFocusPause } from "@tessera/core";

interface FocusBarProps {
  activeFocus: ActiveFocusState | null;
  activeFocusItem: TesseraItem | null;
  setActiveFocus: Dispatch<SetStateAction<ActiveFocusState | null>>;
  handleHoldOrBlockFocus: (status: "on_hold" | "blocked") => void;
  handleCompleteFocus: () => void;
  handleExtendFocus: () => void;
  handleStopFocus: () => void;
}

export function FocusBar({
  activeFocus, activeFocusItem, setActiveFocus, handleHoldOrBlockFocus,
  handleCompleteFocus, handleExtendFocus, handleStopFocus
}: FocusBarProps) {
  return (
    <>
        {/* Active focus controls: extend estimate, pause, hold, block, complete, or stop */}
        {activeFocus && activeFocusItem && (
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
                {activeFocus.running
                  ? "Pause"
                  : activeFocus.completedSoundPlayed && activeFocus.remainingSec === 0 && !activeFocus.isOvertime
                    ? "Continue OT"
                    : "Resume"}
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
        )}
    </>
  );
}
