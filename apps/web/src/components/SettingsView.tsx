import { useCallback, useEffect, useState } from "react";
import type { AppPreferences, ThemeMode, ToneSettings } from "@tessera/core";
import {
  Cloud,
  Database,
  Layers,
  Moon,
  Sun
} from "lucide-react";
import { checkAndroidExactAlarmPermission, checkAndroidNotificationPermission, checkAndroidOverlayPermission, isAndroidNative } from "../services/storage";

import { AndroidPermissionSettings } from "./AndroidPermissionSettings";
import { FocusToneSettings } from "./FocusToneSettings";
import { SETTINGS_CARD_STYLE, SETTINGS_ROW_STYLE } from "./settingsStyles";

interface SettingsViewProps {
  prefs: AppPreferences;
  toneSettings: ToneSettings;
  driveConnected: boolean;
  isOnline: boolean;
  ambientPlaying: boolean;
  onUpdatePrefs: (updater: (prev: AppPreferences) => AppPreferences) => void;
  onUpdateTones: (next: ToneSettings) => void;
  onPreviewTone: (next: ToneSettings) => void;
  onToggleAmbient: () => void;
  onOpenSyncModal: () => void;
  onExportBackup: () => void;
  onImportBackupFile: (file: File) => void;
  onResetWorkspace: (mode: "demo" | "blank") => void;
}

