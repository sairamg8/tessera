import { useEffect, useMemo, useRef, useState } from "react";
import { createLocalId } from "../services/createLocalId";
import type { Attachment, ClusterZone, TesseraItem, Tether, WhiteboardDoc, Workspace } from "@tessera/core";
import { formatTimeAgo } from "@tessera/core";
import { DURATION_OPTIONS, ZenSheetFields } from "./ZenSheetFields";
import { ZenSheetHeader } from "./ZenSheetHeader";
import { ZenSheetDetails } from "./ZenSheetDetails";
import { runDraftRecovery } from "./runDraftRecovery";

interface ZenSheetProps {
  isOpen: boolean;
  item: TesseraItem | null;
  isNewDraft: boolean;
  allItems: TesseraItem[];
  workspaces: Workspace[];
  clusters: ClusterZone[];
  tethers: Tether[];
  whiteboards: WhiteboardDoc[];
  saveSignal: number;
  onDirtyChange: (dirty: boolean) => void;
  onSaveDraft: (draft: TesseraItem, isNew: boolean, opts?: { closeAfter?: boolean; skipAutoStart?: boolean; baseItem?: TesseraItem | null }) => TesseraItem | null;
  onClose: () => void;
  onDuplicate: (draft: TesseraItem) => void;
  onRecoverDraft: (draft: TesseraItem) => TesseraItem | null;
  onDelete: (id: string) => void;
  onCreateTether: (fromId: string, toId: string) => void;
  onOpenLinkedWhiteboard: (savedItem: TesseraItem) => void;
  onPreviewAttachment: (att: Attachment) => void;
  onSelectItem: (id: string) => void;
}

