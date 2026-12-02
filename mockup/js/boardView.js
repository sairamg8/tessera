/** Jira-Style Kanban Board View with Custom Tabs, Custom Columns & Drag-Drop. */
import { AudioEngine } from "./audio.js";
import { openAppDialog } from "./dialogs.js";
import { bus, escapeHtml, uid } from "./dom.js";
import { formatTimerDisplay, getFilteredCards, getTimeBucketLabel } from "./filters.js";
import { getCardById, getWorkspaceMeta, saveState, state } from "./state.js";

function renderBoardTabs(tabsRow, activeTab) {
  if (!tabsRow) return;
  tabsRow.innerHTML = "";
  state.boardTabs.forEach((tab) => {
    const pill = document.createElement("div");
    pill.className = `board-tab-pill ${tab.id === activeTab.id ? "active" : ""}`;
    pill.innerHTML = `<span>${escapeHtml(tab.label)}</span>` +
      (!tab.locked ? `<button type="button" class="tab-del-x" title="Remove Board Tab">✕</button>` : "");
    pill.addEventListener("click", (e) => {
      if (e.target.closest(".tab-del-x")) {
        state.boardTabs = state.boardTabs.filter((t) => t.id !== tab.id);
        if (state.activeBoardTabId === tab.id) state.activeBoardTabId = state.boardTabs[0].id;
        saveState();
        renderBoardView();
        return;
      }
      state.activeBoardTabId = tab.id;
      saveState();
      renderBoardView();
    });
    tabsRow.appendChild(pill);
  });

  const addTabBtn = document.createElement("button");
  addTabBtn.type = "button";
  addTabBtn.className = "desk-tab-add";
  addTabBtn.textContent = "+ Tab";
  addTabBtn.addEventListener("click", async () => {
    const res = await openAppDialog({ title: "Add Custom Board Tab", hasInput: true, placeholder: "e.g. Sprint / Release View", confirmText: "Create Tab" });
    if (res?.value?.trim()) {
      const newTab = {
        id: uid("btab"), label: res.value.trim(), field: "status", locked: false,
        columns: [
          { key: "todo", label: "To Do", color: "var(--spark)" },
          { key: "inprogress", label: "In Progress", color: "var(--active)" },
          { key: "done", label: "Done", color: "var(--crystal)" }
        ]
      };
      state.boardTabs.push(newTab);
      state.activeBoardTabId = newTab.id;
      saveState();
      renderBoardView();
    }
  });
  tabsRow.appendChild(addTabBtn);
}

