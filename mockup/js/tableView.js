/** Jira-Style Structured Notes & Issues Table View + Pagination. */
import { AudioEngine } from "./audio.js";
import { openAppDialog } from "./dialogs.js";
import { bus, escapeHtml, showToast, timeAgo, uid } from "./dom.js";
import { formatTimerDisplay, getFilteredCards, getTimeBucketLabel } from "./filters.js";
import { commitNewCard, getClusterName, getWorkspaceMeta, saveState, state } from "./state.js";

function updatePaginationControls(totalCount, pageSize) {
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  state.tablePage = Math.min(totalPages, Math.max(1, state.tablePage || 1));
  const startIdx = (state.tablePage - 1) * pageSize;
  const sizeSel = document.getElementById("tablePageSizeSelect");
  if (sizeSel) {
    if (["15", "25", "50", "100"].includes(String(pageSize))) sizeSel.value = String(pageSize);
    else {
      let opt = sizeSel.querySelector('option[data-custom="1"]');
      if (!opt) {
        opt = document.createElement("option");
        opt.dataset.custom = "1";
        sizeSel.insertBefore(opt, sizeSel.lastElementChild);
      }
      opt.value = String(pageSize);
      opt.textContent = `${pageSize} (Custom)`;
      sizeSel.value = String(pageSize);
    }
  }
  const shown = Math.min(pageSize, Math.max(0, totalCount - startIdx));
  const rangeEl = document.getElementById("tableRangeLabel");
  if (rangeEl) rangeEl.textContent = totalCount ? `Showing ${startIdx + 1}–${startIdx + shown} of ${totalCount}` : "0 results";
  const pageEl = document.getElementById("tablePageLabel");
  if (pageEl) pageEl.textContent = `Page ${state.tablePage} of ${totalPages}`;
  const prev = document.getElementById("tablePrevPageBtn");
  const next = document.getElementById("tableNextPageBtn");
  if (prev) prev.disabled = state.tablePage <= 1;
  if (next) next.disabled = state.tablePage >= totalPages;
  return { startIdx, endIdx: startIdx + pageSize };
}

export function renderTableView() {
  const wrap = document.getElementById("tableScrollWrap");
  if (!wrap) return;
  const searchInp = document.getElementById("tableSearchInput");
  const groupSel = document.getElementById("tableGroupSelect");
  if (searchInp && searchInp.value !== (state.tableSearch || "")) searchInp.value = state.tableSearch || "";
  if (groupSel) groupSel.value = state.tableGroupBy || "none";

  const q = (state.tableSearch || "").trim().toLowerCase();
  const cards = getFilteredCards().filter((c) => !q ||
    (c.key || "").toLowerCase().includes(q) ||
    (c.title || "").toLowerCase().includes(q) ||
    (c.body || "").toLowerCase().includes(q) ||
    (c.tags || []).some((t) => t.toLowerCase().includes(q)));

  const sort = state.tableSort || { field: "updatedAt", dir: "desc" };
  const mul = sort.dir === "asc" ? 1 : -1;
  cards.sort((a, b) => {
    if (["key", "title", "type", "vitality"].includes(sort.field)) return (a[sort.field] || "").localeCompare(b[sort.field] || "") * mul;
    if (sort.field === "cluster") return getClusterName(a.clusterId).localeCompare(getClusterName(b.clusterId)) * mul;
    return ((a.updatedAt || 0) - (b.updatedAt || 0)) * mul;
  });

  const pageSize = Math.max(1, parseInt(state.tablePageSize, 10) || 15);
  const { startIdx, endIdx } = updatePaginationControls(cards.length, pageSize);
  const pagedCards = cards.slice(startIdx, endIdx);

  const table = document.createElement("table");
  table.className = "jira-table";
  const cols = [
    { key: "key", label: "Key" }, { key: "title", label: "Note / Summary" },
    { key: "type", label: "Type" }, { key: "vitality", label: "Status" },
    { key: "cluster", label: "Cluster / Epic" }, { key: null, label: "Focus (1 Task)" },
    { key: null, label: "Tags" }, { key: "updatedAt", label: "Timeframe" }
  ];
  const thead = document.createElement("thead");
  const headRow = document.createElement("tr");
  cols.forEach((col) => {
    const th = document.createElement("th");
    th.textContent = col.label + (sort.field === col.key ? (sort.dir === "asc" ? " ▲" : " ▼") : "");
    if (col.key) {
      th.addEventListener("click", () => {
        state.tableSort = state.tableSort.field === col.key
          ? { field: col.key, dir: state.tableSort.dir === "asc" ? "desc" : "asc" }
          : { field: col.key, dir: col.key === "updatedAt" ? "desc" : "asc" };
        saveState();
        renderTableView();
      });
    }
    headRow.appendChild(th);
  });
  thead.appendChild(headRow);
  table.appendChild(thead);

  const tbody = document.createElement("tbody");
  const addRow = buildInlineAddRow();
  tbody.appendChild(addRow);

  const renderRows = (list) => list.forEach((card) => tbody.appendChild(buildTableRow(card)));
  const groupBy = state.tableGroupBy || "none";
  if (groupBy === "none") renderRows(pagedCards);
  else {
    const groups = new Map();
    pagedCards.forEach((c) => {
      const key = groupBy === "time" ? getTimeBucketLabel(c.updatedAt || c.createdAt)
        : groupBy === "vitality" ? c.vitality.toUpperCase() : getClusterName(c.clusterId);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(c);
    });
    groups.forEach((items, label) => {
      const gtr = document.createElement("tr");
      gtr.className = "jira-group-row";
      gtr.innerHTML = `<td colspan="8">${escapeHtml(label)} (${items.length})</td>`;
      tbody.appendChild(gtr);
      renderRows(items);
    });
  }
  if (!cards.length) {
    const emptyTr = document.createElement("tr");
    emptyTr.innerHTML = `<td colspan="8" style="text-align:center;color:var(--text-muted);padding:26px">No notes match the current filter.</td>`;
    tbody.appendChild(emptyTr);
  }
  table.appendChild(tbody);
  wrap.innerHTML = "";
  wrap.appendChild(table);
}

