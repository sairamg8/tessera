/** Top Pill Bar, Workspace Switcher, Filters, Menus, Command Palette & Keyboard Shortcuts. */
import { AudioEngine } from "./audio.js";
import { openAppDialog } from "./dialogs.js";
import { bus, downloadFile, escapeHtml, showToast, uid } from "./dom.js";
import { createWorkspaceMetaList, syncThemeLabels } from "./navigationHelpers.js";
import { commitNewCard, resetStateToDefault, saveState, state } from "./state.js";

export { applyPlatformThemeView, renderWorkspaceSwitcher } from "./navigationHelpers.js";

export function spawnCreativePrompt() {
  const prompts = [
    "What assumption here would be hilarious if reversed?",
    "If you had to explain this idea as a 10-second street sign, what would it say?",
    "Which two disconnected notes here secretly depend on each other?"
  ];
  const card = commitNewCard({
    type: "quote",
    title: "Oblique Spark Prompt",
    body: prompts[Math.floor(Math.random() * prompts.length)],
    attribution: "Tessera Studio Oracle",
    tags: ["prompt", "spark"],
    accent: "amber"
  });
  AudioEngine.playChime();
  showToast("Creative prompt drawn");
  if (state.view === "desk") bus.focusCardOnDesk(card.id);
}

export function openCmdPalette() {
  const modal = document.getElementById("cmdModal");
  const inp = document.getElementById("cmdInput");
  modal?.classList.remove("hidden");
  if (inp) { inp.value = ""; renderCmdResults(""); inp.focus(); }
}

export function closeCmdPalette() {
  document.getElementById("cmdModal")?.classList.add("hidden");
}

function renderCmdResults(query) {
  const q = query.trim().toLowerCase();
  const actions = [
    { label: "+ Create New Draft Note", sub: "Editor", run: () => bus.openCreateDraft({ status: "todo", vitality: "spark" }) },
    { label: "View: Table", sub: "Lens", run: () => bus.setView("table") },
    { label: "View: Board", sub: "Lens", run: () => bus.setView("board") },
    { label: "View: Desk", sub: "Lens", run: () => bus.setView("desk") },
    { label: "View: Whiteboard (Excalidraw)", sub: "Lens", run: () => bus.setView("whiteboard") },
    { label: "View: Docs & Guide", sub: "Lens", run: () => bus.setView("docs") },
    { label: "☁ Google Drive OAuth Sync", sub: "Sync", run: () => bus.openDriveSyncModal() },
    { label: "🔔 Completion Tones & Overtime", sub: "Audio", run: () => bus.openToneModal() },
    { label: "Toggle Theme (Archival / Obsidian)", sub: "Theme", run: () => bus.toggleTheme() }
  ];
  const cards = state.cards
    .filter((c) => !q || (c.title || "").toLowerCase().includes(q) || (c.body || "").toLowerCase().includes(q) || (c.tags || []).some((t) => t.toLowerCase().includes(q)))
    .slice(0, 8)
    .map((c) => ({ label: c.title || "Untitled", sub: `${c.key} · ${c.vitality}`, run: () => bus.openZenSheet(c.id) }));
  const list = [...cards, ...actions.filter((a) => !q || a.label.toLowerCase().includes(q))];
  const out = document.getElementById("cmdResults");
  if (!out) return;
  out.innerHTML = "";
  list.forEach((it) => {
    const btn = document.createElement("button");
    btn.className = "cmd-item";
    btn.innerHTML = `<span>${escapeHtml(it.label)}</span><span class="cmd-item-sub">${escapeHtml(it.sub)}</span>`;
    btn.addEventListener("click", () => { closeCmdPalette(); it.run(); });
    out.appendChild(btn);
  });
}

