package com.tessera.flow;

import android.Manifest;
import android.app.Activity;
import android.app.AlarmManager;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;
import android.provider.Settings;
import android.view.HapticFeedbackConstants;
import android.webkit.WebView;

import androidx.activity.result.ActivityResult;
import androidx.core.app.ActivityCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.File;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;


@CapacitorPlugin(
    name = "TesseraNative",
    permissions = {
        @Permission(alias = "camera", strings = { Manifest.permission.CAMERA }),
        @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS })
    }
)
public class TesseraNativePlugin extends Plugin {
    private static final int FOCUS_NOTIFICATION_ID = 4101;
    private static final String PREFS_PENDING_MEDIA = "tessera_native_pending_media";
    private static final String KEY_CAPTURE_PATH = "pending_capture_path";
    private static final String KEY_CAPTURE_MODE = "pending_capture_mode";
    private static final String KEY_CAPTURE_FOLDER = "pending_capture_folder";
    private static final String KEY_CAPTURE_HIDE = "pending_capture_hide";
    private static final String KEY_PICK_FOLDER = "pending_pick_folder";
    private static final String KEY_PICK_HIDE = "pending_pick_hide";

    private final ExecutorService executor = Executors.newFixedThreadPool(2);
    private BroadcastReceiver focusCompletedReceiver;
    private NativeOAuthStorage oauthStorage;
    private NativeGoogleOAuth googleOAuth;
    private NativeBackupExporter backupExporter;
    private NativeMediaStorage mediaStorage;

    private File pendingCaptureFile;
    private String pendingCaptureMode;
    private String pendingFolderName;
    private boolean pendingHideFromGallery;
    private String pendingPickFolderName;
    private boolean pendingPickHideFromGallery;

    static NativeOAuthStorage.OAuthCreds parseCredsJson(String raw) {
        return NativeOAuthStorage.parseCredsJson(raw);
    }

    static float clampFontScale(float fontScale) {
        if (!Float.isFinite(fontScale) || fontScale <= 0f) {
            return 1.0f;
        }
        return Math.max(0.85f, Math.min(1.35f, fontScale));
    }

