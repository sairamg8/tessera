/** View State Synchronization & Workspace Switcher Renderer Helpers. */
import { bus, escapeHtml } from "./dom.js";
import { getWorkspaceMeta, saveState, state } from "./state.js";

export function syncThemeLabels(sfxOn, ambOn) {
  const sBtn = document.getElementById("soundToggleBtn");
  const sLbl = document.getElementById("soundLabel");
  const aBtn = document.getElementById("ambientToggleBtn");
  const aLbl = document.getElementById("ambientLabel");
  if (sBtn) sBtn.classList.toggle("on", sfxOn);
  if (sLbl) sLbl.textContent = sfxOn ? "SFX On" : "SFX Off";
  if (aBtn) aBtn.classList.toggle("on", ambOn);
  if (aLbl) aLbl.textContent = ambOn ? "Hum Playing" : "Focus Hum";
}

export function renderWorkspaceSwitcher() {
  const iconEl = document.getElementById("workspaceSwitchIcon");
  const labelEl = document.getElementById("workspaceSwitchLabel");
  const listEl = document.getElementById("workspaceSwitchList");
  const curWs = getWorkspaceMeta(state.activeWorkspaceId || "all");
  if (iconEl) iconEl.textContent = curWs.icon;
  if (labelEl) labelEl.textContent = curWs.name;
  if (!listEl) return;

  listEl.innerHTML = "";
  const allBtn = document.createElement("button");
  allBtn.type = "button";
  allBtn.className = (state.activeWorkspaceId || "all") === "all" ? "active" : "";
  allBtn.innerHTML = `<span>🌐 All Workspaces</span><span class="card-type-tag">${state.cards.length}</span>`;
  allBtn.addEventListener("click", () => {
    state.activeWorkspaceId = "all"; state.tablePage = 1;
    document.getElementById("workspaceSwitchPopover")?.classList.add("hidden");
    saveState(); bus.applyView();
  });
  listEl.appendChild(allBtn);

  (state.workspaces || []).forEach((ws) => {
    const count = state.cards.filter((c) => (c.wsId || "ws_eng") === ws.id).length;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = state.activeWorkspaceId === ws.id ? "active" : "";
    btn.innerHTML = `<span>${escapeHtml(ws.icon)} ${escapeHtml(ws.name)}</span><span class="card-type-tag">${count}</span>`;
    btn.addEventListener("click", () => {
      state.activeWorkspaceId = ws.id; state.tablePage = 1;
      document.getElementById("workspaceSwitchPopover")?.classList.add("hidden");
      saveState(); bus.applyView();
    });
    listEl.appendChild(btn);
  });
}

export function createWorkspaceMetaList() {
  const sel = document.getElementById("workspaceFilter");
  if (!sel) return;
  sel.innerHTML = `<option value="all">All Clusters (${state.cards.length})</option>` +
    state.clusters.map((cl) => `<option value="${cl.id}">${escapeHtml(cl.name)}</option>`).join("");
  sel.value = state.clusterFilter || "all";
}

export function applyPlatformThemeView() {
  const htmlEl = document.documentElement;
  htmlEl.setAttribute("data-platform", state.platform);
  htmlEl.setAttribute("data-theme", state.theme);
  htmlEl.setAttribute("data-view", state.view);
  htmlEl.setAttribute("data-studio", state.studioVisible ? "visible" : "hidden");

  const deskLabels = { today: "Today Only", this_week: "This Week", last_week: "Last Week", this_month: "This Month", this_year: "This Year", all: "All Time" };
  const scopeEl = document.getElementById("deskScopeLabel");
  if (scopeEl) scopeEl.textContent = deskLabels[state.deskTimeFilter || "today"] || "Today Only";
  document.querySelectorAll("#deskTimeChoices button").forEach((b) => b.classList.toggle("active", b.dataset.dtime === (state.deskTimeFilter || "today")));
  document.querySelectorAll("#deskVitalityChoices button").forEach((b) => b.classList.toggle("active", b.dataset.dv === (state.vitalityFilter || "all")));
  document.querySelectorAll(".platform-btn").forEach((b) => b.classList.toggle("active", b.dataset.platform === state.platform));
  const tl = document.getElementById("themeLabel");
  if (tl) tl.textContent = state.theme === "obsidian" ? "Obsidian Atelier" : "Warm Archival";
  document.querySelectorAll(".lens-btn").forEach((b) => b.classList.toggle("active", b.dataset.view === state.view));
  document.querySelectorAll(".time-chip").forEach((c) => c.classList.toggle("active", c.dataset.time === (state.timeFilter || "today")));

  const androidTab = state.platform === "android" && state.view === "deck" ? "deck" : state.view;
  document.querySelectorAll(".anav-btn").forEach((b) => b.classList.toggle("active", b.dataset.aview === androidTab));

  document.querySelectorAll(".view-pane").forEach((p) => p.classList.remove("active"));
  const paneMap = { table: "tableView", board: "boardView", whiteboard: "whiteboardView", constellation: "constellationView", river: "riverView", docs: "docsView", deck: "androidDeckView", desk: "deskView" };
  const targetId = state.platform === "android" && state.view === "deck" ? "androidDeckView" : (paneMap[state.view] || "deskView");
  document.getElementById(targetId)?.classList.add("active");

  createWorkspaceMetaList();
  renderWorkspaceSwitcher();
  bus.renderAll();
}
