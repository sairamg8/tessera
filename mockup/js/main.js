/** Tessera Flow Functional Mockup — Modular Bootstrap Entry. */
import { bindAndroidCapture, renderAndroidDeck } from "./androidDeck.js";
import { AudioEngine } from "./audio.js";
import { bindBoardControls, renderBoardView } from "./boardView.js";
import { bindConstellationControls, initConstellationNodes, startConstellationLoop, stopConstellationLoop } from "./constellationView.js";
import { bindDeskInteractions, fitAllCards, focusCardOnDesk, renderDesk, renderDeskTabsBar, updateWorldTransform } from "./deskView.js";
import { bindSharedDialogs, openAttachPreviewModal, openNewBoardModal, openTetherModal } from "./dialogs.js";
import { bus, showToast } from "./dom.js";
import { getFilteredCards } from "./filters.js";
import { bindFocusLoop, renderActiveFocusPill, startTaskFocus } from "./focus.js";
import { mountModals } from "./modalsTemplate.js";
import { mountZenSheetTemplate } from "./zenTemplate.js";
import { applyPlatformThemeView, bindNavigation, spawnCreativePrompt } from "./navigation.js";
import { syncThemeLabels } from "./navigationHelpers.js";
import { renderDocsView, renderRiver } from "./riverAndDocsView.js";
import { saveState, state } from "./state.js";
import { bindSyncAndTones, openConflictModal, openDriveSyncModal, openToneModal } from "./syncAndTones.js";
import { bindTableControls, renderTableView } from "./tableView.js";
import { bindWhiteboardControls, renderWhiteboardView } from "./whiteboardView.js";
import { attemptCloseZenSheet, bindZenSheetControls, hasActiveZenDraft, openCreateDraft, openZenSheet, saveZenDraft } from "./zenSheet.js";

function renderAllViews() {
  const countEl = document.getElementById("timeFilterCount");
  if (countEl) countEl.textContent = `${getFilteredCards().length} of ${state.cards.length} notes`;
  renderTableView();
  renderBoardView();
  renderDeskTabsBar();
  renderDesk();
  renderRiver();
  renderWhiteboardView();
  renderDocsView();
  renderAndroidDeck();
  renderActiveFocusPill();
  if (state.view === "constellation") {
    initConstellationNodes();
    startConstellationLoop();
  } else {
    stopConstellationLoop();
  }
}

function init() {
  mountModals();
  mountZenSheetTemplate();

  bus.renderAll = renderAllViews;
  bus.applyView = applyPlatformThemeView;
  bus.openZenSheet = openZenSheet;
  bus.openCreateDraft = openCreateDraft;
  bus.closeZenSheet = () => attemptCloseZenSheet(true);
  bus.openDriveSyncModal = openDriveSyncModal;
  bus.openToneModal = openToneModal;
  bus.openConflictModal = openConflictModal;
  bus.openNewBoardModal = openNewBoardModal;
  bus.openAttachPreviewModal = openAttachPreviewModal;
  bus.openTetherModal = openTetherModal;
  bus.focusCardOnDesk = focusCardOnDesk;
  bus.startTaskFocus = startTaskFocus;
  bus.updateWorldTransform = updateWorldTransform;
  bus.fitAllCards = fitAllCards;
  bus.spawnCreativePrompt = spawnCreativePrompt;

  bus.setView = (v) => {
    state.view = v;
    saveState();
    applyPlatformThemeView();
    if (v === "desk") requestAnimationFrame(() => updateWorldTransform());
  };
  bus.setPlatform = (p) => {
    state.platform = p;
    if (p !== "android" && state.view === "deck") state.view = "table";
    saveState();
    applyPlatformThemeView();
    if (state.view === "desk") requestAnimationFrame(() => updateWorldTransform());
  };
  bus.setTimeFilter = (tf) => {
    state.timeFilter = tf;
    state.tablePage = 1;
    saveState();
    applyPlatformThemeView();
  };
  bus.toggleTheme = () => {
    state.theme = state.theme === "obsidian" ? "archival" : "obsidian";
    saveState();
    applyPlatformThemeView();
  };
  bus.toggleChrome = () => {
    const cur = document.documentElement.getAttribute("data-chrome") === "hidden" ? "visible" : "hidden";
    document.documentElement.setAttribute("data-chrome", cur);
    showToast(cur === "hidden" ? "Controls hidden — press H or click Show Controls" : "Controls restored");
  };
  bus.toggleStudioBar = () => {
    state.studioVisible = !state.studioVisible;
    saveState();
    applyPlatformThemeView();
    showToast(state.studioVisible ? "Platform preview bar shown" : "Platform preview bar hidden");
  };

  bindSharedDialogs();
  bindSyncAndTones();
  bindFocusLoop();
  bindTableControls();
  bindBoardControls();
  bindDeskInteractions();
  bindConstellationControls();
  bindWhiteboardControls();
  bindZenSheetControls();
  bindAndroidCapture();
  bindNavigation(saveZenDraft, attemptCloseZenSheet, hasActiveZenDraft);
  syncThemeLabels(AudioEngine.sfxEnabled, AudioEngine.ambientEnabled);

  const updateAndroidClock = () => {
    const el = document.getElementById("androidClock");
    if (el) el.textContent = new Date().toTimeString().slice(0, 5);
  };
  updateAndroidClock();
  setInterval(updateAndroidClock, 30000);

  applyPlatformThemeView();
}

init();
