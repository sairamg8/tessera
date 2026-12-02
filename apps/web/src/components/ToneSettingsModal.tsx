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
export function ToneSettingsModal({
  open,
  settings,
  onClose,
  onUpdate,
  onPreview
}: {
  open: boolean;
  settings: ToneSettings;
  onClose: () => void;
  onUpdate: (next: ToneSettings) => void;
  onPreview: (next: ToneSettings) => void;
}) {
  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Bell size={18} color="var(--accent-primary)" />
          <h3 style={{ margin: 0, fontFamily: "var(--font-display)" }}>Completion Tones &amp; Overtime</h3>
        </div>
        <p style={{ margin: 0, fontSize: 12.5, color: "var(--text-secondary)", lineHeight: 1.45 }}>
          At <code>00:00</code>, your chosen tone plays <strong>once</strong> and focus transitions smoothly into{" "}
          <code>+MM:SS OT</code> Overtime until you extend the task or complete it.
        </p>

        <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12.5 }}>
          <span>Completion Tone Preset:</span>
          <select
            className="select-pill"
            value={settings.preset}
            onChange={(e) => {
              const next = { ...settings, preset: e.target.value as TonePreset };
              onUpdate(next);
              onPreview(next);
            }}
          >
            <option value="chime">Warm Chime (Default)</option>
            <option value="bell">Crystal Bell</option>
            <option value="sine">528 Hz Pure Sine</option>
            <option value="gong">Zen Gong</option>
            <option value="custom">Custom Audio File</option>
          </select>
        </label>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
            Custom audio: <strong>{settings.customName || "None selected"}</strong>
          </span>
          <label className="pill-btn">
            <span>Upload MP3/WAV/OGG</span>
            <input
              type="file"
              accept="audio/*"
              style={{ display: "none" }}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file || file.size > 1_500_000) return;
                const reader = new FileReader();
                reader.onload = () => {
                  const next: ToneSettings = {
                    ...settings,
                    preset: "custom",
                    customName: file.name,
                    customDataUrl: String(reader.result || "")
                  };
                  onUpdate(next);
                  onPreview(next);
                };
                reader.onerror = () => {};
                reader.readAsDataURL(file);
              }}
            />
          </label>
        </div>

        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, cursor: "pointer" }}>
          <input
            type="checkbox"
            checked={settings.overtimeNudge15m}
            onChange={(e) => onUpdate({ ...settings, overtimeNudge15m: e.target.checked })}
          />
          <span>Gentle chime reminder every 15 minutes during Overtime</span>
        </label>

        <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12.5 }}>
          <span>Completion Alarm Duration (Android):</span>
          <select
            className="select-pill"
            value={settings.alarmDurationSec ?? 30}
            onChange={(e) => onUpdate({ ...settings, alarmDurationSec: Number(e.target.value) })}
          >
            <option value={30}>30 seconds</option>
            <option value={45}>45 seconds</option>
            <option value={60}>60 seconds (1 min)</option>
          </select>
        </label>

        {isAndroidNative() && (
          <>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, fontSize: 12.5 }}>
              <span>Floating Bubble (Display over other apps):</span>
              <button
                type="button"
                className="pill-btn"
                onClick={async () => {
                  const granted = await checkAndroidOverlayPermission();
                  if (!granted) {
                    await requestAndroidOverlayPermission();
                  }
                }}
              >
                Grant Permission
              </button>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, fontSize: 12.5 }}>
              <span>Focus Notifications (Android 13+):</span>
              <button
                type="button"
                className="pill-btn"
                onClick={async () => {
                  const granted = await checkAndroidNotificationPermission();
                  if (!granted) {
                    await requestAndroidNotificationPermission();
                  }
                }}
              >
                Allow Alerts
              </button>
            </div>
          </>
        )}

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
          <button type="button" className="pill-btn" onClick={() => onPreview(settings)}>Preview Tone</button>
          <button type="button" className="primary-btn" onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  );
}
