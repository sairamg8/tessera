/** Infinite Spatial Desk: Redesigned Desk Tabs Bar, Pan/Zoom Clamps, Minimap & Cluster Zones. */
import { openAppDialog } from "./dialogs.js";
import { bus, escapeHtml, showToast, uid } from "./dom.js";
import { getFilteredCards } from "./filters.js";
import { buildCardElement, renderTetherLabels, renderTethers, startClusterDrag } from "./deskCards.js";
import { getCardById, saveState, state } from "./state.js";

export function syncDeskTabsOffset() {
  const topBar = document.getElementById("topPillBar");
  const deskPane = document.getElementById("deskView");
  if (!topBar || !deskPane) return;
  const barRect = topBar.getBoundingClientRect();
  const paneRect = deskPane.getBoundingClientRect();
  if (barRect.height > 0) {
    const topPx = Math.max(66, Math.ceil(barRect.bottom - paneRect.top + 8));
    document.documentElement.style.setProperty("--desk-tabs-top", `${topPx}px`);
  }
}

export function renderDeskTabsBar() {
  const bar = document.getElementById("deskTabsBar");
  if (!bar) return;
  requestAnimationFrame(syncDeskTabsOffset);
  if (!state.deskTabs?.length) {
    state.deskTabs = [{ id: "desk_all", label: "All Clusters", clusterId: "all", locked: true }];
  }
  bar.innerHTML = "";
  state.deskTabs.forEach((tab) => {
    const pill = document.createElement("div");
    pill.className = `desk-tab-pill ${state.activeDeskTabId === tab.id ? "active" : ""}`;
    pill.innerHTML = `<span>${escapeHtml(tab.label)}</span>` +
      (!tab.locked ? `<button type="button" class="tab-del-x" title="Remove Desk Tab">✕</button>` : "");
    pill.addEventListener("click", (e) => {
      if (e.target.closest(".tab-del-x")) {
        state.deskTabs = state.deskTabs.filter((t) => t.id !== tab.id);
        if (state.activeDeskTabId === tab.id) {
          state.activeDeskTabId = state.deskTabs[0].id;
          state.clusterFilter = state.deskTabs[0].clusterId || "all";
        }
        saveState();
        bus.renderAll();
        return;
      }
      state.activeDeskTabId = tab.id;
      state.clusterFilter = tab.clusterId || "all";
      saveState();
      bus.renderAll();
    });
    bar.appendChild(pill);
  });

  const addBtn = document.createElement("button");
  addBtn.type = "button";
  addBtn.className = "desk-tab-add";
  addBtn.textContent = "+ Desk Tab";
  addBtn.addEventListener("click", async () => {
    const res = await openAppDialog({ title: "New Desk Spatial Tab", message: "Creates a new Desk tab paired with a cluster zone:", hasInput: true, placeholder: "e.g. Sprint Architecture", confirmText: "Add Tab" });
    if (res?.value?.trim()) {
      const name = res.value.trim();
      const cl = { id: uid("c"), name, x: 120, y: 120, w: 620, h: 420, color: "sky" };
      state.clusters.push(cl);
      const tab = { id: uid("dtab"), label: name, clusterId: cl.id, locked: false };
      state.deskTabs.push(tab);
      state.activeDeskTabId = tab.id;
      state.clusterFilter = cl.id;
      saveState();
      bus.renderAll();
      showToast(`Added Desk tab "${name}"`);
    }
  });
  bar.appendChild(addBtn);
}

function getContentBounds() {
  const cards = getFilteredCards("desk");
  const list = cards.length ? cards : state.cards;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  list.forEach((c) => {
    minX = Math.min(minX, c.x); minY = Math.min(minY, c.y);
    maxX = Math.max(maxX, c.x + 280); maxY = Math.max(maxY, c.y + 220);
  });
  if (state.clusterFilter === "all") {
    state.clusters.forEach((cl) => {
      minX = Math.min(minX, cl.x); minY = Math.min(minY, cl.y);
      maxX = Math.max(maxX, cl.x + cl.w); maxY = Math.max(maxY, cl.y + cl.h);
    });
  }
  return Number.isFinite(minX) ? { minX, minY, maxX, maxY } : { minX: 0, minY: 0, maxX: 1200, maxY: 800 };
}