    @Override
    public void load() {
        super.load();
        oauthStorage = new NativeOAuthStorage(getContext());
        googleOAuth = new NativeGoogleOAuth(getContext(), oauthStorage, executor);
        backupExporter = new NativeBackupExporter(getContext(), executor);
        mediaStorage = new NativeMediaStorage(getContext());
        focusCompletedReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                String action = intent != null ? intent.getAction() : null;
                if (TesseraFocusService.ACTION_ALARM_DISMISSED.equals(action)) {
                    notifyListeners("alarmDismissed", new JSObject());
                    return;
                }
                JSObject payload = new JSObject();
                payload.put("title", intent != null ? intent.getStringExtra(TesseraFocusService.EXTRA_TITLE) : "Deep Focus");
                notifyListeners("focusCompleted", payload);
            }
        };
        IntentFilter filter = new IntentFilter();
        filter.addAction(TesseraFocusService.ACTION_FOCUS_COMPLETED);
        filter.addAction(TesseraFocusService.ACTION_ALARM_DISMISSED);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            getContext().registerReceiver(focusCompletedReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
        } else {
            getContext().registerReceiver(focusCompletedReceiver, filter);
        }
    }

    @PluginMethod
    public void oauthGoogleStatus(PluginCall call) {
        call.resolve(oauthStorage.buildStatusObject());
    }

    @PluginMethod
    public void oauthSaveConfig(PluginCall call) {
        String jsonText = call.getString("jsonText", "");
        if (NativeOAuthStorage.parseCredsJson(jsonText) == null) {
            call.reject("Invalid Google OAuth JSON (expected installed/web credentials with client_id and client_secret)");
            return;
        }
        try {
            oauthStorage.saveConfig(jsonText);
            call.resolve(oauthStorage.buildStatusObject());
        } catch (Exception e) {
            call.reject("Unable to encrypt OAuth credentials securely: " + (e.getMessage() != null ? e.getMessage() : "keystore error"));
        }
    }

    @PluginMethod
    public void oauthClearConfig(PluginCall call) {
        oauthStorage.clearConfig();
        call.resolve(oauthStorage.buildStatusObject());
    }

    @PluginMethod
    public void oauthGoogleDisconnect(PluginCall call) {
        oauthStorage.disconnect();
        JSObject out = new JSObject();
        out.put("ok", true);
        call.resolve(out);
    }

    @PluginMethod
    public void oauthGoogleDeviceStart(PluginCall call) {
        googleOAuth.oauthGoogleDeviceStart(call);
    }

    @PluginMethod
    public void oauthGoogleDevicePoll(PluginCall call) {
        googleOAuth.oauthGoogleDevicePoll(call);
    }

    @PluginMethod
    public void oauthGoogleToken(PluginCall call) {
        googleOAuth.oauthGoogleToken(call);
    }

    @Override
    protected void handleOnDestroy() {
        if (focusCompletedReceiver != null) {
            try {
                getContext().unregisterReceiver(focusCompletedReceiver);
            } catch (Exception ignored) {
            }
            focusCompletedReceiver = null;
        }
        executor.shutdownNow();
        super.handleOnDestroy();
    }

    @PluginMethod
    public void openExternalUrl(PluginCall call) {
        String rawUrl = call.getString("url", "");
        String url = rawUrl != null ? rawUrl.trim() : "";
        String lower = url.toLowerCase(Locale.ROOT);
        if (!lower.startsWith("https://") && !lower.startsWith("http://")) {
            call.reject("Only http/https URLs can be opened externally");
            return;
        }
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            if (intent.resolveActivity(getContext().getPackageManager()) == null) {
                call.reject("No browser app available to open URL");
                return;
            }
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject(e.getMessage() != null ? e.getMessage() : "Could not open URL");
        }
    }

    @PluginMethod
    public void copyToClipboard(PluginCall call) {
        String text = call.getString("text", "");
        if (text == null) text = "";
        ClipboardManager cm = (ClipboardManager) getContext().getSystemService(Context.CLIPBOARD_SERVICE);
        if (cm != null) {
            cm.setPrimaryClip(ClipData.newPlainText("Tessera Flow", text));
        }
        call.resolve();
    }

    @PluginMethod
    public void saveBackupFile(PluginCall call) {
        backupExporter.save(call);
    }

    @PluginMethod
    public void updateFocusNotification(PluginCall call) {
        boolean running = Boolean.TRUE.equals(call.getBoolean("running", false));
        String taskTitle = call.getString("taskTitle", "Deep Focus");
        long endsAtEpochMs = call.getLong("endsAtEpochMs", System.currentTimeMillis());
        int remainingSec = call.getInt("remainingSec", 0);
        int alarmDurationSec = call.getInt("alarmDurationSec", 30);
        int alarmVolume = call.getInt("alarmVolume", TesseraFocusService.DEFAULT_ALARM_VOLUME);
        String alarmPreset = call.getString("alarmPreset", "chime");
        boolean overtimeNudge15m = Boolean.TRUE.equals(call.getBoolean("overtimeNudge15m", false));
        boolean isOvertime = Boolean.TRUE.equals(call.getBoolean("isOvertime", false));

        Intent svc = new Intent(getContext(), TesseraFocusService.class);
        svc.setAction(TesseraFocusService.ACTION_UPDATE);
        svc.putExtra(TesseraFocusService.EXTRA_RUNNING, running);
        svc.putExtra(TesseraFocusService.EXTRA_TITLE, taskTitle);
        svc.putExtra(TesseraFocusService.EXTRA_ENDS_AT, endsAtEpochMs);
        svc.putExtra(TesseraFocusService.EXTRA_REMAINING_SEC, remainingSec);
        svc.putExtra(TesseraFocusService.EXTRA_ALARM_DURATION_SEC, alarmDurationSec);
        svc.putExtra(TesseraFocusService.EXTRA_ALARM_VOLUME, alarmVolume);
        svc.putExtra(TesseraFocusService.EXTRA_ALARM_PRESET, alarmPreset);
        svc.putExtra(TesseraFocusService.EXTRA_OVERTIME_NUDGE, overtimeNudge15m);
        svc.putExtra(TesseraFocusService.EXTRA_IS_OVERTIME, isOvertime);

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                getContext().startForegroundService(svc);
            } else {
                getContext().startService(svc);
            }
        } catch (Exception e) {
            call.reject("Unable to start the focus timer service: " + (e.getMessage() != null ? e.getMessage() : "unknown error"));
            return;
        }
        call.resolve();
    }

    @PluginMethod
    public void previewFocusAlarm(PluginCall call) {
        int volume = FocusAlarmAudio.clampVolumePercent(
            call.getInt("volume", TesseraFocusService.DEFAULT_ALARM_VOLUME)
        );
        String preset = call.getString("preset", "chime");
        boolean singleShot = Boolean.TRUE.equals(call.getBoolean("singleShot", false));
        if (TesseraFocusService.isCompletionAlarmRinging()) {
            JSObject out = new JSObject();
            out.put("playing", false);
            call.resolve(out);
            return;
        }
        Intent svc = new Intent(getContext(), TesseraFocusService.class);
        svc.setAction(TesseraFocusService.ACTION_PREVIEW_ALARM);
        svc.putExtra(TesseraFocusService.EXTRA_ALARM_VOLUME, volume);
        svc.putExtra(TesseraFocusService.EXTRA_ALARM_PRESET, preset);
        svc.putExtra(TesseraFocusService.EXTRA_SINGLE_SHOT, singleShot);
        try {
            getContext().startService(svc);
        } catch (Exception e) {
            call.reject("Unable to preview focus alarm: " + (e.getMessage() != null ? e.getMessage() : "unknown error"));
            return;
        }
        JSObject out = new JSObject();
        out.put("playing", volume > 0);
        call.resolve(out);
    }

    @PluginMethod
    public void stopPreviewAlarm(PluginCall call) {
        Intent svc = new Intent(getContext(), TesseraFocusService.class);
        svc.setAction(TesseraFocusService.ACTION_STOP_PREVIEW_ALARM);
        try {
            getContext().startService(svc);
        } catch (Exception ignored) {
        }
        call.resolve();
    }

    @PluginMethod
    public void saveCustomAlarmAudio(PluginCall call) {
        String dataUrl = call.getString("dataUrl", null);
        boolean ok = FocusAlarmAudio.saveCustomAudioDataUrl(getContext(), dataUrl);
        JSObject out = new JSObject();
        out.put("ok", ok);
        call.resolve(out);
    }

    @PluginMethod
    public void isFocusAlarmRinging(PluginCall call) {
        int remainingSec = TesseraFocusService.getCompletionAlarmRemainingSec();
        boolean ringing = remainingSec > 0 && TesseraFocusService.isCompletionAlarmRinging();
        JSObject out = new JSObject();
        out.put("ringing", ringing);
        out.put("remainingSec", ringing ? remainingSec : 0);
        call.resolve(out);
    }

    @PluginMethod
    public void scheduleBreakAlarm(PluginCall call) {
        long endsAtEpochMs = call.getLong("endsAtEpochMs", 0L);
        String label = call.getString("label", "Recharge Break");
        int volume = FocusAlarmAudio.clampVolumePercent(
            call.getInt("alarmVolume", TesseraFocusService.DEFAULT_ALARM_VOLUME)
        );
        String preset = call.getString("alarmPreset", "chime");
        Intent svc = new Intent(getContext(), TesseraFocusService.class);
        svc.setAction(TesseraFocusService.ACTION_SCHEDULE_BREAK);
        svc.putExtra(TesseraFocusService.EXTRA_ENDS_AT, endsAtEpochMs);
        svc.putExtra(TesseraFocusService.EXTRA_TITLE, label);
        svc.putExtra(TesseraFocusService.EXTRA_ALARM_VOLUME, volume);
        svc.putExtra(TesseraFocusService.EXTRA_ALARM_PRESET, preset);
        try {
            getContext().startService(svc);
        } catch (Exception ignored) {
        }
        call.resolve();
    }

    @PluginMethod
    public void cancelBreakAlarm(PluginCall call) {
        FocusAlarmScheduler.cancelBreakAlarm(getContext());
        if (TesseraFocusService.isTimerActive() || TesseraFocusService.isAlarmRinging()) {
            Intent svc = new Intent(getContext(), TesseraFocusService.class);
            svc.setAction(TesseraFocusService.ACTION_CANCEL_BREAK);
            try {
                getContext().startService(svc);
            } catch (Exception ignored) {
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void updateAlarmVolume(PluginCall call) {
        if (!TesseraFocusService.isAlarmRinging()) {
            call.resolve();
            return;
        }
        int volume = FocusAlarmAudio.clampVolumePercent(
            call.getInt("volume", TesseraFocusService.DEFAULT_ALARM_VOLUME)
        );
        Intent svc = new Intent(getContext(), TesseraFocusService.class);
        svc.setAction(TesseraFocusService.ACTION_UPDATE_ALARM_VOLUME);
        svc.putExtra(TesseraFocusService.EXTRA_ALARM_VOLUME, volume);
        try {
            getContext().startService(svc);
        } catch (Exception ignored) {
        }
        call.resolve();
    }

    @PluginMethod
    public void dismissFocusAlarm(PluginCall call) {
        if (!TesseraFocusService.isAlarmRinging() && !TesseraFocusService.isTimerActive()) {
            call.resolve();
            return;
        }
        Intent svc = new Intent(getContext(), TesseraFocusService.class);
        svc.setAction(TesseraFocusService.ACTION_DISMISS_ALARM);
        try {
            getContext().startService(svc);
        } catch (IllegalStateException e) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                svc.putExtra(TesseraFocusService.EXTRA_STARTED_AS_FOREGROUND, true);
                try {
                    getContext().startForegroundService(svc);
                } catch (Exception ignored) {
                }
            }
        } catch (Exception ignored) {
        }
        call.resolve();
    }

    @PluginMethod
    public void hasNotificationPermission(PluginCall call) {
        boolean granted = Build.VERSION.SDK_INT < 33
            || getContext().checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
        JSObject out = new JSObject();
        out.put("granted", granted);
        call.resolve(out);
    }

    @PluginMethod
    public void requestNotificationPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT < 33 || getActivity() == null) {
            JSObject out = new JSObject();
            out.put("granted", Build.VERSION.SDK_INT < 33);
            call.resolve(out);
            return;
        }
        if (getContext().checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) {
            JSObject out = new JSObject();
            out.put("granted", true);
            call.resolve(out);
            return;
        }
        android.content.SharedPreferences prefs = getContext().getSharedPreferences(PREFS_PENDING_MEDIA, Context.MODE_PRIVATE);
        boolean previouslyPrompted = prefs.getBoolean("notif_permission_prompted", false);
        boolean shouldShowRationale = ActivityCompat.shouldShowRequestPermissionRationale(
            getActivity(),
            Manifest.permission.POST_NOTIFICATIONS
        );
        if (previouslyPrompted && !shouldShowRationale) {
            openNotificationSettingsFallback();
            JSObject out = new JSObject();
            out.put("granted", false);
            out.put("openedSettings", true);
            call.resolve(out);
            return;
        }
        requestPermissionForAlias("notifications", call, "handleNotificationPermissionResult");
    }

    @PermissionCallback
    private void handleNotificationPermissionResult(PluginCall call) {
        boolean granted = Build.VERSION.SDK_INT < 33
            || getContext().checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
        android.content.SharedPreferences prefs = getContext().getSharedPreferences(PREFS_PENDING_MEDIA, Context.MODE_PRIVATE);
        boolean previouslyPrompted = prefs.getBoolean("notif_permission_prompted", false);
        prefs.edit().putBoolean("notif_permission_prompted", true).apply();
        if (!granted && previouslyPrompted && getActivity() != null
            && !ActivityCompat.shouldShowRequestPermissionRationale(getActivity(), Manifest.permission.POST_NOTIFICATIONS)) {
            openNotificationSettingsFallback();
        }
        JSObject out = new JSObject();
        out.put("granted", granted);
        call.resolve(out);
    }

    private void openNotificationSettingsFallback() {
        try {
            MainActivity.suppressNextBubbleOnStop();
            Intent intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
            intent.putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName());
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
        } catch (Exception ignored) {
        }
    }

    @PluginMethod
    public void hasExactAlarmPermission(PluginCall call) {
        boolean granted = Build.VERSION.SDK_INT < Build.VERSION_CODES.S;
        if (!granted) {
            AlarmManager alarmManager = (AlarmManager) getContext().getSystemService(Context.ALARM_SERVICE);
            granted = alarmManager != null && alarmManager.canScheduleExactAlarms();
        }
        JSObject out = new JSObject();
        out.put("granted", granted);
        call.resolve(out);
    }

    @PluginMethod
    public void requestExactAlarmPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
            call.resolve();
            return;
        }
        try {
            AlarmManager alarmManager = (AlarmManager) getContext().getSystemService(Context.ALARM_SERVICE);
            if (alarmManager != null && !alarmManager.canScheduleExactAlarms()) {
                Intent intent = new Intent(
                    Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
                    Uri.parse("package:" + getContext().getPackageName())
                );
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(intent);
            }
            call.resolve();
        } catch (Exception e) {
            call.reject("Unable to open exact alarm settings: " + (e.getMessage() != null ? e.getMessage() : "unknown error"));
        }
    }

    @PluginMethod
    public void hasOverlayPermission(PluginCall call) {
        boolean granted = Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(getContext());
        JSObject out = new JSObject();
        out.put("granted", granted);
        call.resolve(out);
    }

    @PluginMethod
    public void requestOverlayPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(getContext())) {
            MainActivity.suppressNextBubbleOnStop();
            Intent intent = new Intent(
                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                Uri.parse("package:" + getContext().getPackageName())
            );
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            try {
                getContext().startActivity(intent);
            } catch (Exception e) {
                call.reject("Unable to open overlay settings: " + (e.getMessage() != null ? e.getMessage() : "unknown error"));
                return;
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void clearFocusNotification(PluginCall call) {
        Intent svc = new Intent(getContext(), TesseraFocusService.class);
        svc.setAction(TesseraFocusService.ACTION_STOP);
        boolean stopCommandSent = false;
        try {
            getContext().startService(svc);
            stopCommandSent = true;
        } catch (Exception ignored) {
        }
        // Also clear synchronously in case Android refuses a background service start.
        AlarmManager alarmManager = (AlarmManager) getContext().getSystemService(Context.ALARM_SERVICE);
        Intent alarmIntent = new Intent(getContext(), TesseraAlarmReceiver.class);
        alarmIntent.setAction(TesseraFocusService.ACTION_ALARM_FIRED);
        int pendingFlags = PendingIntent.FLAG_NO_CREATE;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) pendingFlags |= PendingIntent.FLAG_IMMUTABLE;
        try {
            PendingIntent alarmPendingIntent = PendingIntent.getBroadcast(
                getContext(),
                TesseraFocusService.ALARM_PENDING_INTENT_RC,
                alarmIntent,
                pendingFlags
            );
            if (alarmManager != null && alarmPendingIntent != null) {
                alarmManager.cancel(alarmPendingIntent);
                alarmPendingIntent.cancel();
            }
        } catch (Exception ignored) {
        }
        getContext()
            .getSharedPreferences(TesseraFocusService.TIMER_STATE_PREFS, Context.MODE_PRIVATE)
            .edit()
            .clear()
            .apply();
        if (!stopCommandSent) {
            try {
                getContext().stopService(svc);
            } catch (Exception ignored) {
            }
        }
        NotificationManager nm = (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) nm.cancel(FOCUS_NOTIFICATION_ID);
        call.resolve();
    }

    @PluginMethod
    public void setSystemBarTheme(PluginCall call) {
        String theme = call.getString("theme", "warm");
        boolean isDark = "obsidian".equals(theme);
        if (getActivity() != null) {
            getActivity().runOnUiThread(() -> MainActivity.applySystemBarTheme(getActivity(), isDark));
        }
        call.resolve();
    }

    @PluginMethod
    public void getFontScale(PluginCall call) {
        float raw = getContext().getResources().getConfiguration().fontScale;
        JSObject out = new JSObject();
        out.put("fontScale", clampFontScale(raw));
        call.resolve(out);
    }

    @PluginMethod
    public void hapticFeedback(PluginCall call) {
        String style = call.getString("style", "tick");
        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView != null) {
            int constant;
            if ("confirm".equals(style)) {
                constant = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
                    ? HapticFeedbackConstants.CONFIRM
                    : HapticFeedbackConstants.CONTEXT_CLICK;
            } else if ("warning".equals(style)) {
                constant = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
                    ? HapticFeedbackConstants.REJECT
                    : HapticFeedbackConstants.LONG_PRESS;
            } else {
                constant = HapticFeedbackConstants.CLOCK_TICK;
            }
            webView.post(() -> webView.performHapticFeedback(constant));
        }
        call.resolve();
    }

    @PluginMethod
    public void syncMediaStorageSettings(PluginCall call) {
        String folderName = call.getString("folderName", NativeMediaStorage.DEFAULT_FOLDER_NAME);
        boolean hideFromGallery = Boolean.TRUE.equals(call.getBoolean("hideFromGallery", true));
        executor.execute(() -> {
            try {
                call.resolve(mediaStorage.getStorageInfo(folderName, hideFromGallery));
            } catch (Exception e) {
                call.reject(e.getMessage() != null ? e.getMessage() : "Unable to sync media storage");
            }
        });
    }

    @PluginMethod
    public void getMediaStorageInfo(PluginCall call) {
        String folderName = call.getString("folderName", NativeMediaStorage.DEFAULT_FOLDER_NAME);
        boolean hideFromGallery = Boolean.TRUE.equals(call.getBoolean("hideFromGallery", true));
        executor.execute(() -> {
            try {
                call.resolve(mediaStorage.getStorageInfo(folderName, hideFromGallery));
            } catch (Exception e) {
                call.reject(e.getMessage() != null ? e.getMessage() : "Unable to read media storage info");
            }
        });
    }

    @PluginMethod
    public void captureMedia(PluginCall call) {
        if (getActivity() == null) {
            call.reject("Activity unavailable");
            return;
        }
        if (getPermissionState("camera") != PermissionState.GRANTED) {
            requestPermissionForAlias("camera", call, "cameraPermissionCallback");
            return;
        }
        launchCameraIntent(call);
    }

    @PermissionCallback
    private void cameraPermissionCallback(PluginCall call) {
        if (getPermissionState("camera") == PermissionState.GRANTED) {
            launchCameraIntent(call);
        } else {
            call.reject("Camera permission is required to capture photos and videos.");
        }
    }

    private void launchCameraIntent(PluginCall call) {
        String rawMode = call.getString("mode", "photo");
        String mode = "video".equalsIgnoreCase(rawMode) ? "video" : "photo";
        String folderName = call.getString("folderName", NativeMediaStorage.DEFAULT_FOLDER_NAME);
        boolean hideFromGallery = Boolean.TRUE.equals(call.getBoolean("hideFromGallery", true));

        try {
            File targetFile = mediaStorage.createCaptureTargetFile(mode, folderName, hideFromGallery);
            Uri outputUri = mediaStorage.getFileProviderUri(targetFile);
            Intent intent = new Intent(
                "video".equals(mode) ? MediaStore.ACTION_VIDEO_CAPTURE : MediaStore.ACTION_IMAGE_CAPTURE
            );
            intent.putExtra(MediaStore.EXTRA_OUTPUT, outputUri);
            intent.setClipData(ClipData.newRawUri("", outputUri));
            intent.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);

            if (intent.resolveActivity(getContext().getPackageManager()) == null) {
                //noinspection ResultOfMethodCallIgnored
                targetFile.delete();
                call.reject("No camera app available on this device.");
                return;
            }

            pendingCaptureFile = targetFile;
            pendingCaptureMode = mode;
            pendingFolderName = folderName;
            pendingHideFromGallery = hideFromGallery;
            getContext()
                .getSharedPreferences(PREFS_PENDING_MEDIA, Context.MODE_PRIVATE)
                .edit()
                .putString(KEY_CAPTURE_PATH, targetFile.getAbsolutePath())
                .putString(KEY_CAPTURE_MODE, mode)
                .putString(KEY_CAPTURE_FOLDER, folderName)
                .putBoolean(KEY_CAPTURE_HIDE, hideFromGallery)
                .apply();
            MainActivity.suppressNextBubbleOnStop();
            startActivityForResult(call, intent, "handleMediaCaptureResult");
        } catch (Exception e) {
            clearPendingCapturePrefs();
            call.reject(e.getMessage() != null ? e.getMessage() : "Failed to launch camera");
        }
    }

    private void clearPendingCapturePrefs() {
        pendingCaptureFile = null;
        pendingCaptureMode = null;
        pendingFolderName = null;
        if (getContext() != null) {
            getContext()
                .getSharedPreferences(PREFS_PENDING_MEDIA, Context.MODE_PRIVATE)
                .edit()
                .remove(KEY_CAPTURE_PATH)
                .remove(KEY_CAPTURE_MODE)
                .remove(KEY_CAPTURE_FOLDER)
                .remove(KEY_CAPTURE_HIDE)
                .apply();
        }
    }

    private void clearPendingPickPrefs() {
        pendingPickFolderName = null;
        if (getContext() != null) {
            getContext()
                .getSharedPreferences(PREFS_PENDING_MEDIA, Context.MODE_PRIVATE)
                .edit()
                .remove(KEY_PICK_FOLDER)
                .remove(KEY_PICK_HIDE)
                .apply();
        }
    }

    @ActivityCallback
    private void handleMediaCaptureResult(PluginCall call, ActivityResult result) {
        android.content.SharedPreferences pendingPrefs = getContext()
            .getSharedPreferences(PREFS_PENDING_MEDIA, Context.MODE_PRIVATE);
        File capturedFile = pendingCaptureFile;
        if (capturedFile == null) {
            String savedPath = pendingPrefs.getString(KEY_CAPTURE_PATH, null);
            if (savedPath != null && !savedPath.isEmpty()) {
                capturedFile = new File(savedPath);
            }
        }
        String mode = pendingCaptureMode != null
            ? pendingCaptureMode
            : pendingPrefs.getString(KEY_CAPTURE_MODE, "photo");
        String folderName = pendingFolderName != null
            ? pendingFolderName
            : pendingPrefs.getString(KEY_CAPTURE_FOLDER, NativeMediaStorage.DEFAULT_FOLDER_NAME);
        boolean hideFromGallery = pendingCaptureFile != null
            ? pendingHideFromGallery
            : pendingPrefs.getBoolean(KEY_CAPTURE_HIDE, true);
        clearPendingCapturePrefs();

        if (call == null) {
            if (capturedFile != null && capturedFile.length() == 0) {
                //noinspection ResultOfMethodCallIgnored
                capturedFile.delete();
            }
            return;
        }

        if (result == null || result.getResultCode() != Activity.RESULT_OK || capturedFile == null || !capturedFile.exists() || capturedFile.length() <= 0) {
            if (capturedFile != null && capturedFile.exists()) {
                //noinspection ResultOfMethodCallIgnored
                capturedFile.delete();
            }
            JSObject out = new JSObject();
            out.put("cancelled", true);
            call.resolve(out);
            return;
        }

        final File resolvedCaptureFile = capturedFile;
        final String mimeType = "video".equals(mode) ? "video/mp4" : "image/jpeg";
        executor.execute(() -> {
            try {
                File dir = mediaStorage.resolveMediaDir(folderName);
                mediaStorage.ensureNoMediaFile(dir, hideFromGallery);
                if (!hideFromGallery) {
                    mediaStorage.publishToGalleryIfRequested(resolvedCaptureFile, mimeType, folderName);
                }
                String thumb = mediaStorage.createThumbnailDataUrl(resolvedCaptureFile, mimeType);
                JSObject out = new JSObject();
                out.put("cancelled", false);
                out.put("name", resolvedCaptureFile.getName());
                out.put("size", resolvedCaptureFile.length());
                out.put("type", mimeType);
                out.put("localPath", resolvedCaptureFile.getAbsolutePath());
                out.put("thumbnailDataUrl", thumb);
                out.put("source", mode);
                call.resolve(out);
            } catch (Exception e) {
                call.reject(e.getMessage() != null ? e.getMessage() : "Failed to store captured media");
            }
        });
    }

    @PluginMethod
    public void pickFilesToDedicatedStorage(PluginCall call) {
        if (getActivity() == null) {
            call.reject("Activity unavailable");
            return;
        }
        pendingPickFolderName = call.getString("folderName", NativeMediaStorage.DEFAULT_FOLDER_NAME);
        pendingPickHideFromGallery = Boolean.TRUE.equals(call.getBoolean("hideFromGallery", true));
        getContext()
            .getSharedPreferences(PREFS_PENDING_MEDIA, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_PICK_FOLDER, pendingPickFolderName)
            .putBoolean(KEY_PICK_HIDE, pendingPickHideFromGallery)
            .apply();

        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("*/*");
        intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

        MainActivity.suppressNextBubbleOnStop();
        try {
            startActivityForResult(call, intent, "handlePickFilesResult");
        } catch (android.content.ActivityNotFoundException e) {
            clearPendingPickPrefs();
            call.reject("No file picker available on this device.");
        }
    }

    @ActivityCallback
    private void handlePickFilesResult(PluginCall call, ActivityResult result) {
        android.content.SharedPreferences pendingPrefs = getContext()
            .getSharedPreferences(PREFS_PENDING_MEDIA, Context.MODE_PRIVATE);
        String folderName = pendingPickFolderName != null
            ? pendingPickFolderName
            : (call != null
                ? call.getString("folderName", pendingPrefs.getString(KEY_PICK_FOLDER, NativeMediaStorage.DEFAULT_FOLDER_NAME))
                : pendingPrefs.getString(KEY_PICK_FOLDER, NativeMediaStorage.DEFAULT_FOLDER_NAME));
        boolean hideFromGallery = pendingPickFolderName != null
            ? pendingPickHideFromGallery
            : (call != null
                ? Boolean.TRUE.equals(call.getBoolean("hideFromGallery", pendingPrefs.getBoolean(KEY_PICK_HIDE, true)))
                : pendingPrefs.getBoolean(KEY_PICK_HIDE, true));
        clearPendingPickPrefs();
        if (call == null) return;

        if (result == null || result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            JSObject out = new JSObject();
            out.put("cancelled", true);
            out.put("files", new JSArray());
            call.resolve(out);
            return;
        }

        Intent data = result.getData();
        List<Uri> uris = new ArrayList<>();
        ClipData clip = data.getClipData();
        if (clip != null) {
            for (int i = 0; i < clip.getItemCount(); i++) {
                Uri itemUri = clip.getItemAt(i).getUri();
                if (itemUri != null) uris.add(itemUri);
            }
        } else if (data.getData() != null) {
            uris.add(data.getData());
        }

        if (uris.isEmpty()) {
            JSObject out = new JSObject();
            out.put("cancelled", true);
            out.put("files", new JSArray());
            call.resolve(out);
            return;
        }

        executor.execute(() -> {
            JSArray files = new JSArray();
            for (Uri uri : uris) {
                try {
                    JSObject copied = mediaStorage.copyContentUriToDedicatedFolder(uri, folderName, hideFromGallery);
                    if (copied != null) files.put(copied);
                } catch (Exception ignored) {
                }
            }
            JSObject out = new JSObject();
            out.put("cancelled", false);
            out.put("files", files);
            call.resolve(out);
        });
    }

    @PluginMethod
    public void deleteManagedMediaFile(PluginCall call) {
        String localPath = call.getString("localPath", "");
        executor.execute(() -> {
            boolean ok = mediaStorage.deleteManagedMediaFile(localPath);
            JSObject out = new JSObject();
            out.put("ok", ok);
            call.resolve(out);
        });
    }

    @PluginMethod
    public void openLocalMediaFile(PluginCall call) {
        String localPath = call.getString("localPath", "");
        String mimeType = call.getString("mimeType", null);
        try {
            mediaStorage.openLocalFileExternally(getActivity(), localPath, mimeType);
            call.resolve();
        } catch (Exception e) {
            call.reject(e.getMessage() != null ? e.getMessage() : "Unable to open media file");
        }
    }
}