export function SettingsView({
  prefs,
  toneSettings,
  driveConnected,
  isOnline,
  ambientPlaying,
  onUpdatePrefs,
  onUpdateTones,
  onPreviewTone,
  onToggleAmbient,
  onOpenSyncModal,
  onExportBackup,
  onImportBackupFile,
  onResetWorkspace
}: SettingsViewProps) {
  const android = isAndroidNative();
  const [overlayGranted, setOverlayGranted] = useState<boolean | null>(null);
  const [notifGranted, setNotifGranted] = useState<boolean | null>(null);
  const [exactAlarmGranted, setExactAlarmGranted] = useState<boolean | null>(null);

  const refreshAndroidPermissions = useCallback(async () => {
    if (!android) return;
    const [ov, nf, exact] = await Promise.all([
      checkAndroidOverlayPermission(),
      checkAndroidNotificationPermission(),
      checkAndroidExactAlarmPermission()
    ]);
    setOverlayGranted(ov);
    setNotifGranted(nf);
    setExactAlarmGranted(exact);
  }, [android]);

  useEffect(() => {
    void refreshAndroidPermissions();
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void refreshAndroidPermissions();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [refreshAndroidPermissions]);

  const cardStyle = SETTINGS_CARD_STYLE;
  const rowStyle = SETTINGS_ROW_STYLE;

  return (
    <section
      className="scroll-view settings-view"
      style={{
        padding: "16px 20px 88px",
        maxWidth: 880,
        margin: "0 auto",
        width: "100%",
        display: "flex",
        flexDirection: "column",
        gap: 16
      }}
    >
      <div>
        <h2 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: 22 }}>Settings</h2>
        <p style={{ margin: "4px 0 0", fontSize: 14, color: "var(--text-secondary)" }}>
          Configure Android overlay &amp; alert permissions, FlexPomo tones, workflow rules, appearance, and backups.
        </p>
      </div>

      <AndroidPermissionSettings
        android={android}
        overlayGranted={overlayGranted}
        notifGranted={notifGranted}
        exactAlarmGranted={exactAlarmGranted}
        refreshAndroidPermissions={refreshAndroidPermissions}
      />

      <FocusToneSettings
        toneSettings={toneSettings}
        ambientPlaying={ambientPlaying}
        onUpdateTones={onUpdateTones}
        onPreviewTone={onPreviewTone}
        onToggleAmbient={onToggleAmbient}
      />

      {/* Workflow & Appearance */}
      <div style={cardStyle}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Layers size={17} color="var(--accent-primary)" />
          <h3 style={{ margin: 0, fontSize: 15 }}>Workflow &amp; Appearance</h3>
        </div>

        <div style={rowStyle}>
          <span>Theme</span>
          <div className="theme-choice-group" role="group" aria-label="Color theme">
            <button
              type="button"
              className={`theme-choice${prefs.theme === "warm" ? " active" : ""}`}
              aria-pressed={prefs.theme === "warm"}
              onClick={() => onUpdatePrefs((p) => ({ ...p, theme: "warm" as ThemeMode }))}
            >
              <Sun size={15} /> Soft Light
            </button>
            <button
              type="button"
              className={`theme-choice${prefs.theme === "obsidian" ? " active" : ""}`}
              aria-pressed={prefs.theme === "obsidian"}
              onClick={() => onUpdatePrefs((p) => ({ ...p, theme: "obsidian" as ThemeMode }))}
            >
              <Moon size={15} /> Obsidian
            </button>
          </div>
        </div>

        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, cursor: "pointer" }}>
          <input
            type="checkbox"
            checked={prefs.singleWipMode !== false}
            onChange={(e) => onUpdatePrefs((p) => ({ ...p, singleWipMode: e.target.checked }))}
          />
          <span>Single-WIP Auto-Hold (automatically pause &amp; hold previous In Progress task)</span>
        </label>

        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, cursor: "pointer" }}>
          <input
            type="checkbox"
            checked={prefs.autoStartNewTasks !== false}
            onChange={(e) => onUpdatePrefs((p) => ({ ...p, autoStartNewTasks: e.target.checked }))}
          />
          <span>Auto-start new tasks when focus is idle</span>
        </label>
        <p style={{ margin: "-8px 0 0 26px", fontSize: 12, color: "var(--text-secondary)" }}>
          Starts only when no focus session is running or paused.
        </p>

        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, cursor: "pointer" }}>
          <input
            type="checkbox"
            checked={prefs.controlsHidden}
            onChange={(e) => onUpdatePrefs((p) => ({ ...p, controlsHidden: e.target.checked }))}
          />
          <span>Hide Top Controls (shortcut: H)</span>
        </label>

        <label style={rowStyle}>
          <span>Table Rows Per Page</span>
          <select
            className="select-pill"
            value={prefs.tablePageSize}
            onChange={(e) => onUpdatePrefs((p) => ({ ...p, tablePageSize: Number(e.target.value) || 25 }))}
          >
            <option value={15}>15 rows</option>
            <option value={25}>25 rows</option>
            <option value={50}>50 rows</option>
            <option value={100}>100 rows</option>
          </select>
        </label>
      </div>

      {/* Cloud Sync & Data Backup */}
      <div style={cardStyle}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Database size={17} color="var(--accent-primary)" />
          <h3 style={{ margin: 0, fontSize: 15 }}>Cloud Sync &amp; Data Backup</h3>
        </div>

        <div style={rowStyle}>
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <span style={{ fontWeight: 600 }}>Google Drive OAuth Sync</span>
            <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
              {!isOnline
                ? "Offline — changes queued locally"
                : driveConnected
                ? "Connected"
                : "Not connected"}
            </span>
          </div>
          <button type="button" className="pill-btn" onClick={onOpenSyncModal}>
            <Cloud size={13} /> Manage Sync
          </button>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <button type="button" className="pill-btn" onClick={onExportBackup}>
            Export JSON Backup
          </button>
          <label className="pill-btn" style={{ cursor: "pointer" }}>
            <span>Import JSON Backup</span>
            <input
              type="file"
              accept="application/json"
              style={{ display: "none" }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onImportBackupFile(f);
                e.target.value = "";
              }}
            />
          </label>
          <button type="button" className="pill-btn" onClick={() => onResetWorkspace("demo")}>
            Reset Demo Workspace
          </button>
          <button
            type="button"
            className="pill-btn"
            style={{ color: "var(--danger)", borderColor: "var(--danger)" }}
            onClick={() => onResetWorkspace("blank")}
          >
            Factory Data Reset
          </button>
        </div>
      </div>
    </section>
  );
}