export function ZenSheet({
  isOpen,
  item,
  isNewDraft,
  allItems,
  workspaces,
  clusters,
  tethers,
  whiteboards,
  saveSignal,
  onDirtyChange,
  onSaveDraft,
  onClose,
  onDuplicate,
  onRecoverDraft,
  onDelete,
  onCreateTether,
  onOpenLinkedWhiteboard,
  onPreviewAttachment,
  onSelectItem
}: ZenSheetProps) {
  const [draft, setDraft] = useState<TesseraItem | null>(null);
  const [dirty, setDirty] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [customMinMode, setCustomMinMode] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [tagInput, setTagInput] = useState("");
  const tagInputRef = useRef<HTMLInputElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const lastSaveSignalRef = useRef(saveSignal);
  const lastItemIdRef = useRef<string | null>(null);
  const baseItemRef = useRef<TesseraItem | null>(item ? structuredClone(item) : null);
  const onDirtyChangeRef = useRef(onDirtyChange);
  onDirtyChangeRef.current = onDirtyChange;
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const isOpenRef = useRef(isOpen);
  isOpenRef.current = isOpen;
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  const savingCloseRef = useRef(false);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      savingCloseRef.current = false;
      setDraft(null);
      setDirty(false);
      lastItemIdRef.current = null;
      baseItemRef.current = null;
      onDirtyChangeRef.current(false);
      return;
    }
    if (!item) {
      if (!isNewDraft && dirtyRef.current && draftRef.current) return;
      savingCloseRef.current = false;
      setDraft(null);
      setDirty(false);
      lastItemIdRef.current = null;
      baseItemRef.current = null;
      onDirtyChangeRef.current(false);
      return;
    }
    const switchedItem = lastItemIdRef.current !== item.id;
    // Sync external updates (e.g. timer loggedMin or table/board status change) when not actively editing
    if (switchedItem || !dirtyRef.current) {
      setDraft(structuredClone(item));
      baseItemRef.current = structuredClone(item);
      setCustomMinMode(!DURATION_OPTIONS.includes(item.estimatedMin));
    }
    if (switchedItem) {
      savingCloseRef.current = false;
      lastItemIdRef.current = item.id;
      setDirty(false);
      setTagInput("");
      const compactMobile = window.matchMedia?.("(max-width: 640px)").matches ?? false;
      setShowDetails(!compactMobile && !isNewDraft && ((item.attachments?.length ?? 0) > 0 || item.tags.length > 0));
      onDirtyChangeRef.current(false);
      if (isNewDraft) {
        window.setTimeout(() => titleInputRef.current?.focus(), 40);
      }
    }
  }, [isOpen, item, isNewDraft]);

  useEffect(() => {
    onDirtyChangeRef.current(dirty);
  }, [dirty]);

  const normalizeDraft = (src: TesseraItem): TesseraItem => ({
    ...src,
    title: src.title.trim() || src.body.trim().slice(0, 48) || "Untitled Note",
    updatedAt: Date.now()
  });

  const saveDraft = (draftItem: TesseraItem, isNew: boolean, options?: { closeAfter?: boolean; skipAutoStart?: boolean }) => {
    const saved = onSaveDraft(draftItem, isNew, { ...options, baseItem: baseItemRef.current });
    if (saved) baseItemRef.current = structuredClone(saved);
    return saved;
  };

  const commitSave = (closeAfter = !pinned) => {
    if (!draft || savingCloseRef.current) return;
    if (closeAfter) savingCloseRef.current = true;
    const normalized = normalizeDraft(draft);
    const saved = saveDraft(normalized, isNewDraft, { closeAfter });
    if (!saved) {
      savingCloseRef.current = false;
      return;
    }
    if (closeAfter) {
      setDraft(null);
      setDirty(false);
      lastItemIdRef.current = null;
      baseItemRef.current = null;
      onDirtyChange(false);
    } else {
      setDraft(structuredClone(saved));
      setDirty(false);
    }
  };

  const commitSaveRef = useRef(commitSave);
  commitSaveRef.current = commitSave;
  const pinnedRef = useRef(pinned);
  pinnedRef.current = pinned;

  useEffect(() => {
    if (saveSignal !== lastSaveSignalRef.current) {
      lastSaveSignalRef.current = saveSignal;
      if (draftRef.current) commitSaveRef.current(!pinnedRef.current);
    }
  }, [saveSignal]);

  const patchDraft = (patch: Partial<TesseraItem>) => {
    setDraft((prev) => (prev ? { ...prev, ...patch } : prev));
    setDirty(true);
  };

  const suggestedTags = useMemo(() => {
    const existing = new Set(draft?.tags ?? []);
    const counts = new Map<string, number>();
    allItems.forEach((it) => {
      if (it.deletedAt) return;
      it.tags.forEach((t) => {
        if (!existing.has(t)) counts.set(t, (counts.get(t) ?? 0) + 1);
      });
    });
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([t]) => t);
  }, [allItems, draft?.tags]);

  if (!isOpen || !draft) return null;

  const itemWasDeleted = isOpen && !isNewDraft && !item;
  const linkedTethers = isNewDraft ? [] : tethers.filter((t) => !t.deletedAt && (t.from === draft.id || t.to === draft.id));
  const linkedBoards = whiteboards.filter(
    (b) => !b.deletedAt && ((b.taskId && b.taskId === draft.id) || (b.taskKey && b.taskKey === draft.key))
  );
  const itemMap = new Map(allItems.map((i) => [i.id, i]));
  const attachments = draft.attachments ?? [];

  const addTag = (raw: string) => {
    const clean = raw.trim().replace(/^#+/, "").toLowerCase();
    if (!clean || draft.tags.includes(clean)) {
      setTagInput("");
      return;
    }
    patchDraft({ tags: [...draft.tags, clean] });
    setTagInput("");
  };

  const handleFilesSelected = (files: FileList | null) => {
    if (!files || !files.length) return;
    const MAX_PREVIEW_BYTES = 1_500_000;
    const targetDraftId = draft.id;
    const fileArr = Array.from(files);
    const readOne = (file: File) => new Promise<Attachment | null>((resolve) => {
      const metadata = { id: createLocalId("att"), name: file.name, size: file.size, type: file.type };
      if (file.size > MAX_PREVIEW_BYTES) {
        resolve({ ...metadata, dataUrl: null });
        return;
      }
      const reader = new FileReader();
      reader.onload = () => resolve({ ...metadata, dataUrl: String(reader.result || "") || null });
      reader.onerror = () => resolve(null); reader.onabort = () => resolve(null);
      try { reader.readAsDataURL(file); } catch { resolve(null); }
    });
    void Promise.all(fileArr.map(readOne)).then((results) => {
      if (!isOpenRef.current || draftRef.current?.id !== targetDraftId) return;
      const added = results.filter((att): att is Attachment => att !== null);
      if (added.length) { setDraft((current) => current && current.id === targetDraftId ? { ...current, attachments: [...(current.attachments ?? []), ...added] } : current); setDirty(true); }
      setAttachmentError(added.length < fileArr.length ? `${fileArr.length - added.length} attachment${fileArr.length - added.length === 1 ? "" : "s"} could not be read.` : null);
    });
  };

  return (
    <aside className="zen-sheet" aria-label="Zen Editor">
      {itemWasDeleted && <div role="status" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "8px 12px", color: "var(--danger)", background: "var(--surface-card)" }}>
        <span style={{ flex: "1 1 240px" }}>This task was deleted elsewhere. Your draft is preserved here.</span>
        <button type="button" className="primary-btn" style={{ minHeight: 40, padding: "7px 12px" }} onClick={() => runDraftRecovery(draft, onRecoverDraft, () => {
          setDraft(null);
          setDirty(false);
          setTagInput("");
          lastItemIdRef.current = null;
          baseItemRef.current = null;
          onDirtyChange(false);
        })}>
          Recover as new task
        </button>
      </div>}
      <ZenSheetHeader
        draft={draft}
        workspaces={workspaces}
        isNewDraft={isNewDraft}
        dirty={dirty}
        pinned={pinned}
        setPinned={setPinned}
        patchDraft={patchDraft}
        commitSave={commitSave}
        onClose={onClose}
        onDuplicate={onDuplicate}
        onDelete={onDelete}
      />

      <div className="zen-sheet-content" style={{ flex: 1, overflowY: "auto", padding: 15, display: "flex", flexDirection: "column", gap: 13 }}>
        <ZenSheetFields
          draft={draft}
          isNewDraft={isNewDraft}
          dirty={dirty}
          customMinMode={customMinMode}
          setCustomMinMode={setCustomMinMode}
          linkedBoards={linkedBoards}
          titleInputRef={titleInputRef}
          patchDraft={patchDraft}
          normalizeDraft={normalizeDraft}
          onSaveDraft={saveDraft}
          setDraft={setDraft}
          setDirty={setDirty}
          onOpenLinkedWhiteboard={onOpenLinkedWhiteboard}
        />

        <ZenSheetDetails
          draft={draft}
          isNewDraft={isNewDraft}
          showDetails={showDetails}
          attachments={attachments}
          linkedTethers={linkedTethers}
          clusters={clusters}
          allItems={allItems}
          itemMap={itemMap}
          tagInput={tagInput}
          setTagInput={setTagInput}
          tagInputRef={tagInputRef}
          suggestedTags={suggestedTags}
          addTag={addTag}
          patchDraft={patchDraft}
          handleFilesSelected={handleFilesSelected}
          attachmentError={attachmentError}
          onToggleDetails={() => setShowDetails((value) => !value)}
          onPreviewAttachment={onPreviewAttachment}
          onCreateTether={onCreateTether}
          onSelectItem={onSelectItem}
        />

        <div className="zen-draft-meta" style={{ fontSize: 11, fontFamily: "var(--font-mono)", color: "var(--text-muted)", marginTop: "auto" }}>
          {isNewDraft
            ? `Draft ${draft.key} · Save auto-closes unless 📌 pinned (right-click header)`
            : `${draft.key} · Created ${formatTimeAgo(draft.createdAt)} · Updated ${formatTimeAgo(draft.updatedAt)}`}
        </div>
      </div>
    </aside>
  );
}
