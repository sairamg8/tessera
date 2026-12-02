import {
  DeviceCodePrompt,
  LocalOAuthStatus,
  OAuthTokenResult,
  getCapacitorNativePlugin,
  getTauriInvoke
} from "./nativeBridge";

export interface PendingDeviceAuth {
  deviceCode: string;
  userCode: string;
  verificationUrl: string;
  deadline: number;
  intervalMs: number;
}

const PENDING_DEVICE_AUTH_KEY = "tessera_pending_device_oauth_v1";

export function loadPendingDeviceAuth(): PendingDeviceAuth | null {
  try {
    const raw = localStorage.getItem(PENDING_DEVICE_AUTH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingDeviceAuth>;
    if (
      parsed.deviceCode &&
      parsed.userCode &&
      parsed.verificationUrl &&
      typeof parsed.deadline === "number" &&
      parsed.deadline > Date.now()
    ) {
      return {
        deviceCode: parsed.deviceCode,
        userCode: parsed.userCode,
        verificationUrl: parsed.verificationUrl,
        deadline: parsed.deadline,
        intervalMs: typeof parsed.intervalMs === "number" ? parsed.intervalMs : 5000
      };
    }
    localStorage.removeItem(PENDING_DEVICE_AUTH_KEY);
  } catch {
    // Ignore
  }
  return null;
}

export function savePendingDeviceAuth(auth: PendingDeviceAuth | null): void {
  try {
    if (!auth) localStorage.removeItem(PENDING_DEVICE_AUTH_KEY);
    else localStorage.setItem(PENDING_DEVICE_AUTH_KEY, JSON.stringify(auth));
  } catch {
    // Ignore
  }
}

export async function openExternalUrl(url: string): Promise<void> {
  const invoke = getTauriInvoke();
  if (invoke) {
    try {
      await invoke("open_external_url", { url });
      return;
    } catch {
      // Fallback below
    }
  }
  const capPlugin = getCapacitorNativePlugin();
  if (capPlugin) {
    try {
      await capPlugin.openExternalUrl({ url });
      return;
    } catch {
      // Fallback below
    }
  }
  window.open(url, "_blank", "noopener,noreferrer");
}

export async function fetchLocalOAuthStatus(): Promise<LocalOAuthStatus> {
  const invoke = getTauriInvoke();
  if (invoke) {
    try {
      return await invoke<LocalOAuthStatus>("oauth_google_status");
    } catch {
      return { configured: false, clientId: null, hasRefreshToken: false, email: null };
    }
  }
  const capPlugin = getCapacitorNativePlugin();
  if (capPlugin) {
    try {
      return await capPlugin.oauthGoogleStatus();
    } catch {
      return { configured: false, clientId: null, hasRefreshToken: false, email: null };
    }
  }
  try {
    const res = await fetch("/api/oauth/google/status");
    if (!res.ok) return { configured: false, clientId: null, hasRefreshToken: false, email: null };
    return (await res.json()) as LocalOAuthStatus;
  } catch {
    return { configured: false, clientId: null, hasRefreshToken: false, email: null };
  }
}

let inFlightRefresh: Promise<OAuthTokenResult | null> | null = null;

export function refreshLocalOAuthToken(): Promise<OAuthTokenResult | null> {
  if (inFlightRefresh) return inFlightRefresh;
  inFlightRefresh = (async () => {
    const invoke = getTauriInvoke();
    if (invoke) {
      try {
        return await invoke<OAuthTokenResult>("oauth_google_token");
      } catch {
        return null;
      }
    }
    const capPlugin = getCapacitorNativePlugin();
    if (capPlugin) {
      try {
        return await capPlugin.oauthGoogleToken();
      } catch {
        return null;
      }
    }
    try {
      const res = await fetch("/api/oauth/google/token", { method: "POST" });
      if (!res.ok) return null;
      return (await res.json()) as OAuthTokenResult;
    } catch {
      return null;
    }
  })().finally(() => {
    inFlightRefresh = null;
  });
  return inFlightRefresh;
}

export async function disconnectLocalOAuth(): Promise<void> {
  const invoke = getTauriInvoke();
  if (invoke) {
    try {
      await invoke("oauth_google_disconnect");
    } catch {
      // Ignore
    }
    return;
  }
  const capPlugin = getCapacitorNativePlugin();
  if (capPlugin) {
    try {
      await capPlugin.oauthGoogleDisconnect();
    } catch {
      // Ignore
    }
    return;
  }
  try {
    await fetch("/api/oauth/google/disconnect", { method: "POST" });
  } catch {
    // Ignore when static preview is running
  }
}

export async function startDeviceCodeSignIn(): Promise<DeviceCodePrompt> {
  const invoke = getTauriInvoke();
  if (invoke) {
    return invoke<DeviceCodePrompt>("oauth_google_device_start");
  }
  const capPlugin = getCapacitorNativePlugin();
  if (capPlugin) {
    return capPlugin.oauthGoogleDeviceStart();
  }
  const res = await fetch("/api/oauth/google/device/start", { method: "POST" });
  if (!res.ok) {
    let errMsg = `Could not start Google sign-in (${res.status})`;
    try {
      const errData = (await res.json()) as { error?: string };
      if (errData?.error) errMsg = errData.error;
    } catch {
      // Non-JSON error response
    }
    throw new Error(errMsg);
  }
  const data = (await res.json()) as DeviceCodePrompt & { error?: string };
  if (!data.deviceCode || !data.userCode) {
    throw new Error(data.error || "Could not start Google sign-in");
  }
  return data;
}

export async function pollDeviceCodeToken(
  deviceCode: string
): Promise<{ status: "pending" | "slow_down" | "authorized" | "error"; accessToken?: string; expiresAt?: number; email?: string | null; error?: string }> {
  const invoke = getTauriInvoke();
  if (invoke) {
    return invoke("oauth_google_device_poll", { deviceCode });
  }
  const capPlugin = getCapacitorNativePlugin();
  if (capPlugin) {
    return capPlugin.oauthGoogleDevicePoll({ deviceCode });
  }
  const res = await fetch("/api/oauth/google/device/poll", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ deviceCode })
  });
  if (!res.ok) {
    try {
      const errData = (await res.json()) as { error?: string };
      return { status: "error", error: errData?.error || `Poll failed (${res.status})` };
    } catch {
      return { status: "error", error: `Poll failed (${res.status})` };
    }
  }
  return (await res.json()) as {
    status: "pending" | "slow_down" | "authorized" | "error";
    accessToken?: string;
    expiresAt?: number;
    email?: string | null;
    error?: string;
  };
}
