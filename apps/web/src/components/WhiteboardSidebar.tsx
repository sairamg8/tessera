import type { ReactNode } from "react";
import type { TesseraItem, WhiteboardDoc, Workspace } from "@tessera/core";
import { X } from "lucide-react";
import { ALL_WORKSPACES_ID } from "@tessera/core";

interface WhiteboardSidebarProps {
  workspaces: Workspace[];
  activeBoards: WhiteboardDoc[];
  activeWorkspaceId: string;
  collapsedFolders: Record<string, boolean>;
  activeBoard: WhiteboardDoc | null;
  activeWs: Workspace | null | undefined;
  isMobile: boolean;
  mobileDrawerOpen: boolean;
  isSidebarHidden: boolean;
  itemById: Map<string, TesseraItem>;
  itemByKey: Map<string, TesseraItem>;
  onCloseMobileDrawer: () => void;
  onToggleFolder: (workspaceId: string) => void;
  onOpenNewBoardModal: (preset?: { wsId?: string; taskId?: string | null; taskKey?: string | null; defaultTitle?: string }) => void;
  renderBoardRow: (board: WhiteboardDoc) => ReactNode;
}

export function WhiteboardSidebar({
  workspaces,
  activeBoards,
  activeWorkspaceId,
  collapsedFolders,
  activeBoard,
  activeWs,
  isMobile,
  mobileDrawerOpen,
  isSidebarHidden,
  itemById,
  itemByKey,
  onCloseMobileDrawer,
  onToggleFolder,
  onOpenNewBoardModal,
  renderBoardRow
}: WhiteboardSidebarProps) {
  return (
    <>
      {isMobile && mobileDrawerOpen && (
        <div className="wb-drawer-backdrop" onClick={onCloseMobileDrawer} aria-hidden="true" />
      )}
      <aside className={`wb-folder-sidebar ${isSidebarHidden ? "collapsed" : ""}`}>
        {isMobile && (
          <div className="wb-sidebar-head">
            <span style={{ fontSize: 12, fontWeight: 700, color: "var(--text-secondary)" }}>Whiteboard Folders</span>
            <button type="button" className="icon-btn" style={{ padding: 4 }} onClick={onCloseMobileDrawer} title="Close Folders">
              <X size={14} />
            </button>
          </div>
        )}
        {activeBoard && (
          <div className="wb-active-meta">
            <strong style={{ fontSize: 12.5 }}>{activeBoard.name}</strong>
            <span className="key-badge" style={{ fontSize: 10, alignSelf: "flex-start" }}>
              {activeBoard.taskKey ? `${activeWs?.name ?? "Workspace"} / ${activeBoard.taskKey}` : `${activeWs?.name ?? "Workspace"} · Standalone`}
            </span>
          </div>
        )}
        <div className="wb-folder-tree">
          {workspaces.filter((workspace) => !workspace.deletedAt).map((workspace) => {
            const wsBoards = activeBoards.filter((board) => board.workspaceId === workspace.id);
            if (!wsBoards.length && activeWorkspaceId !== ALL_WORKSPACES_ID && activeWorkspaceId !== workspace.id) return null;
            const isCollapsed = !!collapsedFolders[workspace.id];
            const taskGroups = new Map<string, { task: TesseraItem | null; labelKey: string; list: WhiteboardDoc[] }>();
            const standalone: WhiteboardDoc[] = [];
            wsBoards.forEach((board) => {
              const task = (board.taskId ? itemById.get(board.taskId) : null) ?? (board.taskKey ? itemByKey.get(board.taskKey) : null) ?? null;
              if (!task) {
                standalone.push(board);
                return;
              }
              const group = taskGroups.get(task.id) ?? { task, labelKey: task.key, list: [] };
              group.list.push(board);
              taskGroups.set(task.id, group);
            });
            return (
              <div key={workspace.id} className="wb-ws-group">
                <button type="button" className="wb-ws-folder-btn" onClick={() => onToggleFolder(workspace.id)}>
                  <span>{isCollapsed ? "▸" : "▾"} {workspace.icon} {workspace.name}</span>
                  <span className="ws-count">{wsBoards.length}</span>
                </button>
                {!isCollapsed && (
                  <div className="wb-ws-folder-items">
                    {Array.from(taskGroups.entries()).map(([groupId, group]) => (
                      <div key={groupId} className="wb-task-folder">
                        <div className="wb-task-head">
                          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={group.task?.title ?? group.labelKey}>
                            📁 <strong>{group.labelKey}</strong> {group.task ? group.task.title.slice(0, 16) : ""}
                          </span>
                          <button type="button" className="pill-btn" style={{ padding: "1px 6px", fontSize: 10.5 }} title={`New Board for ${group.labelKey}`} onClick={() => onOpenNewBoardModal({
                            wsId: workspace.id,
                            taskId: group.task?.id ?? null,
                            taskKey: group.labelKey,
                            defaultTitle: `${group.labelKey} Diagram`
                          })}>+</button>
                        </div>
                        {group.list.map(renderBoardRow)}
                      </div>
                    ))}
                    {standalone.length > 0 && (
                      <div className="wb-task-folder">
                        <div className="wb-task-head"><span>🗂 Standalone Boards</span></div>
                        {standalone.map(renderBoardRow)}
                      </div>
                    )}
                    {wsBoards.length === 0 && <div style={{ fontSize: 11, color: "var(--text-muted)", padding: "2px 8px" }}>No boards yet</div>}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </aside>
    </>
  );
}
