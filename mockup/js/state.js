/** Application State Store, Seed Data & LocalStorage Persistence. */
import { bus, uid } from "./dom.js";

export const STORAGE_KEY = "tessera_workspace_v4";

export const CREATIVE_PROMPTS = [
  "What assumption in this cluster would be hilarious if reversed?",
  "If you had to explain your main idea as a 10-second street sign, what would it say?",
  "Which two disconnected notes here secretly depend on each other?",
  "Remove the most comfortable constraint. What breaks—and what becomes possible?",
  "What would the 'Version 0.1 in one weekend' of this thought look like?"
];

export function createInitialSketchDataUrl() {
  const c = document.createElement("canvas");
  c.width = 240;
  c.height = 138;
  const ctx = c.getContext("2d");
  if (!ctx) return "";
  ctx.strokeStyle = "#38bdf8";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(62, 68, 28, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = "#f59e0b";
  ctx.beginPath();
  ctx.moveTo(92, 68);
  ctx.quadraticCurveTo(125, 36, 152, 68);
  ctx.stroke();
  ctx.strokeStyle = "#10b981";
  ctx.strokeRect(154, 44, 56, 48);
  ctx.fillStyle = "#94a3b8";
  ctx.font = "11px Inter, sans-serif";
  ctx.fillText("Spark", 48, 114);
  ctx.fillText("Tessera", 162, 114);
  return c.toDataURL();
}

export function createDefaultState() {
  const now = Date.now();
  const DAY = 86400000;
  const dNow = new Date(now);
  const startToday = new Date(dNow.getFullYear(), dNow.getMonth(), dNow.getDate()).getTime();
  const dayOfWeek = (dNow.getDay() + 6) % 7;
  const startThisWeek = startToday - dayOfWeek * DAY;
  const tsThisWeek = dayOfWeek > 0 ? startThisWeek + 10 * 3600000 : startToday - 3600000;
  const tsLastWeek = startThisWeek - 3 * DAY + 11 * 3600000;
  const startThisMonth = new Date(dNow.getFullYear(), dNow.getMonth(), 1).getTime();
  const tsThisMonth = startThisMonth + 3 * DAY + 14 * 3600000;
  const startThisYear = new Date(dNow.getFullYear(), 0, 1).getTime();
  const tsEarlier = startThisYear + 45 * DAY + 9 * 3600000;
  const tsMidYear = startThisYear + 140 * DAY + 16 * 3600000;

  return {
    platform: "web",
    studioVisible: false,
    theme: "archival",
    view: "table",
    vitalityFilter: "all",
    clusterFilter: "all",
    activeWorkspaceId: "all",
    timeFilter: "today",
    deskTimeFilter: "today",
    tableSearch: "",
    tableGroupBy: "none",
    tableSort: { field: "updatedAt", dir: "desc" },
    tablePageSize: 15,
    tablePage: 1,
    nextKeyNum: 19,
    selectedCardId: null,
    activeFocus: null,
    toneSettings: { preset: "chime", customName: "", customDataUrl: null, overtimeNudge15m: false },
    driveSync: {
      connected: false,
      account: "sairam@gmail.com",
      oauthMode: "one_click",
      lastSyncedAt: null,
      syncCount: 0,
      conflictPolicy: "auto"
    },
    workspaces: [
      { id: "ws_eng", name: "Engineering", icon: "⚙" },
      { id: "ws_prod", name: "Product & Design", icon: "✦" },
      { id: "ws_learn", name: "Learning", icon: "◈" },
      { id: "ws_pers", name: "Personal", icon: "◌" }
    ],
    activeBoardTabId: "workflow",
    boardTabs: [
      {
        id: "workflow",
        label: "Workflow",
        field: "status",
        locked: true,
        columns: [
          { key: "todo", label: "To Do", color: "var(--spark)" },
          { key: "inprogress", label: "In Progress", color: "var(--active)" },
          { key: "done", label: "Done", color: "var(--crystal)" }
        ]
      },
      {
        id: "vitality",
        label: "Vitality Maturity",
        field: "vitality",
        locked: false,
        columns: [
          { key: "spark", label: "Spark (Fresh)", color: "var(--spark)" },
          { key: "active", label: "Active", color: "var(--active)" },
          { key: "crystallized", label: "Crystallized", color: "var(--crystal)" },
          { key: "patina", label: "Patina", color: "var(--patina)" }
        ]
      }
    ],
    activeDeskTabId: "desk_all",
    deskTabs: [
      { id: "desk_all", label: "All Clusters", clusterId: "all", locked: true },
      { id: "desk_c1", label: "Core Thesis", clusterId: "c1", locked: false },
      { id: "desk_c2", label: "Studio Sparks", clusterId: "c2", locked: false },
      { id: "desk_c3", label: "Focus Ritual", clusterId: "c3", locked: false }
    ],
    activeWhiteboardId: "wb1",
    wbSidebarCollapsed: false,
    wbCollapsedFolders: {},
    whiteboards: [
      { id: "wb1", title: "Cross-Platform Architecture", wsId: "ws_eng", taskKey: "TES-3", scene: { elements: [], appState: {} } },
      { id: "wb2", title: "Release Checklist Diagram", wsId: "ws_eng", taskKey: "TES-3", scene: { elements: [], appState: {} } },
      { id: "wb3", title: "Drive Sync State Machine", wsId: "ws_eng", taskKey: "TES-11", scene: { elements: [], appState: {} } },
      { id: "wb4", title: "Warm Archival Flow Sketch", wsId: "ws_prod", taskKey: null, scene: { elements: [], appState: {} } }
    ],
    panX: 60,
    panY: 110,
    zoom: 0.86,
    clusters: [
      { id: "c1", name: "Core Thesis", x: 60, y: 50, w: 660, h: 590, color: "sky" },
      { id: "c2", name: "Studio Sparks", x: 770, y: 50, w: 640, h: 590, color: "amber" },
      { id: "c3", name: "Focus Ritual", x: 60, y: 675, w: 660, h: 300, color: "emerald" }
    ],
    cards: [
      { id: "n1", key: "TES-1", type: "note", wsId: "ws_prod", status: "done", attachments: [], title: "Notes Should Age Like Ink, Not Die in Folders", body: "Fresh thoughts glow as #spark, refined insights become #crystallized, and dormant ones gain warm #patina.\n\nLink to [[Cross-Platform Ship Checklist]].", tags: ["thesis", "vitality", "design"], vitality: "crystallized", priority: "high", estimatedMin: 30, loggedMin: 18, accent: "emerald", clusterId: "c1", x: 92, y: 112, createdAt: now - 8400000, updatedAt: now - 900000 },
      { id: "n2", key: "TES-2", type: "quote", wsId: "ws_learn", status: "inprogress", attachments: [], title: "The Desk Metaphor", body: "Your brain remembers *where* you placed an idea on a physical desk long after it forgets which nested folder you filed it in.", attribution: "Spatial Cognition Field Notes", tags: ["spatial", "memory"], vitality: "active", priority: "medium", estimatedMin: 15, loggedMin: 0, accent: "amber", clusterId: "c1", x: 416, y: 112, createdAt: tsThisWeek, updatedAt: tsThisWeek },
      { id: "n3", key: "TES-3", type: "checklist", wsId: "ws_eng", status: "inprogress", attachments: [], title: "Cross-Platform Ship Checklist", body: "", items: [{ id: "i1", text: "Jira Table + Pagination (15/25/50/100)", done: true }, { id: "i2", text: "Single-task FlexPomo Overtime Timer", done: true }, { id: "i3", text: "Real @excalidraw/excalidraw + Task Folders", done: false }], tags: ["roadmap", "mobile", "desktop"], vitality: "active", priority: "high", estimatedMin: 40, loggedMin: 25, accent: "sky", clusterId: "c1", x: 416, y: 358, createdAt: now - 5400000, updatedAt: now - 600000 },
      { id: "n4", key: "TES-4", type: "sketch", wsId: "ws_prod", status: "todo", attachments: [], title: "Synapse Flow Diagram", body: "Draw directly on this card — strokes persist automatically.", sketchDataUrl: createInitialSketchDataUrl(), tags: ["diagram", "visual"], vitality: "spark", priority: "medium", estimatedMin: 20, loggedMin: 0, accent: "sky", clusterId: "c2", x: 805, y: 112, createdAt: now - 3000000, updatedAt: now - 300000 },
      { id: "n5", key: "TES-5", type: "code", wsId: "ws_eng", status: "todo", attachments: [], title: "Gravity Spring Force", body: "const pull = (dist - restLen) * 0.014;\na.vx += (dx / dist) * pull;", tags: ["physics", "constellation"], vitality: "spark", priority: "low", estimatedMin: 25, loggedMin: 0, accent: "violet", clusterId: "c2", x: 1104, y: 112, createdAt: tsLastWeek, updatedAt: tsLastWeek },
      { id: "n6", key: "TES-6", type: "note", wsId: "ws_pers", status: "done", attachments: [], title: "Old Archive Fragment", body: "Early nested sidebar experiment kept in Patina state for reference.", tags: ["archive", "ui"], vitality: "patina", priority: "low", estimatedMin: 15, loggedMin: 0, accent: "default", clusterId: "c2", x: 1104, y: 368, createdAt: tsEarlier, updatedAt: tsEarlier },
      { id: "n7", key: "TES-7", type: "timer", wsId: "ws_pers", status: "done", attachments: [], title: "Deep Thinking Sprint", body: "Keep a live focus timer anchored right next to active notes.", timerDuration: 1500, timerRemaining: 1500, timerRunning: false, tags: ["focus", "ritual"], vitality: "crystallized", priority: "high", estimatedMin: 25, loggedMin: 50, accent: "emerald", clusterId: "c3", x: 92, y: 735, createdAt: now - 1200000, updatedAt: now - 120000 },
      { id: "n8", key: "TES-8", type: "note", wsId: "ws_eng", status: "todo", attachments: [], title: "Android Material You + Desktop Shell", body: "Preview Web, Desktop, and Android UI on the same live store.", tags: ["android", "desktop", "web"], vitality: "spark", priority: "medium", estimatedMin: 25, loggedMin: 0, accent: "rose", clusterId: "c3", x: 416, y: 735, createdAt: now - 720000, updatedAt: now - 60000 },
      { id: "n9", key: "TES-9", type: "note", wsId: "ws_prod", status: "done", attachments: [], title: "Monthly Review: Note Friction Audit", body: "Tables & boards provide immediate speed with spatial canvas one click away.", tags: ["adoption", "jira", "table"], vitality: "crystallized", priority: "medium", estimatedMin: 30, loggedMin: 30, accent: "emerald", clusterId: "c1", x: 92, y: 390, createdAt: tsThisMonth, updatedAt: tsThisMonth },
      { id: "n10", key: "TES-10", type: "note", wsId: "ws_learn", status: "inprogress", attachments: [], title: "Annual Knowledge Graph Vision", body: "Turn yearly archives into a connected constellation of lived ideas.", tags: ["vision", "yearly"], vitality: "active", priority: "low", estimatedMin: 45, loggedMin: 0, accent: "violet", clusterId: "c2", x: 805, y: 440, createdAt: tsMidYear, updatedAt: tsMidYear },
      { id: "n11", key: "TES-11", type: "note", wsId: "ws_eng", status: "inprogress", attachments: [], title: "Google Drive appDataFolder Merge Rules", body: "Auto-merge safe fields first; open manual resolver only on field collision.", tags: ["sync", "drive"], vitality: "active", priority: "high", estimatedMin: 35, loggedMin: 15, accent: "sky", clusterId: "c1", x: 92, y: 430, createdAt: now - 3900000, updatedAt: now - 1500000 },
      { id: "n12", key: "TES-17", type: "note", wsId: "ws_prod", status: "done", attachments: [], title: "Warm Archival Contrast Audit", body: "Crisp warm archival palette with clear visual hierarchy.", tags: ["theme", "ui"], vitality: "crystallized", priority: "medium", estimatedMin: 15, loggedMin: 15, accent: "amber", clusterId: "c2", x: 805, y: 468, createdAt: now - 2100000, updatedAt: now - 360000 }
    ],
    tethers: [
      { id: "t1", from: "n1", to: "n3", label: "drives" },
      { id: "t2", from: "n3", to: "n8", label: "verifies" },
      { id: "t3", from: "n4", to: "n7", label: "inspires" }
    ]
  };
}

export let state = loadState();

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.cards) && Array.isArray(parsed.clusters)) {
        parsed.cards.forEach((c) => {
          if (c.type === "timer") c.timerRunning = false;
        });
        if (!parsed.driveSync) parsed.driveSync = { connected: false, account: "sairam@gmail.com", oauthMode: "one_click", lastSyncedAt: null, syncCount: 0, conflictPolicy: "auto" };
        if (!parsed.driveSync.conflictPolicy || parsed.driveSync.conflictPolicy === "ask") {
          parsed.driveSync.conflictPolicy = "auto";
        }
        return parsed;
      }
    }
  } catch (_) {}
  return createDefaultState();
}

