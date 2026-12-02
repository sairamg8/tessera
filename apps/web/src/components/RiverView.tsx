import type { FocusSession, TesseraItem, VitalityState, Workspace } from "@tessera/core";
import { formatTimeAgo } from "@tessera/core";

interface RiverViewProps {
  items: TesseraItem[];
  sessions: FocusSession[];
  workspaces: Workspace[];
  onSelectItem: (id: string) => void;
  onUpdateItem: (id: string, patch: Partial<TesseraItem>) => void;
}

export function RiverView({ items, sessions, workspaces, onSelectItem, onUpdateItem }: RiverViewProps) {
  const wsMap = new Map(workspaces.map((w) => [w.id, w]));
  const totalFocusMin = sessions.reduce((acc, s) => acc + s.actualMinutes, 0);
  const avgFqs = sessions.length
    ? Math.round(sessions.reduce((acc, s) => acc + s.fqs, 0) / sessions.length)
    : 100;

  const groups: Array<{ key: VitalityState; label: string }> = [
    { key: "spark", label: "✦ Fresh Sparks" },
    { key: "active", label: "● Active Thoughts" },
    { key: "crystallized", label: "◆ Crystallized Insights" },
    { key: "patina", label: "◌ Aged Patina" }
  ];

  return (
    <div className="scroll-view">
      <div className="view-shell" style={{ maxWidth: 1040 }}>
        {/* FlexPomo Focus Telemetry Summary */}
        <div className="pagination-bar" style={{ padding: "14px 18px" }}>
          <div>
            <h2 className="view-title" style={{ fontSize: 18 }}>Temporal River &amp; Focus Telemetry</h2>
            <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
              Review how thoughts evolve alongside honest single-task FlexPomo session logs
            </span>
          </div>
          <div style={{ display: "flex", gap: 12, fontFamily: "var(--font-mono)", fontSize: 12 }}>
            <span className="key-badge">{sessions.length} sessions</span>
            <span className="key-badge">{totalFocusMin}m deep work</span>
            <span className="vitality-pill crystallized">Avg FQS: {avgFqs}/100</span>
          </div>
        </div>

        {sessions.length > 0 && (
          <div>
            <h3 style={{ margin: "4px 0 10px", fontFamily: "var(--font-display)", fontSize: 17 }}>
              Recent FlexPomo Focus Sessions
            </h3>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 12 }}>
              {sessions.slice(0, 6).map((s) => (
                <div key={s.id} className="kanban-card" style={{ cursor: "default" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11 }}>
                    <span className="key-badge">{s.itemKey}</span>
                    <span className="vitality-pill crystallized">FQS {s.fqs}</span>
                  </div>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>{s.itemTitle}</div>
                  <div style={{ fontSize: 11.5, color: "var(--text-secondary)" }}>
                    {s.actualMinutes}m actual / {s.plannedMinutes}m planned · {s.interruptions.length} pauses · {formatTimeAgo(s.endTime)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {groups.map((grp) => {
          const list = [...items.filter((i) => i.vitality === grp.key)].sort((a, b) => b.updatedAt - a.updatedAt);
          if (!list.length) return null;
          return (
            <div key={grp.key}>
              <h3 style={{ margin: "6px 0 10px", fontFamily: "var(--font-display)", fontSize: 18 }}>
                {grp.label} ({list.length})
              </h3>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 12 }}>
                {list.map((item) => {
                  const ws = wsMap.get(item.workspaceId);
                  return (
                    <div key={item.id} className="kanban-card" style={{ cursor: "pointer" }} onClick={() => onSelectItem(item.id)}>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11 }}>
                        <span className="key-badge">{item.key} {ws?.icon}</span>
                        <span style={{ color: "var(--text-muted)" }}>{formatTimeAgo(item.updatedAt)}</span>
                      </div>
                      <div style={{ fontWeight: 600, fontSize: 14 }}>{item.title}</div>
                      <div style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>{item.body.slice(0, 120)}</div>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "auto" }}>
                        <span style={{ fontSize: 11, color: "var(--text-muted)" }}>{item.loggedMin}m logged</span>
                        <button
                          type="button"
                          className="pill-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            onUpdateItem(item.id, {
                              vitality: item.vitality === "patina" ? "active" : "crystallized"
                            });
                          }}
                        >
                          {item.vitality === "patina" ? "Revive" : "Crystallize"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
