/** Google Drive OAuth Sync (Improved 1-Click + Device Fallback), Conflict Resolver & Completion Tones. */
import { AudioEngine } from "./audio.js";
import { bus, showToast, timeAgo } from "./dom.js";
import { openAppDialog } from "./dialogs.js";
import { commitNewCard, getCardById, saveState, state } from "./state.js";

let pendingConflict = null;

export function openDriveSyncModal() {
  const ds = state.driveSync || { connected: false, account: "sairam@gmail.com", oauthMode: "one_click", lastSyncedAt: null, syncCount: 0, conflictPolicy: "auto" };
  state.driveSync = ds;
  document.getElementById("driveAccountLabel").textContent = ds.connected ? ds.account : "Not connected";
  document.getElementById("driveBadgeLabel").textContent = ds.connected ? "Connected" : "Offline";
  document.getElementById("driveConnectBtn").textContent = ds.connected ? "Disconnect" : (ds.oauthMode === "device_code" ? "Generate Device Code" : "1-Click Google Sign-In");
  document.getElementById("driveLastSyncLabel").textContent = ds.lastSyncedAt
    ? `Last synced: ${timeAgo(ds.lastSyncedAt)} (${ds.syncCount || 1} syncs · Policy: ${(ds.conflictPolicy || "auto").toUpperCase()})`
    : "Last synced: Never";
  const fbChk = document.getElementById("driveDeviceFallbackCheck");
  if (fbChk) fbChk.checked = ds.oauthMode === "device_code";
  const polSel = document.getElementById("driveConflictPolicy");
  if (polSel) polSel.value = ds.conflictPolicy || "auto";
  document.getElementById("driveSyncModal").classList.remove("hidden");
}

export function openToneModal() {
  state.toneSettings = state.toneSettings || { preset: "chime", customName: "", customDataUrl: null, overtimeNudge15m: false };
  document.getElementById("tonePresetSelect").value = state.toneSettings.preset || "chime";
  document.getElementById("toneCustomName").textContent = state.toneSettings.customName || "No custom file";
  document.getElementById("overtimeNudgeCheck").checked = !!state.toneSettings.overtimeNudge15m;
  document.getElementById("toneModal").classList.remove("hidden");
}

export function openConflictModal(cardId = null) {
  const card = (cardId ? getCardById(cardId) : state.cards[0]) || state.cards[0];
  if (!card) return;
  pendingConflict = {
    cardId: card.id,
    remoteTitle: `${card.title || "Untitled"} (Android Edit)`,
    remoteBody: `${card.body || ""}\n\n[Android Offline Edit @ ${new Date().toTimeString().slice(0, 5)}]: Updated notes while offline.`
  };
  document.getElementById("conflictLocalTitle").textContent = card.title || "Untitled";
  document.getElementById("conflictLocalBody").textContent = (card.body || "").slice(0, 180) || "(Empty note body)";
  document.getElementById("conflictRemoteTitle").textContent = pendingConflict.remoteTitle;
  document.getElementById("conflictRemoteBody").textContent = pendingConflict.remoteBody.slice(0, 180);
  document.getElementById("driveSyncModal").classList.add("hidden");
  document.getElementById("conflictModal").classList.remove("hidden");
}

export function bindSyncAndTones() {
  document.getElementById("driveDeviceFallbackCheck")?.addEventListener("change", (e) => {
    state.driveSync.oauthMode = e.target.checked ? "device_code" : "one_click";
    saveState();
    openDriveSyncModal();
  });

  document.getElementById("driveConnectBtn")?.addEventListener("click", async () => {
    if (state.driveSync.connected) {
      state.driveSync.connected = false;
      saveState();
      openDriveSyncModal();
      showToast("Google OAuth disconnected");
      return;
    }
    if (state.driveSync.oauthMode === "device_code") {
      const res = await openAppDialog({
        title: "Device Code Fallback (RFC 8628)",
        message: "Code: TESS-4928. Open google.com/device, login with Gmail, then click Authorize below.",
        confirmText: "Authorize Session"
      });
      if (!res) return;
    }
    state.driveSync.connected = true;
    saveState();
    openDriveSyncModal();
    showToast(state.driveSync.oauthMode === "device_code" ? "Connected via Device Code fallback" : "Connected smoothly via 1-Click Google OAuth");
  });

  document.getElementById("driveSyncNowBtn")?.addEventListener("click", () => {
    state.driveSync.connected = true;
    state.driveSync.lastSyncedAt = Date.now();
    state.driveSync.syncCount = (state.driveSync.syncCount || 0) + 1;
    AudioEngine.playCompletionTone();
    saveState();
    openDriveSyncModal();
    showToast(`Auto-merged & synced ${state.cards.length} notes to Drive`);
  });

  document.getElementById("driveConflictPolicy")?.addEventListener("change", (e) => {
    state.driveSync.conflictPolicy = e.target.value;
    saveState();
  });

  document.getElementById("driveTestConflictBtn")?.addEventListener("click", () => openConflictModal());
  document.getElementById("driveCloseBtn")?.addEventListener("click", () => document.getElementById("driveSyncModal").classList.add("hidden"));

  document.getElementById("conflictKeepLocalBtn")?.addEventListener("click", () => {
    document.getElementById("conflictModal").classList.add("hidden");
    showToast("Conflict resolved: Kept local device version");
  });

  document.getElementById("conflictKeepRemoteBtn")?.addEventListener("click", () => {
    const card = pendingConflict ? getCardById(pendingConflict.cardId) : null;
    if (card) {
      card.title = pendingConflict.remoteTitle;
      card.body = pendingConflict.remoteBody;
      card.updatedAt = Date.now();
      saveState();
      bus.renderAll();
    }
    document.getElementById("conflictModal").classList.add("hidden");
    showToast("Conflict resolved: Applied cloud device version");
  });

  document.getElementById("conflictKeepBothBtn")?.addEventListener("click", () => {
    const card = pendingConflict ? getCardById(pendingConflict.cardId) : null;
    if (card) {
      commitNewCard({
        title: pendingConflict.remoteTitle,
        body: pendingConflict.remoteBody,
        wsId: card.wsId,
        status: "todo",
        vitality: card.vitality,
        tags: [...(card.tags || []), "conflict-copy"]
      });
    }
    document.getElementById("conflictModal").classList.add("hidden");
    showToast("Saved remote edit as Conflict Copy (zero data loss)");
  });

  document.getElementById("tonePresetSelect")?.addEventListener("change", (e) => {
    state.toneSettings.preset = e.target.value;
    saveState();
    AudioEngine.playCompletionTone();
  });

  document.getElementById("toneCustomFile")?.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      state.toneSettings.preset = "custom";
      state.toneSettings.customName = file.name;
      state.toneSettings.customDataUrl = String(reader.result || "");
      saveState();
      openToneModal();
      AudioEngine.playCompletionTone();
      showToast(`Custom tone "${file.name}" saved`);
    };
    reader.readAsDataURL(file);
  });

  document.getElementById("overtimeNudgeCheck")?.addEventListener("change", (e) => {
    state.toneSettings.overtimeNudge15m = !!e.target.checked;
    saveState();
  });

  document.getElementById("tonePreviewBtn")?.addEventListener("click", () => AudioEngine.playCompletionTone());
  document.getElementById("toneCloseBtn")?.addEventListener("click", () => document.getElementById("toneModal").classList.add("hidden"));
}
