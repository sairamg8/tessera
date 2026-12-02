/** Android Material You Deck View & Mobile Quick-Capture Sheet. */
import { bus, escapeHtml, formatTime, showToast, timeAgo, uid } from "./dom.js";
import { getFilteredCards } from "./filters.js";
import { commitNewCard, saveState, state } from "./state.js";

let selectedAndroidType = "note";

export function renderAndroidDeck() {
  const wrap = document.getElementById("androidDeckWrap");
  if (!wrap) return;
  const cards = [...getFilteredCards()].sort((a, b) => b.updatedAt - a.updatedAt);
  const sparkCount = state.cards.filter((c) => c.vitality === "spark").length;
  const crystalCount = state.cards.filter((c) => c.vitality === "crystallized").length;
  wrap.innerHTML = `
    <div class="android-pulse-banner">
      <h2>Today's Thoughtscape</h2>
      <p>${sparkCount} fresh sparks · ${crystalCount} crystallized · ${state.tethers.length} tethers</p>
    </div>
    <div class="android-chips-row">
      ${["all", "spark", "active", "crystallized", "patina"].map((v) =>
        `<button class="android-chip ${state.vitalityFilter === v ? "active" : ""}" data-av="${v}">${v === "all" ? "All Cards" : v.charAt(0).toUpperCase() + v.slice(1)}</button>`
      ).join("")}
    </div>
    <div class="android-card-stack" id="androidCardStack"></div>`;

  wrap.querySelectorAll(".android-chip").forEach((ch) => {
    ch.addEventListener("click", () => { state.vitalityFilter = ch.dataset.av; saveState(); bus.renderAll(); });
  });

  const stack = document.getElementById("androidCardStack");
  cards.forEach((card) => {
    const el = document.createElement("div");
    el.className = "android-deck-card";
    el.style.borderLeft = `4px solid var(--${card.vitality === "crystallized" ? "crystal" : card.vitality})`;
    let bodyHtml = "";
    if (card.type === "checklist") bodyHtml = `<div class="card-body">${(card.items || []).filter((i) => i.done).length}/${(card.items || []).length} tasks completed</div>`;
    else if (card.type === "sketch" && card.sketchDataUrl) bodyHtml = `<img src="${card.sketchDataUrl}" alt="Sketch" style="width:100%;border-radius:10px" />`;
    else if (card.type === "timer") bodyHtml = `<div style="font-family:var(--font-mono);font-size:20px;font-weight:600" data-timer-id="${card.id}">${formatTime(card.timerRemaining ?? 1500)}</div>`;
    else bodyHtml = `<div class="card-body">${escapeHtml((card.body || "").slice(0, 140))}</div>`;
    el.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center"><span class="vitality-badge ${card.vitality}">${card.vitality}</span><span class="card-type-tag">${escapeHtml(card.type)} · ${timeAgo(card.updatedAt)}</span></div><div class="card-title">${escapeHtml(card.title || "Untitled")}</div>${bodyHtml}`;
    el.addEventListener("click", () => bus.openZenSheet(card.id));
    stack.appendChild(el);
  });
}

export function bindAndroidCapture() {
  const modal = document.getElementById("androidCaptureModal");
  document.getElementById("androidFab")?.addEventListener("click", () => { modal?.classList.remove("hidden"); document.getElementById("acTitle")?.focus(); });
  document.getElementById("acCancelBtn")?.addEventListener("click", () => modal?.classList.add("hidden"));
  document.querySelectorAll(".ac-type").forEach((b) => {
    b.addEventListener("click", () => {
      selectedAndroidType = b.dataset.type;
      document.querySelectorAll(".ac-type").forEach((x) => x.classList.toggle("active", x === b));
    });
  });
  document.getElementById("acSaveBtn")?.addEventListener("click", () => {
    const title = document.getElementById("acTitle").value.trim();
    const body = document.getElementById("acBody").value.trim();
    const payload = { type: selectedAndroidType, title: title || "Mobile Spark", body };
    if (selectedAndroidType === "checklist") {
      payload.items = (body ? body.split("\n") : ["First item"]).map((line) => ({ id: uid("i"), text: line.trim(), done: false }));
      payload.body = "";
    } else if (selectedAndroidType === "timer") {
      payload.timerDuration = 1500; payload.timerRemaining = 1500; payload.timerRunning = false;
    }
    commitNewCard(payload);
    document.getElementById("acTitle").value = "";
    document.getElementById("acBody").value = "";
    modal?.classList.add("hidden");
    showToast("Saved card to Thoughtscape");
  });
}
