package com.tessera.flow;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import com.getcapacitor.JSObject;

import org.json.JSONObject;

import java.nio.charset.StandardCharsets;
import java.security.InvalidKeyException;
import java.security.KeyStore;
import java.security.UnrecoverableKeyException;

import javax.crypto.AEADBadTagException;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

final class NativeOAuthStorage {
    private static final String PREFS_NAME = "tessera_oauth_prefs";
    private static final String KEY_OAUTH_JSON = "oauth_json";
    static final String KEY_REFRESH_TOKEN = "refresh_token";
    static final String KEY_EMAIL = "email";
    private static final String KEYSTORE_ALIAS = "tessera_oauth_aes_key";
    private static final String ENC_PREFIX = "enc:v1:";

    static final class OAuthCreds {
        final String clientId;
        final String clientSecret;
        final String tokenUri;
        OAuthCreds(String clientId, String clientSecret, String tokenUri) {
            this.clientId = clientId;
            this.clientSecret = clientSecret;
            this.tokenUri = tokenUri;
        }
    }

    private final Context context;

    NativeOAuthStorage(Context context) {
        this.context = context.getApplicationContext();
    }

    SharedPreferences prefs() {
        return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    private static SecretKey generateSecretKey() throws Exception {
        KeyGenerator kg = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        kg.init(new KeyGenParameterSpec.Builder(
            KEYSTORE_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build());
        return kg.generateKey();
    }

    private static SecretKey getOrCreateSecretKey() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (ks.containsAlias(KEYSTORE_ALIAS)) {
            try {
                KeyStore.Entry entry = ks.getEntry(KEYSTORE_ALIAS, null);
                if (entry instanceof KeyStore.SecretKeyEntry) {
                    SecretKey key = ((KeyStore.SecretKeyEntry) entry).getSecretKey();
                    if (key != null) return key;
                }
            } catch (UnrecoverableKeyException ignored) {
            }
            ks.deleteEntry(KEYSTORE_ALIAS);
        }
        return generateSecretKey();
    }

    private static SecretKey resetSecretKey() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (ks.containsAlias(KEYSTORE_ALIAS)) {
            ks.deleteEntry(KEYSTORE_ALIAS);
        }
        return generateSecretKey();
    }

    private static String encryptWithKey(SecretKey key, String plain) throws Exception {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, key);
        byte[] iv = cipher.getIV();
        byte[] enc = cipher.doFinal(plain.getBytes(StandardCharsets.UTF_8));
        byte[] combined = new byte[iv.length + enc.length];
        System.arraycopy(iv, 0, combined, 0, iv.length);
        System.arraycopy(enc, 0, combined, iv.length, enc.length);
        return ENC_PREFIX + Base64.encodeToString(combined, Base64.NO_WRAP);
    }

    String encryptSecret(String plain) {
        if (plain == null || plain.isEmpty()) return plain;
        try {
            return encryptWithKey(getOrCreateSecretKey(), plain);
        } catch (InvalidKeyException | UnrecoverableKeyException e) {
            try {
                return encryptWithKey(resetSecretKey(), plain);
            } catch (Exception retryErr) {
                throw new IllegalStateException("AndroidKeyStore encryption failed after key reset", retryErr);
            }
        } catch (Exception e) {
            throw new IllegalStateException("AndroidKeyStore encryption failed", e);
        }
    }

    String decryptSecret(String stored) {
        if (stored == null || stored.isEmpty()) return stored;
        if (!stored.startsWith(ENC_PREFIX)) return stored;
        try {
            byte[] combined = Base64.decode(stored.substring(ENC_PREFIX.length()), Base64.NO_WRAP);
            if (combined.length <= 12) return null;
            byte[] iv = new byte[12];
            byte[] enc = new byte[combined.length - 12];
            System.arraycopy(combined, 0, iv, 0, 12);
            System.arraycopy(combined, 12, enc, 0, enc.length);
            SecretKey key = getOrCreateSecretKey();
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(128, iv));
            return new String(cipher.doFinal(enc), StandardCharsets.UTF_8);
        } catch (InvalidKeyException | UnrecoverableKeyException | AEADBadTagException e) {
            try {
                resetSecretKey();
            } catch (Exception ignored) {
            }
            clearConfig();
            return null;
        } catch (Exception e) {
            return null;
        }
    }

    OAuthCreds loadCreds() {
        String raw = decryptSecret(prefs().getString(KEY_OAUTH_JSON, null));
        OAuthCreds fromPrefs = parseCredsJson(raw);
        if (fromPrefs != null) return fromPrefs;

        String envClientId = BuildConfig.GOOGLE_CLIENT_ID != null ? BuildConfig.GOOGLE_CLIENT_ID.trim() : "";
        String envClientSecret = BuildConfig.GOOGLE_CLIENT_SECRET != null ? BuildConfig.GOOGLE_CLIENT_SECRET.trim() : "";
        if (!envClientId.isEmpty() && !envClientSecret.isEmpty()) {
            String tokenUri = BuildConfig.GOOGLE_TOKEN_URI != null && !BuildConfig.GOOGLE_TOKEN_URI.trim().isEmpty()
                ? BuildConfig.GOOGLE_TOKEN_URI.trim()
                : "https://oauth2.googleapis.com/token";
            return new OAuthCreds(envClientId, envClientSecret, tokenUri);
        }
        return null;
    }

    static OAuthCreds parseCredsJson(String raw) {
        if (raw == null || raw.trim().isEmpty()) return null;
        try {
            JSONObject root = new JSONObject(raw);
            JSONObject cfg = root.has("installed") ? root.optJSONObject("installed") : root.optJSONObject("web");
            if (cfg == null && root.has("client_id")) {
                cfg = root;
            }
            if (cfg == null) return null;
            String clientId = cfg.optString("client_id", "").trim();
            String clientSecret = cfg.optString("client_secret", "").trim();
            if (clientId.isEmpty() || clientSecret.isEmpty()) return null;
            String tokenUri = cfg.optString("token_uri", "").trim();
            if (tokenUri.isEmpty()) {
                tokenUri = "https://oauth2.googleapis.com/token";
            } else if (!tokenUri.toLowerCase(java.util.Locale.ROOT).startsWith("https://")) {
                return null;
            }
            return new OAuthCreds(clientId, clientSecret, tokenUri);
        } catch (Exception e) {
            return null;
        }
    }

    static JSONObject safeParseJson(String body) {
        if (body == null || body.trim().isEmpty()) return new JSONObject();
        try {
            return new JSONObject(body);
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    JSObject buildStatusObject() {
        OAuthCreds creds = loadCreds();
        String refresh = decryptSecret(prefs().getString(KEY_REFRESH_TOKEN, null));
        String email = prefs().getString(KEY_EMAIL, null);
        JSObject out = new JSObject();
        out.put("configured", creds != null);
        out.put("clientId", creds != null ? creds.clientId : JSObject.NULL);
        out.put("hasRefreshToken", refresh != null && !refresh.isEmpty());
        out.put("email", email != null && !email.isEmpty() ? email : JSObject.NULL);
        return out;
    }

    void saveConfig(String jsonText) {
        prefs().edit().putString(KEY_OAUTH_JSON, encryptSecret(jsonText)).apply();
    }

    void clearConfig() {
        prefs().edit().remove(KEY_OAUTH_JSON).remove(KEY_REFRESH_TOKEN).remove(KEY_EMAIL).apply();
    }

    void disconnect() {
        prefs().edit().remove(KEY_REFRESH_TOKEN).remove(KEY_EMAIL).apply();
    }
}
