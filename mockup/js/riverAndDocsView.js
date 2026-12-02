/** Vitality River Stream View & Built-In Feature Documentation Lens. */
import { AudioEngine } from "./audio.js";
import { bus, escapeHtml, formatTime, timeAgo } from "./dom.js";
import { getFilteredCards } from "./filters.js";
import { saveState } from "./state.js";

export function renderRiver() {
  const container = document.getElementById("riverContainer");
  if (!container) return;
  const cards = [...getFilteredCards()].sort((a, b) => b.updatedAt - a.updatedAt);
  const sections = [
    { key: "spark", label: "✦ Fresh Sparks", items: cards.filter((c) => c.vitality === "spark") },
    { key: "active", label: "● Active Workbench", items: cards.filter((c) => c.vitality === "active") },
    { key: "crystallized", label: "◆ Crystallized Insights", items: cards.filter((c) => c.vitality === "crystallized") },
    { key: "patina", label: "◌ Aged Patina", items: cards.filter((c) => c.vitality === "patina") }
  ].filter((s) => s.items.length > 0);

  if (!sections.length) {
    container.innerHTML = `<p style="color:var(--text-secondary)">No notes match the current filter.</p>`;
    return;
  }
  container.innerHTML = "";
  sections.forEach((sec) => {
    const group = document.createElement("div");
    group.innerHTML = `<h2 class="river-group-title">${sec.label} (${sec.items.length})</h2>`;
    const grid = document.createElement("div");
    grid.className = "river-grid";
    sec.items.forEach((card) => {
      const el = document.createElement("div");
      el.className = "river-card";
      el.dataset.vitality = card.vitality;
      const preview = card.type === "checklist"
        ? `${(card.items || []).filter((i) => i.done).length}/${(card.items || []).length} tasks done`
        : card.type === "timer"
        ? `Focus Timer · ${formatTime(card.timerRemaining ?? 1500)}`
        : (card.body || "").slice(0, 130);
      el.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center">
          <span class="card-type-tag">${escapeHtml(card.type)}</span>
          <span style="font-size:11px;color:var(--text-muted)">${timeAgo(card.updatedAt)}</span>
        </div>
        <div class="card-title">${escapeHtml(card.title || "Untitled")}</div>
        <div class="card-body">${escapeHtml(preview)}</div>`;
      const actions = document.createElement("div");
      actions.className = "river-card-actions";
      actions.innerHTML = `<span>${escapeHtml((card.tags || []).slice(0, 3).map((t) => `#${t}`).join(" "))}</span>`;
      const btn = document.createElement("button");
      btn.className = "river-mini-btn";
      btn.textContent = card.vitality === "patina" ? "Revive" : card.vitality === "crystallized" ? "Locate" : "Crystallize";
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (card.vitality === "patina") { card.vitality = "active"; AudioEngine.playPop(540, 0.06); }
        else if (card.vitality === "crystallized") { bus.focusCardOnDesk(card.id); return; }
        else { card.vitality = "crystallized"; AudioEngine.playChime(); }
        card.updatedAt = Date.now();
        saveState();
        bus.renderAll();
      });
      actions.appendChild(btn);
      el.appendChild(actions);
      el.addEventListener("click", () => bus.openZenSheet(card.id));
      grid.appendChild(el);
    });
    group.appendChild(grid);
    container.appendChild(group);
  });
}

export function renderDocsView() {
  const container = document.getElementById("docsContainer");
  if (!container || container.dataset.ready === "1") return;
  container.dataset.ready = "1";
  container.innerHTML = `
    <div class="docs-hero">
      <h2>Tessera Flow — Architecture, Workflows &amp; Feature Map</h2>
      <p>Single-store workspace across Web (Option B TypeScript), Desktop (Phase 2 Tauri), and Android (Phase 3 Kotlin) — designed and validated mockup-first.</p>
    </div>
    <div class="docs-grid">
      <article class="docs-card">
        <h3>1. Seven Lenses &amp; Explicit Draft Save</h3>
        <ul>
          <li><strong>Table &amp; Board:</strong> Jira triage, To Do / In Progress / Done + custom columns &amp; tabs.</li>
          <li><strong>Safe Editing:</strong> Creating or editing notes holds a local draft in Zen Sidebar — changes only commit when you click <strong>Save</strong> (<code>Ctrl/Cmd+S</code>).</li>
          <li><strong>Tag Composer &amp; File Viewer:</strong> Interactive pill chips with workspace suggestions, plus built-in preview/download for attached Images, PDFs &amp; Text files.</li>
        </ul>
      </article>
      <article class="docs-card">
        <h3>2. Real Excalidraw &amp; Task Folders</h3>
        <ul>
          <li><strong>MIT Fork:</strong> Exact <code>@excalidraw/excalidraw</code> editor backed by your cloned MIT source in <code>vendor/excalidraw/</code>.</li>
          <li><strong>Task-Grouped Tree:</strong> Multiple diagrams group neatly under their parent <code>TES-X</code> Task folder, alongside standalone freeform boards.</li>
          <li><strong>Smart Board Wizard:</strong> Choose whether a new board is purely standalone Diagramming, attached to an existing Task, or spawns a linked Task.</li>
        </ul>
      </article>
      <article class="docs-card">
        <h3>3. FlexPomo Focus &amp; Overtime</h3>
        <ul>
          <li><strong>Single-Task Lock:</strong> Switching tasks confirms &amp; banks elapsed minutes automatically.</li>
          <li><strong>Overtime Mode:</strong> Plays your chosen chime/custom tone <strong>once</strong> at <code>00:00</code>, then counts up cleanly as <code>+MM:SS OT</code> (optional 15m gentle nudge).</li>
        </ul>
      </article>
      <article class="docs-card">
        <h3>4. Improved OAuth &amp; Auto-Merge Sync</h3>
        <ul>
          <li><strong>1-Click Google Sign-In:</strong> Upgrades FlexPomo's manual Device Code with 1-Click GIS Popup (Web) &amp; PKCE Browser Loopback (Desktop), keeping Device Code as fallback.</li>
          <li><strong>Default Automatic Merge:</strong> Safe field changes merge silently across devices; the manual Conflict Resolver opens <strong>only</strong> on a true same-field collision.</li>
        </ul>
      </article>
    </div>`;
}
