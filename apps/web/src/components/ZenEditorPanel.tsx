import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import type { ActiveFocusState, Attachment, TesseraItem, TesseraSnapshot, AppPreferences } from "@tessera/core";
import { computeActiveElapsedMs, finalizeFocusSession } from "@tessera/core";
import { ZenSheet } from "./ZenSheet";
import type { DialogConfig, DialogResult } from "./modalTypes";

interface ZenEditorPanelProps {
  item: TesseraItem | null;
  zenTarget: { item: TesseraItem; isNew: boolean } | null;
  snapshot: TesseraSnapshot;
  saveSignal: number;
  zenDirtyRef: MutableRefObject<boolean>;
  activeFocusRef: MutableRefObject<ActiveFocusState | null>;
  setActiveFocus: Dispatch<SetStateAction<ActiveFocusState | null>>;
  setSnapshot: Dispatch<SetStateAction<TesseraSnapshot>>;
  setZenTarget: Dispatch<SetStateAction<{ item: TesseraItem; isNew: boolean } | null>>;
  setPrefs: Dispatch<SetStateAction<AppPreferences>>;
  setBoardWizardPreset: Dispatch<SetStateAction<{ wsId?: string; taskId?: string | null; taskKey?: string | null; defaultTitle?: string } | null>>;
  setBoardWizardOpen: Dispatch<SetStateAction<boolean>>;
  setPreviewAttachment: Dispatch<SetStateAction<Attachment | null>>;
  handleSaveZenDraft: (draft: TesseraItem, isNew: boolean, options?: { closeAfter?: boolean; skipAutoStart?: boolean; baseItem?: TesseraItem | null }) => TesseraItem | null;
  duplicateDraftInZen: (draft: TesseraItem) => void;
  recoverDeletedDraft: (draft: TesseraItem) => TesseraItem | null;
  attemptCloseZen: () => Promise<boolean>;
  openItemInZen: (id: string) => Promise<void>;
  handleCreateTether: (fromId: string, toId: string) => Promise<void>;
  askDialog: (config: DialogConfig) => Promise<DialogResult | null>;
  showToast: (message: string) => void;
}

export function ZenEditorPanel({
  item, zenTarget, snapshot, saveSignal, zenDirtyRef, activeFocusRef,
  setActiveFocus, setSnapshot, setZenTarget, setPrefs, setBoardWizardPreset,
  setBoardWizardOpen, setPreviewAttachment, handleSaveZenDraft, duplicateDraftInZen,
  recoverDeletedDraft, attemptCloseZen,
  openItemInZen, handleCreateTether, askDialog, showToast
}: ZenEditorPanelProps) {
  return (
        <ZenSheet
          isOpen={Boolean(zenTarget)}
          item={item}
          isNewDraft={zenTarget?.isNew ?? false}
          allItems={snapshot.items}
          workspaces={snapshot.workspaces}
          clusters={snapshot.clusters}
          tethers={snapshot.tethers}
          whiteboards={snapshot.whiteboards}
          saveSignal={saveSignal}
          onDirtyChange={(dirty) => {
            zenDirtyRef.current = dirty;
          }}
          onSaveDraft={handleSaveZenDraft}
          onClose={() => void attemptCloseZen()}
          onDuplicate={duplicateDraftInZen}
          onRecoverDraft={recoverDeletedDraft}
          onDelete={async (id) => {
            if (zenTarget?.isNew) {
              zenDirtyRef.current = false;
              setZenTarget(null);
              return;
            }
            const target = snapshot.items.find((i) => i.id === id);
            const res = await askDialog({
              title: "Delete Note?",
              message: `Delete "${target?.title || "this item"}"?`,
              confirmText: "Delete",
              danger: true
            });
            if (!res) return;
            const focused = activeFocusRef.current?.itemId === id ? activeFocusRef.current : null;
            const now = Date.now();
            const elapsedSec = focused ? Math.floor(computeActiveElapsedMs(focused, now) / 1000) : 0;
            const session = target && focused && elapsedSec >= 15 ? finalizeFocusSession(focused, target, false, now) : null;
            if (focused) setActiveFocus(null);
            setSnapshot((prev) => ({
              ...prev,
              updatedAt: now,
              sessions: session ? [session, ...prev.sessions] : prev.sessions,
              items: prev.items.map((i) => i.id === id
                ? { ...i, loggedMin: i.loggedMin + (session?.actualMinutes ?? 0), deletedAt: now, updatedAt: now }
                : i),
              tethers: prev.tethers.map((t) =>
                t.from === id || t.to === id ? { ...t, deletedAt: now, updatedAt: now } : t
              ),
              whiteboards: prev.whiteboards.map((b) =>
                b.taskId === id ? { ...b, taskId: null, taskKey: null, updatedAt: now } : b
              )
            }));
            zenDirtyRef.current = false;
            setZenTarget(null);
            showToast("Item deleted (tombstone synced)");
          }}
          onCreateTether={handleCreateTether}
          onOpenLinkedWhiteboard={(savedItem) => {
            const existing = snapshot.whiteboards.find(
              (b) => !b.deletedAt && ((b.taskId && b.taskId === savedItem.id) || (b.taskKey && b.taskKey === savedItem.key))
            );
            if (existing) {
              setPrefs((p) => ({ ...p, activeWhiteboardId: existing.id, view: "whiteboard" }));
              setZenTarget(null);
            } else {
              setBoardWizardPreset({
                wsId: savedItem.workspaceId,
                taskId: savedItem.id,
                taskKey: savedItem.key,
                defaultTitle: `${savedItem.key}: ${savedItem.title || "Plan"}`
              });
              setBoardWizardOpen(true);
            }
          }}
          onPreviewAttachment={(att) => setPreviewAttachment(att)}
          onSelectItem={(id) => void openItemInZen(id)}
        />
  );
}
