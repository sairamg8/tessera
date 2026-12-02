package com.tessera.flow;

import android.content.Context;
import com.getcapacitor.JSObject;
import com.getcapacitor.PluginCall;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;

final class NativeGoogleOAuth {
    private static final String DEVICE_SCOPES = "https://www.googleapis.com/auth/drive.file email profile";

    private static final class HttpResult {
        final int code;
        final String body;
        HttpResult(int code, String body) { this.code = code; this.body = body; }
    }

    private final Context context;
    private final NativeOAuthStorage storage;
    private final ExecutorService executor;

    NativeGoogleOAuth(Context context, NativeOAuthStorage storage, ExecutorService executor) {
        this.context = context.getApplicationContext();
        this.storage = storage;
        this.executor = executor;
    }

    private static HttpResult postForm(String urlStr, Map<String, String> params) throws Exception {
        StringBuilder sb = new StringBuilder();
        for (Map.Entry<String, String> entry : params.entrySet()) {
            if (sb.length() > 0) sb.append('&');
            sb.append(URLEncoder.encode(entry.getKey(), "UTF-8"));
            sb.append('=');
            sb.append(URLEncoder.encode(entry.getValue(), "UTF-8"));
        }
        byte[] postBytes = sb.toString().getBytes(StandardCharsets.UTF_8);

        HttpURLConnection conn = (HttpURLConnection) new URL(urlStr).openConnection();
        conn.setRequestMethod("POST");
        conn.setConnectTimeout(15000);
        conn.setReadTimeout(15000);
        conn.setDoOutput(true);
        conn.setRequestProperty("Content-Type", "application/x-www-form-urlencoded");
        conn.setRequestProperty("Content-Length", String.valueOf(postBytes.length));
        try (OutputStream os = conn.getOutputStream()) {
            os.write(postBytes);
        }
        return readHttpResponse(conn);
    }

    private static HttpResult getWithBearer(String urlStr, String accessToken) throws Exception {
        HttpURLConnection conn = (HttpURLConnection) new URL(urlStr).openConnection();
        conn.setRequestMethod("GET");
        conn.setConnectTimeout(10000);
        conn.setReadTimeout(10000);
        conn.setRequestProperty("Authorization", "Bearer " + accessToken);
        return readHttpResponse(conn);
    }

