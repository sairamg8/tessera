/** Zen Sidebar Editor: Explicit Draft Mode + Save / Cancel Guard + Linked Whiteboards. */
import { AudioEngine } from "./audio.js";
import { openAppDialog, openNewBoardModal } from "./dialogs.js";
import { bus, escapeHtml, showToast, timeAgo } from "./dom.js";
import { formatTimerDisplay } from "./filters.js";
import { buildDraftCard, commitNewCard, getCardById, saveState, state } from "./state.js";
import { bindAttachmentUpload, renderDraftAttachments } from "./zenAttachments.js";
import { bindDraftChecklistAdd, renderDraftChecklist, renderTagComposer } from "./zenTagsAndCheck.js";

let zenDraft = null;

export function hasActiveZenDraft() {
  return Boolean(zenDraft);
}

function markDirty() {
  if (!zenDraft) return;
  zenDraft.dirty = true;
  syncSaveHeaderState();
}

function syncSaveHeaderState() {
  const dirtyPill = document.getElementById("zenDirtyBadge");
  const saveBtn = document.getElementById("zenSaveBtn");
  if (dirtyPill) {
    if (!zenDraft) dirtyPill.classList.add("hidden");
    else if (zenDraft.isNew) { dirtyPill.textContent = "New Draft"; dirtyPill.classList.remove("hidden"); }
    else if (zenDraft.dirty) { dirtyPill.textContent = "Unsaved edits"; dirtyPill.classList.remove("hidden"); }
    else dirtyPill.classList.add("hidden");
  }
  if (saveBtn) {
    saveBtn.textContent = zenDraft?.isNew ? "Create & Save" : "Save Changes";
  }
}

export function openCreateDraft(partial = {}) {
  zenDraft = { isNew: true, dirty: false, card: buildDraftCard(partial) };
  state.selectedCardId = null;
  renderZenSheet();
  document.getElementById("zenSheet").classList.remove("hidden");
  setTimeout(() => document.getElementById("zenTitleInput")?.focus(), 40);
}

export async function openZenSheet(cardId) {
  if (zenDraft?.dirty) {
    const res = await openAppDialog({ title: "Unsaved Changes", message: "Discard unsaved edits in current note?", confirmText: "Discard", danger: true });
    if (!res) return;
  }
  const src = getCardById(cardId);
  if (!src) return;
  state.selectedCardId = cardId;
  zenDraft = { isNew: false, dirty: false, card: JSON.parse(JSON.stringify(src)) };
  renderZenSheet();
  document.getElementById("zenSheet").classList.remove("hidden");
}

export async function attemptCloseZenSheet(force = false) {
  if (!force && zenDraft?.dirty) {
    const res = await openAppDialog({
      title: zenDraft.isNew ? "Discard Draft Note?" : "Discard Unsaved Changes?",
      message: "Your changes haven't been saved yet.",
      confirmText: "Discard",
      danger: true
    });
    if (!res) return false;
  }
  zenDraft = null;
  state.selectedCardId = null;
  document.getElementById("zenSheet")?.classList.add("hidden");
  document.querySelectorAll(".note-card").forEach((n) => n.classList.remove("selected"));
  return true;
}

export function saveZenDraft() {
  if (!zenDraft) return;
  const c = zenDraft.card;
  if (!c.title?.trim() && !c.body?.trim()) {
    c.title = "Untitled Note";
  }
  c.updatedAt = Date.now();
  if (zenDraft.isNew) {
    const saved = commitNewCard(c);
    zenDraft = { isNew: false, dirty: false, card: JSON.parse(JSON.stringify(saved)) };
    state.selectedCardId = saved.id;
    showToast(`Created ${saved.key}: "${saved.title}"`);
  } else {
    const idx = state.cards.findIndex((x) => x.id === c.id);
    if (idx !== -1) state.cards[idx] = JSON.parse(JSON.stringify(c));
    zenDraft.dirty = false;
    saveState();
    bus.renderAll();
    showToast(`Saved ${c.key}`);
  }
  AudioEngine.playPop(640, 0.06);
  renderZenSheet();
}