function clampPan() {
  const vp = document.getElementById("deskViewport");
  const vw = vp?.clientWidth || 900;
  const vh = vp?.clientHeight || 600;
  const b = getContentBounds();
  const cW = (b.maxX - b.minX) * state.zoom;
  const cH = (b.maxY - b.minY) * state.zoom;
  const keepX = Math.min(cW * 0.45, Math.max(180, vw * 0.35));
  const keepY = Math.min(cH * 0.45, Math.max(150, vh * 0.32));
  let minPX = cW <= vw - 64 ? 32 - b.minX * state.zoom : keepX - b.maxX * state.zoom;
  let maxPX = cW <= vw - 64 ? vw - 32 - b.maxX * state.zoom : vw - keepX - b.minX * state.zoom;
  const topSafe = state.platform === "android" ? 16 : 124;
  let minPY = cH <= vh - topSafe - 48 ? topSafe - b.minY * state.zoom : topSafe + keepY - b.maxY * state.zoom;
  let maxPY = cH <= vh - topSafe - 48 ? vh - 48 - b.maxY * state.zoom : vh - keepY - b.minY * state.zoom;
  if (minPX > maxPX) minPX = maxPX = (minPX + maxPX) / 2;
  if (minPY > maxPY) minPY = maxPY = (minPY + maxPY) / 2;
  state.panX = Math.min(maxPX, Math.max(minPX, state.panX));
  state.panY = Math.min(maxPY, Math.max(minPY, state.panY));
}

export function renderMinimap() {
  const canvas = document.getElementById("minimapCanvas");
  const vpEl = document.getElementById("minimapViewport");
  const deskVp = document.getElementById("deskViewport");
  if (!canvas || !vpEl) return;
  const ctx = canvas.getContext("2d");
  const mw = canvas.width, mh = canvas.height, sx = mw / 2400, sy = mh / 1600;
  ctx.clearRect(0, 0, mw, mh);
  state.clusters.forEach((cl) => { ctx.fillStyle = "rgba(96, 165, 250, 0.14)"; ctx.fillRect(cl.x * sx, cl.y * sy, cl.w * sx, cl.h * sy); });
  state.cards.forEach((c) => {
    ctx.fillStyle = c.vitality === "spark" ? "#f59e0b" : c.vitality === "crystallized" ? "#10b981" : "#38bdf8";
    ctx.fillRect(c.x * sx, c.y * sy, 268 * sx, 160 * sy);
  });
  const vw = deskVp?.clientWidth || 800, vh = deskVp?.clientHeight || 600;
  const left = Math.max(0, Math.min(mw - 18, (-state.panX / state.zoom) * sx));
  const top = Math.max(0, Math.min(mh - 14, (-state.panY / state.zoom) * sy));
  vpEl.style.left = `${left}px`; vpEl.style.top = `${top}px`;
  vpEl.style.width = `${Math.min(mw - left, Math.max(18, (vw / state.zoom) * sx))}px`;
  vpEl.style.height = `${Math.min(mh - top, Math.max(14, (vh / state.zoom) * sy))}px`;
}

export function updateWorldTransform() {
  clampPan();
  const world = document.getElementById("deskWorld");
  if (world) world.style.transform = `translate3d(${state.panX}px, ${state.panY}px, 0) scale(${state.zoom})`;
  const zp = document.getElementById("zoomPercent");
  if (zp) zp.textContent = `${Math.round(state.zoom * 100)}%`;
  renderTetherLabels();
  renderMinimap();
}

export function renderDesk() {
  updateWorldTransform();
  const visible = getFilteredCards("desk");
  const visibleIds = new Set(visible.map((c) => c.id));
  const clLayer = document.getElementById("clustersLayer");
  const cardsLayer = document.getElementById("cardsLayer");
  if (!clLayer || !cardsLayer) return;

  clLayer.innerHTML = "";
  state.clusters.forEach((cl) => {
    if (state.clusterFilter !== "all" && cl.id !== state.clusterFilter) return;
    const count = state.cards.filter((c) => c.clusterId === cl.id).length;
    const el = document.createElement("div");
    el.className = "cluster-zone";
    el.dataset.color = cl.color || "sky";
    el.style.cssText = `left:${cl.x}px;top:${cl.y}px;width:${cl.w}px;height:${cl.h}px`;
    const header = document.createElement("div");
    header.className = "cluster-header";
    header.innerHTML = `<span>${escapeHtml(cl.name)}</span><span class="cluster-count">${count}</span>`;
    header.addEventListener("pointerdown", (e) => startClusterDrag(e, cl, renderDesk));
    header.addEventListener("dblclick", async (e) => {
      e.stopPropagation();
      const res = await openAppDialog({ title: "Rename Cluster Zone", hasInput: true, defaultValue: cl.name, confirmText: "Save Name" });
      if (res?.value?.trim()) { cl.name = res.value.trim(); saveState(); bus.renderAll(); }
    });
    el.appendChild(header);
    clLayer.appendChild(el);
  });

  cardsLayer.innerHTML = "";
  visible.forEach((c, idx) => cardsLayer.appendChild(buildCardElement(c, idx, () => renderDesk(), () => renderMinimap())));
  renderTethers(visible, visibleIds);
  renderMinimap();
}

