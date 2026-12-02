/** Shared Dialog Controllers: AppDialog, Tether Picker, Attachment Viewer & New Board Wizard. */
import { bus, escapeHtml, showToast, uid } from "./dom.js";
import { commitNewCard, getCardById, saveState, state } from "./state.js";

let pendingTether = null;

export function openAppDialog(opts) {
  return new Promise((resolve) => {
    const modal = document.getElementById("appDialogModal");
    const titleEl = document.getElementById("appDialogTitle");
    const msgEl = document.getElementById("appDialogMessage");
    const inpEl = document.getElementById("appDialogInput");
    const extraEl = document.getElementById("appDialogExtra");
    const prioEl = document.getElementById("appDialogPriority");
    const minEl = document.getElementById("appDialogMinutes");
    const cancelBtn = document.getElementById("appDialogCancelBtn");
    const confirmBtn = document.getElementById("appDialogConfirmBtn");

    titleEl.textContent = opts.title || "Confirm";
    msgEl.textContent = opts.message || "";
    msgEl.classList.toggle("hidden", !opts.message);
    const hasInput = Boolean(opts.hasInput);
    inpEl.classList.toggle("hidden", !hasInput);
    inpEl.type = opts.inputType || "text";
    inpEl.placeholder = opts.placeholder || "";
    inpEl.value = opts.defaultValue ?? "";
    const showExtra = Boolean(opts.showTaskExtras);
    extraEl.classList.toggle("hidden", !showExtra);
    if (showExtra) {
      prioEl.value = opts.defaultPriority || "medium";
      minEl.value = String(opts.defaultMinutes || 25);
    }
    confirmBtn.textContent = opts.confirmText || "Confirm";
    confirmBtn.classList.toggle("danger-item", Boolean(opts.danger));
    cancelBtn.classList.toggle("hidden", Boolean(opts.hideCancel));
    modal.classList.remove("hidden");
    setTimeout(() => (hasInput ? (inpEl.focus(), inpEl.select()) : confirmBtn.focus()), 20);

    const cleanup = (res) => {
      modal.classList.add("hidden");
      confirmBtn.removeEventListener("click", onConfirm);
      cancelBtn.removeEventListener("click", onCancel);
      inpEl.removeEventListener("keydown", onKey);
      modal.removeEventListener("click", onBackdrop);
      resolve(res);
    };
    const onConfirm = () => cleanup(hasInput
      ? { confirmed: true, value: inpEl.value, priority: prioEl.value, minutes: Math.max(1, parseInt(minEl.value, 10) || 25) }
      : { confirmed: true });
    const onCancel = () => cleanup(null);
    const onBackdrop = (e) => { if (e.target === modal) cleanup(null); };
    const onKey = (e) => {
      if (e.key === "Enter") { e.preventDefault(); onConfirm(); }
      if (e.key === "Escape") { e.preventDefault(); onCancel(); }
    };
    confirmBtn.addEventListener("click", onConfirm);
    cancelBtn.addEventListener("click", onCancel);
    inpEl.addEventListener("keydown", onKey);
    modal.addEventListener("click", onBackdrop);
  });
}

export function openTetherModal(fromId, toId, existingTether) {
  const a = getCardById(fromId);
  const b = getCardById(toId);
  if (!a || !b) return;
  pendingTether = { fromId, toId, existingTether };
  document.getElementById("tetherPairPreview").textContent = `"${a.title || "Untitled"}"  →  "${b.title || "Untitled"}"`;
  const inp = document.getElementById("tetherLabelInput");
  inp.value = existingTether ? existingTether.label : "inspires";
  document.getElementById("deleteTetherBtn").classList.toggle("hidden", !existingTether);
  document.getElementById("tetherModal").classList.remove("hidden");
  inp.focus();
}

export function openAttachPreviewModal(att) {
  if (!att) return;
  const modal = document.getElementById("attachPreviewModal");
  const title = document.getElementById("attachPreviewTitle");
  const stage = document.getElementById("attachPreviewStage");
  const dl = document.getElementById("attachDownloadLink");
  title.textContent = att.name || "Attachment";
  const mime = String(att.type || "");
  stage.innerHTML = "";

  if (!att.dataUrl) {
    dl.classList.add("hidden");
    stage.innerHTML = `<p class="tether-pair-preview"><strong>${escapeHtml(att.name)}</strong> (${Math.round((att.size || 0) / 1024)} KB) — Preview exceeds 1.5 MB browser localStorage demo quota. Stored as metadata reference.</p>`;
  } else {
    dl.classList.remove("hidden");
    dl.href = att.dataUrl;
    dl.download = att.name || "attachment";
    if (mime.startsWith("image/")) {
      stage.innerHTML = `<img src="${att.dataUrl}" alt="${escapeHtml(att.name)}" />`;
    } else if (mime === "application/pdf" || /\.pdf$/i.test(att.name || "")) {
      stage.innerHTML = `<iframe src="${att.dataUrl}" title="${escapeHtml(att.name)}"></iframe>`;
    } else if (mime.startsWith("text/") || /\.(md|txt|json|js|ts|css|html|csv|log)$/i.test(att.name || "")) {
      try {
        const b64 = att.dataUrl.split(",")[1] || "";
        const text = new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));
        const pre = document.createElement("pre");
        pre.textContent = text;
        stage.appendChild(pre);
      } catch (_) {
        stage.innerHTML = `<p class="tether-pair-preview">Ready for download (${escapeHtml(mime || "file")}).</p>`;
      }
    } else {
      stage.innerHTML = `<p class="tether-pair-preview"><strong>${escapeHtml(att.name)}</strong> (${escapeHtml(mime || "binary")}) — Click Download below to open locally.</p>`;
    }
  }
  modal.classList.remove("hidden");
}

