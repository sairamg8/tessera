/** Gravity Force-Directed Constellation Graph View. */
import { AudioEngine } from "./audio.js";
import { bus, escapeHtml } from "./dom.js";
import { getAutoConnections, getFilteredCards } from "./filters.js";
import { state } from "./state.js";

let graphNodes = [];
let graphAnimId = null;
let draggedNode = null;
let hoveredNode = null;
let graphMoved = false;

export function initConstellationNodes() {
  const canvas = document.getElementById("constellationCanvas");
  if (!canvas) return;
  const w = canvas.clientWidth || 900, h = canvas.clientHeight || 600;
  const cards = getFilteredCards();
  const oldMap = new Map(graphNodes.map((n) => [n.id, n]));
  graphNodes = cards.map((c, idx) => {
    const old = oldMap.get(c.id);
    if (old) return { ...old, card: c };
    const angle = (idx / Math.max(1, cards.length)) * Math.PI * 2;
    const rad = Math.min(w, h) * 0.26;
    return { id: c.id, card: c, x: w / 2 + Math.cos(angle) * rad, y: h / 2 + Math.sin(angle) * rad, vx: 0, vy: 0 };
  });
}

export function startConstellationLoop() {
  stopConstellationLoop();
  const tick = () => { stepPhysics(); drawConstellation(); graphAnimId = requestAnimationFrame(tick); };
  graphAnimId = requestAnimationFrame(tick);
}

export function stopConstellationLoop() {
  if (graphAnimId) { cancelAnimationFrame(graphAnimId); graphAnimId = null; }
}

function stepPhysics() {
  const canvas = document.getElementById("constellationCanvas");
  const w = canvas?.clientWidth || 900, h = canvas?.clientHeight || 600;
  const cx = w / 2, cy = h / 2;
  for (let i = 0; i < graphNodes.length; i++) {
    const a = graphNodes[i];
    a.vx += (cx - a.x) * 0.0022; a.vy += (cy - a.y) * 0.0022;
    for (let j = i + 1; j < graphNodes.length; j++) {
      const b = graphNodes[j];
      const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy + 120, d = Math.sqrt(d2), f = 2600 / d2;
      a.vx -= (dx / d) * f; a.vy -= (dy / d) * f;
      b.vx += (dx / d) * f; b.vy += (dy / d) * f;
    }
  }
  const map = new Map(graphNodes.map((n) => [n.id, n]));
  const spring = (fromId, toId, rest, k) => {
    const a = map.get(fromId), b = map.get(toId);
    if (!a || !b) return;
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, pull = (d - rest) * k;
    a.vx += (dx / d) * pull; a.vy += (dy / d) * pull;
    b.vx -= (dx / d) * pull; b.vy -= (dy / d) * pull;
  };
  state.tethers.forEach((t) => spring(t.from, t.to, 145, 0.012));
  getAutoConnections(graphNodes.map((n) => n.card)).forEach((p) => spring(p.from, p.to, 190, 0.004));
  graphNodes.forEach((n) => {
    if (n === draggedNode) return;
    n.vx *= 0.88; n.vy *= 0.88;
    n.x = Math.max(46, Math.min(w - 46, n.x + n.vx));
    n.y = Math.max(82, Math.min(h - 70, n.y + n.vy));
  });
}

function drawConstellation() {
  const canvas = document.getElementById("constellationCanvas");
  if (!canvas) return;
  const dpr = window.devicePixelRatio || 1, w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  if (canvas.width !== w * dpr || canvas.height !== h * dpr) { canvas.width = w * dpr; canvas.height = h * dpr; }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const isDark = state.theme === "obsidian", map = new Map(graphNodes.map((n) => [n.id, n]));

  ctx.save(); ctx.setLineDash([4, 5]); ctx.strokeStyle = isDark ? "rgba(148,163,184,0.22)" : "rgba(92,84,73,0.22)"; ctx.lineWidth = 1.2;
  getAutoConnections(graphNodes.map((n) => n.card)).forEach((p) => {
    const a = map.get(p.from), b = map.get(p.to);
    if (a && b) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
  });
  ctx.restore();

  state.tethers.forEach((t) => {
    const a = map.get(t.from), b = map.get(t.to);
    if (!a || !b) return;
    ctx.strokeStyle = isDark ? "rgba(96,165,250,0.7)" : "rgba(194,94,42,0.7)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    ctx.fillStyle = isDark ? "#93c5fd" : "#9a3412"; ctx.font = "10.5px Inter, sans-serif"; ctx.textAlign = "center";
    ctx.fillText(t.label, (a.x + b.x) / 2, (a.y + b.y) / 2 - 5);
  });

  const vColors = { spark: "#f59e0b", active: "#38bdf8", crystallized: "#10b981", patina: "#a89f91" };
  graphNodes.forEach((n) => {
    const col = vColors[n.card.vitality] || "#38bdf8", r = n.card.vitality === "crystallized" ? 16 : 12, hover = hoveredNode === n;
    ctx.beginPath(); ctx.arc(n.x, n.y, r + (hover ? 6 : 3), 0, Math.PI * 2); ctx.fillStyle = col + "33"; ctx.fill();
    ctx.beginPath(); ctx.arc(n.x, n.y, r, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill();
    ctx.fillStyle = isDark ? "#e2e8f0" : "#1f1c18"; ctx.font = `${hover ? "600" : "500"} 12px Inter, sans-serif`; ctx.textAlign = "center";
    const t = n.card.title || "Untitled";
    ctx.fillText(t.length > 22 ? t.slice(0, 21) + "…" : t, n.x, n.y + r + 16);
  });
}

export function bindConstellationControls() {
  const canvas = document.getElementById("constellationCanvas");
  const tip = document.getElementById("graphTooltip");
  if (!canvas) return;
  const hitAt = (cx, cy) => {
    const r = canvas.getBoundingClientRect();
    return graphNodes.find((n) => Math.hypot(n.x - (cx - r.left), n.y - (cy - r.top)) <= 22) || null;
  };
  canvas.addEventListener("pointerdown", (e) => { const h = hitAt(e.clientX, e.clientY); if (h) { draggedNode = h; graphMoved = false; } });
  canvas.addEventListener("pointermove", (e) => {
    const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (draggedNode) { draggedNode.x = x; draggedNode.y = y; draggedNode.vx = draggedNode.vy = 0; graphMoved = true; return; }
    hoveredNode = hitAt(e.clientX, e.clientY);
    canvas.style.cursor = hoveredNode ? "pointer" : "default";
    if (hoveredNode && tip) {
      tip.classList.remove("hidden");
      tip.style.left = `${Math.min(r.width - 250, x + 16)}px`;
      tip.style.top = `${Math.max(70, y - 16)}px`;
      tip.innerHTML = `<strong>${escapeHtml(hoveredNode.card.title || "Untitled")}</strong><br><span style="color:var(--text-secondary)">${escapeHtml((hoveredNode.card.body || "").slice(0, 88))}</span>`;
    } else tip?.classList.add("hidden");
  });
  window.addEventListener("pointerup", () => { if (draggedNode && !graphMoved) bus.openZenSheet(draggedNode.id); draggedNode = null; });
  document.getElementById("recenterGraphBtn")?.addEventListener("click", () => {
    graphNodes.forEach((n) => { n.vx += (Math.random() - 0.5) * 16; n.vy += (Math.random() - 0.5) * 16; });
    AudioEngine.playPop(580, 0.06);
  });
}