export function zoomAtPoint(factor, cx, cy) {
  const vp = document.getElementById("deskViewport");
  const rect = vp.getBoundingClientRect();
  const mx = cx ?? (rect.width || 900) / 2, my = cy ?? (rect.height || 600) / 2;
  const next = Math.min(1.8, Math.max(0.35, state.zoom * factor));
  const r = next / state.zoom;
  state.panX = mx - (mx - state.panX) * r; state.panY = my - (my - state.panY) * r;
  state.zoom = next;
  updateWorldTransform();
  saveState();
}

export function focusCardOnDesk(cardId) {
  const card = getCardById(cardId);
  if (!card) return;
  if (state.view !== "desk") bus.setView("desk");
  const vp = document.getElementById("deskViewport");
  state.panX = (vp?.clientWidth || 900) / 2 - (card.x + 134) * state.zoom;
  state.panY = (vp?.clientHeight || 600) / 2 - (card.y + 80) * state.zoom;
  state.selectedCardId = cardId;
  saveState();
  renderDesk();
}

export function fitAllCards() {
  const cards = getFilteredCards("desk");
  if (!cards.length) return;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  cards.forEach((c) => { minX = Math.min(minX, c.x); minY = Math.min(minY, c.y); maxX = Math.max(maxX, c.x + 280); maxY = Math.max(maxY, c.y + 200); });
  const vp = document.getElementById("deskViewport");
  const vw = vp?.clientWidth || 900, vh = vp?.clientHeight || 600;
  state.zoom = Math.min(1.15, Math.max(0.4, Math.min((vw - 220) / Math.max(200, maxX - minX), (vh - 220) / Math.max(200, maxY - minY))));
  state.panX = (vw - (maxX - minX) * state.zoom) / 2 - minX * state.zoom;
  state.panY = (vh - (maxY - minY) * state.zoom) / 2 - minY * state.zoom;
  updateWorldTransform();
  saveState();
}

export function bindDeskInteractions() {
  const vp = document.getElementById("deskViewport");
  if (!vp) return;
  let panning = false, ps = { x: 0, y: 0, panX: 0, panY: 0 };
  vp.addEventListener("pointerdown", (e) => {
    if (e.target.closest(".note-card") || e.target.closest(".cluster-header")) return;
    panning = true; vp.classList.add("panning");
    ps = { x: e.clientX, y: e.clientY, panX: state.panX, panY: state.panY };
  });
  window.addEventListener("pointermove", (e) => {
    if (!panning) return;
    state.panX = ps.panX + (e.clientX - ps.x); state.panY = ps.panY + (e.clientY - ps.y);
    updateWorldTransform();
  });
  window.addEventListener("pointerup", () => { if (panning) { panning = false; vp.classList.remove("panning"); saveState(); } });
  vp.addEventListener("wheel", (e) => {
    e.preventDefault();
    const r = vp.getBoundingClientRect();
    zoomAtPoint(e.deltaY < 0 ? 1.08 : 0.92, e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });
  vp.addEventListener("dblclick", (e) => {
    if (e.target.closest(".note-card") || e.target.closest(".cluster-header")) return;
    const r = vp.getBoundingClientRect();
    bus.openCreateDraft({
      type: "note",
      x: Math.round((e.clientX - r.left - state.panX) / state.zoom - 134),
      y: Math.round((e.clientY - r.top - state.panY) / state.zoom - 60)
    });
  });
  document.getElementById("zoomInBtn")?.addEventListener("click", () => zoomAtPoint(1.14));
  document.getElementById("zoomOutBtn")?.addEventListener("click", () => zoomAtPoint(0.86));
  document.getElementById("fitViewBtn")?.addEventListener("click", fitAllCards);
  document.getElementById("dismissHintBtn")?.addEventListener("click", () => document.getElementById("deskHintPill")?.classList.add("hidden"));
  document.getElementById("minimapBox")?.addEventListener("click", (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    state.panX = (vp.clientWidth || 900) / 2 - ((e.clientX - r.left) / r.width) * 2400 * state.zoom;
    state.panY = (vp.clientHeight || 600) / 2 - ((e.clientY - r.top) / r.height) * 1600 * state.zoom;
    updateWorldTransform();
    saveState();
  });
  window.addEventListener("resize", () => { if (state.view === "desk") { syncDeskTabsOffset(); updateWorldTransform(); } });
}
