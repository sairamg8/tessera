import type { Dispatch, SetStateAction } from "react";
import type { ActiveFocusState, AppPreferences, BoardTab, TaskStatus, TesseraItem, TesseraSnapshot, VitalityState } from "@tessera/core";
import { BoardView } from "../components/BoardView";
import { createLocalId } from "../services/createLocalId";
import type { DialogConfig, DialogResult } from "../components/modalTypes";
import type { ItemDraftInput } from "../hooks/useItemCreation";

interface BoardPanelProps {
  prefs: AppPreferences;
  setPrefs: Dispatch<SetStateAction<AppPreferences>>;
  snapshot: TesseraSnapshot;
  filteredItems: TesseraItem[];
  boardTabs: BoardTab[];
  activeFocus: ActiveFocusState | null;
  androidUi?: boolean;
  askDialog: (config: DialogConfig) => Promise<DialogResult | null>;
  setSnapshot: Dispatch<SetStateAction<TesseraSnapshot>>;
  applyItemUpdateWithWip: (id: string, patch: Partial<TesseraItem>) => void;
  openItemInZen: (id: string) => Promise<void>;
  handleStartFocus: (item: string | TesseraItem) => Promise<void>;
  openNewDraftInZen: (partial?: Partial<ItemDraftInput>) => Promise<void>;
}

export function BoardPanel({
  prefs, setPrefs, snapshot, filteredItems, boardTabs, activeFocus, androidUi = false, askDialog,
  setSnapshot, applyItemUpdateWithWip, openItemInZen, handleStartFocus, openNewDraftInZen
}: BoardPanelProps) {
  return (
    <>
        {prefs.view === "board" && (
          <BoardView
            items={filteredItems}
            workspaces={snapshot.workspaces}
            boardTabs={boardTabs}
            activeBoardTabId={prefs.activeBoardTabId ?? boardTabs[0]?.id ?? "workflow"}
            activeFocus={activeFocus}
            androidUi={androidUi}
            onSelectTab={(tabId) => setPrefs((p) => ({ ...p, activeBoardTabId: tabId }))}
            onAddTab={async () => {
              const res = await askDialog({
                title: "Add Custom Board Tab",
                hasInput: true,
                placeholder: "e.g. Sprint / Release View",
                confirmText: "Create Tab"
              });
              if (!res?.value.trim()) return;
              const now = Date.now();
              const newTab = {
                id: createLocalId("btab"),
                label: res.value.trim(),
                field: "status" as const,
                locked: false,
                columns: [
                  { key: "todo", label: "To Do", color: "var(--text-secondary)" },
                  { key: "inprogress", label: "In Progress", color: "var(--active)" },
                  { key: "on_hold", label: "On Hold", color: "var(--spark)" },
                  { key: "blocked", label: "Blocked", color: "var(--danger)" },
                  { key: "done", label: "Done", color: "var(--crystal)" }
                ],
                updatedAt: now
              };
              setSnapshot((prev) => ({
                ...prev,
                updatedAt: now,
                boardTabs: [...(prev.boardTabs ?? boardTabs), newTab]
              }));
              setPrefs((p) => ({ ...p, activeBoardTabId: newTab.id }));
            }}
            onDeleteTab={(tabId) => {
              const now = Date.now();
              const nextActiveId = boardTabs.find((t) => t.id !== tabId && !t.deletedAt)?.id ?? "workflow";
              setSnapshot((prev) => {
                const currentTabs = prev.boardTabs ?? boardTabs;
                const nextTabs = currentTabs.map((t) => (t.id === tabId ? { ...t, deletedAt: now, updatedAt: now } : t));
                return { ...prev, updatedAt: now, boardTabs: nextTabs };
              });
              if (prefs.activeBoardTabId === tabId) {
                setPrefs((p) => ({ ...p, activeBoardTabId: nextActiveId }));
              }
            }}
            onAddColumn={async (tabId) => {
              const tab = boardTabs.find((t) => t.id === tabId);
              if (!tab || tab.field !== "status") return;
              const res = await askDialog({
                title: `Add Column to "${tab.label}"`,
                hasInput: true,
                placeholder: "e.g. QA Review",
                confirmText: "Add Column"
              });
              if (!res?.value.trim()) return;
              const label = res.value.trim();
              let baseKey = label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || `col_${Date.now()}`;
              if (tab.columns.some((c) => c.key === baseKey)) baseKey = `${baseKey}_${Date.now().toString(36).slice(-3)}`;
              const now = Date.now();
              setSnapshot((prev) => ({
                ...prev,
                updatedAt: now,
                boardTabs: (prev.boardTabs ?? boardTabs).map((t) =>
                  t.id === tabId
                    ? { ...t, updatedAt: now, columns: [...t.columns, { key: baseKey, label, color: "var(--accent-primary)" }] }
                    : t
                )
              }));
            }}
            onDeleteColumn={(tabId, colKey) => {
              const tab = boardTabs.find((t) => t.id === tabId);
              if (!tab) return;
              const fallback = tab.columns.find((c) => c.key !== colKey)?.key ?? "todo";
              const now = Date.now();
              setSnapshot((prev) => ({
                ...prev,
                updatedAt: now,
                items: prev.items.map((it) =>
                  tab.field === "status" && it.status === colKey ? { ...it, status: fallback, updatedAt: now } : it
                ),
                boardTabs: (prev.boardTabs ?? boardTabs).map((t) =>
                  t.id === tabId ? { ...t, updatedAt: now, columns: t.columns.filter((c) => c.key !== colKey) } : t
                )
              }));
            }}
            onUpdateItem={applyItemUpdateWithWip}
            onSelectItem={(id) => void openItemInZen(id)}
            onStartFocus={(id) => void handleStartFocus(id)}
            onCreateInColumn={(mode, colVal) =>
              void openNewDraftInZen({
                status: mode === "status" ? (colVal as TaskStatus) : "todo",
                vitality: mode === "vitality" ? (colVal as VitalityState) : "spark"
              })
            }
          />
        )}
    </>
  );
}