export function bindNavigation(saveZenFn, attemptCloseZenFn, hasDraftFn) {
  document.querySelectorAll(".lens-btn").forEach((b) => b.addEventListener("click", () => bus.setView(b.dataset.view)));
  document.querySelectorAll(".anav-btn").forEach((b) => b.addEventListener("click", () => bus.setView(b.dataset.aview)));
  document.querySelectorAll(".v-chip").forEach((ch) => {
    ch.addEventListener("click", () => {
      state.vitalityFilter = ch.dataset.vitality; state.tablePage = 1;
      document.querySelectorAll(".v-chip").forEach((c) => c.classList.toggle("active", c === ch));
      saveState(); bus.renderAll();
    });
  });
  document.querySelectorAll(".time-chip").forEach((ch) => ch.addEventListener("click", () => bus.setTimeFilter(ch.dataset.time)));
  document.querySelectorAll(".platform-btn").forEach((b) => b.addEventListener("click", () => bus.setPlatform(b.dataset.platform)));

  document.getElementById("themeToggleBtn")?.addEventListener("click", () => bus.toggleTheme());
  document.getElementById("menuThemeBtn")?.addEventListener("click", () => bus.toggleTheme());
  document.getElementById("toggleChromeBtn")?.addEventListener("click", () => bus.toggleChrome());
  document.getElementById("restoreChromeBtn")?.addEventListener("click", () => bus.toggleChrome());
  document.getElementById("toggleStudioBarBtn")?.addEventListener("click", () => bus.toggleStudioBar());
  document.getElementById("menuToneBtn")?.addEventListener("click", () => bus.openToneModal());
  document.getElementById("menuDriveSyncBtn")?.addEventListener("click", () => bus.openDriveSyncModal());
  document.getElementById("openCmdBtn")?.addEventListener("click", openCmdPalette);
  document.getElementById("androidSearchTrigger")?.addEventListener("click", openCmdPalette);
  document.getElementById("androidPromptBtn")?.addEventListener("click", spawnCreativePrompt);
  document.getElementById("spawnPromptBtn")?.addEventListener("click", spawnCreativePrompt);
  document.getElementById("cmdInput")?.addEventListener("input", (e) => renderCmdResults(e.target.value));

  const toggleSfx = () => { AudioEngine.sfxEnabled = !AudioEngine.sfxEnabled; syncThemeLabels(AudioEngine.sfxEnabled, AudioEngine.ambientEnabled); showToast(AudioEngine.sfxEnabled ? "SFX On" : "SFX Off"); };
  const toggleAmb = () => { AudioEngine.toggleAmbient(); syncThemeLabels(AudioEngine.sfxEnabled, AudioEngine.ambientEnabled); };
  document.getElementById("soundToggleBtn")?.addEventListener("click", toggleSfx);
  document.getElementById("menuSoundBtn")?.addEventListener("click", toggleSfx);
  document.getElementById("ambientToggleBtn")?.addEventListener("click", toggleAmb);
  document.getElementById("menuAmbientBtn")?.addEventListener("click", toggleAmb);

  const wsSwitchPop = document.getElementById("workspaceSwitchPopover");
  const wsMenu = document.getElementById("workspaceMenu");
  const deskPop = document.getElementById("deskFiltersPopover");
  document.getElementById("workspaceSwitchBtn")?.addEventListener("click", (e) => {
    e.stopPropagation(); wsMenu?.classList.add("hidden"); deskPop?.classList.add("hidden"); wsSwitchPop?.classList.toggle("hidden");
  });
  wsSwitchPop?.addEventListener("click", (e) => e.stopPropagation());
  document.getElementById("workspaceMenuBtn")?.addEventListener("click", (e) => {
    e.stopPropagation(); wsSwitchPop?.classList.add("hidden"); deskPop?.classList.add("hidden"); wsMenu?.classList.toggle("hidden");
  });
  document.getElementById("deskFiltersBtn")?.addEventListener("click", (e) => {
    e.stopPropagation(); wsSwitchPop?.classList.add("hidden"); wsMenu?.classList.add("hidden"); deskPop?.classList.toggle("hidden");
  });
  deskPop?.addEventListener("click", (e) => e.stopPropagation());
  document.addEventListener("click", () => { wsMenu?.classList.add("hidden"); deskPop?.classList.add("hidden"); wsSwitchPop?.classList.add("hidden"); });

  document.querySelectorAll("#deskTimeChoices button").forEach((b) => b.addEventListener("click", () => { state.deskTimeFilter = b.dataset.dtime; saveState(); bus.applyView(); }));
  document.querySelectorAll("#deskVitalityChoices button").forEach((b) => b.addEventListener("click", () => { state.vitalityFilter = b.dataset.dv; saveState(); bus.applyView(); }));

  document.getElementById("newWorkspaceBtn")?.addEventListener("click", async () => {
    wsSwitchPop?.classList.add("hidden");
    const res = await openAppDialog({ title: "Create New Workspace", hasInput: true, placeholder: "e.g. Client Ops / Research", confirmText: "Create Workspace" });
    if (res?.value?.trim()) {
      const ws = { id: uid("ws"), name: res.value.trim(), icon: "◈" };
      state.workspaces.push(ws); state.activeWorkspaceId = ws.id; state.tablePage = 1;
      saveState(); bus.applyView(); createWorkspaceMetaList(); showToast(`Switched to "${ws.name}"`);
    }
  });
  document.getElementById("addClusterBtn")?.addEventListener("click", async () => {
    const res = await openAppDialog({ title: "New Cluster Zone", hasInput: true, defaultValue: "Wild Ideas", confirmText: "Create Zone" });
    if (res?.value?.trim()) {
      state.clusters.push({ id: uid("c"), name: res.value.trim(), x: 180, y: 180, w: 480, h: 340, color: "sky" });
      saveState(); bus.renderAll(); showToast(`Cluster "${res.value.trim()}" created`);
    }
  });
  document.getElementById("exportMdBtn")?.addEventListener("click", () => {
    const md = state.cards.map((c) => `# ${c.title || "Untitled"}\n${c.body || ""}\n`).join("\n---\n");
    downloadFile("tessera-notes.md", md, "text/markdown");
  });
  document.getElementById("exportJsonBtn")?.addEventListener("click", () => downloadFile("tessera-workspace.json", JSON.stringify(state, null, 2), "application/json"));
  document.getElementById("resetDemoBtn")?.addEventListener("click", async () => {
    const res = await openAppDialog({ title: "Reset Demo Workspace", message: "Restore default sample notes & boards?", confirmText: "Reset", danger: true });
    if (!res) return;
    resetStateToDefault(); bus.applyView(); showToast("Demo workspace restored");
  });

  const modalIds = ["cmdModal", "tetherModal", "androidCaptureModal", "driveSyncModal", "toneModal", "conflictModal", "attachPreviewModal", "newBoardModal"];
  modalIds.forEach((id) => {
    const m = document.getElementById(id);
    m?.addEventListener("click", (e) => { if (e.target === m) m.classList.add("hidden"); });
  });

  window.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (document.getElementById("cmdModal").classList.contains("hidden")) openCmdPalette(); else closeCmdPalette();
    } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s" && hasDraftFn()) {
      e.preventDefault();
      saveZenFn();
    } else if (e.altKey && e.key.toLowerCase() === "s") {
      e.preventDefault(); bus.toggleStudioBar();
    } else if (e.key.toLowerCase() === "h" && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) {
      bus.toggleChrome();
    } else if (e.key === "Escape") {
      closeCmdPalette();
      modalIds.forEach((id) => document.getElementById(id)?.classList.add("hidden"));
      attemptCloseZenFn(false);
    }
  });
}
