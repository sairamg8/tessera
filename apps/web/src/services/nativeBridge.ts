import type { ActiveFocusState } from "@tessera/core";

export interface LocalOAuthStatus {
  configured: boolean;
  clientId: string | null;
  hasRefreshToken: boolean;
  email: string | null;
}

export interface OAuthTokenResult {
  accessToken: string;
  expiresAt: number;
  email: string | null;
}

export interface DeviceCodePrompt {
  deviceCode: string;
  userCode: string;
  verificationUrl: string;
  expiresIn: number;
  interval: number;
}

export type TauriInvokeFn = <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;

export interface TesseraNativeCapacitorPlugin {
  oauthGoogleStatus(): Promise<LocalOAuthStatus>;
  oauthSaveConfig(opts: { jsonText: string }): Promise<LocalOAuthStatus>;
  oauthClearConfig(): Promise<LocalOAuthStatus>;
  oauthGoogleDisconnect(): Promise<{ ok: boolean }>;
  oauthGoogleDeviceStart(): Promise<DeviceCodePrompt>;
  oauthGoogleDevicePoll(opts: { deviceCode: string }): Promise<{
    status: "pending" | "slow_down" | "authorized" | "error";
    accessToken?: string;
    expiresAt?: number;
    email?: string | null;
    error?: string;
  }>;
  oauthGoogleToken(): Promise<OAuthTokenResult>;
  openExternalUrl(opts: { url: string }): Promise<void>;
  saveBackupFile(opts: { filename: string; content: string }): Promise<{ ok: boolean; location: string }>;
  updateFocusNotification(opts: {
    running: boolean;
    taskTitle: string;
    endsAtEpochMs: number;
    remainingSec: number;
    alarmDurationSec?: number;
    isOvertime?: boolean;
  }): Promise<void>;
  dismissFocusAlarm(): Promise<void>;
  clearFocusNotification(): Promise<void>;
  hasNotificationPermission(): Promise<{ granted: boolean }>;
  requestNotificationPermission(): Promise<void>;
  hasExactAlarmPermission?(): Promise<{ granted: boolean }>;
  requestExactAlarmPermission?(): Promise<void>;
  hasOverlayPermission(): Promise<{ granted: boolean }>;
  requestOverlayPermission(): Promise<void>;
  setSystemBarTheme(opts: { theme: "warm" | "obsidian" }): Promise<void>;
  copyToClipboard(opts: { text: string }): Promise<void>;
  addListener?(
    eventName: "focusCompleted",
    listenerFunc: (data: { title?: string }) => void
  ): Promise<{ remove: () => Promise<void> }> | { remove: () => Promise<void> };
}

export function getTauriInvoke(): TauriInvokeFn | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    __TAURI__?: { core?: { invoke?: TauriInvokeFn } };
    __TAURI_INTERNALS__?: { invoke?: TauriInvokeFn };
  };
  return w.__TAURI__?.core?.invoke ?? w.__TAURI_INTERNALS__?.invoke ?? null;
}

export function getCapacitorNativePlugin(): TesseraNativeCapacitorPlugin | null {
  if (typeof window === "undefined") return null;
  const cap = (window as unknown as {
    Capacitor?: {
      isNativePlatform?: () => boolean;
      Plugins?: { TesseraNative?: TesseraNativeCapacitorPlugin };
    };
  }).Capacitor;
  if (!cap?.isNativePlatform?.()) return null;
  return cap.Plugins?.TesseraNative ?? null;
}

export function isAndroidNative(): boolean {
  return Boolean(getCapacitorNativePlugin());
}

export function isDesktopNative(): boolean {
  return Boolean(getTauriInvoke());
}

export function syncAndroidSystemBarTheme(theme: "warm" | "obsidian"): void {
  const plugin = getCapacitorNativePlugin();
  if (!plugin) return;
  void plugin.setSystemBarTheme({ theme }).catch(() => {});
}

export async function saveLocalOAuthConfig(jsonText: string): Promise<LocalOAuthStatus> {
  const invoke = getTauriInvoke();
  if (invoke) {
    return invoke<LocalOAuthStatus>("oauth_save_config", { jsonText });
  }
  const plugin = getCapacitorNativePlugin();
  if (plugin) {
    return plugin.oauthSaveConfig({ jsonText });
  }
  throw new Error("Native OAuth config is only supported on Desktop or Android");
}

export async function clearLocalOAuthConfig(): Promise<LocalOAuthStatus> {
  const invoke = getTauriInvoke();
  if (invoke) {
    return invoke<LocalOAuthStatus>("oauth_clear_config");
  }
  const plugin = getCapacitorNativePlugin();
  if (plugin?.oauthClearConfig) {
    return plugin.oauthClearConfig();
  }
  return { configured: false, clientId: null, hasRefreshToken: false, email: null };
}

export function computeFocusEndsAtEpochMs(focus: ActiveFocusState, nowTs: number = Date.now()): number {
  if (!focus.running) {
    return nowTs + Math.max(0, focus.remainingSec) * 1000;
  }
  const elapsedMs = focus.accumulatedActiveMs + (focus.lastResumedAt ? Math.max(0, nowTs - focus.lastResumedAt) : 0);
  if (focus.isOvertime || elapsedMs >= focus.plannedSec * 1000) {
    const overtimeMs = Math.max(0, elapsedMs - focus.plannedSec * 1000);
    return Math.round(nowTs - overtimeMs);
  }
  const remainingMs = Math.max(0, focus.plannedSec * 1000 - elapsedMs);
  return Math.round(nowTs + remainingMs);
}

