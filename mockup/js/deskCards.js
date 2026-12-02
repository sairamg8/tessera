/** Spatial Note Card Builder (Checklist/Code/Sketch/Timer) & SVG Synapse Tethers. */
import { AudioEngine } from "./audio.js";
import { bus, escapeHtml, formatRichText, formatTime, showToast } from "./dom.js";
import { getAutoConnections, getFilteredCards } from "./filters.js";
import { getCardById, saveState, state } from "./state.js";

let currentTetherMidpoints = [];

function getCardCenter(card) {
  const el = document.querySelector(`#cardsLayer .note-card[data-id="${card.id}"]`);
  const w = el ? el.offsetWidth : 268, h = el ? el.offsetHeight : 170;
  return { x: card.x + w / 2, y: card.y + h / 2, w, h };
}

function makeBezierPath(x1, y1, x2, y2) {
  const offset = Math.max(50, Math.abs(x2 - x1) * 0.45);
  const cx1 = x1 + (x2 >= x1 ? offset : -offset);
  const cx2 = x2 - (x2 >= x1 ? offset : -offset);
  return { d: `M ${x1} ${y1} C ${cx1} ${y1}, ${cx2} ${y2}, ${x2} ${y2}`, midX: (x1 + 3 * cx1 + 3 * cx2 + x2) / 8, midY: (y1 + 3 * y1 + 3 * y2 + y2) / 8 };
}

export function renderTetherLabels() {
  const overlay = document.getElementById("tetherLabelsOverlay");
  if (!overlay) return;
  overlay.innerHTML = "";
  if (state.view !== "desk") return;
  currentTetherMidpoints.forEach(({ tether, worldX, worldY }) => {
    const pill = document.createElement("button");
    pill.type = "button"; pill.className = "tether-label-pill";
    pill.style.left = `${state.panX + worldX * state.zoom}px`;
    pill.style.top = `${state.panY + worldY * state.zoom}px`;
    pill.textContent = tether.label || "linked";
    pill.addEventListener("click", (e) => { e.stopPropagation(); bus.openTetherModal(tether.from, tether.to, tether); });
    overlay.appendChild(pill);
  });
}

export function renderTethers(visibleCards, visibleIds) {
  const autoGrp = document.getElementById("tethersAutoGroup");
  const manGrp = document.getElementById("tethersManualGroup");
  if (!autoGrp || !manGrp) return;
  autoGrp.innerHTML = ""; manGrp.innerHTML = ""; currentTetherMidpoints = [];

  getAutoConnections(visibleCards).forEach((p) => {
    const a = getCardById(p.from), b = getCardById(p.to);
    if (!a || !b) return;
    const ca = getCardCenter(a), cb = getCardCenter(b);
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("class", "tether-auto");
    path.setAttribute("d", makeBezierPath(ca.x, ca.y, cb.x, cb.y).d);
    autoGrp.appendChild(path);
  });

  state.tethers.forEach((t) => {
    if (!visibleIds.has(t.from) || !visibleIds.has(t.to)) return;
    const a = getCardById(t.from), b = getCardById(t.to);
    if (!a || !b) return;
    const ca = getCardCenter(a), cb = getCardCenter(b);
    const bez = makeBezierPath(ca.x <= cb.x ? a.x + ca.w : a.x, ca.y, ca.x <= cb.x ? b.x : b.x + cb.w, cb.y);
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("class", "tether-manual");
    path.setAttribute("d", bez.d);
    path.setAttribute("marker-end", "url(#arrow-manual)");
    path.addEventListener("click", () => bus.openTetherModal(t.from, t.to, t));
    manGrp.appendChild(path);
    currentTetherMidpoints.push({ tether: t, worldX: bez.midX, worldY: bez.midY });
  });
  renderTetherLabels();
}

export function startClusterDrag(e, cluster, rerenderDesk) {
  e.stopPropagation();
  const sx = e.clientX, sy = e.clientY, ox = cluster.x, oy = cluster.y;
  const onMove = (mv) => {
    cluster.x = Math.round(ox + (mv.clientX - sx) / state.zoom);
    cluster.y = Math.round(oy + (mv.clientY - sy) / state.zoom);
    rerenderDesk();
  };
  const onUp = () => { window.removeEventListener("pointermove", onMove); window.removeEventListener("pointerup", onUp); saveState(); };
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
}

