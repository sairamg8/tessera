export function DocsView() {
  return (
    <div className="scroll-view">
      <div className="view-shell" style={{ maxWidth: 1080 }}>
        <div className="pagination-bar" style={{ padding: "16px 20px" }}>
          <div>
            <h2 className="view-title" style={{ fontSize: "var(--text-headline)" }}>Tessera Flow — Architecture, Workflows &amp; Feature Map</h2>
            <span style={{ fontSize: "var(--text-meta)", color: "var(--text-secondary)" }}>
              Single-store workspace across Web (TypeScript + React), Desktop (Phase 2 Tauri v2), and Android (Phase 3 Kotlin)
            </span>
          </div>
          <span className="vitality-pill crystallized">Option B Core</span>
        </div>

        <div className="docs-grid">
          <article className="docs-card">
            <h3>1. Seven Lenses &amp; Explicit Draft Save</h3>
            <ul>
              <li><strong>Table &amp; Board:</strong> Jira triage, To Do / In Progress / Done + custom Board tabs &amp; columns.</li>
              <li><strong>Safe Editing:</strong> Creating or editing notes holds a local draft in Zen Sidebar — changes only commit when you click <strong>Save</strong> (<code>Ctrl/Cmd+S</code>).</li>
              <li><strong>Tag Composer &amp; File Viewer:</strong> Interactive pill chips with workspace suggestions, plus built-in preview/download for attached Images, PDFs &amp; Text files.</li>
            </ul>
          </article>

          <article className="docs-card">
            <h3>2. Real Excalidraw &amp; Task Folders</h3>
            <ul>
              <li><strong>MIT Excalidraw:</strong> Full <code>@excalidraw/excalidraw</code> editor backed by your cloned MIT source in <code>vendor/excalidraw/</code>.</li>
              <li><strong>Task-Grouped Tree:</strong> Multiple diagrams group neatly under their parent <code>TES-X</code> Task folder, alongside standalone freeform boards.</li>
              <li><strong>Smart Board Wizard:</strong> Choose whether a new board is purely standalone Diagramming, attached to an existing Task, or spawns a linked Task.</li>
            </ul>
          </article>

          <article className="docs-card">
            <h3>3. FlexPomo Focus &amp; Overtime</h3>
            <ul>
              <li><strong>Single-Task Lock:</strong> Switching tasks confirms &amp; banks elapsed minutes automatically into your River session ledger.</li>
              <li><strong>Overtime Mode:</strong> Plays your chosen chime/custom tone <strong>once</strong> at <code>00:00</code>, then counts up cleanly as <code>+MM:SS OT</code>. Extend to add time to both the timer and task estimate, continue in overtime, or complete the task.</li>
            </ul>
          </article>

          <article className="docs-card">
            <h3>4. Improved OAuth &amp; Auto-Merge Sync</h3>
            <ul>
              <li><strong>1-Click Google Sign-In:</strong> Upgrades FlexPomo&apos;s manual Device Code with 1-Click OAuth (Web) &amp; PKCE Loopback (Desktop), keeping Device Code as fallback.</li>
              <li><strong>Default Automatic Merge:</strong> Non-colliding fields merge silently across devices; the manual Conflict Resolver opens on same-field title/body collisions.</li>
            </ul>
          </article>
        </div>
      </div>
    </div>
  );
}
