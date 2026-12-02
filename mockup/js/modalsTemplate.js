/** Dynamically mounts all shared modal dialogs into #modalRoot to keep index.html clean and <300 lines. */
export function mountModals() {
  const root = document.getElementById("modalRoot");
  if (!root || root.dataset.mounted === "1") return;
  root.dataset.mounted = "1";
  root.innerHTML = `
    <div class="modal-backdrop hidden" id="androidCaptureModal">
      <div class="android-capture-sheet">
        <div class="zen-drag-handle"><span></span></div>
        <h3>Capture to Tessera</h3>
        <div class="android-type-grid">
          <button class="ac-type active" data-type="note">📝 Note</button>
          <button class="ac-type" data-type="checklist">☑ Checklist</button>
          <button class="ac-type" data-type="quote">❝ Quote</button>
          <button class="ac-type" data-type="code">&lt;/&gt; Code</button>
          <button class="ac-type" data-type="sketch">✎ Sketch</button>
          <button class="ac-type" data-type="timer">⏱ Timer</button>
        </div>
        <input type="text" id="acTitle" placeholder="Title (optional)…" />
        <textarea id="acBody" rows="4" placeholder="What's sparking right now?"></textarea>
        <div class="ac-actions">
          <button class="ac-cancel" id="acCancelBtn">Cancel</button>
          <button class="ac-save" id="acSaveBtn">Drop Card</button>
        </div>
      </div>
    </div>

    <div class="modal-backdrop hidden" id="cmdModal">
      <div class="cmd-palette">
        <div class="cmd-input-row">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
          <input type="text" id="cmdInput" placeholder="Search notes, switch views, or run a command…" autocomplete="off" />
          <kbd>ESC</kbd>
        </div>
        <div class="cmd-results" id="cmdResults"></div>
      </div>
    </div>

    <div class="modal-backdrop hidden" id="tetherModal">
      <div class="tether-dialog">
        <h4>Label Synapse Tether</h4>
        <p class="tether-pair-preview" id="tetherPairPreview"></p>
        <div class="tether-presets">
          <button type="button" data-label="inspires">inspires</button>
          <button type="button" data-label="builds on">builds on</button>
          <button type="button" data-label="contradicts">contradicts</button>
          <button type="button" data-label="blocks">blocks</button>
          <button type="button" data-label="evidence">evidence</button>
        </div>
        <input type="text" id="tetherLabelInput" placeholder="Custom relationship label…" />
        <div class="tether-dialog-actions">
          <button type="button" class="danger-item hidden" id="deleteTetherBtn">Unlink</button>
          <div class="spacer"></div>
          <button type="button" id="cancelTetherBtn">Cancel</button>
          <button type="button" class="primary-btn" id="saveTetherBtn">Save Link</button>
        </div>
      </div>
    </div>

    <div class="modal-backdrop hidden" id="appDialogModal">
      <div class="tether-dialog app-dialog-card">
        <h4 id="appDialogTitle">Dialog</h4>
        <p class="tether-pair-preview" id="appDialogMessage"></p>
        <input type="text" id="appDialogInput" class="hidden" autocomplete="off" />
        <div class="app-dialog-extra hidden" id="appDialogExtra">
          <label>Priority:
            <select id="appDialogPriority" class="zen-cluster-select">
              <option value="medium">🟡 Medium</option>
              <option value="high">🔴 High</option>
              <option value="low">🟢 Low</option>
            </select>
          </label>
          <label>Focus (min): <input type="number" id="appDialogMinutes" class="zen-min-input compact-num" min="1" max="480" value="25" /></label>
        </div>
        <div class="tether-dialog-actions">
          <div class="spacer"></div>
          <button type="button" id="appDialogCancelBtn">Cancel</button>
          <button type="button" class="primary-btn" id="appDialogConfirmBtn">Confirm</button>
        </div>
      </div>
    </div>

    <div class="modal-backdrop hidden" id="driveSyncModal">
      <div class="tether-dialog app-dialog-card">
        <h4>☁ Google Drive OAuth Sync</h4>
        <p class="tether-pair-preview" id="driveSyncStatusText">Upgraded from FlexPomo: 1-Click GIS Popup (Web) &amp; PKCE Browser Loopback (Desktop) replace manual Device Code typing; Device Code remains only as headless fallback.</p>
        <div class="zen-focus-box">
          <div class="zen-focus-row">
            <span>Account: <strong id="driveAccountLabel">Not connected</strong></span>
            <span class="jira-time-pill" id="driveBadgeLabel">Offline</span>
          </div>
          <div class="zen-focus-stats" id="driveLastSyncLabel">Last synced: Never</div>
          <label style="display:flex;align-items:center;gap:6px;font-size:11.5px;margin-top:2px">
            <input type="checkbox" id="driveDeviceFallbackCheck" />
            <span>Use FlexPomo Device Code fallback (google.com/device)</span>
          </label>
        </div>
        <label class="zen-field-label">Conflict Policy:
          <select id="driveConflictPolicy" class="zen-cluster-select">
            <option value="auto">Automatic Safe-Merge → Manual Ask on Collision (Default)</option>
            <option value="copy">Auto-Keep Both (Conflict Copy)</option>
            <option value="lww">Latest Timestamp Wins (updatedAt)</option>
          </select>
        </label>
        <div class="tether-dialog-actions">
          <button type="button" id="driveConnectBtn">1-Click Google Sign-In</button>
          <button type="button" id="driveTestConflictBtn">Simulate Merge Collision</button>
          <div class="spacer"></div>
          <button type="button" id="driveCloseBtn">Close</button>
          <button type="button" class="primary-btn" id="driveSyncNowBtn">Sync Now</button>
        </div>
      </div>
    </div>

    <div class="modal-backdrop hidden" id="toneModal">
      <div class="tether-dialog app-dialog-card">
        <h4>🔔 Completion Tones &amp; Overtime</h4>
        <label class="zen-field-label">Completion Sound Preset:
          <select id="tonePresetSelect" class="zen-cluster-select">
            <option value="chime">Harmonic Chime (Default)</option>
            <option value="bell">Crystal Bell (880 Hz)</option>
            <option value="sine">Soft Sine (528 Hz)</option>
            <option value="gong">Deep Focus Gong (220 Hz)</option>
            <option value="custom">Custom Uploaded Audio</option>
          </select>
        </label>
        <div class="zen-focus-row">
          <label class="river-mini-btn" style="cursor:pointer">Upload .mp3 / .wav / .ogg<input type="file" id="toneCustomFile" accept="audio/*" class="hidden" /></label>
          <span class="card-type-tag" id="toneCustomName">No custom file</span>
        </div>
        <label style="display:flex;align-items:center;gap:6px;font-size:12px">
          <input type="checkbox" id="overtimeNudgeCheck" />
          <span>Gentle chime every 15m of overtime (off = silent count-up)</span>
        </label>
        <div class="tether-dialog-actions">
          <button type="button" id="tonePreviewBtn">▶ Preview</button>
          <div class="spacer"></div>
          <button type="button" class="primary-btn" id="toneCloseBtn">Done</button>
        </div>
      </div>
    </div>

    <div class="modal-backdrop hidden" id="conflictModal">
      <div class="tether-dialog" style="width:min(540px,100%)">
        <h4>⚠ True Merge Conflict Detected</h4>
        <p class="tether-pair-preview" id="conflictDesc">Safe fields auto-merged, but the same field collided across devices. Choose which edit to keep:</p>
        <div class="conflict-compare-grid">
          <div class="conflict-pane"><div class="popover-section-label">This Device (Local)</div><strong id="conflictLocalTitle"></strong><p id="conflictLocalBody"></p></div>
          <div class="conflict-pane"><div class="popover-section-label">Cloud (Remote)</div><strong id="conflictRemoteTitle"></strong><p id="conflictRemoteBody"></p></div>
        </div>
        <div class="tether-dialog-actions">
          <button type="button" id="conflictKeepLocalBtn">Keep Local</button>
          <button type="button" id="conflictKeepRemoteBtn">Keep Remote</button>
          <div class="spacer"></div>
          <button type="button" class="primary-btn" id="conflictKeepBothBtn">Keep Both (Copy)</button>
        </div>
      </div>
    </div>

    <div class="modal-backdrop hidden" id="attachPreviewModal">
      <div class="tether-dialog attach-preview-card">
        <div class="zen-subhead-row">
          <h4 id="attachPreviewTitle">Attachment Preview</h4>
          <button type="button" class="pill-close-btn" id="attachPreviewCloseX" title="Close">✕</button>
        </div>
        <div class="attach-preview-stage" id="attachPreviewStage"></div>
        <div class="tether-dialog-actions">
          <a id="attachDownloadLink" class="primary-btn" download>Download</a>
          <div class="spacer"></div>
          <button type="button" id="attachPreviewCloseBtn">Close</button>
        </div>
      </div>
    </div>

    <div class="modal-backdrop hidden" id="newBoardModal">
      <div class="tether-dialog app-dialog-card">
        <h4>Create Whiteboard</h4>
        <label class="zen-field-label">Board Title
          <input type="text" id="nbTitleInput" placeholder="e.g. Auth Sequence Architecture…" />
        </label>
        <label class="zen-field-label">Workspace
          <select id="nbWorkspaceSelect" class="zen-cluster-select"></select>
        </label>
        <div class="zen-field-label">Association Mode
          <div class="nb-mode-grid" id="nbModeGrid">
            <button type="button" class="nb-mode-btn active" data-nbmode="standalone">Standalone Board</button>
            <button type="button" class="nb-mode-btn" data-nbmode="existing">Link Existing Task</button>
            <button type="button" class="nb-mode-btn" data-nbmode="new_task">+ New Task &amp; Link</button>
          </div>
        </div>
        <label class="zen-field-label hidden" id="nbExistingTaskWrap">Select Task Folder
          <select id="nbExistingTaskSelect" class="zen-cluster-select"></select>
        </label>
        <div class="zen-focus-box hidden" id="nbNewTaskWrap">
          <div class="zen-two-col">
            <label class="zen-field-label">Task Priority
              <select id="nbTaskPriority" class="zen-cluster-select">
                <option value="medium">🟡 Medium</option><option value="high">🔴 High</option><option value="low">🟢 Low</option>
              </select>
            </label>
            <label class="zen-field-label">Focus Estimate (m)
              <input type="number" id="nbTaskMinutes" class="zen-min-input compact-num" min="1" max="480" value="25" />
            </label>
          </div>
        </div>
        <div class="tether-dialog-actions">
          <div class="spacer"></div>
          <button type="button" id="nbCancelBtn">Cancel</button>
          <button type="button" class="primary-btn" id="nbCreateBtn">Create Whiteboard</button>
        </div>
      </div>
    </div>
  `;
}
