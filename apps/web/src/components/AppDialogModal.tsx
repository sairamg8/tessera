import { useEffect, useState } from "react";
import type {
  Attachment,
  ConflictPolicy,
  DriveSyncMeta,
  SyncConflict,
  TaskPriority,
  TesseraItem,
  TonePreset,
  ToneSettings,
  ViewLens,
  Workspace
} from "@tessera/core";
import { formatTimeAgo } from "@tessera/core";
import { Bell, Cloud, Pin, Search } from "lucide-react";
import {
  checkAndroidNotificationPermission,
  checkAndroidOverlayPermission,
  copyTextToClipboard,
  isAndroidNative,
  isDesktopNative,
  openExternalUrl,
  requestAndroidNotificationPermission,
  requestAndroidOverlayPermission
} from "../services/storage";
import type { DialogConfig, DialogResult } from "./modalTypes";

export function AppDialogModal({
  config,
  onClose,
  onConfirm
}: {
  config: DialogConfig | null;
  onClose: () => void;
  onConfirm: (result: DialogResult) => void;
}) {
  const [value, setValue] = useState("");
  const [priority, setPriority] = useState<TaskPriority>("medium");
  const [minutes, setMinutes] = useState(25);

  useEffect(() => {
    if (config) {
      setValue(config.defaultValue ?? "");
      setPriority("medium");
      setMinutes(25);
    }
  }, [config]);

  if (!config) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <h3 style={{ margin: 0, fontFamily: "var(--font-display)" }}>{config.title}</h3>
        {config.message && (
          <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.45 }}>
            {config.message}
          </p>
        )}
        {config.hasInput && (
          <input
            autoFocus={config.autoFocusInput ?? true}
            type={config.inputType || "text"}
            min={config.inputMin}
            max={config.inputMax}
            inputMode={config.inputType === "number" ? "numeric" : undefined}
            className="inline-field"
            placeholder={config.placeholder}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") onConfirm({ value, priority, minutes: Math.min(480, Math.max(1, minutes || 25)) });
              if (e.key === "Escape") {
                e.stopPropagation();
                onClose();
              }
            }}
          />
        )}
        {config.quickMinuteOptions && config.quickMinuteOptions.length > 0 && (
          <div role="group" aria-label="Quick extension amounts" style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {config.quickMinuteOptions.map((minutes) => (
              <button key={minutes} type="button" className={value === String(minutes) ? "primary-btn" : "pill-btn"}
                style={{ minHeight: 44 }} onClick={() => setValue(String(minutes))}>
                +{minutes}m
              </button>
            ))}
          </div>
        )}
        {config.showTaskExtras && (
          <div style={{ display: "flex", gap: 12, alignItems: "center", fontSize: 12.5 }}>
            <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
              Priority:
              <select
                className="select-pill"
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
              >
                <option value="high">🔴 High</option>
                <option value="medium">🟡 Medium</option>
                <option value="low">🟢 Low</option>
              </select>
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
              Focus (min):
              <input
                type="number"
                min={1}
                max={480}
                className="inline-field"
                style={{ width: 68 }}
                value={minutes || ""}
                onChange={(e) => {
                  const v = e.target.value;
                  setMinutes(v === "" ? 0 : Math.min(480, Math.max(0, parseInt(v, 10) || 0)));
                }}
                onBlur={() => setMinutes((m) => Math.min(480, Math.max(1, m || 25)))}
              />
            </label>
          </div>
        )}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 4 }}>
          <button type="button" className="pill-btn" onClick={onClose}>
            {config.cancelText || "Cancel"}
          </button>
          <button
            type="button"
            className="primary-btn"
            style={config.danger ? { background: "var(--danger)", color: "#fff" } : undefined}
            onClick={() => onConfirm({ value, priority, minutes })}
          >
            {config.confirmText || "Confirm"}
          </button>
        </div>
      </div>
    </div>
  );
}
