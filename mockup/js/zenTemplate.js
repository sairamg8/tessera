/** Renders Zen Sidebar inner form shell into #zenSheet to keep index.html strictly <300 lines. */
export function mountZenSheetTemplate() {
  const sheet = document.getElementById("zenSheet");
  if (!sheet || sheet.dataset.mounted === "1") return;
  sheet.dataset.mounted = "1";
  sheet.innerHTML = `
    <div class="zen-drag-handle" id="zenDragHandle"><span></span></div>
    <div class="zen-header">
      <div class="zen-type-cluster">
        <span class="zen-type-pill" id="zenTypePill">Note</span>
        <span class="zen-dirty-pill hidden" id="zenDirtyBadge">Unsaved</span>
        <select id="zenClusterSelect" class="zen-cluster-select"></select>
      </div>
      <div class="zen-header-actions">
        <button class="zen-icon-btn" id="zenFocusDeskBtn" title="Locate on Desk">◎</button>
        <button class="zen-icon-btn" id="zenDuplicateBtn" title="Duplicate Draft">❐</button>
        <button class="zen-icon-btn danger" id="zenDeleteBtn" title="Delete Card">🗑</button>
        <button class="pill-close-btn" id="zenCloseBtn" title="Close">✕</button>
      </div>
    </div>
    <div class="zen-body">
      <div class="zen-vitality-bar" id="zenVitalityBar">
        <button class="zv-btn" data-v="spark">✦ Spark</button>
        <button class="zv-btn" data-v="active">● Active</button>
        <button class="zv-btn" data-v="crystallized">◆ Crystal</button>
        <button class="zv-btn" data-v="patina">◌ Patina</button>
      </div>
      <div class="zen-two-col">
        <label class="zen-field-label">Status
          <select id="zenStatusSelect" class="zen-cluster-select">
            <option value="todo">To Do</option><option value="inprogress">In Progress</option><option value="done">Done</option>
          </select>
        </label>
        <label class="zen-field-label">Workspace<select id="zenWorkspaceSelect" class="zen-cluster-select"></select></label>
      </div>
      <input type="text" id="zenTitleInput" class="zen-title-input" placeholder="Untitled note or task…" />
      <div class="zen-focus-box" id="zenFocusBox">
        <div class="zen-focus-row">
          <label>Priority: <select id="zenPrioritySelect" class="zen-cluster-select"><option value="high">🔴 High</option><option value="medium">🟡 Medium</option><option value="low">🟢 Low</option></select></label>
          <label>Focus: <input type="number" id="zenEstMinInput" class="zen-min-input compact-num" min="1" max="480" value="25" />m</label>
          <button type="button" class="primary-pill-btn" id="zenStartFocusBtn">▶ Focus</button>
        </div>
        <div class="zen-preset-chips">
          <button type="button" class="river-mini-btn zen-min-preset" data-min="15">15m</button>
          <button type="button" class="river-mini-btn zen-min-preset" data-min="25">25m</button>
          <button type="button" class="river-mini-btn zen-min-preset" data-min="45">45m</button>
          <button type="button" class="river-mini-btn zen-min-preset" data-min="60">60m</button>
          <button type="button" class="river-mini-btn" id="zenOpenWbBtn">✎ Whiteboard</button>
        </div>
        <div class="zen-focus-stats" id="zenFocusStats">0m logged</div>
      </div>
      <div class="zen-accent-row">
        <span class="zen-label">Card Tint:</span>
        <div class="accent-dots" id="zenAccentDots">
          <button class="acc-dot" data-accent="default"></button><button class="acc-dot" data-accent="amber"></button>
          <button class="acc-dot" data-accent="emerald"></button><button class="acc-dot" data-accent="sky"></button>
          <button class="acc-dot" data-accent="rose"></button><button class="acc-dot" data-accent="violet"></button>
        </div>
      </div>
      <div id="zenTextEditorWrap" class="zen-section">
        <textarea id="zenBodyInput" class="zen-body-input" rows="7" placeholder="Write freely…"></textarea>
        <input type="text" id="zenAttributionInput" class="zen-attr-input hidden" placeholder="— Source or Author" />
      </div>
      <div id="zenChecklistEditorWrap" class="zen-section hidden">
        <div class="zen-checklist-items" id="zenChecklistItems"></div>
        <div class="zen-add-check-row"><input type="text" id="zenNewCheckInput" placeholder="Add checklist step…" /><button type="button" id="zenAddCheckBtn">Add</button></div>
      </div>
      <div id="zenSketchNoticeWrap" class="zen-section hidden">
        <div class="zen-sketch-preview"><img id="zenSketchPreviewImg" alt="Sketch preview" /><textarea id="zenSketchCaption" rows="3" placeholder="Sketch caption…"></textarea></div>
      </div>
      <div class="zen-section">
        <div class="zen-subhead">Tags</div>
        <div class="tag-composer-box" id="zenTagComposer"></div>
        <div class="tag-suggestions-row" id="zenTagSuggestions"></div>
      </div>
      <div class="zen-section">
        <div class="zen-subhead-row">
          <span class="zen-subhead">Attachments (click file to view)</span>
          <label class="river-mini-btn" style="cursor:pointer">+ Upload File<input type="file" id="zenAttachInput" multiple class="hidden" /></label>
        </div>
        <div class="zen-attach-list" id="zenAttachList"></div>
      </div>
      <div class="zen-section">
        <div class="zen-subhead-row"><span class="zen-subhead">Synapse Tethers</span><select id="zenQuickLinkSelect" class="zen-link-select"><option value="">+ Connect…</option></select></div>
        <div class="zen-tethers-list" id="zenTethersList"></div>
      </div>
      <div class="zen-meta-footer" id="zenMetaFooter"></div>
    </div>
    <div class="zen-save-footer">
      <button type="button" class="pill-btn" id="zenCancelBtn">Cancel</button>
      <div class="spacer"></div>
      <button type="button" class="primary-pill-btn" id="zenSaveBtn">Save Changes</button>
    </div>
  `;
}