export function openNewBoardModal(preset = {}) {
  const modal = document.getElementById("newBoardModal");
  const titleInp = document.getElementById("nbTitleInput");
  const wsSel = document.getElementById("nbWorkspaceSelect");
  const taskSel = document.getElementById("nbExistingTaskSelect");
  wsSel.innerHTML = (state.workspaces || []).map((w) => `<option value="${w.id}">${escapeHtml(w.icon)} ${escapeHtml(w.name)}</option>`).join("");
  wsSel.value = preset.wsId || (state.activeWorkspaceId !== "all" ? state.activeWorkspaceId : (state.workspaces?.[0]?.id || "ws_eng"));
  taskSel.innerHTML = state.cards.map((c) => `<option value="${c.key}">${escapeHtml(c.key)} · ${escapeHtml(c.title || "Untitled")}</option>`).join("");
  if (preset.taskKey) taskSel.value = preset.taskKey;
  titleInp.value = preset.defaultTitle || "";
  const mode = preset.taskKey ? "existing" : "standalone";
  setNewBoardMode(mode);
  modal.classList.remove("hidden");
  setTimeout(() => titleInp.focus(), 20);
}

function setNewBoardMode(mode) {
  document.querySelectorAll("#nbModeGrid .nb-mode-btn").forEach((b) => b.classList.toggle("active", b.dataset.nbmode === mode));
  document.getElementById("nbExistingTaskWrap")?.classList.toggle("hidden", mode !== "existing");
  document.getElementById("nbNewTaskWrap")?.classList.toggle("hidden", mode !== "new_task");
}

export function bindSharedDialogs() {
  document.querySelectorAll(".tether-presets button").forEach((b) => {
    b.addEventListener("click", () => { document.getElementById("tetherLabelInput").value = b.dataset.label; });
  });
  document.getElementById("cancelTetherBtn")?.addEventListener("click", () => {
    document.getElementById("tetherModal").classList.add("hidden");
    pendingTether = null;
  });
  document.getElementById("saveTetherBtn")?.addEventListener("click", () => {
    if (!pendingTether) return;
    const label = document.getElementById("tetherLabelInput").value.trim() || "linked";
    if (pendingTether.existingTether) pendingTether.existingTether.label = label;
    else state.tethers.push({ id: uid("t"), from: pendingTether.fromId, to: pendingTether.toId, label });
    document.getElementById("tetherModal").classList.add("hidden");
    pendingTether = null;
    saveState();
    bus.renderAll();
  });
  document.getElementById("deleteTetherBtn")?.addEventListener("click", () => {
    if (!pendingTether?.existingTether) return;
    state.tethers = state.tethers.filter((t) => t.id !== pendingTether.existingTether.id);
    document.getElementById("tetherModal").classList.add("hidden");
    pendingTether = null;
    saveState();
    bus.renderAll();
  });

  const closeAttach = () => document.getElementById("attachPreviewModal")?.classList.add("hidden");
  document.getElementById("attachPreviewCloseX")?.addEventListener("click", closeAttach);
  document.getElementById("attachPreviewCloseBtn")?.addEventListener("click", closeAttach);

  document.querySelectorAll("#nbModeGrid .nb-mode-btn").forEach((b) => {
    b.addEventListener("click", () => setNewBoardMode(b.dataset.nbmode));
  });
  document.getElementById("nbCancelBtn")?.addEventListener("click", () => document.getElementById("newBoardModal")?.classList.add("hidden"));
  document.getElementById("nbCreateBtn")?.addEventListener("click", () => {
    const title = document.getElementById("nbTitleInput").value.trim();
    if (!title) { document.getElementById("nbTitleInput").focus(); return; }
    const wsId = document.getElementById("nbWorkspaceSelect").value;
    const mode = document.querySelector("#nbModeGrid .nb-mode-btn.active")?.dataset.nbmode || "standalone";
    let taskKey = null;
    if (mode === "existing") {
      taskKey = document.getElementById("nbExistingTaskSelect").value || null;
    } else if (mode === "new_task") {
      const card = commitNewCard({
        type: "note",
        wsId,
        title,
        status: "todo",
        vitality: "spark",
        priority: document.getElementById("nbTaskPriority").value,
        estimatedMin: Math.max(1, parseInt(document.getElementById("nbTaskMinutes").value, 10) || 25),
        tags: ["whiteboard"]
      });
      taskKey = card.key;
    }
    const board = { id: uid("wb"), title, wsId, taskKey, scene: { elements: [], appState: {} } };
    state.whiteboards = state.whiteboards || [];
    state.whiteboards.push(board);
    state.activeWhiteboardId = board.id;
    if (state.wbCollapsedFolders) state.wbCollapsedFolders[wsId] = false;
    document.getElementById("newBoardModal").classList.add("hidden");
    saveState();
    bus.renderAll();
    showToast(taskKey ? `Linked board to ${taskKey}` : `Created standalone board "${title}"`);
  });
}
