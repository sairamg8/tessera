package com.tessera.flow;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.WebView;

import androidx.activity.OnBackPressedCallback;
import androidx.core.app.ActivityCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private static final int WARM_BG = Color.parseColor("#FAF6EE");
    private static final int OBSIDIAN_BG = Color.parseColor("#0A0D14");
    static final String PREFS_NAME = "tessera_oauth_prefs";
    static final String KEY_IS_DARK = "ui_theme_is_dark";
    private static volatile boolean suppressNextBubbleOnStop = false;

    public static void suppressNextBubbleOnStop() {
        suppressNextBubbleOnStop = true;
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(TesseraNativePlugin.class);
        super.onCreate(savedInstanceState);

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
                );
                v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return windowInsets;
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

    private void handleNotificationLaunchIntent(Intent intent) {
        if (intent != null && intent.getBooleanExtra(TesseraFocusService.EXTRA_FROM_NOTIFICATION, false)) {
            if (TesseraFocusService.isAlarmRinging()) {
                Intent dismiss = new Intent(this, TesseraFocusService.class);
                dismiss.setAction(TesseraFocusService.ACTION_DISMISS_ALARM);
                try {
                    startService(dismiss);
                } catch (Exception ignored) {
                }
            }
        }
    }

    @Override
    public void onStart() {
        super.onStart();
        suppressNextBubbleOnStop = false;
        Intent hide = new Intent(this, TesseraFocusService.class);
        hide.setAction(TesseraFocusService.ACTION_HIDE_BUBBLE);
        try {
            startService(hide);
        } catch (Exception ignored) {
        }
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
