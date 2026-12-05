import type { Dispatch, ReactNode, SetStateAction } from "react";
import type { AppPreferences, TesseraItem, TesseraSnapshot, TimeFilter, ViewLens, Workspace } from "@tessera/core";
import {
  BookOpen,
  Cloud,
  Columns3,
  Eye,
  EyeOff,
  GitBranch,
  LayoutGrid,
  Moon,
  PenTool,
  Search,
  Settings,
  Sun,
  Table2,
  Waves
} from "lucide-react";
import { WorkspaceTabs } from "./WorkspaceTabs";
import { createLocalId } from "../services/createLocalId";
import type { DialogConfig, DialogResult } from "./modalTypes";

interface AppChromeProps {
  prefs: AppPreferences;
  setPrefs: Dispatch<SetStateAction<AppPreferences>>;
  workspaces: Workspace[];
  items: TesseraItem[];
  filteredCount: number;
  totalInWorkspace: number;
  isOnline: boolean;
  pendingSync: boolean;
  driveConnected: boolean;
  syncing: boolean;
  syncError: boolean;
  setCmdOpen: Dispatch<SetStateAction<boolean>>;
  setSyncOpen: Dispatch<SetStateAction<boolean>>;
  showToast: (message: string) => void;
  askDialog: (config: DialogConfig) => Promise<DialogResult | null>;
  setSnapshot: Dispatch<SetStateAction<TesseraSnapshot>>;
}

