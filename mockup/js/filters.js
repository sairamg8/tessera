/** Timeframe Filters, Card Selectors, Tag Collection & Auto-Connection Queries. */
import { formatTime } from "./dom.js";
import { state } from "./state.js";

export function getTimeBounds() {
  const d = new Date();
  const DAY = 86400000;
  const startToday = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const dayOfWeek = (d.getDay() + 6) % 7;
  const startThisWeek = startToday - dayOfWeek * DAY;
  const startLastWeek = startThisWeek - 7 * DAY;
  const startThisMonth = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
  const startThisYear = new Date(d.getFullYear(), 0, 1).getTime();
  return { startToday, startThisWeek, startLastWeek, startThisMonth, startThisYear };
}

export function getTimeBucketLabel(ts) {
  const b = getTimeBounds();
  if (ts >= b.startToday) return "Today";
  if (ts >= b.startThisWeek) return "This Week";
  if (ts >= b.startLastWeek) return "Last Week";
  if (ts >= b.startThisMonth) return "This Month";
  if (ts >= b.startThisYear) return "This Year";
  return "Earlier";
}

export function matchesTimeFilter(card, filter) {
  if (!filter || filter === "all") return true;
  const ts = card.updatedAt || card.createdAt || Date.now();
  const b = getTimeBounds();
  if (filter === "today") return ts >= b.startToday;
  if (filter === "this_week") return ts >= b.startThisWeek;
  if (filter === "last_week") return ts >= b.startLastWeek && ts < b.startThisWeek;
  if (filter === "this_month") return ts >= b.startThisMonth;
  if (filter === "this_year") return ts >= b.startThisYear;
  return true;
}

export function getFilteredCards(forView = state.view) {
  const tf = forView === "desk" ? (state.deskTimeFilter || "today") : (state.timeFilter || "today");
  const wsId = state.activeWorkspaceId || "all";
  return state.cards.filter((c) => {
    if (wsId !== "all" && (c.wsId || "ws_eng") !== wsId) return false;
    if (state.vitalityFilter !== "all" && c.vitality !== state.vitalityFilter) return false;
    if (state.clusterFilter !== "all" && c.clusterId !== state.clusterFilter) return false;
    if (!matchesTimeFilter(c, tf)) return false;
    return true;
  });
}

export function getAutoConnections(cards) {
  const pairs = [];
  for (let i = 0; i < cards.length; i++) {
    for (let j = i + 1; j < cards.length; j++) {
      const a = cards[i];
      const b = cards[j];
      const manual = state.tethers.some((t) => (t.from === a.id && t.to === b.id) || (t.from === b.id && t.to === a.id));
      if (manual) continue;
      const sharedTag = (a.tags || []).some((tag) => (b.tags || []).includes(tag));
      const wikiA = (a.body || "").toLowerCase().includes(`[[${(b.title || "").toLowerCase()}]]`);
      const wikiB = (b.body || "").toLowerCase().includes(`[[${(a.title || "").toLowerCase()}]]`);
      if (sharedTag || wikiA || wikiB) pairs.push({ from: a.id, to: b.id });
    }
  }
  return pairs;
}

export function formatTimerDisplay(af) {
  if (!af) return "00:00";
  if (af.isOvertime) return `+${formatTime(af.overtimeSec || 0)} OT`;
  return formatTime(af.remainingSec || 0);
}

/** Collect distinct tags across all cards for quick-pick tag suggestions. */
export function collectWorkspaceTags() {
  const set = new Set(["architecture", "design", "sync", "focus", "roadmap", "vitality"]);
  state.cards.forEach((c) => (c.tags || []).forEach((t) => set.add(t)));
  return Array.from(set).sort();
}
