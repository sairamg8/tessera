
import type { Dispatch, RefObject, SetStateAction } from "react";
import type { TaskPriority, TaskStatus, TesseraItem, VitalityState, WhiteboardDoc } from "@tessera/core";
import { WORKFLOW_STATUSES } from "@tessera/core";
import { PenTool } from "lucide-react";
import { createLocalId } from "../services/createLocalId";

export const DURATION_OPTIONS = [15, 25, 45, 60, 90];

interface ZenSheetFieldsProps {
  draft: TesseraItem;
  isNewDraft: boolean;
  dirty: boolean;
  customMinMode: boolean;
  setCustomMinMode: Dispatch<SetStateAction<boolean>>;
  linkedBoards: WhiteboardDoc[];
  titleInputRef: RefObject<HTMLInputElement | null>;
  patchDraft: (patch: Partial<TesseraItem>) => void;
  normalizeDraft: (draft: TesseraItem) => TesseraItem;
  onSaveDraft: (draft: TesseraItem, isNew: boolean, opts?: { closeAfter?: boolean; skipAutoStart?: boolean; baseItem?: TesseraItem | null }) => TesseraItem | null;
  setDraft: Dispatch<SetStateAction<TesseraItem | null>>;
  setDirty: Dispatch<SetStateAction<boolean>>;
  onOpenLinkedWhiteboard: (item: TesseraItem) => void;
}

export function ZenSheetFields({
  draft, isNewDraft, dirty, customMinMode, setCustomMinMode,
  linkedBoards, titleInputRef, patchDraft, normalizeDraft,
  onSaveDraft, setDraft, setDirty, onOpenLinkedWhiteboard
}: ZenSheetFieldsProps) {

  return (
    <>
        <input
          ref={titleInputRef}
          type="text"
          className="zen-title-input"
          value={draft.title}
          placeholder="Task title"
          onChange={(e) => {
            patchDraft({ title: e.target.value });
          }}
          style={{ border: "none", background: "transparent", outline: "none", fontFamily: "var(--font-display)", fontSize: 20, fontWeight: 600 }}
        />
        {/* Body / Checklist */}
        {draft.type === "checklist" ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {(draft.items ?? []).map((ci, idx) => (
              <div key={ci.id} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <input
                  type="checkbox"
                  checked={ci.done}
                  onChange={() => {
                    const next = [...(draft.items ?? [])];
                    next[idx] = { ...ci, done: !ci.done };
                    patchDraft({ items: next });
                  }}
                />
                <input
                  type="text"
                  className="inline-field"
                  value={ci.text}
                  onChange={(e) => {
                    const next = [...(draft.items ?? [])];
                    next[idx] = { ...ci, text: e.target.value };
                    patchDraft({ items: next });
                  }}
                />
              </div>
            ))}
            <button
              type="button"
              className="pill-btn"
              onClick={() =>
                patchDraft({
                  items: [...(draft.items ?? []), { id: createLocalId("chk"), text: "New step", done: false }]
                })
              }
            >
              + Add Step
            </button>
          </div>
        ) : (
          <div className="zen-body-field">
            <label className="zen-body-label" htmlFor="zen-description">Description</label>
            <textarea
              id="zen-description"
              rows={8}
              className="inline-field zen-description"
              style={{ lineHeight: 1.65, resize: "vertical" }}
              placeholder="Describe the task…"
              value={draft.body}
              onChange={(e) => patchDraft({ body: e.target.value })}
            />
          </div>
        )}

        {/* Decoupled Workflow Status & Knowledge Vitality */}
        <div className="zen-two-col">
          <label style={{ fontSize: 11.5, color: "var(--text-secondary)", display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
            Workflow Status
            <select
              className="status-select"
              style={{ width: "100%", minWidth: 0 }}
              data-s={draft.status}
              value={draft.status}
              onChange={(e) => patchDraft({ status: e.target.value as TaskStatus })}
            >
              {WORKFLOW_STATUSES.map((s) => (
                <option key={s.key} value={s.key}>{s.label}</option>
              ))}
            </select>
          </label>
          <label style={{ fontSize: 11.5, color: "var(--text-secondary)", display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
            Knowledge Vitality
            <select
              className="select-pill"
              style={{ width: "100%", minWidth: 0 }}
              value={draft.vitality}
              onChange={(e) => patchDraft({ vitality: e.target.value as VitalityState })}
            >
              <option value="spark">✦ Spark</option>
              <option value="active">● Active</option>
              <option value="crystallized">◆ Crystallized</option>
              <option value="patina">◌ Patina</option>
            </select>
          </label>
        </div>

        {/* Clean FlexPomo Focus Strip: Priority + Duration Dropdown + Custom + Focus */}
        <div className="zen-focus-strip" style={{ padding: 10, borderRadius: 12, background: "var(--surface-2)", display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 12 }}>
            <label style={{ display: "flex", alignItems: "center", gap: 4 }}>
              Priority:
              <select
                className="select-pill"
                value={draft.priority}
                onChange={(e) => patchDraft({ priority: e.target.value as TaskPriority })}
              >
                <option value="high">🔴 High</option>
                <option value="medium">🟡 Medium</option>
                <option value="low">🟢 Low</option>
              </select>
            </label>

            <label style={{ display: "flex", alignItems: "center", gap: 4 }}>
              Duration:
              <select
                className="select-pill"
                value={customMinMode ? "custom" : String(draft.estimatedMin)}
                onChange={(e) => {
                  if (e.target.value === "custom") {
                    setCustomMinMode(true);
                  } else {
                    setCustomMinMode(false);
                    patchDraft({ estimatedMin: Number(e.target.value) });
                  }
                }}
              >
                {DURATION_OPTIONS.map((m) => (
                  <option key={m} value={String(m)}>{m}m</option>
                ))}
                <option value="custom">Custom…</option>
              </select>
              {customMinMode && (
                <input
                  type="number"
                  min={1}
                  max={480}
                  className="inline-field"
                  style={{ width: 60 }}
                  value={draft.estimatedMin || ""}
                  onChange={(e) => {
                    const v = e.target.value;
                    patchDraft({ estimatedMin: v === "" ? 0 : Math.min(480, Math.max(0, parseInt(v, 10) || 0)) });
                  }}
                  onBlur={() => patchDraft({ estimatedMin: Math.min(480, Math.max(1, draft.estimatedMin || 25)) })}
                />
              )}
            </label>
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="pill-btn"
              style={{ fontSize: 11.5 }}
              onClick={() => {
                const target =
                  isNewDraft || dirty
                    ? onSaveDraft(normalizeDraft(draft), isNewDraft, { closeAfter: false, skipAutoStart: true })
                    : draft;
                if (!target) return;
                if (isNewDraft || dirty) {
                  setDraft(structuredClone(target));
                  setDirty(false);
                }
                onOpenLinkedWhiteboard(target);
              }}
            >
              <PenTool size={12} />
              <span>{linkedBoards.length ? `Whiteboards (${linkedBoards.length})` : "+ Linked Whiteboard"}</span>
            </button>
          </div>
        </div>



    </>
  );
}