export async function syncAndroidFocusNotification(
  focus: ActiveFocusState | null,
  taskTitle?: string,
  alarmDurationSec = 30
): Promise<boolean> {
  const plugin = getCapacitorNativePlugin();
  if (!plugin) return true;
  // Keep the native alarm scheduled after the JS timer reaches zero. The WebView
  // may be backgrounded with suspended audio, so canceling here can silence both
  // completion paths before Android has a chance to ring.
  if (focus && !focus.running && focus.completedSoundPlayed &&
      focus.remainingSec === 0 && !focus.isOvertime) return true;
  if (!focus) {
    try {
      await plugin.clearFocusNotification();
      return true;
    } catch {
      return false;
    }
  }
  const endsAtEpochMs = computeFocusEndsAtEpochMs(focus);
  try {
    await plugin.updateFocusNotification({
      running: focus.running,
      taskTitle: taskTitle || "Deep Focus",
      endsAtEpochMs,
      remainingSec: focus.remainingSec,
      alarmDurationSec,
      isOvertime: focus.isOvertime
    });
    return true;
  } catch {
    return false;
  }
}

export function dismissAndroidFocusAlarm(): void {
  const plugin = getCapacitorNativePlugin();
  if (!plugin?.dismissFocusAlarm) return;
  void plugin.dismissFocusAlarm().catch(() => {});
}

export function onAndroidFocusCompleted(cb: (title?: string) => void): () => void {
  const plugin = getCapacitorNativePlugin();
  if (!plugin?.addListener) return () => {};
  let handle: { remove: () => Promise<void> } | null = null;
  let disposed = false;
  try {
    const maybeHandle = plugin.addListener("focusCompleted", (data) => {
      if (!disposed) cb(data?.title);
    });
    void Promise.resolve(maybeHandle)
      .then((h) => {
        if (disposed) void h?.remove?.().catch(() => {});
        else handle = h;
      })
      .catch(() => {});
  } catch {
    // Ignore if plugin listener registration is unavailable
  }
  return () => {
    disposed = true;
    if (handle) void handle.remove().catch(() => {});
  };
}

export async function checkAndroidNotificationPermission(): Promise<boolean> {
  const plugin = getCapacitorNativePlugin();
  if (!plugin?.hasNotificationPermission) return true;
  try {
    const res = await plugin.hasNotificationPermission();
    return Boolean(res?.granted);
  } catch {
    return false;
  }
}

export async function requestAndroidNotificationPermission(): Promise<void> {
  const plugin = getCapacitorNativePlugin();
  if (!plugin?.requestNotificationPermission) return;
  await plugin.requestNotificationPermission().catch(() => {});
}

export async function checkAndroidExactAlarmPermission(): Promise<boolean> {
  const plugin = getCapacitorNativePlugin();
  if (!plugin?.hasExactAlarmPermission) return true;
  try {
    const res = await plugin.hasExactAlarmPermission();
    return Boolean(res?.granted);
  } catch {
    return false;
  }
}

export async function requestAndroidExactAlarmPermission(): Promise<void> {
  const plugin = getCapacitorNativePlugin();
  if (!plugin?.requestExactAlarmPermission) return;
  await plugin.requestExactAlarmPermission().catch(() => {});
}

export async function exportBackupFile(filename: string, content: string): Promise<string | null> {
  const invoke = getTauriInvoke();
  if (invoke) {
    const res = await invoke<{ ok: boolean; location: string }>("save_backup_file", { filename, content });
    return res?.location ?? filename;
  }
  const plugin = getCapacitorNativePlugin();
  if (plugin?.saveBackupFile) {
    const res = await plugin.saveBackupFile({ filename, content });
    return res?.location ?? filename;
  }
  const blob = new Blob([content], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return null;
}

export async function checkAndroidOverlayPermission(): Promise<boolean> {
  const plugin = getCapacitorNativePlugin();
  if (!plugin?.hasOverlayPermission) return false;
  try {
    const res = await plugin.hasOverlayPermission();
    return Boolean(res?.granted);
  } catch {
    return false;
  }
}

export async function requestAndroidOverlayPermission(): Promise<void> {
  const plugin = getCapacitorNativePlugin();
  if (!plugin?.requestOverlayPermission) return;
  await plugin.requestOverlayPermission().catch(() => {});
}

export function syncDesktopFocusNotification(focus: ActiveFocusState | null, taskTitle?: string): void {
  const invoke = getTauriInvoke();
  if (!invoke) return;
  // Keep Rust's alarm alive when the renderer reaches zero first.
  if (focus && !focus.running && focus.completedSoundPlayed &&
      focus.remainingSec === 0 && !focus.isOvertime) return;
  if (!focus || !focus.running || focus.isOvertime) {
    void invoke("sync_desktop_focus_alarm", {
      running: false,
      delayMs: 0,
      taskTitle: taskTitle || "Deep Focus"
    }).catch(() => {});
    return;
  }
  const elapsedMs = focus.accumulatedActiveMs + (focus.lastResumedAt ? Math.max(0, Date.now() - focus.lastResumedAt) : 0);
  const delayMs = Math.max(0, Math.round(focus.plannedSec * 1000 - elapsedMs));
  void invoke("sync_desktop_focus_alarm", {
    running: delayMs > 0,
    delayMs,
    taskTitle: taskTitle || "Deep Focus"
  }).catch(() => {});
}

export function sendDesktopNotification(title: string, body: string): void {
  const invoke = getTauriInvoke();
  if (!invoke) return;
  void invoke("send_desktop_notification", { title, body }).catch(() => {});
}

export async function copyTextToClipboard(text: string): Promise<void> {
  const plugin = getCapacitorNativePlugin();
  if (plugin) {
    try {
      await plugin.copyToClipboard({ text });
      return;
    } catch {
      // Also try web clipboard below
    }
  }
  try {
    await navigator.clipboard?.writeText(text);
  } catch {
    // Ignore when clipboard API is blocked
  }
}

