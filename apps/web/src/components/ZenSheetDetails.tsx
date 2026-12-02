import type { RefObject } from "react";
import type { Attachment, CardAccent, ClusterZone, TesseraItem, Tether } from "@tessera/core";
import { ChevronDown, ChevronRight, Paperclip } from "lucide-react";

interface ZenSheetDetailsProps {
  draft: TesseraItem;
  isNewDraft: boolean;
  showDetails: boolean;
  attachments: Attachment[];
  linkedTethers: Tether[];
  clusters: ClusterZone[];
  allItems: TesseraItem[];
  itemMap: Map<string, TesseraItem>;
  tagInput: string;
  setTagInput: (value: string) => void;
  tagInputRef: RefObject<HTMLInputElement | null>;
  suggestedTags: string[];
  addTag: (raw: string) => void;
  patchDraft: (patch: Partial<TesseraItem>) => void;
  handleFilesSelected: (files: FileList | null) => void;
  attachmentError: string | null;
  onToggleDetails: () => void;
  onPreviewAttachment: (attachment: Attachment) => void;
  onCreateTether: (fromId: string, toId: string) => void;
  onSelectItem: (id: string) => void;
}

export function ZenSheetDetails({
  draft, isNewDraft, showDetails, attachments, linkedTethers, clusters, allItems,
  itemMap, tagInput, setTagInput, tagInputRef, suggestedTags, addTag, patchDraft,
  handleFilesSelected, attachmentError, onToggleDetails, onPreviewAttachment, onCreateTether, onSelectItem
}: ZenSheetDetailsProps) {
  return (
    <>
        {/* Collapsible Secondary Details (Declutters Creation Journey) */}
        <button
          type="button"
          className="zen-section-toggle"
          onClick={onToggleDetails}
        >
          <span>
            Details · #{draft.tags.length} tags · {attachments.length} files · {linkedTethers.length} links
          </span>
          {showDetails ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        </button>

        {showDetails && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12, paddingTop: 2 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, fontSize: 11.5 }}>
              <span style={{ color: "var(--text-muted)" }}>{draft.loggedMin}m logged</span>
              <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
                Cluster:
                <select
                  className="select-pill"
                  value={draft.clusterId || ""}
                  onChange={(e) => patchDraft({ clusterId: e.target.value || null })}
                >
                  <option value="">Unclustered</option>
                  {clusters
                    .filter((c) => !c.deletedAt && c.workspaceId === draft.workspaceId)
                    .map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                </select>
              </label>
            </div>

            {attachmentError && <span role="status" style={{ color: "var(--danger)", fontSize: 11 }}>{attachmentError}</span>}

            {/* Interactive Tag Pill Composer */}
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={{ fontSize: 11.5, color: "var(--text-secondary)" }}>Tags</span>
              <div className="zen-tag-composer" onClick={() => tagInputRef.current?.focus()}>
                {draft.tags.map((tag) => (
                  <span key={tag} className="zen-tag-chip">
                    <span>#{tag}</span>
                    <button
                      type="button"
                      className="tab-del-x"
                      title="Remove tag"
                      onClick={(e) => {
                        e.stopPropagation();
                        patchDraft({ tags: draft.tags.filter((t) => t !== tag) });
                      }}
                    >
                      ✕
                    </button>
                  </span>
                ))}
                <input
                  ref={tagInputRef}
                  type="text"
                  className="zen-tag-input"
                  placeholder={draft.tags.length ? "Add tag…" : "Type tag + Enter…"}
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === ",") {
                      e.preventDefault();
                      addTag(tagInput);
                    } else if (e.key === "Backspace" && !tagInput && draft.tags.length) {
                      patchDraft({ tags: draft.tags.slice(0, -1) });
                    }
                  }}
                  onBlur={() => {
                    if (tagInput.trim()) addTag(tagInput);
                  }}
                />
              </div>
              {suggestedTags.length > 0 && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                  {suggestedTags.map((t) => (
                    <button
                      key={t}
                      type="button"
                      className="ws-tab"
                      style={{ fontSize: 10.5, padding: "2px 7px" }}
                      onClick={() => addTag(t)}
                    >
                      + #{t}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* File Attachments */}
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontSize: 11.5, fontWeight: 700, color: "var(--text-muted)" }}>ATTACHMENTS</span>
                <label className="pill-btn" style={{ padding: "3px 9px", fontSize: 11 }}>
                  <Paperclip size={12} />
                  <span>Attach File</span>
                  <input
                    type="file"
                    multiple
                    style={{ display: "none" }}
                    onChange={(e) => {
                      handleFilesSelected(e.target.files);
                      e.target.value = "";
                    }}
                  />
                </label>
              </div>
              {attachments.map((att) => {
                const isImg = Boolean(att.dataUrl && att.type.startsWith("image/"));
                const kb = att.size ? `${Math.max(1, Math.round(att.size / 1024))} KB` : "File";
                return (
                  <div key={att.id} className="zen-attach-item" onClick={() => onPreviewAttachment(att)}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0, flex: 1 }}>
                      {isImg ? (
                        <img className="zen-attach-thumb" src={att.dataUrl || ""} alt={att.name} />
                      ) : (
                        <span className="key-badge">{/\.pdf$/i.test(att.name) ? "PDF" : "📎"}</span>
                      )}
                      <span style={{ fontSize: 12, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {att.name}
                      </span>
                      <span className="key-badge">{kb}</span>
                    </div>
                    <button
                      type="button"
                      className="tab-del-x"
                      title="Remove Attachment"
                      onClick={(e) => {
                        e.stopPropagation();
                        patchDraft({ attachments: attachments.filter((a) => a.id !== att.id) });
                      }}
                    >
                      ✕
                    </button>
                  </div>
                );
              })}
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: 11.5, color: "var(--text-secondary)" }}>Accent:</span>
              {(["default", "amber", "emerald", "sky", "rose", "violet"] as CardAccent[]).map((acc) => (
                <button
                  key={acc}
                  type="button"
                  aria-label={`Set accent color to ${acc}`}
                  title={`Accent: ${acc}`}
                  onClick={() => patchDraft({ accent: acc })}
                  style={{
                    width: 18,
                    height: 18,
                    borderRadius: "50%",
                    border: draft.accent === acc ? "2px solid var(--text-primary)" : "1px solid var(--border-strong)",
                    background: acc === "default" ? "var(--text-muted)" : `var(--${acc === "amber" ? "spark" : acc === "emerald" ? "crystal" : acc === "sky" ? "active" : acc})`,
                    cursor: "pointer"
                  }}
                />
              ))}
            </div>

            {/* Tethers */}
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                <span style={{ fontSize: 11.5, fontWeight: 700, color: "var(--text-muted)" }}>SYNAPSE TETHERS</span>
                {!isNewDraft && (
                  <select
                    className="select-pill"
                    value=""
                    onChange={(e) => {
                      if (e.target.value) onCreateTether(draft.id, e.target.value);
                    }}
                  >
                    <option value="">+ Connect card…</option>
                    {allItems.filter((c) => !c.deletedAt && c.id !== draft.id).map((c) => (
                      <option key={c.id} value={c.id}>{c.key} · {c.title}</option>
                    ))}
                  </select>
                )}
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                {linkedTethers.map((t) => {
                  const other = itemMap.get(t.from === draft.id ? t.to : t.from);
                  if (!other) return null;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      className="pill-btn"
                      style={{ justifyContent: "space-between", width: "100%" }}
                      onClick={() => onSelectItem(other.id)}
                    >
                      <span>{t.from === draft.id ? "→" : "←"} {other.key} · {other.title}</span>
                      <span className="vitality-pill active">{t.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
    </>
  );
}