function buildInlineAddRow() {
  const tr = document.createElement("tr");
  tr.className = "jira-inline-add-row";
  tr.innerHTML = `
    <td><span class="jira-key-badge">NEW</span></td>
    <td><input type="text" class="jira-inline-input" id="inlineTableTitle" placeholder="Type title & press Enter…" /></td>
    <td><select class="jira-cluster-select" id="inlineTableType"><option value="note">Note</option><option value="checklist">Checklist</option><option value="quote">Quote</option><option value="code">Code</option><option value="sketch">Sketch</option></select></td>
    <td><select class="jira-status-select" id="inlineTableVitality" data-v="spark"><option value="spark">✦ Spark</option><option value="active">● Active</option><option value="crystallized">◆ Crystal</option></select></td>
    <td><select class="jira-cluster-select" id="inlineTableCluster"><option value="">Unclustered</option>${state.clusters.map((cl) => `<option value="${cl.id}">${escapeHtml(cl.name)}</option>`).join("")}</select></td>
    <td><input type="number" class="zen-min-input compact-num" id="inlineTableEstMin" min="1" max="480" value="25" />m</td>
    <td><input type="text" class="jira-inline-input" id="inlineTableTags" placeholder="#tags" /></td>
    <td><button type="button" class="primary-pill-btn" id="inlineTableAddBtn">+ Add</button></td>`;
  const submit = () => {
    const titleInp = tr.querySelector("#inlineTableTitle");
    const title = titleInp.value.trim();
    if (!title) { titleInp.focus(); return; }
    const type = tr.querySelector("#inlineTableType").value;
    const tags = tr.querySelector("#inlineTableTags").value.split(/[\s,]+/).map((s) => s.trim().replace(/^#/, "")).filter(Boolean);
    const extra = type === "checklist" ? { items: [{ id: uid("i"), text: "First step", done: false }] } : {};
    commitNewCard({
      type, title, vitality: tr.querySelector("#inlineTableVitality").value,
      clusterId: tr.querySelector("#inlineTableCluster").value || null,
      estimatedMin: Math.max(1, parseInt(tr.querySelector("#inlineTableEstMin").value, 10) || 25),
      tags, ...extra
    });
    AudioEngine.playPop(560, 0.06);
    showToast("Added note row");
  };
  tr.querySelector("#inlineTableAddBtn").addEventListener("click", submit);
  tr.querySelector("#inlineTableTitle").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); submit(); } });
  return tr;
}

