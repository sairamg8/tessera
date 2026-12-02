/** Interactive Tag Pill Composer (Chips + Autocomplete Suggestions) & Draft Checklist Editor. */
import { escapeHtml, uid } from "./dom.js";
import { collectWorkspaceTags } from "./filters.js";

export function renderTagComposer(containerEl, suggestEl, draftCard, onDirty) {
  if (!containerEl) return;
  draftCard.tags = draftCard.tags || [];
  containerEl.innerHTML = "";

  draftCard.tags.forEach((tag, idx) => {
    const chip = document.createElement("span");
    chip.className = "zen-tag-chip";
    chip.innerHTML = `<span>#${escapeHtml(tag)}</span><button type="button" class="pill-close-btn" title="Remove tag">✕</button>`;
    chip.querySelector(".pill-close-btn").addEventListener("click", (e) => {
      e.stopPropagation();
      draftCard.tags.splice(idx, 1);
      onDirty();
      renderTagComposer(containerEl, suggestEl, draftCard, onDirty);
    });
    containerEl.appendChild(chip);
  });

  const inp = document.createElement("input");
  inp.type = "text";
  inp.id = "zenTagInlineInput";
  inp.className = "tag-inline-input";
  inp.placeholder = draftCard.tags.length ? "Add tag…" : "Type tag + Enter (or click below)…";

  const addTag = (raw) => {
    const clean = String(raw || "").trim().replace(/^#+/, "").toLowerCase();
    if (!clean || draftCard.tags.includes(clean)) return;
    draftCard.tags.push(clean);
    onDirty();
    renderTagComposer(containerEl, suggestEl, draftCard, onDirty);
    document.getElementById("zenTagInlineInput")?.focus();
  };

  inp.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      addTag(inp.value);
    } else if (e.key === "Backspace" && !inp.value && draftCard.tags.length) {
      draftCard.tags.pop();
      onDirty();
      renderTagComposer(containerEl, suggestEl, draftCard, onDirty);
      document.getElementById("zenTagInlineInput")?.focus();
    }
  });
  inp.addEventListener("blur", () => { if (inp.value.trim()) addTag(inp.value); });
  containerEl.appendChild(inp);
  containerEl.onclick = () => inp.focus();

  if (suggestEl) {
    const existing = new Set(draftCard.tags);
    const pool = collectWorkspaceTags().filter((t) => !existing.has(t)).slice(0, 8);
    suggestEl.innerHTML = "";
    pool.forEach((t) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "tag-suggest-btn";
      btn.textContent = `+ #${t}`;
      btn.addEventListener("click", () => addTag(t));
      suggestEl.appendChild(btn);
    });
  }
}

export function renderDraftChecklist(listEl, draftCard, onDirty) {
  if (!listEl) return;
  listEl.innerHTML = "";
  (draftCard.items || []).forEach((item, idx) => {
    const row = document.createElement("div");
    row.className = "zen-check-item";
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = !!item.done;
    cb.addEventListener("change", () => { item.done = cb.checked; onDirty(); });
    const inp = document.createElement("input");
    inp.type = "text";
    inp.value = item.text;
    inp.addEventListener("input", () => { item.text = inp.value; onDirty(); });
    const del = document.createElement("button");
    del.type = "button";
    del.className = "pill-close-btn";
    del.textContent = "✕";
    del.addEventListener("click", () => {
      draftCard.items.splice(idx, 1);
      onDirty();
      renderDraftChecklist(listEl, draftCard, onDirty);
    });
    row.append(cb, inp, del);
    listEl.appendChild(row);
  });
}

export function bindDraftChecklistAdd(btnEl, inputEl, listEl, getDraft, onDirty) {
  btnEl?.addEventListener("click", () => {
    const draft = getDraft();
    const val = inputEl?.value.trim();
    if (!draft || !val) return;
    draft.card.items = draft.card.items || [];
    draft.card.items.push({ id: uid("i"), text: val, done: false });
    inputEl.value = "";
    onDirty();
    renderDraftChecklist(listEl, draft.card, onDirty);
  });
}
