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
export function CommandPaletteModal({
  open,
  items,
  onClose,
  onSelectItem,
  onCreateDraft,
  onSetView,
  onToggleTheme,
  onToggleControls,
  onOpenSync,
  onOpenTones,
  onFactoryReset
}: {
  open: boolean;
  items: TesseraItem[];
  onClose: () => void;
  onSelectItem: (item: TesseraItem) => void;
  onCreateDraft: () => void;
  onSetView: (view: ViewLens) => void;
  onToggleTheme: () => void;
  onToggleControls: () => void;
  onOpenSync: () => void;
  onOpenTones: () => void;
  onFactoryReset?: () => void;
}) {
  const [query, setQuery] = useState("");
  useEffect(() => {
    if (open) setQuery("");
  }, [open]);

  if (!open) return null;

  const q = query.trim().toLowerCase();
  const actions: Array<{ label: string; sub: string; run: () => void }> = [
    { label: "+ Create New Draft Note", sub: "Editor", run: onCreateDraft },
    { label: "View: Table (Jira-style)", sub: "Lens", run: () => onSetView("table") },
    { label: "View: Board (Kanban)", sub: "Lens", run: () => onSetView("board") },
    { label: "View: Today Desk (Spatial)", sub: "Lens", run: () => onSetView("desk") },
    { label: "View: Excalidraw Whiteboard", sub: "Planning", run: () => onSetView("whiteboard") },
    { label: "View: Constellation Graph", sub: "Lens", run: () => onSetView("constellation") },
    { label: "View: River & Focus Sessions", sub: "Review", run: () => onSetView("river") },
    { label: "View: Architecture Docs & Guide", sub: "Docs", run: () => onSetView("docs") },
    { label: "🔔 Completion Tones & Overtime", sub: "Audio", run: onOpenTones },
    { label: "☁ Google Drive OAuth Sync", sub: "Sync", run: onOpenSync },
    { label: "Toggle Theme (Soft Light / Obsidian)", sub: "Theme", run: onToggleTheme },
    { label: "Hide / Show Controls (H)", sub: "Zen", run: onToggleControls },
    ...(onFactoryReset ? [{ label: "🗑 Factory Data Reset (Blank App)", sub: "Reset", run: onFactoryReset }] : [])
  ];

  const matchedItems = items
    .filter((i) => !i.deletedAt && (!q || i.title.toLowerCase().includes(q) || i.key.toLowerCase().includes(q) || i.tags.some((t) => t.toLowerCase().includes(q))))
    .slice(0, 7);
  const matchedActions = actions.filter((a) => !q || a.label.toLowerCase().includes(q));

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ width: "min(540px, 100%)", padding: 0, overflow: "hidden" }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "12px 14px", borderBottom: "1px solid var(--border-subtle)" }}>
          <Search size={16} color="var(--text-muted)" />
          <input
            autoFocus
            type="text"
            placeholder="Jump to note, switch view, or open Whiteboard…"
            style={{ flex: 1, border: "none", background: "transparent", outline: "none", fontSize: "var(--text-secondary)" }}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.stopPropagation();
                onClose();
              }
            }}
          />
          <span className="key-badge">ESC</span>
        </div>
        <div style={{ maxHeight: 320, overflowY: "auto", padding: 6, display: "flex", flexDirection: "column", gap: 2 }}>
          {matchedItems.map((it) => (
            <button
              key={it.id}
              type="button"
              className="pill-btn"
              style={{ justifyContent: "space-between", border: "none", width: "100%", padding: "8px 10px" }}
              onClick={() => {
                onSelectItem(it);
                onClose();
              }}
            >
              <span><strong>{it.key}</strong> · {it.title}</span>
              <span style={{ fontSize: "var(--text-micro)", color: "var(--text-muted)" }}>{it.status} · {it.vitality}</span>
            </button>
          ))}
          {matchedActions.map((act) => (
            <button
              key={act.label}
              type="button"
              className="pill-btn"
              style={{ justifyContent: "space-between", border: "none", width: "100%", padding: "8px 10px" }}
              onClick={() => {
                act.run();
                onClose();
              }}
            >
              <span>{act.label}</span>
              <span style={{ fontSize: "var(--text-micro)", color: "var(--text-muted)" }}>{act.sub}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
