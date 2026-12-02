import { Plus, Search } from "lucide-react";

type GroupMode = "none" | "workspace" | "time" | "status" | "vitality";

interface TableToolbarProps {
  search: string;
  setSearch: (value: string) => void;
  setPage: (page: number) => void;
  groupBy: GroupMode;
  setGroupBy: (mode: GroupMode) => void;
  onOpenModalCreate: () => void;
}

export function TableToolbar({ search, setSearch, setPage, groupBy, setGroupBy, onOpenModalCreate }: TableToolbarProps) {
  return (
        <div className="view-toolbar table-toolbar">
          <div className="table-toolbar-left">
            <h2 className="view-title">Notes &amp; Tasks Table</h2>
            <div className="search-input-box">
              <Search size={14} color="var(--text-muted)" />
              <input
                type="text"
                placeholder="Filter by key, title, #tag…"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>
          </div>

          <div className="table-toolbar-right">
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "var(--text-secondary)" }}>
              Group:
              <select className="select-pill" value={groupBy} onChange={(e) => setGroupBy(e.target.value as GroupMode)}>
                <option value="none">Flat Table</option>
                <option value="workspace">Workspace</option>
                <option value="time">Time Period</option>
                <option value="status">Workflow Status</option>
                <option value="vitality">Knowledge Vitality</option>
              </select>
            </label>
            <button type="button" className="primary-btn" onClick={onOpenModalCreate}>
              <Plus size={14} /> Create Note
            </button>
          </div>
        </div>

  );
}