export function renderBoardView() {
  const container = document.getElementById("kanbanColumns");
  if (!container) return;
  if (!state.boardTabs?.length) {
    state.boardTabs = [{ id: "workflow", label: "Workflow", field: "status", locked: true, columns: [{ key: "todo", label: "To Do", color: "var(--spark)" }, { key: "inprogress", label: "In Progress", color: "var(--active)" }, { key: "done", label: "Done", color: "var(--crystal)" }] }];
  }
  const activeTab = state.boardTabs.find((t) => t.id === state.activeBoardTabId) || state.boardTabs[0];
  state.activeBoardTabId = activeTab.id;
  renderBoardTabs(document.getElementById("boardTabsRow"), activeTab);

  const cards = getFilteredCards();
  const field = activeTab.field || "status";
  const columns = activeTab.columns || [];
  container.innerHTML = "";

  columns.forEach((st, idx) => {
    const colCards = cards.filter((c) => (c[field] || (field === "status" ? "todo" : "spark")) === st.key);
    const col = document.createElement("div");
    col.className = "kanban-col";
    const canRemove = columns.length > 1 && !["todo", "inprogress", "done"].includes(st.key);
    col.innerHTML = `
      <div class="kanban-col-header">
        <span class="kanban-col-title" style="color:${st.color || "var(--text-primary)"}">${escapeHtml(st.label)}</span>
        <div style="display:flex;align-items:center;gap:6px">
          <span class="kanban-count">${colCards.length}</span>
          ${canRemove ? `<button type="button" class="tab-del-x" data-remcol="${st.key}" title="Remove Column">✕</button>` : ""}
        </div>
      </div>`;

    col.querySelector("[data-remcol]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      const fallback = columns.find((c) => c.key !== st.key)?.key || "todo";
      state.cards.forEach((c) => { if (c[field] === st.key) c[field] = fallback; });
      activeTab.columns.splice(idx, 1);
      saveState();
      bus.renderAll();
    });

    col.addEventListener("dragover", (e) => { e.preventDefault(); col.classList.add("drag-over"); });
    col.addEventListener("dragleave", () => col.classList.remove("drag-over"));
    col.addEventListener("drop", (e) => {
      e.preventDefault();
      col.classList.remove("drag-over");
      const card = getCardById(e.dataTransfer.getData("text/plain"));
      if (card && card[field] !== st.key) {
        card[field] = st.key;
        if (st.key === "done") card.vitality = "crystallized";
        card.updatedAt = Date.now();
        if (st.key === "crystallized" || st.key === "done") AudioEngine.playCompletionTone();
        else AudioEngine.playPop(540, 0.05);
        saveState();
        bus.renderAll();
      }
    });

    colCards.forEach((card) => {
      const el = document.createElement("div");
      el.className = "kanban-card";
      el.dataset.vitality = card.vitality;
      el.draggable = true;
      const af = state.activeFocus && state.activeFocus.cardId === card.id ? state.activeFocus : null;
      el.innerHTML = `
        <div class="kanban-card-top">
          <span>${escapeHtml(card.key || "TES")} · ${escapeHtml(card.type)}</span>
          <button type="button" class="focus-row-btn ${af ? (af.isOvertime ? "overtime running" : "running") : ""}" data-bfocus="${card.id}">${af ? formatTimerDisplay(af) : `▶ ${card.estimatedMin || 25}m`}</button>
        </div>
        <div class="kanban-card-title">${escapeHtml(card.title || "Untitled")}</div>
        <div class="kanban-card-meta"><span>${escapeHtml(getWorkspaceMeta(card.wsId).icon)} ${escapeHtml(getWorkspaceMeta(card.wsId).name)}</span><span>${escapeHtml(getTimeBucketLabel(card.updatedAt || card.createdAt))}</span></div>`;
      el.querySelector("[data-bfocus]").addEventListener("click", (e) => { e.stopPropagation(); bus.startTaskFocus(card.id); });
      el.addEventListener("dragstart", (e) => e.dataTransfer.setData("text/plain", card.id));
      el.addEventListener("click", () => bus.openZenSheet(card.id));
      col.appendChild(el);
    });

    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "kanban-add-btn";
    addBtn.textContent = "+ Add to " + st.label;
    addBtn.addEventListener("click", () => bus.openCreateDraft({
      vitality: field === "vitality" ? st.key : "spark",
      status: field === "status" ? st.key : "todo"
    }));
    col.appendChild(addBtn);
    container.appendChild(col);
  });
}

export function bindBoardControls() {
  document.getElementById("boardAddColBtn")?.addEventListener("click", async () => {
    const activeTab = (state.boardTabs || []).find((t) => t.id === state.activeBoardTabId) || state.boardTabs?.[0];
    if (!activeTab) return;
    const res = await openAppDialog({ title: `Add Column to "${activeTab.label}"`, hasInput: true, placeholder: "e.g. QA Review / Blocked", confirmText: "Add Column" });
    if (res?.value?.trim()) {
      const label = res.value.trim();
      const key = label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || uid("col");
      activeTab.columns.push({ key, label, color: "var(--accent-primary)" });
      saveState();
      renderBoardView();
    }
  });
  document.getElementById("boardNewCardBtn")?.addEventListener("click", () => bus.openCreateDraft({ status: "todo", vitality: "spark" }));
}