function startCardDrag(e, card, cardEl, renderMinimap) {
  e.stopPropagation();
  const sx = e.clientX, sy = e.clientY, ox = card.x, oy = card.y;
  let moved = false;
  const onMove = (mv) => {
    const dx = (mv.clientX - sx) / state.zoom, dy = (mv.clientY - sy) / state.zoom;
    if (Math.abs(dx) > 2 || Math.abs(dy) > 2) moved = true;
    card.x = Math.round(ox + dx); card.y = Math.round(oy + dy);
    cardEl.style.left = `${card.x}px`; cardEl.style.top = `${card.y}px`;
    const vis = getFilteredCards("desk");
    renderTethers(vis, new Set(vis.map((c) => c.id)));
    renderMinimap();
  };
  const onUp = () => { window.removeEventListener("pointermove", onMove); window.removeEventListener("pointerup", onUp); if (moved) saveState(); };
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
}

function startTetherDrag(e, fromCard, pos) {
  e.stopPropagation();
  const c = getCardCenter(fromCard);
  const startPt = pos === "left" ? { x: fromCard.x, y: c.y } : pos === "right" ? { x: fromCard.x + c.w, y: c.y } : pos === "top" ? { x: c.x, y: fromCard.y } : { x: c.x, y: fromCard.y + c.h };
  const draft = document.getElementById("tetherDraftLine");
  const vp = document.getElementById("deskViewport");
  draft?.classList.remove("hidden");
  const onMove = (mv) => {
    const r = vp.getBoundingClientRect();
    draft?.setAttribute("d", makeBezierPath(startPt.x, startPt.y, (mv.clientX - r.left - state.panX) / state.zoom, (mv.clientY - r.top - state.panY) / state.zoom).d);
  };
  const onUp = (up) => {
    window.removeEventListener("pointermove", onMove); window.removeEventListener("pointerup", onUp);
    draft?.classList.add("hidden");
    const target = document.elementFromPoint(up.clientX, up.clientY)?.closest(".note-card");
    if (target && target.dataset.id !== fromCard.id) bus.openTetherModal(fromCard.id, target.dataset.id, null);
  };
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
}

export function buildCardElement(card, idx, rerenderDesk, renderMinimap) {
  const el = document.createElement("article");
  el.className = "note-card" + (state.selectedCardId === card.id ? " selected" : "");
  el.dataset.id = card.id; el.dataset.type = card.type; el.dataset.vitality = card.vitality;
  el.dataset.accent = card.accent || "default";
  el.style.cssText = `left:${card.x}px;top:${card.y}px;z-index:${10 + idx}`;

  const header = document.createElement("div");
  header.className = "card-header";
  const vLabels = { spark: "✦ Spark", active: "● Active", crystallized: "◆ Crystal", patina: "◌ Patina" };
  header.innerHTML = `<span class="vitality-badge ${card.vitality}">${vLabels[card.vitality] || card.vitality}</span><span class="card-type-tag">${escapeHtml(card.type)}</span>`;
  header.addEventListener("pointerdown", (e) => startCardDrag(e, card, el, renderMinimap));
  el.appendChild(header);

  if (card.type === "quote") { const q = document.createElement("div"); q.className = "card-quote-mark"; q.textContent = "“"; el.appendChild(q); }
  if (card.title) { const h3 = document.createElement("h3"); h3.className = "card-title"; h3.textContent = card.title; el.appendChild(h3); }

  appendCardBodyWidget(el, card, rerenderDesk);

  if (card.tags?.length) {
    const row = document.createElement("div");
    row.className = "card-tags-row";
    row.innerHTML = card.tags.map((t) => `<span class="card-tag-chip">#${escapeHtml(t)}</span>`).join("");
    el.appendChild(row);
  }
  ["top", "right", "bottom", "left"].forEach((pos) => {
    const port = document.createElement("div");
    port.className = `connector-port port-${pos}`;
    port.addEventListener("pointerdown", (e) => startTetherDrag(e, card, pos));
    el.appendChild(port);
  });
  el.addEventListener("dblclick", (e) => { e.stopPropagation(); bus.openZenSheet(card.id); });
  el.addEventListener("click", (e) => {
    e.stopPropagation();
    state.selectedCardId = card.id;
    document.querySelectorAll(".note-card").forEach((n) => n.classList.toggle("selected", n.dataset.id === card.id));
    if (state.platform === "android") bus.openZenSheet(card.id);
  });
  return el;
}