    private static HttpResult readHttpResponse(HttpURLConnection conn) throws Exception {
        int code = conn.getResponseCode();
        InputStream stream = code >= 400 ? conn.getErrorStream() : conn.getInputStream();
        if (stream == null) return new HttpResult(code, "{}");
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(stream, StandardCharsets.UTF_8))) {
            StringBuilder out = new StringBuilder();
            String line;
            while ((line = reader.readLine()) != null) out.append(line);
            return new HttpResult(code, out.toString());
        } finally {
            conn.disconnect();
        }
    }

    public void oauthGoogleDeviceStart(PluginCall call) {
        NativeOAuthStorage.OAuthCreds creds = storage.loadCreds();
        if (creds == null) {
            call.reject("Import Google OAuth JSON in Drive Sync settings first");
            return;
        }
        executor.execute(() -> {
            try {
                Map<String, String> params = new LinkedHashMap<>();
                params.put("client_id", creds.clientId);
                params.put("scope", DEVICE_SCOPES);
                HttpResult res = postForm("https://oauth2.googleapis.com/device/code", params);
                JSONObject data = NativeOAuthStorage.safeParseJson(res.body);
                String deviceCode = data.optString("device_code", "");
                String userCode = data.optString("user_code", "");
                if (res.code < 200 || res.code >= 300 || deviceCode.isEmpty() || userCode.isEmpty()) {
                    String fallback = res.code >= 400 ? ("Google OAuth error (HTTP " + res.code + ")") : "Failed to start Google sign-in";
                    String err = data.optString("error_description", data.optString("error", fallback));
                    call.reject(err);
                    return;
                }
                JSObject out = new JSObject();
                out.put("deviceCode", deviceCode);
                out.put("userCode", userCode);
                out.put("verificationUrl", data.optString("verification_url", "https://www.google.com/device"));
                out.put("expiresIn", data.optInt("expires_in", 1800));
                out.put("interval", data.optInt("interval", 5));
                call.resolve(out);
            } catch (Exception e) {
                call.reject(e.getMessage() != null ? e.getMessage() : "Failed to reach Google OAuth");
            }
        });
    }

    public void oauthGoogleDevicePoll(PluginCall call) {
        NativeOAuthStorage.OAuthCreds creds = storage.loadCreds();
        String deviceCode = call.getString("deviceCode", "");
        if (creds == null) {
            JSObject out = new JSObject();
            out.put("status", "error");
            out.put("error", "OAuth credentials missing");
            call.resolve(out);
            return;
        }
        if (deviceCode == null || deviceCode.isEmpty()) {
            JSObject out = new JSObject();
            out.put("status", "error");
            out.put("error", "Missing deviceCode");
            call.resolve(out);
            return;
        }
        executor.execute(() -> {
            try {
                Map<String, String> params = new LinkedHashMap<>();
                params.put("client_id", creds.clientId);
                params.put("client_secret", creds.clientSecret);
                params.put("device_code", deviceCode);
                params.put("grant_type", "urn:ietf:params:oauth:grant-type:device_code");
                HttpResult res = postForm(creds.tokenUri, params);
                JSONObject data = NativeOAuthStorage.safeParseJson(res.body);
                String accessToken = data.optString("access_token", "");

                if (res.code < 200 || res.code >= 300 || accessToken.isEmpty()) {
                    String errCode = data.optString("error", "");
                    JSObject out = new JSObject();
                    if ("authorization_pending".equals(errCode)) {
                        out.put("status", "pending");
                    } else if ("slow_down".equals(errCode)) {
                        out.put("status", "slow_down");
                    } else if ("expired_token".equals(errCode) || "access_denied".equals(errCode) || "invalid_client".equals(errCode) || "unauthorized_client".equals(errCode)) {
                        out.put("status", "error");
                        out.put("error", data.optString("error_description", errCode));
                    } else if (res.code >= 500 || errCode.isEmpty()) {
                        out.put("status", "pending");
                    } else {
                        out.put("status", "error");
                        out.put("error", data.optString("error_description", errCode));
                    }
                    call.resolve(out);
                    return;
                }

                String email = null;
                try {
                    HttpResult uiRes = getWithBearer("https://www.googleapis.com/oauth2/v2/userinfo", accessToken);
                    if (uiRes.code >= 200 && uiRes.code < 300) {
                        JSONObject ui = NativeOAuthStorage.safeParseJson(uiRes.body);
                        String e = ui.optString("email", "");
                        if (!e.isEmpty()) email = e;
                    }
                } catch (Exception ignored) {
                }

                String existingEmail = storage.prefs().getString(NativeOAuthStorage.KEY_EMAIL, null);
                String existingRefresh = storage.decryptSecret(storage.prefs().getString(NativeOAuthStorage.KEY_REFRESH_TOKEN, null));
                String refreshToken = data.optString("refresh_token", "");
                if (refreshToken.isEmpty() && existingRefresh != null) refreshToken = existingRefresh;
                String resolvedEmail = email != null ? email : existingEmail;

                if (!refreshToken.isEmpty()) {
                    storage.prefs().edit()
                        .putString(NativeOAuthStorage.KEY_REFRESH_TOKEN, storage.encryptSecret(refreshToken))
                        .putString(NativeOAuthStorage.KEY_EMAIL, resolvedEmail)
                        .apply();
                }

                long expiresIn = data.optLong("expires_in", 3600L);
                JSObject out = new JSObject();
                out.put("status", "authorized");
                out.put("accessToken", accessToken);
                out.put("expiresAt", System.currentTimeMillis() + expiresIn * 1000L);
                out.put("email", resolvedEmail != null ? resolvedEmail : JSObject.NULL);
                call.resolve(out);
            } catch (Exception e) {
                JSObject out = new JSObject();
                out.put("status", "pending");
                call.resolve(out);
            }
        });
    }

    public void oauthGoogleToken(PluginCall call) {
        NativeOAuthStorage.OAuthCreds creds = storage.loadCreds();
        String refresh = storage.decryptSecret(storage.prefs().getString(NativeOAuthStorage.KEY_REFRESH_TOKEN, null));
        String email = storage.prefs().getString(NativeOAuthStorage.KEY_EMAIL, null);
        if (creds == null || refresh == null || refresh.isEmpty()) {
            call.reject("Not signed in to Google Drive");
            return;
        }
        executor.execute(() -> {
            try {
                Map<String, String> params = new LinkedHashMap<>();
                params.put("client_id", creds.clientId);
                params.put("client_secret", creds.clientSecret);
                params.put("refresh_token", refresh);
                params.put("grant_type", "refresh_token");
                HttpResult res = postForm(creds.tokenUri, params);
                JSONObject data = NativeOAuthStorage.safeParseJson(res.body);
                String accessToken = data.optString("access_token", "");
                if (res.code < 200 || res.code >= 300 || accessToken.isEmpty()) {
                    if ("invalid_grant".equals(data.optString("error", ""))) {
                        storage.prefs().edit().remove(NativeOAuthStorage.KEY_REFRESH_TOKEN).apply();
                    }
                    String fallback = "Token refresh failed (HTTP " + res.code + ")";
                    call.reject(data.optString("error", fallback));
                    return;
                }
                long expiresIn = data.optLong("expires_in", 3600L);
                JSObject out = new JSObject();
                out.put("accessToken", accessToken);
                out.put("expiresAt", System.currentTimeMillis() + expiresIn * 1000L);
                out.put("email", email != null ? email : JSObject.NULL);
                call.resolve(out);
            } catch (Exception e) {
                call.reject(e.getMessage() != null ? e.getMessage() : "Refresh failed");
            }
        });
    }

}