export function renderZenSheet() {
  const sheet = document.getElementById("zenSheet");
  if (!sheet || !zenDraft) return;
  const card = zenDraft.card;
  syncSaveHeaderState();

  document.getElementById("zenTypePill").textContent = card.type || "note";
  const clusterSel = document.getElementById("zenClusterSelect");
  clusterSel.innerHTML = `<option value="">Unclustered</option>` + state.clusters.map((cl) => `<option value="${cl.id}">${escapeHtml(cl.name)}</option>`).join("");
  clusterSel.value = card.clusterId || "";

  document.getElementById("zenStatusSelect").value = card.status || "todo";
  const wsSel = document.getElementById("zenWorkspaceSelect");
  wsSel.innerHTML = (state.workspaces || []).map((w) => `<option value="${w.id}">${escapeHtml(w.icon)} ${escapeHtml(w.name)}</option>`).join("");
  wsSel.value = card.wsId || "ws_eng";

  document.getElementById("zenTitleInput").value = card.title || "";
  document.getElementById("zenPrioritySelect").value = card.priority || "medium";
  document.getElementById("zenEstMinInput").value = String(card.estimatedMin || 25);
  document.querySelectorAll(".zen-min-preset").forEach((b) => b.classList.toggle("active", Number(b.dataset.min) === Number(card.estimatedMin || 25)));
  document.getElementById("zenFocusStats").textContent = `${card.loggedMin || 0}m logged · Priority: ${(card.priority || "medium").toUpperCase()}`;

  const focusBtn = document.getElementById("zenStartFocusBtn");
  const af = state.activeFocus && !zenDraft.isNew && state.activeFocus.cardId === card.id ? state.activeFocus : null;
  focusBtn.textContent = af ? (af.running ? `Focusing (${formatTimerDisplay(af)})` : "Resume Focus") : "▶ Focus";

  document.querySelectorAll(".zv-btn").forEach((b) => b.classList.toggle("active", b.dataset.v === card.vitality));
  document.querySelectorAll(".acc-dot").forEach((d) => d.classList.toggle("active", d.dataset.accent === (card.accent || "default")));

  document.getElementById("zenTextEditorWrap").classList.toggle("hidden", card.type === "checklist" || card.type === "sketch");
  document.getElementById("zenChecklistEditorWrap").classList.toggle("hidden", card.type !== "checklist");
  document.getElementById("zenSketchNoticeWrap").classList.toggle("hidden", card.type !== "sketch");
  document.getElementById("zenAttributionInput").classList.toggle("hidden", card.type !== "quote");

  if (card.type === "checklist") renderDraftChecklist(document.getElementById("zenChecklistItems"), card, markDirty);
  else if (card.type === "sketch") {
    document.getElementById("zenSketchPreviewImg").src = card.sketchDataUrl || "";
    document.getElementById("zenSketchCaption").value = card.body || "";
  } else {
    document.getElementById("zenBodyInput").value = card.body || "";
    document.getElementById("zenAttributionInput").value = card.attribution || "";
  }

  renderTagComposer(document.getElementById("zenTagComposer"), document.getElementById("zenTagSuggestions"), card, markDirty);
  renderDraftAttachments(document.getElementById("zenAttachList"), card, markDirty);
  renderZenWhiteboardsAndTethers(card);
  document.getElementById("zenMetaFooter").textContent = zenDraft.isNew
    ? `Draft ${card.key} (click Save to create)`
    : `${card.key} · Created ${timeAgo(card.createdAt)} · Updated ${timeAgo(card.updatedAt)}`;
}

function renderZenWhiteboardsAndTethers(card) {
  const linkedWbs = (state.whiteboards || []).filter((b) => b.taskKey && b.taskKey === card.key);
  const wbBtn = document.getElementById("zenOpenWbBtn");
  if (wbBtn) wbBtn.textContent = linkedWbs.length ? `✎ Whiteboards (${linkedWbs.length})` : "✎ + Linked Whiteboard";

  const list = document.getElementById("zenTethersList");
  const linked = zenDraft.isNew ? [] : state.tethers.filter((t) => t.from === card.id || t.to === card.id);
  list.innerHTML = !linked.length ? `<div style="font-size:12px;color:var(--text-muted)">No manual tethers yet.</div>` : "";
  linked.forEach((t) => {
    const other = getCardById(t.from === card.id ? t.to : t.from);
    if (!other) return;
    const item = document.createElement("div");
    item.className = "zen-tether-item";
    item.innerHTML = `<span>${t.from === card.id ? "→" : "←"} ${escapeHtml(other.title || "Untitled")}</span><span class="zen-tether-rel">${escapeHtml(t.label)}</span>`;
    item.addEventListener("click", () => { bus.focusCardOnDesk(other.id); openZenSheet(other.id); });
    list.appendChild(item);
  });

  const ql = document.getElementById("zenQuickLinkSelect");
  ql.innerHTML = `<option value="">+ Connect to card…</option>` +
    state.cards.filter((c) => c.id !== card.id).map((c) => `<option value="${c.id}">${escapeHtml(c.title || "Untitled")}</option>`).join("");
}

