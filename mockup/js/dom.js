/** Shared DOM utilities, formatting helpers, and decoupled cross-module event bus. */

export const bus = {
  renderAll: () => {},
  applyView: () => {},
  openZenSheet: () => {},
  openCreateDraft: () => {},
  closeZenSheet: () => {},
  openDriveSyncModal: () => {},
  openToneModal: () => {},
  openConflictModal: () => {},
  openNewBoardModal: () => {},
  openAttachPreviewModal: () => {},
  openTetherModal: () => {},
  focusCardOnDesk: () => {},
  startTaskFocus: () => {},
  updateWorldTransform: () => {},
  setView: () => {},
  setPlatform: () => {},
  setTimeFilter: () => {},
  toggleTheme: () => {},
  toggleChrome: () => {},
  toggleStudioBar: () => {},
  fitAllCards: () => {},
  spawnCreativePrompt: () => {}
};

export const uid = (prefix = "id") => `${prefix}_${Math.random().toString(36).slice(2, 8)}`;

export function showToast(msg) {
  const pill = document.getElementById("toastPill");
  if (!pill) return;
  pill.textContent = msg;
  pill.classList.remove("hidden");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => pill.classList.add("hidden"), 2400);
}

export function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function formatRichText(text) {
  let html = escapeHtml(text);
  html = html.replace(/(^|\s)(#[a-zA-Z0-9_-]+)/g, '$1<span class="inline-tag">$2</span>');
  html = html.replace(/\[\[([^\]]+)\]\]/g, '<span class="inline-wikilink" data-wikilink="$1">[[$1]]</span>');
  return html;
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const m = String(Math.floor(s / 60)).padStart(2, "0");
  const r = String(s % 60).padStart(2, "0");
  return `${m}:${r}`;
}

export function timeAgo(ts) {
  const mins = Math.max(1, Math.floor((Date.now() - ts) / 60000));
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function downloadFile(filename, content, mime) {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mime || "text/plain" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}
