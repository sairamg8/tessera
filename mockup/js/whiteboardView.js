/** Whiteboard View: Workspace -> Task Grouped Folder Explorer + Exact @excalidraw/excalidraw Stage. */
import { openNewBoardModal } from "./dialogs.js";
import { escapeHtml, showToast } from "./dom.js";
import { getWorkspaceMeta, saveState, state } from "./state.js";

let wbLastMountKey = "";
let wbSaveTimer = null;
let wbLastSavedDigest = "";

export function syncWbTopOffset() {
  const topBar = document.getElementById("topPillBar");
  const wbPane = document.getElementById("whiteboardView");
  if (!topBar || !wbPane?.parentElement) return;
  const barRect = topBar.getBoundingClientRect();
  const vpRect = wbPane.parentElement.getBoundingClientRect();
  if (barRect.height > 0) {
    document.documentElement.style.setProperty("--wb-top-offset", `${Math.max(64, Math.ceil(barRect.bottom - vpRect.top + 8))}px`);
  }
}

export function resetWbMountKey() {
  wbLastMountKey = "";
}

function buildBoardRow(b, activeId) {
  const row = document.createElement("div");
  row.className = "wb-board-row";
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = `wb-board-btn ${b.id === activeId ? "active" : ""}`;
  btn.innerHTML = `<span>📐 ${escapeHtml(b.title)}</span>`;
  btn.addEventListener("click", () => {
    state.activeWhiteboardId = b.id;
    saveState();
    renderWhiteboardView();
  });
  row.appendChild(btn);

  if (state.whiteboards.length > 1) {
    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "pill-close-btn";
    delBtn.title = "Delete Board";
    delBtn.textContent = "✕";
    delBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      state.whiteboards = state.whiteboards.filter((x) => x.id !== b.id);
      if (state.activeWhiteboardId === b.id) state.activeWhiteboardId = state.whiteboards[0]?.id || null;
      wbLastMountKey = "";
      saveState();
      renderWhiteboardView();
      showToast(`Removed board "${b.title}"`);
    });
    row.appendChild(delBtn);
  }
  return row;
}