export function AppChrome({
  prefs,
  setPrefs,
  workspaces,
  items,
  filteredCount,
  totalInWorkspace,
  isOnline,
  pendingSync,
  driveConnected,
  syncing,
  syncError,
  setCmdOpen,
  setSyncOpen,
  showToast,
  askDialog,
  setSnapshot
}: AppChromeProps) {
  const lenses: Array<{ key: ViewLens; label: string; icon: ReactNode }> = [
    { key: "table", label: "Table", icon: <Table2 size={14} /> },
    { key: "board", label: "Board", icon: <Columns3 size={14} /> },
    { key: "desk", label: "Desk", icon: <LayoutGrid size={14} /> },
    { key: "whiteboard", label: "Whiteboard", icon: <PenTool size={14} /> },
    { key: "constellation", label: "Constellation", icon: <GitBranch size={14} /> },
    { key: "river", label: "River", icon: <Waves size={14} /> },
    { key: "docs", label: "Docs", icon: <BookOpen size={14} /> },
    { key: "settings", label: "Settings", icon: <Settings size={14} /> }
  ];

  return (
    <>
      {!prefs.controlsHidden ? (
        <header className="top-chrome">
          <div className="top-nav-row">
            <div className="brand-group">
              <div className="app-logo">
                <svg className="brand-logo-mark" width="26" height="26" viewBox="0 0 64 64" fill="none" aria-hidden="true">
                  <defs>
                    <radialGradient id="tessera-flexpomo-bg" cx="50%" cy="50%" r="50%">
                      <stop offset="0%" stopColor="#12243F" />
                      <stop offset="100%" stopColor="#091122" />
                    </radialGradient>
                  </defs>
                  <circle cx="32" cy="32" r="29.5" fill="url(#tessera-flexpomo-bg)" stroke="#8CF3FF" strokeWidth="3.2" />
                  <circle cx="32" cy="32" r="19" stroke="#00E5FF" strokeWidth="4" />
                  <circle cx="32" cy="32" r="7.5" fill="#00F0FF" />
                </svg>
                <span className="brand-name">Tessera Flow</span>
              </div>
              <button type="button" className="cmd-btn" onClick={() => setCmdOpen(true)} title="Jump or Run (Ctrl/Cmd + K)">
                <Search size={13} />
                <span className="cmd-label-full">Jump or Run…</span>
                <span className="cmd-label-short">Jump…</span>
                <kbd>⌘K</kbd>
              </button>
            </div>

            <nav className="lens-switcher" role="tablist" aria-label="Workspace Lenses">
              {lenses.map((l) => (
                <button
                  key={l.key}
                  type="button"
                  role="tab"
                  aria-selected={prefs.view === l.key}
                  className={`lens-tab ${prefs.view === l.key ? "active" : ""}`}
                  onClick={() => setPrefs((p) => ({ ...p, view: l.key }))}
                >
                  {l.icon}
                  <span>{l.label}</span>
                </button>
              ))}
            </nav>

            <div className="nav-actions-group">
              <button
                type="button"
                className="icon-btn"
                title={
                  !isOnline
                    ? `Offline (${pendingSync ? "changes queued locally" : "local mode"})`
                    : driveConnected
                    ? syncError
                      ? "Sync failed — retrying automatically"
                      : syncing
                      ? "Syncing to Google Drive…"
                      : pendingSync
                      ? "Changes queued — auto-syncing in 3s…"
                      : "Google Drive Synced ✓"
                    : "Google Drive Sync (Not signed in)"
                }
                onClick={() => setSyncOpen(true)}
                style={{ position: "relative" }}
              >
                <Cloud size={15} />
                {driveConnected && (
                  <span
                    style={{
                      position: "absolute",
                      top: 4,
                      right: 4,
                      width: 6,
                      height: 6,
                      borderRadius: "50%",
                      background: !isOnline || syncError
                        ? "var(--danger)"
                        : pendingSync || syncing
                        ? "var(--spark)"
                        : "var(--crystal)"
                    }}
                  />
                )}
              </button>
              <button
                type="button"
                className="icon-btn"
                title={prefs.theme === "warm" ? "Switch to Obsidian" : "Switch to Soft Light"}
                onClick={() => setPrefs((p) => ({ ...p, theme: p.theme === "warm" ? "obsidian" : "warm" }))}
              >
                {prefs.theme === "warm" ? <Moon size={15} /> : <Sun size={15} />}
              </button>
              <button
                type="button"
                className="icon-btn mobile-hide-action"
                title="Hide Controls (Press H)"
                onClick={() => setPrefs((p) => ({ ...p, controlsHidden: true }))}
              >
                <EyeOff size={15} />
              </button>
            </div>
          </div>

          <WorkspaceTabs
            workspaces={workspaces}
            items={items}
            activeWorkspaceId={prefs.activeWorkspaceId}
            timeFilter={prefs.timeFilter}
            showTimeRibbon={prefs.view !== "desk" && prefs.view !== "whiteboard" && prefs.view !== "docs" && prefs.view !== "river" && prefs.view !== "settings"}
            filteredCount={filteredCount}
            totalInWorkspace={totalInWorkspace}
            singleWipMode={prefs.singleWipMode !== false}
            onToggleSingleWip={() =>
              setPrefs((p) => {
                const next = p.singleWipMode === false;
                showToast(next ? "Single-WIP Auto-Hold enabled" : "Multi-WIP mode enabled");
                return { ...p, singleWipMode: next };
              })
            }
            onSelectWorkspace={(id) =>
              setPrefs((p) => ({
                ...p,
                activeWorkspaceId: id,
                clusterFilter: "all",
                activeDeskTabId: "desk_all"
              }))
            }
            onCreateWorkspace={async () => {
              const res = await askDialog({
                title: "Create New Workspace",
                hasInput: true,
                placeholder: "e.g. Research, Client Work, Side Project…",
                confirmText: "Create Workspace"
              });
              if (!res?.value.trim()) return;
              const now = Date.now();
              const wsId = createLocalId("ws");
              setSnapshot((prev) => ({
                ...prev,
                updatedAt: now,
                workspaces: [
                  ...prev.workspaces,
                  {
                    id: wsId,
                    name: res.value.trim(),
                    icon: "📁",
                    colorHex: "#4f46e5",
                    isDefault: false,
                    sortOrder: prev.workspaces.length,
                    createdAt: now,
                    updatedAt: now
                  }
                ]
              }));
              setPrefs((p) => ({ ...p, activeWorkspaceId: wsId, clusterFilter: "all", activeDeskTabId: "desk_all" }));
              showToast(`Created workspace "${res.value.trim()}"`);
            }}
            onSelectTimeFilter={(tf: TimeFilter) => setPrefs((p) => ({ ...p, timeFilter: tf }))}
          />
        </header>
      ) : (
        <button
          type="button"
          className="restore-chrome-btn"
          onClick={() => setPrefs((p) => ({ ...p, controlsHidden: false }))}
        >
          <Eye size={14} color="var(--accent-primary)" />
          <span>Show Controls (H)</span>
        </button>
      )}
    </>
  );
}