function buildTableRow(card) {
  const tr = document.createElement("tr");
  const bucket = getTimeBucketLabel(card.updatedAt || card.createdAt);
  const af = state.activeFocus && state.activeFocus.cardId === card.id ? state.activeFocus : null;
  const focusLabel = af ? `${af.running ? "⏱" : "⏸"} ${formatTimerDisplay(af)}` : `▶ ${card.estimatedMin || 25}m`;
  const ws = getWorkspaceMeta(card.wsId || "ws_eng");
  const excerpt = card.type === "checklist" ? `${(card.items || []).filter((i) => i.done).length}/${(card.items || []).length} tasks done` : (card.body || "").replace(/\s+/g, " ").slice(0, 70);
  tr.innerHTML = `
    <td><span class="jira-key-badge">${escapeHtml(card.key || "TES")}</span></td>
    <td class="jira-title-cell"><div class="jira-row-title">${escapeHtml(card.title || "Untitled")}</div><div class="jira-row-excerpt">${escapeHtml(ws.icon)} ${escapeHtml(ws.name)} · ${escapeHtml(excerpt || "Click to open editor")}</div></td>
    <td><span class="card-type-tag">${escapeHtml(card.type)}</span></td>
    <td><select class="jira-status-select" data-v="${card.vitality}"><option value="spark" ${card.vitality === "spark" ? "selected" : ""}>✦ Spark</option><option value="active" ${card.vitality === "active" ? "selected" : ""}>● Active</option><option value="crystallized" ${card.vitality === "crystallized" ? "selected" : ""}>◆ Crystal</option><option value="patina" ${card.vitality === "patina" ? "selected" : ""}>◌ Patina</option></select></td>
    <td><select class="jira-cluster-select"><option value="">Unclustered</option>${state.clusters.map((cl) => `<option value="${cl.id}" ${card.clusterId === cl.id ? "selected" : ""}>${escapeHtml(cl.name)}</option>`).join("")}</select></td>
    <td><button type="button" class="focus-row-btn ${af ? (af.isOvertime ? "overtime running" : "running") : ""}" data-focus-card="${card.id}">${focusLabel}</button></td>
    <td>${(card.tags || []).slice(0, 2).map((t) => `<span class="card-tag-chip">#${escapeHtml(t)}</span>`).join(" ") || "—"}</td>
    <td><span class="jira-time-pill">${escapeHtml(bucket)}</span> <span class="card-type-tag">${timeAgo(card.updatedAt)}</span></td>`;
  tr.querySelector(".jira-status-select").addEventListener("click", (e) => e.stopPropagation());
  tr.querySelector(".jira-status-select").addEventListener("change", (e) => {
    card.vitality = e.target.value; card.updatedAt = Date.now();
    if (card.vitality === "crystallized") AudioEngine.playChime(); else AudioEngine.playPop(520, 0.05);
    saveState(); bus.renderAll();
  });
  tr.querySelector(".jira-cluster-select").addEventListener("click", (e) => e.stopPropagation());
  tr.querySelector(".jira-cluster-select").addEventListener("change", (e) => { card.clusterId = e.target.value || null; card.updatedAt = Date.now(); saveState(); bus.renderAll(); });
  tr.querySelector("[data-focus-card]").addEventListener("click", (e) => { e.stopPropagation(); bus.startTaskFocus(card.id); });
  tr.addEventListener("click", () => bus.openZenSheet(card.id));
  return tr;
}

export function bindTableControls() {
  document.getElementById("tableSearchInput")?.addEventListener("input", (e) => { state.tableSearch = e.target.value; state.tablePage = 1; renderTableView(); });
  document.getElementById("tableGroupSelect")?.addEventListener("change", (e) => { state.tableGroupBy = e.target.value; state.tablePage = 1; saveState(); renderTableView(); });
  document.getElementById("tablePageSizeSelect")?.addEventListener("change", async (e) => {
    if (e.target.value === "custom") {
      const res = await openAppDialog({ title: "Custom Rows Per Page", message: "Rows per page (1–500):", hasInput: true, inputType: "number", defaultValue: String(state.tablePageSize || 15), confirmText: "Apply" });
      if (res?.value) { state.tablePageSize = Math.min(500, Math.max(1, parseInt(res.value, 10) || 15)); state.tablePage = 1; saveState(); }
      renderTableView();
      return;
    }
    state.tablePageSize = parseInt(e.target.value, 10) || 15; state.tablePage = 1; saveState(); renderTableView();
  });
  document.getElementById("tablePrevPageBtn")?.addEventListener("click", () => { if (state.tablePage > 1) { state.tablePage -= 1; saveState(); renderTableView(); } });
  document.getElementById("tableNextPageBtn")?.addEventListener("click", () => { state.tablePage += 1; saveState(); renderTableView(); });
  document.getElementById("tableNewRowBtn")?.addEventListener("click", () => bus.openCreateDraft({ status: "todo", vitality: "spark" }));
}
