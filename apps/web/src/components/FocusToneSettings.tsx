import type { TonePreset, ToneSettings } from "@tessera/core";
import { Bell, Volume2 } from "lucide-react";
import { SETTINGS_CARD_STYLE, SETTINGS_ROW_STYLE } from "./settingsStyles";

interface FocusToneSettingsProps {
  toneSettings: ToneSettings;
  ambientPlaying: boolean;
  onUpdateTones: (next: ToneSettings) => void;
  onPreviewTone: (next: ToneSettings) => void;
  onToggleAmbient: () => void;
}

export function FocusToneSettings({ toneSettings, ambientPlaying, onUpdateTones, onPreviewTone, onToggleAmbient }: FocusToneSettingsProps) {
  const cardStyle = SETTINGS_CARD_STYLE;
  const rowStyle = SETTINGS_ROW_STYLE;
  return (
      <div style={cardStyle}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Bell size={17} color="var(--accent-primary)" />
          <h3 style={{ margin: 0, fontSize: 15 }}>Focus Timer &amp; Completion Tones</h3>
        </div>

        <label style={rowStyle}>
          <span>Completion Tone Preset</span>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <select
              className="select-pill"
              value={toneSettings.preset}
              onChange={(e) => {
                const next = { ...toneSettings, preset: e.target.value as TonePreset };
                onUpdateTones(next);
                onPreviewTone(next);
              }}
            >
              <option value="chime">Warm Chime (Default)</option>
              <option value="bell">Crystal Bell</option>
              <option value="sine">528 Hz Pure Sine</option>
              <option value="gong">Zen Gong</option>
              <option value="custom">Custom Audio File</option>
            </select>
            <button type="button" className="pill-btn" onClick={() => onPreviewTone(toneSettings)}>
              <Volume2 size={13} /> Preview
            </button>
          </div>
        </label>

        <div style={rowStyle}>
          <span style={{ color: "var(--text-secondary)" }}>
            Custom audio: <strong>{toneSettings.customName || "None selected"}</strong>
          </span>
          <label className="pill-btn" style={{ cursor: "pointer" }}>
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
                    ...toneSettings,
                    preset: "custom",
                    customName: file.name,
                    customDataUrl: String(reader.result || "")
                  };
                  onUpdateTones(next);
                  onPreviewTone(next);
                };
                reader.onerror = () => {};
                reader.readAsDataURL(file);
              }}
            />
          </label>
        </div>

        <label style={rowStyle}>
          <span>Completion Alarm Duration (Android)</span>
          <select
            className="select-pill"
            value={toneSettings.alarmDurationSec ?? 30}
            onChange={(e) => onUpdateTones({ ...toneSettings, alarmDurationSec: Number(e.target.value) })}
          >
            <option value={30}>30 seconds</option>
            <option value={45}>45 seconds</option>
            <option value={60}>60 seconds (1 min)</option>
          </select>
        </label>

        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, cursor: "pointer" }}>
          <input
            type="checkbox"
            checked={toneSettings.overtimeNudge15m}
            onChange={(e) => onUpdateTones({ ...toneSettings, overtimeNudge15m: e.target.checked })}
          />
          <span>Gentle chime reminder every 15 minutes during Overtime</span>
        </label>

        <div style={rowStyle}>
          <span>Ambient Focus Soundscape</span>
          <button type="button" className="pill-btn" onClick={onToggleAmbient}>
            {ambientPlaying ? "Pause Focus Hum" : "Play Focus Hum"}
          </button>
        </div>
      </div>

  );
}
