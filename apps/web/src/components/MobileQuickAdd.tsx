import type { Workspace } from "@tessera/core";

interface MobileQuickAddProps {
  isAllWs: boolean;
  workspaces: Workspace[];
  newWsId: string;
  setNewWsId: (id: string) => void;
  newTitle: string;
  setNewTitle: (title: string) => void;
  submitInline: () => void;
}

export function MobileQuickAdd({ isAllWs, workspaces, newWsId, setNewWsId, newTitle, setNewTitle, submitInline }: MobileQuickAddProps) {
  return (
          <div className="mobile-quick-add">
            {isAllWs && (
              <select
                className="select-pill"
                aria-label="Quick-add Workspace"
                value={newWsId}
                onChange={(e) => setNewWsId(e.target.value)}
                style={{ maxWidth: 125 }}
              >
                {workspaces.filter((w) => !w.deletedAt).map((w) => (
                  <option key={w.id} value={w.id}>{w.icon} {w.name}</option>
                ))}
              </select>
            )}
            <input
              type="text"
              className="inline-field"
              style={{ flex: 1, minWidth: 0 }}
              placeholder="Quick-add note or task…"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && submitInline()}
            />
            <button type="button" className="primary-btn" style={{ padding: "7px 11px" }} onClick={submitInline}>
              + Add
            </button>
          </div>

  );
}
