package com.tessera.flow;

import android.Manifest;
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
import android.provider.Settings;

import androidx.core.app.ActivityCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;


import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;


@CapacitorPlugin(name = "TesseraNative")
public class TesseraNativePlugin extends Plugin {
    private static final int FOCUS_NOTIFICATION_ID = 4101;

    private final ExecutorService executor = Executors.newFixedThreadPool(2);
    private BroadcastReceiver focusCompletedReceiver;
    private NativeOAuthStorage oauthStorage;
    private NativeGoogleOAuth googleOAuth;
    private NativeBackupExporter backupExporter;

    static NativeOAuthStorage.OAuthCreds parseCredsJson(String raw) {
        return NativeOAuthStorage.parseCredsJson(raw);
    }

    @Override
    public void load() {
        super.load();
        oauthStorage = new NativeOAuthStorage(getContext());
        googleOAuth = new NativeGoogleOAuth(getContext(), oauthStorage, executor);
        backupExporter = new NativeBackupExporter(getContext(), executor);
        focusCompletedReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                JSObject payload = new JSObject();
                payload.put("title", intent != null ? intent.getStringExtra(TesseraFocusService.EXTRA_TITLE) : "Deep Focus");
                notifyListeners("focusCompleted", payload);
            }
        };
        IntentFilter filter = new IntentFilter(TesseraFocusService.ACTION_FOCUS_COMPLETED);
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
        oauthStorage.saveConfig(jsonText);
        call.resolve(oauthStorage.buildStatusObject());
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
        boolean isOvertime = Boolean.TRUE.equals(call.getBoolean("isOvertime", false));

        Intent svc = new Intent(getContext(), TesseraFocusService.class);
        svc.setAction(TesseraFocusService.ACTION_UPDATE);
        svc.putExtra(TesseraFocusService.EXTRA_RUNNING, running);
        svc.putExtra(TesseraFocusService.EXTRA_TITLE, taskTitle);
        svc.putExtra(TesseraFocusService.EXTRA_ENDS_AT, endsAtEpochMs);
        svc.putExtra(TesseraFocusService.EXTRA_REMAINING_SEC, remainingSec);
        svc.putExtra(TesseraFocusService.EXTRA_ALARM_DURATION_SEC, alarmDurationSec);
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
    public void dismissFocusAlarm(PluginCall call) {
        if (!TesseraFocusService.isAlarmRinging()) {
            call.resolve();
            return;
        }
        Intent svc = new Intent(getContext(), TesseraFocusService.class);
        svc.setAction(TesseraFocusService.ACTION_DISMISS_ALARM);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                getContext().startForegroundService(svc);
            } else {
                getContext().startService(svc);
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
        if (Build.VERSION.SDK_INT >= 33 && getActivity() != null) {
            if (getContext().checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                ActivityCompat.requestPermissions(getActivity(), new String[]{Manifest.permission.POST_NOTIFICATIONS}, 4102);
            }
        }
        call.resolve();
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
            getContext().startActivity(intent);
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
}