export function renderWhiteboardView() {
  const sidebar = document.getElementById("wbFolderSidebar");
  const tree = document.getElementById("wbFolderTree");
  const stage = document.getElementById("wbExcalidrawStage");
  if (!tree) return;
  sidebar?.classList.toggle("collapsed", !!state.wbSidebarCollapsed);

  if (!state.whiteboards?.length) {
    state.whiteboards = [{ id: "wb1", title: "General Canvas", wsId: "ws_eng", taskKey: null, scene: { elements: [], appState: {} } }];
  }
  const board = state.whiteboards.find((b) => b.id === state.activeWhiteboardId) || state.whiteboards[0];
  state.activeWhiteboardId = board.id;

  const titleEl = document.getElementById("wbActiveBoardTitle");
  const scopeEl = document.getElementById("wbActiveBoardScope");
  if (titleEl) titleEl.textContent = board.title;
  if (scopeEl) {
    const ws = getWorkspaceMeta(board.wsId);
    scopeEl.textContent = board.taskKey ? `${ws.name} / ${board.taskKey}` : `${ws.name} · Standalone`;
  }

  state.wbCollapsedFolders = state.wbCollapsedFolders || {};
  tree.innerHTML = "";
  (state.workspaces || []).forEach((ws) => {
    const wsBoards = state.whiteboards.filter((b) => (b.wsId || "ws_eng") === ws.id);
    if (!wsBoards.length && state.activeWorkspaceId !== "all" && state.activeWorkspaceId !== ws.id) return;

    const isCollapsed = !!state.wbCollapsedFolders[ws.id];
    const folder = document.createElement("div");
    folder.className = "wb-ws-group";
    const folderBtn = document.createElement("button");
    folderBtn.type = "button";
    folderBtn.className = "wb-ws-folder-btn";
    folderBtn.innerHTML = `<span>${isCollapsed ? "▸" : "▾"} ${escapeHtml(ws.icon)} ${escapeHtml(ws.name)}</span><span>${wsBoards.length}</span>`;
    folderBtn.addEventListener("click", () => {
      state.wbCollapsedFolders[ws.id] = !isCollapsed;
      saveState();
      renderWhiteboardView();
    });
    folder.appendChild(folderBtn);

    if (!isCollapsed) {
      const wrap = document.createElement("div");
      wrap.className = "wb-ws-folder-items";
      const taskGroups = new Map();
      const standalone = [];
      wsBoards.forEach((b) => {
        if (b.taskKey) {
          if (!taskGroups.has(b.taskKey)) taskGroups.set(b.taskKey, []);
          taskGroups.get(b.taskKey).push(b);
        } else {
          standalone.push(b);
        }
      });

      taskGroups.forEach((boards, taskKey) => {
        const task = state.cards.find((c) => c.key === taskKey);
        const tf = document.createElement("div");
        tf.className = "wb-task-folder";
        const head = document.createElement("div");
        head.className = "wb-task-head";
        head.innerHTML = `
          <span class="wb-task-head-label" title="${escapeHtml(task?.title || taskKey)}">📁 <strong>${escapeHtml(taskKey)}</strong> ${escapeHtml((task?.title || "").slice(0, 18))}</span>
          <button type="button" class="wb-task-add-btn" title="New Board for ${escapeHtml(taskKey)}">+</button>`;
        head.querySelector(".wb-task-add-btn").addEventListener("click", (e) => {
          e.stopPropagation();
          openNewBoardModal({ wsId: ws.id, taskKey, defaultTitle: `${taskKey} Diagram` });
        });
        tf.appendChild(head);
        boards.forEach((b) => tf.appendChild(buildBoardRow(b, board.id)));
        wrap.appendChild(tf);
      });

      if (standalone.length) {
        const sf = document.createElement("div");
        sf.className = "wb-task-folder";
        sf.innerHTML = `<div class="wb-task-head"><span class="wb-task-head-label">🗂 Standalone Boards</span></div>`;
        standalone.forEach((b) => sf.appendChild(buildBoardRow(b, board.id)));
        wrap.appendChild(sf);
      } else if (!taskGroups.size) {
        wrap.innerHTML = `<div style="font-size:11px;color:var(--text-muted);padding:4px 8px">No boards yet</div>`;
      }
      folder.appendChild(wrap);
    }
    tree.appendChild(folder);
  });

  if (state.view === "whiteboard" && stage && window.TesseraExcalidraw) {
    requestAnimationFrame(syncWbTopOffset);
    const mountKey = `${board.id}:${state.theme}`;
    if (mountKey !== wbLastMountKey) {
      wbLastMountKey = mountKey;
      const savedScene = board.scene || {};
      const storedBg = savedScene.appState?.viewBackgroundColor;
      const bgColor = !storedBg || storedBg === "#121212" ? "#ffffff" : storedBg;
      wbLastSavedDigest = JSON.stringify({ elements: Array.isArray(savedScene.elements) ? savedScene.elements : [], viewBackgroundColor: bgColor });
      window.TesseraExcalidraw.mount(stage, {
        boardId: board.id,
        theme: state.theme,
        initialData: { elements: Array.isArray(savedScene.elements) ? savedScene.elements : [], appState: { ...(savedScene.appState || {}), viewBackgroundColor: bgColor } },
        onChange: (elements, appState) => {
          const targetId = board.id;
          const digest = JSON.stringify({ elements, viewBackgroundColor: appState?.viewBackgroundColor });
          if (digest === wbLastSavedDigest) return;
          wbLastSavedDigest = digest;
          if (wbSaveTimer) clearTimeout(wbSaveTimer);
          wbSaveTimer = setTimeout(() => {
            const b = (state.whiteboards || []).find((x) => x.id === targetId);
            if (!b) return;
            b.scene = { elements: JSON.parse(JSON.stringify(elements || [])), appState: { viewBackgroundColor: appState?.viewBackgroundColor } };
            saveState();
          }, 350);
        }
      });
    }
  }
}

export function bindWhiteboardControls() {
  window.addEventListener("resize", () => { if (state.view === "whiteboard") syncWbTopOffset(); });
  document.getElementById("wbToggleSidebarBtn")?.addEventListener("click", () => {
    state.wbSidebarCollapsed = !state.wbSidebarCollapsed;
    saveState();
    renderWhiteboardView();
    window.dispatchEvent(new Event("resize"));
  });
  document.getElementById("wbNewBoardBtn")?.addEventListener("click", () => openNewBoardModal());
}
