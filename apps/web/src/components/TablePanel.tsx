import type { Dispatch, SetStateAction } from "react";
import type { ActiveFocusState, AppPreferences, BoardTab, ClusterZone, TesseraItem, TesseraSnapshot } from "@tessera/core";
import { TableView } from "../components/TableView";
import type { DialogConfig, DialogResult } from "../components/modalTypes";
import type { ItemDraftInput } from "../hooks/useItemCreation";

interface TablePanelProps {
  prefs: AppPreferences;
  setPrefs: Dispatch<SetStateAction<AppPreferences>>;
  snapshot: TesseraSnapshot;
  filteredItems: TesseraItem[];
  workspaceClusters: ClusterZone[];
  boardTabs: BoardTab[];
  activeFocus: ActiveFocusState | null;
  askDialog: (config: DialogConfig) => Promise<DialogResult | null>;
  commitNewItem: (partial: ItemDraftInput) => TesseraItem;
  showToast: (message: string) => void;
  openNewDraftInZen: (partial?: Partial<ItemDraftInput>) => Promise<void>;
  applyItemUpdateWithWip: (id: string, patch: Partial<TesseraItem>) => void;
  openItemInZen: (id: string) => Promise<void>;
  handleStartFocus: (item: string | TesseraItem) => Promise<void>;
}

export function TablePanel({
  prefs, setPrefs, snapshot, filteredItems, workspaceClusters, boardTabs, activeFocus,
  askDialog, commitNewItem, showToast, openNewDraftInZen, applyItemUpdateWithWip,
  openItemInZen, handleStartFocus
}: TablePanelProps) {
  return (
    <>
        {prefs.view === "table" && (
          <TableView
            items={filteredItems}
            workspaces={snapshot.workspaces}
            clusters={workspaceClusters}
            boardTabs={boardTabs}
            activeWorkspaceId={prefs.activeWorkspaceId}
            activeFocus={activeFocus}
            pageSize={prefs.tablePageSize}
            onChangePageSize={(next) => setPrefs((p) => ({ ...p, tablePageSize: next }))}
            onRequestCustomPageSize={async () => {
              const res = await askDialog({
                title: "Custom Rows Per Page",
                message: "Enter number of rows to display (1–500):",
                hasInput: true,
                inputType: "number",
                defaultValue: String(prefs.tablePageSize),
                confirmText: "Apply"
              });
              if (res?.value) {
                const n = Math.min(500, Math.max(1, parseInt(res.value, 10) || 15));
                setPrefs((p) => ({ ...p, tablePageSize: n }));
              }
            }}
            onCreateInline={(payload) => {
              commitNewItem(payload);
              showToast("Added row to Table");
            }}
            onOpenModalCreate={() => void openNewDraftInZen({ status: "todo", vitality: "spark" })}
            onUpdateItem={applyItemUpdateWithWip}
            onSelectItem={(id) => void openItemInZen(id)}
            onStartFocus={(id) => void handleStartFocus(id)}
          />
        )}
    </>
  );
}
