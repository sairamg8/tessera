import { Fragment } from "react";
import { Check } from "lucide-react";
import type { ActiveFocusState, TesseraItem, Workspace } from "@tessera/core";
import { formatFocusDisplay, getTimeBucketLabel } from "@tessera/core";
import type { TaskStatus, VitalityState } from "@tessera/core";
import type { TableGroup } from "./DesktopTableRows";

interface MobileTableCardsProps {
  grouped: TableGroup[];
  empty: boolean;
  isAllWs: boolean;
  wsMap: Map<string, Workspace>;
  statusOptions: Array<{ key: string; label: string }>;
  activeFocus: ActiveFocusState | null;
  onSelectItem: (id: string) => void;
  onUpdateItem: (id: string, patch: Partial<TesseraItem>) => void;
  onStartFocus: (id: string) => void;
}

export function MobileTableCards({ grouped, empty, isAllWs, wsMap, statusOptions, activeFocus, onSelectItem, onUpdateItem, onStartFocus }: MobileTableCardsProps) {
  return <>
          {grouped.map((g, gIdx) => (
            <Fragment key={g.label ?? `m_grp_${gIdx}`}>
              {g.label && (
                <div className="mobile-group-header">
                  {g.label} ({g.rows.length})
                </div>
              )}
              {g.rows.map((item) => {
                const ws = wsMap.get(item.workspaceId);
                const isFocusing = activeFocus?.itemId === item.id;
                const focusLabel =
                  isFocusing && activeFocus
                    ? `${activeFocus.running ? "⏱" : "⏸"} ${formatFocusDisplay(activeFocus)}`
                    : `▶ ${item.estimatedMin || 25}m`;
                const excerpt =
                  item.type === "checklist"
                    ? `${(item.items ?? []).filter((i) => i.done).length}/${(item.items ?? []).length} tasks done`
                    : item.body.replace(/\s+/g, " ").slice(0, 110);

                return (
                  <article key={item.id} className="mobile-note-card" onClick={() => onSelectItem(item.id)}>
                    <div className="mobile-note-top">
                      <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", minWidth: 0 }}>
                        <span className="key-badge">{item.key}</span>
                        {isAllWs && (
                          <span className="key-badge">{ws ? `${ws.icon} ${ws.name}` : "Workspace"}</span>
                        )}
                        <span className="vitality-pill active">{getTimeBucketLabel(item.updatedAt || item.createdAt)}</span>
                      </div>
                      <button
                        type="button"
                        className={`focus-btn ${isFocusing && activeFocus ? (activeFocus.isOvertime ? "overtime" : activeFocus.running ? "running" : "paused") : ""}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onStartFocus(item.id);
                        }}
                      >
                        {focusLabel}
                      </button>
                    </div>

                    <div className="mobile-note-title">{item.title || "Untitled"}</div>
                    <div className="mobile-note-excerpt">{excerpt || `${item.type} · tap to open`}</div>

                    <div className="mobile-note-bottom" onClick={(e) => e.stopPropagation()}>
                      <select
                        className="status-select"
                        data-s={item.status}
                        value={item.status}
                        onChange={(e) => onUpdateItem(item.id, { status: e.target.value as TaskStatus })}
                      >
                        {statusOptions.map((opt) => (
                          <option key={opt.key} value={opt.key}>{opt.label}</option>
                        ))}
                      </select>
                      <select
                        className="select-pill"
                        value={item.vitality}
                        onChange={(e) => onUpdateItem(item.id, { vitality: e.target.value as VitalityState })}
                      >
                        <option value="spark">✦ Spark</option>
                        <option value="active">● Active</option>
                        <option value="crystallized">◆ Crystal</option>
                        <option value="patina">◌ Patina</option>
                      </select>
                      {item.status === "done" ? (
                        <span className="mobile-complete-state" role="status" aria-label="Task completed"><Check size={14} /> Completed</span>
                      ) : (
                        <button type="button" className="mobile-complete-btn" aria-label={`Complete ${item.title || item.key}`}
                          onClick={() => onUpdateItem(item.id, { status: "done" })}>
                          <Check size={15} /> Complete
                        </button>
                      )}
                      {item.tags.slice(0, 2).map((t) => (
                        <span key={t} className="key-badge">#{t}</span>
                      ))}
                    </div>
                  </article>
                );
              })}
            </Fragment>
          ))}

          {empty && (
            <div className="mobile-note-card" style={{ textAlign: "center", padding: 24, color: "var(--text-muted)" }}>
              No notes match the current workspace or timeframe filter.
            </div>
          )}
  </>;
}