export function bindZenSheetControls() {
  document.getElementById("zenSaveBtn")?.addEventListener("click", saveZenDraft);
  document.getElementById("zenCancelBtn")?.addEventListener("click", () => attemptCloseZenSheet(false));
  document.getElementById("zenCloseBtn")?.addEventListener("click", () => attemptCloseZenSheet(false));

  document.getElementById("zenFocusDeskBtn")?.addEventListener("click", () => { if (!zenDraft?.isNew && state.selectedCardId) bus.focusCardOnDesk(state.selectedCardId); });
  document.getElementById("zenDuplicateBtn")?.addEventListener("click", () => {
    if (!zenDraft) return;
    const clone = JSON.parse(JSON.stringify(zenDraft.card));
    delete clone.id; delete clone.key;
    clone.title = `${clone.title || "Untitled"} (Copy)`;
    openCreateDraft(clone);
  });
  document.getElementById("zenDeleteBtn")?.addEventListener("click", async () => {
    if (!zenDraft) return;
    if (zenDraft.isNew) { attemptCloseZenSheet(true); return; }
    const res = await openAppDialog({ title: "Delete Note?", message: `Delete "${zenDraft.card.title || "Untitled"}"?`, confirmText: "Delete", danger: true });
    if (!res) return;
    const id = zenDraft.card.id;
    state.cards = state.cards.filter((c) => c.id !== id);
    state.tethers = state.tethers.filter((t) => t.from !== id && t.to !== id);
    await attemptCloseZenSheet(true);
    saveState();
    bus.renderAll();
    showToast("Card deleted");
  });

  const bindField = (id, key, transform = (v) => v, ev = "input") => {
    document.getElementById(id)?.addEventListener(ev, (e) => {
      if (!zenDraft) return;
      zenDraft.card[key] = transform(e.target.value);
      markDirty();
    });
  };
  bindField("zenTitleInput", "title");
  bindField("zenBodyInput", "body");
  bindField("zenAttributionInput", "attribution");
  bindField("zenSketchCaption", "body");
  bindField("zenClusterSelect", "clusterId", (v) => v || null, "change");
  bindField("zenStatusSelect", "status", (v) => v, "change");
  bindField("zenWorkspaceSelect", "wsId", (v) => v, "change");
  bindField("zenPrioritySelect", "priority", (v) => v, "change");
  bindField("zenEstMinInput", "estimatedMin", (v) => Math.max(1, parseInt(v, 10) || 25), "change");

  document.querySelectorAll(".zen-min-preset").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!zenDraft) return;
      zenDraft.card.estimatedMin = parseInt(btn.dataset.min, 10) || 25;
      document.getElementById("zenEstMinInput").value = String(zenDraft.card.estimatedMin);
      document.querySelectorAll(".zen-min-preset").forEach((b) => b.classList.toggle("active", b === btn));
      markDirty();
    });
  });
  document.querySelectorAll(".zv-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!zenDraft) return;
      zenDraft.card.vitality = btn.dataset.v;
      document.querySelectorAll(".zv-btn").forEach((b) => b.classList.toggle("active", b === btn));
      markDirty();
    });
  });
  document.querySelectorAll(".acc-dot").forEach((dot) => {
    dot.addEventListener("click", () => {
      if (!zenDraft) return;
      zenDraft.card.accent = dot.dataset.accent;
      document.querySelectorAll(".acc-dot").forEach((d) => d.classList.toggle("active", d === dot));
      markDirty();
    });
  });
  document.getElementById("zenStartFocusBtn")?.addEventListener("click", () => {
    if (!zenDraft) return;
    if (zenDraft.isNew || zenDraft.dirty) saveZenDraft();
    if (zenDraft?.card?.id) bus.startTaskFocus(zenDraft.card.id);
  });
  document.getElementById("zenOpenWbBtn")?.addEventListener("click", () => {
    if (!zenDraft) return;
    if (zenDraft.isNew) saveZenDraft();
    const existing = (state.whiteboards || []).find((b) => b.taskKey === zenDraft.card.key);
    if (existing) {
      state.activeWhiteboardId = existing.id;
      saveState();
      attemptCloseZenSheet(false).then((ok) => { if (ok) bus.setView("whiteboard"); });
    } else {
      openNewBoardModal({ wsId: zenDraft.card.wsId, taskKey: zenDraft.card.key, defaultTitle: `${zenDraft.card.key}: ${zenDraft.card.title || "Plan"}` });
    }
  });
  document.getElementById("zenQuickLinkSelect")?.addEventListener("change", (e) => {
    if (!zenDraft || zenDraft.isNew || !e.target.value) return;
    bus.openTetherModal(zenDraft.card.id, e.target.value, null);
    e.target.value = "";
  });

  bindDraftChecklistAdd(document.getElementById("zenAddCheckBtn"), document.getElementById("zenNewCheckInput"), document.getElementById("zenChecklistItems"), () => zenDraft, markDirty);
  bindAttachmentUpload(document.getElementById("zenAttachInput"), () => zenDraft, () => { markDirty(); renderZenSheet(); });
}