function appendCardBodyWidget(el, card, rerenderDesk) {
  if (card.type === "checklist") {
    const items = card.items || [];
    const list = document.createElement("div");
    list.className = "card-checklist";
    list.addEventListener("pointerdown", (e) => e.stopPropagation());
    items.forEach((item) => {
      const row = document.createElement("label");
      row.className = "check-row" + (item.done ? " done" : "");
      const cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = !!item.done;
      cb.addEventListener("change", () => { item.done = cb.checked; card.updatedAt = Date.now(); AudioEngine.playPop(cb.checked ? 660 : 420, 0.05); saveState(); rerenderDesk(); });
      const sp = document.createElement("span"); sp.textContent = item.text;
      row.append(cb, sp); list.appendChild(row);
    });
    const pct = items.length ? Math.round((items.filter((i) => i.done).length / items.length) * 100) : 0;
    const bar = document.createElement("div"); bar.className = "check-progress-bar"; bar.innerHTML = `<div class="check-progress-fill" style="width:${pct}%"></div>`;
    el.append(list, bar);
  } else if (card.type === "code") {
    const pre = document.createElement("pre"); pre.className = "card-code-well"; pre.addEventListener("pointerdown", (e) => e.stopPropagation());
    const btn = document.createElement("button"); btn.className = "copy-code-btn"; btn.textContent = "Copy";
    btn.addEventListener("click", (e) => { e.stopPropagation(); navigator.clipboard?.writeText(card.body || "").catch(() => {}); btn.textContent = "Copied!"; AudioEngine.playPop(720, 0.05); setTimeout(() => (btn.textContent = "Copy"), 1200); });
    const code = document.createElement("code"); code.textContent = card.body || "";
    pre.append(btn, code); el.appendChild(pre);
  } else if (card.type === "timer") {
    const w = document.createElement("div"); w.className = "timer-widget"; w.addEventListener("pointerdown", (e) => e.stopPropagation());
    w.innerHTML = `<div class="timer-readout" data-timer-id="${card.id}">${formatTime(card.timerRemaining ?? 1500)}</div>`;
    const ctrls = document.createElement("div"); ctrls.className = "timer-controls";
    const tBtn = document.createElement("button"); tBtn.type = "button"; tBtn.className = "timer-btn primary"; tBtn.textContent = card.timerRunning ? "Pause" : "Start";
    tBtn.addEventListener("click", () => { card.timerRunning = !card.timerRunning; tBtn.textContent = card.timerRunning ? "Pause" : "Start"; AudioEngine.playPop(card.timerRunning ? 600 : 440, 0.06); saveState(); });
    ctrls.appendChild(tBtn); w.appendChild(ctrls); el.appendChild(w);
  } else {
    if (card.type === "sketch" && card.sketchDataUrl) {
      const img = document.createElement("img"); img.src = card.sketchDataUrl; img.alt = "Sketch";
      img.style.cssText = "width:100%;border-radius:10px;border:1px solid var(--border-subtle)";
      el.appendChild(img);
    }
    const bodyDiv = document.createElement("div"); bodyDiv.className = "card-body"; bodyDiv.innerHTML = formatRichText(card.body || "");
    bodyDiv.addEventListener("click", (e) => {
      const wl = e.target.closest(".inline-wikilink");
      if (!wl) return;
      e.stopPropagation();
      const target = state.cards.find((c) => (c.title || "").toLowerCase() === wl.dataset.wikilink.toLowerCase());
      if (target) { bus.focusCardOnDesk(target.id); bus.openZenSheet(target.id); }
      else showToast(`No card titled "${wl.dataset.wikilink}" yet`);
    });
    el.appendChild(bodyDiv);
    if (card.type === "quote" && card.attribution) {
      const attr = document.createElement("div"); attr.className = "card-attribution"; attr.textContent = `— ${card.attribution}`;
      el.appendChild(attr);
    }
  }
}
