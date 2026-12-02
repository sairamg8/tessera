import type { Dispatch, SetStateAction } from "react";
import type {
  ActiveFocusState, AppPreferences, ClusterZone, DeskTab, TesseraItem,
  TesseraSnapshot, Tether
} from "@tessera/core";
import { ALL_WORKSPACES_ID } from "@tessera/core";
import { DeskView } from "../components/DeskView";
import { createLocalId } from "../services/createLocalId";
import type { DialogConfig, DialogResult } from "../components/modalTypes";
import type { ItemDraftInput } from "../hooks/useItemCreation";

interface DeskPanelProps {
  prefs: AppPreferences;
  setPrefs: Dispatch<SetStateAction<AppPreferences>>;
  snapshot: TesseraSnapshot;
  filteredItems: TesseraItem[];
  workspaceItems: TesseraItem[];
  workspaceClusters: ClusterZone[];
  deskTabs: DeskTab[];
  activeFocus: ActiveFocusState | null;
  zenTarget: { item: TesseraItem; isNew: boolean } | null;
  askDialog: (config: DialogConfig) => Promise<DialogResult | null>;
  setSnapshot: Dispatch<SetStateAction<TesseraSnapshot>>;
  showToast: (message: string) => void;
  openItemInZen: (id: string) => Promise<void>;
  applyItemUpdateWithWip: (id: string, patch: Partial<TesseraItem>) => void;
  openNewDraftInZen: (partial?: Partial<ItemDraftInput>) => Promise<void>;
  handleCreateTether: (fromId: string, toId: string) => Promise<void>;
  handleEditTether: (tether: Tether) => Promise<void>;
  handleStartFocus: (item: string | TesseraItem) => Promise<void>;
}

export function DeskPanel({
  prefs, setPrefs, snapshot, filteredItems, workspaceItems, workspaceClusters,
  deskTabs, activeFocus, zenTarget, askDialog, setSnapshot, showToast,
  openItemInZen, applyItemUpdateWithWip, openNewDraftInZen,
  handleCreateTether, handleEditTether, handleStartFocus
}: DeskPanelProps) {
  return (
    <>
        {prefs.view === "desk" && (
          <DeskView
            items={filteredItems}
            allItems={workspaceItems}
            clusters={workspaceClusters}
            tethers={snapshot.tethers}
            workspaces={snapshot.workspaces}
            deskTabs={deskTabs}
            activeDeskTabId={prefs.activeDeskTabId ?? deskTabs[0]?.id ?? "desk_all"}
            clusterFilter={prefs.clusterFilter}
            activeFocus={activeFocus}
            selectedItemId={zenTarget && !zenTarget.isNew ? zenTarget.item.id : null}
            deskTimeFilter={prefs.deskTimeFilter}
            vitalityFilter={prefs.vitalityFilter}
            controlsHidden={prefs.controlsHidden}
            onSelectDeskTab={(tabId) => {
              const tab = deskTabs.find((t) => t.id === tabId);
              setPrefs((p) => ({
                ...p,
                activeDeskTabId: tabId,
                clusterFilter: tab?.clusterId ?? "all"
              }));
            }}
            onAddDeskTab={async () => {
              const res = await askDialog({
                title: "New Desk Spatial Tab",
                message: "Creates a Desk tab paired with a spatial cluster zone:",
                hasInput: true,
                placeholder: "e.g. Sprint Architecture",
                confirmText: "Add Tab"
              });
              if (!res?.value.trim()) return;
              const now = Date.now();
              const name = res.value.trim();
              const wsId =
                prefs.activeWorkspaceId === ALL_WORKSPACES_ID
                  ? (snapshot.workspaces.find((w) => !w.deletedAt)?.id ?? "ws_personal")
                  : prefs.activeWorkspaceId;
              const clId = createLocalId("c");
              const tabId = createLocalId("dtab");
              setSnapshot((prev) => ({
                ...prev,
                updatedAt: now,
                clusters: [...prev.clusters, { id: clId, workspaceId: wsId, name, x: 120, y: 120, w: 620, h: 420, color: "sky", updatedAt: now }],
                deskTabs: [...(prev.deskTabs ?? deskTabs), { id: tabId, label: name, clusterId: clId, locked: false, updatedAt: now }]
              }));
              setPrefs((p) => ({ ...p, activeDeskTabId: tabId, clusterFilter: clId }));
              showToast(`Added Desk tab "${name}"`);
            }}
            onDeleteDeskTab={(tabId) => {
              const now = Date.now();
              const nextAlive = deskTabs.find((t) => t.id !== tabId && !t.deletedAt);
              const nextTabId = nextAlive?.id ?? "desk_all";
              const nextClusterFilter = nextAlive?.clusterId ?? "all";
              setSnapshot((prev) => {
                const currentTabs = prev.deskTabs ?? deskTabs;
                const deletedTab = currentTabs.find((t) => t.id === tabId);
                const nextTabs = currentTabs.map((t) => (t.id === tabId ? { ...t, deletedAt: now, updatedAt: now } : t));
                return {
                  ...prev,
                  updatedAt: now,
                  deskTabs: nextTabs,
                  clusters: prev.clusters.map((c) =>
                    deletedTab && c.id === deletedTab.clusterId ? { ...c, deletedAt: now, updatedAt: now } : c
                  )
                };
              });
              if (prefs.activeDeskTabId === tabId) {
                setPrefs((p) => ({
                  ...p,
                  activeDeskTabId: nextTabId,
                  clusterFilter: nextClusterFilter
                }));
              }
            }}
            onChangeDeskTimeFilter={(tf) => setPrefs((p) => ({ ...p, deskTimeFilter: tf }))}
            onChangeVitalityFilter={(v) => setPrefs((p) => ({ ...p, vitalityFilter: v }))}
            onSelectItem={(id) => void openItemInZen(id)}
            onMoveItem={(id, x, y) => applyItemUpdateWithWip(id, { x, y })}
            onCreateAtPoint={(x, y, clusterId) => void openNewDraftInZen({ x, y, clusterId })}
            onCreateTether={handleCreateTether}
            onEditTether={handleEditTether}
            onStartFocus={(id) => void handleStartFocus(id)}
            onUpdateItem={applyItemUpdateWithWip}
          />
        )}
    </>
  );
}
