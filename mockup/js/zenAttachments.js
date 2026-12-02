/** Zen Sidebar Attachment Uploader, List Renderer & Preview Launcher. */
import { bus, escapeHtml, showToast, uid } from "./dom.js";

export function renderDraftAttachments(listEl, draftCard, onDirty) {
  if (!listEl) return;
  const files = draftCard.attachments || [];
  listEl.innerHTML = "";
  if (!files.length) {
    listEl.innerHTML = `<div style="font-size:12px;color:var(--text-muted)">No attached files yet. Upload images, PDFs, or notes to preview here.</div>`;
    return;
  }

  files.forEach((f, idx) => {
    const item = document.createElement("div");
    item.className = "zen-attach-item";
    item.title = "Click to view / download attachment";
    const kb = f.size ? `${Math.max(1, Math.round(f.size / 1024))} KB` : "File";
    const isImg = f.dataUrl && String(f.type || "").startsWith("image/");
    const thumbHtml = isImg
      ? `<img class="zen-attach-thumb" src="${f.dataUrl}" alt="${escapeHtml(f.name)}" />`
      : `<span class="card-type-tag">${/\.pdf$/i.test(f.name || "") ? "PDF" : "📎"}</span>`;

    item.innerHTML = `
      <div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1">
        ${thumbHtml}
        <span class="zen-attach-name">${escapeHtml(f.name)}</span>
        <span class="card-type-tag">${kb}</span>
      </div>
      <button type="button" class="pill-close-btn" title="Remove Attachment">✕</button>`;

    item.addEventListener("click", (e) => {
      if (e.target.closest(".pill-close-btn")) return;
      bus.openAttachPreviewModal(f);
    });
    item.querySelector(".pill-close-btn").addEventListener("click", (e) => {
      e.stopPropagation();
      draftCard.attachments.splice(idx, 1);
      onDirty();
      renderDraftAttachments(listEl, draftCard, onDirty);
    });
    listEl.appendChild(item);
  });
}

export function bindAttachmentUpload(inputEl, getDraft, onUpdate) {
  if (!inputEl) return;
  inputEl.addEventListener("change", (e) => {
    const draft = getDraft();
    const files = Array.from(e.target.files || []);
    if (!draft || !files.length) return;
    draft.card.attachments = draft.card.attachments || [];
    let pending = files.length;
    files.forEach((f) => {
      const reader = new FileReader();
      reader.onload = () => {
        draft.card.attachments.push({
          id: uid("att"),
          name: f.name,
          size: f.size,
          type: f.type,
          dataUrl: f.size <= 1500000 ? String(reader.result || "") : null
        });
        pending -= 1;
        if (pending === 0) {
          onUpdate();
          showToast(`Attached ${files.length} file(s) — click Save to keep`);
        }
      };
      reader.readAsDataURL(f);
    });
    e.target.value = "";
  });
}