export function resetStateToDefault() {
  state = createDefaultState();
  saveState();
  return state;
}

export function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (_) {}
}

export function getCardById(id) {
  return state.cards.find((c) => c.id === id) || null;
}

export function getWorkspaceMeta(wsId) {
  if (!wsId || wsId === "all") return { id: "all", name: "All Workspaces", icon: "🌐" };
  return (state.workspaces || []).find((w) => w.id === wsId) || { id: wsId, name: "Engineering", icon: "⚙" };
}

export function getClusterName(clusterId) {
  const cl = state.clusters.find((c) => c.id === clusterId);
  return cl ? cl.name : "Unclustered";
}

/** Build a new unsaved draft card payload without mutating live store. */
export function buildDraftCard(partial = {}) {
  const keyNum = state.nextKeyNum || (state.cards.length + 1);
  const now = Date.now();
  return {
    id: uid("n"),
    key: `TES-${keyNum}`,
    type: "note",
    wsId: state.activeWorkspaceId && state.activeWorkspaceId !== "all" ? state.activeWorkspaceId : (state.workspaces?.[0]?.id || "ws_eng"),
    status: "todo",
    attachments: [],
    title: "",
    body: "",
    tags: [],
    vitality: "spark",
    priority: "medium",
    estimatedMin: 25,
    loggedMin: 0,
    accent: "default",
    clusterId: state.clusterFilter !== "all" ? state.clusterFilter : null,
    x: 160,
    y: 160,
    createdAt: now,
    updatedAt: now,
    ...partial
  };
}

/** Commit an explicit new card onto the canvas and table store. */
export function commitNewCard(cardData) {
  const vp = document.getElementById("deskViewport");
  const vw = vp?.clientWidth || 900;
  const vh = vp?.clientHeight || 600;
  let spawnX = cardData.x ?? Math.round((vw / 2 - state.panX) / state.zoom - 134);
  let spawnY = cardData.y ?? Math.round((vh / 2 - state.panY) / state.zoom - 80);
  for (let step = 0; step < 10; step++) {
    const collides = state.cards.some((c) => Math.abs(c.x - spawnX) < 250 && Math.abs(c.y - spawnY) < 170);
    if (!collides) break;
    spawnX += (step % 2 === 0 ? 1 : -1) * 140;
    spawnY += 120;
  }
  const keyNum = state.nextKeyNum || (state.cards.length + 1);
  state.nextKeyNum = keyNum + 1;
  const finalCard = {
    ...cardData,
    key: cardData.key || `TES-${keyNum}`,
    x: spawnX,
    y: spawnY,
    updatedAt: Date.now()
  };
  state.cards.push(finalCard);
  saveState();
  bus.renderAll();
  return finalCard;
}
