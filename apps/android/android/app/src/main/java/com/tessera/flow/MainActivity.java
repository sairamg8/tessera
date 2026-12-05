package com.tessera.flow;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.KeyEvent;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.WebView;

import java.util.Locale;

import androidx.activity.OnBackPressedCallback;
import androidx.core.app.ActivityCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private static final int WARM_BG = Color.parseColor("#F6F8FC");
    private static final int OBSIDIAN_BG = Color.parseColor("#0A0D14");
    static final String PREFS_NAME = "tessera_oauth_prefs";
    static final String KEY_IS_DARK = "ui_theme_is_dark";
    private static volatile boolean suppressNextBubbleOnStop = false;
    private long suppressVolumeKeyUpUntilMs = 0L;

    public static void suppressNextBubbleOnStop() {
        suppressNextBubbleOnStop = true;
    }

    public static float clampFontScale(float fontScale) {
        return TesseraNativePlugin.clampFontScale(fontScale);
    }

    private void syncWebViewTypographyScale() {
        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView == null) return;
        // Lock WebView textZoom so Android 14+ non-linear sp scaling never multiplies CSS rem/px twice.
        webView.getSettings().setTextZoom(100);
        float clamped = TesseraNativePlugin.clampFontScale(getResources().getConfiguration().fontScale);
        String scaleStr = String.format(Locale.US, "%.3f", clamped);
        webView.post(() -> webView.evaluateJavascript(
            "(function(){ if (document && document.documentElement) { document.documentElement.style.setProperty('--os-font-scale', '" + scaleStr + "'); } })()",
            null
        ));
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(TesseraNativePlugin.class);
        super.onCreate(savedInstanceState);
        syncWebViewTypographyScale();

        Window window = getWindow();
        WindowCompat.setDecorFitsSystemWindows(window, false);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = window.getAttributes();
            lp.layoutInDisplayCutoutMode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
                ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
                : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            window.setAttributes(lp);
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            window.setStatusBarColor(Color.TRANSPARENT);
            window.setNavigationBarColor(Color.TRANSPARENT);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            window.setNavigationBarContrastEnforced(false);
        }

        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        boolean savedDark = prefs.getBoolean(KEY_IS_DARK, false);
        applySystemBarTheme(this, savedDark);

        View content = findViewById(android.R.id.content);
        if (content != null) {
            ViewCompat.setOnApplyWindowInsetsListener(content, (v, windowInsets) -> {
                Insets bars = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars()
                        | WindowInsetsCompat.Type.displayCutout()
                        | WindowInsetsCompat.Type.ime()
                );
                v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return new WindowInsetsCompat.Builder(windowInsets)
                    .setInsets(
                        WindowInsetsCompat.Type.systemBars()
                            | WindowInsetsCompat.Type.displayCutout()
                            | WindowInsetsCompat.Type.ime(),
                        Insets.NONE
                    )
                    .setVisible(WindowInsetsCompat.Type.ime(), false)
                    .build();
            });
            ViewCompat.requestApplyInsets(content);
        }

        if (Build.VERSION.SDK_INT >= 33) {
            if (checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                ActivityCompat.requestPermissions(this, new String[]{Manifest.permission.POST_NOTIFICATIONS}, 4102);
            }
        }

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView webView = getBridge() != null ? getBridge().getWebView() : null;
                if (webView == null) {
                    moveTaskToBack(true);
                    return;
                }
                webView.evaluateJavascript(
                    "(function(){ return typeof window.__tesseraHandleAndroidBack === 'function' && window.__tesseraHandleAndroidBack(); })()",
                    result -> {
                        if (!"true".equals(result)) {
                            runOnUiThread(() -> moveTaskToBack(true));
                        }
                    }
                );
            }
        });

        handleNotificationLaunchIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleNotificationLaunchIntent(intent);
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        if (event != null) {
            int keyCode = event.getKeyCode();
            boolean isVolumeKey = keyCode == KeyEvent.KEYCODE_VOLUME_UP
                || keyCode == KeyEvent.KEYCODE_VOLUME_DOWN
                || keyCode == KeyEvent.KEYCODE_VOLUME_MUTE;
            if (isVolumeKey) {
                if (TesseraFocusService.isAlarmRinging()) {
                    if (event.getAction() == KeyEvent.ACTION_DOWN) {
                        suppressVolumeKeyUpUntilMs = SystemClock.elapsedRealtime() + 800L;
                        silenceRingingAlarm();
                    }
                    return true;
                }
                if (event.getAction() == KeyEvent.ACTION_UP
                    && SystemClock.elapsedRealtime() <= suppressVolumeKeyUpUntilMs) {
                    return true;
                }
            }
        }
        return super.dispatchKeyEvent(event);
    }

    private void silenceRingingAlarm() {
        Intent dismiss = new Intent(this, TesseraFocusService.class);
        dismiss.setAction(TesseraFocusService.ACTION_DISMISS_ALARM);
        try {
            startService(dismiss);
        } catch (Exception ignored) {
        }
        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView != null) {
            webView.post(() -> webView.evaluateJavascript(
                "(function(){ if (typeof window.__tesseraSilenceAlarm === 'function') window.__tesseraSilenceAlarm(); })()",
                null
            ));
        }
    }

    private void handleNotificationLaunchIntent(Intent intent) {
        if (intent != null && intent.getBooleanExtra(TesseraFocusService.EXTRA_FROM_NOTIFICATION, false)) {
            silenceRingingAlarm();
        }
    }

    @Override
    public void onStart() {
        super.onStart();
        syncWebViewTypographyScale();
        suppressNextBubbleOnStop = false;
        if (TesseraFocusService.isTimerActive()) {
            Intent hide = new Intent(this, TesseraFocusService.class);
            hide.setAction(TesseraFocusService.ACTION_HIDE_BUBBLE);
            try {
                startService(hide);
            } catch (Exception ignored) {
            }
        }
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        syncWebViewTypographyScale();
    }

    @Override
    public void onStop() {
        super.onStop();
        if (suppressNextBubbleOnStop) {
            suppressNextBubbleOnStop = false;
            return;
        }
        if (TesseraFocusService.isTimerActive()) {
            Intent show = new Intent(this, TesseraFocusService.class);
            show.setAction(TesseraFocusService.ACTION_SHOW_BUBBLE);
            try {
                startService(show);
            } catch (Exception ignored) {
            }
        }
    }

    public static void applySystemBarTheme(Activity activity, boolean isDark) {
        if (activity == null) return;
        activity.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(KEY_IS_DARK, isDark)
            .apply();

        Window window = activity.getWindow();
        if (window == null) return;
        int bg = isDark ? OBSIDIAN_BG : WARM_BG;
        View decor = window.getDecorView();
        decor.setBackgroundColor(bg);
        View content = activity.findViewById(android.R.id.content);
        if (content != null) {
            content.setBackgroundColor(bg);
        }
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, decor);
        if (controller != null) {
            controller.setAppearanceLightStatusBars(!isDark);
            controller.setAppearanceLightNavigationBars(!isDark);
        }
    }
}
