package com.tessera.flow;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.Handler;

final class FocusAlarmScheduler {
    private static final int ALARM_PENDING_INTENT_RC = TesseraFocusService.ALARM_PENDING_INTENT_RC;

    private final TesseraFocusService service;
    private final Handler handler;
    private Runnable completionRunnable;

    FocusAlarmScheduler(TesseraFocusService service, Handler handler) {
        this.service = service;
        this.handler = handler;
    }

    private PendingIntent buildAlarmPendingIntent(String title, int alarmSec) {
        Intent alarmIntent = new Intent(service, TesseraAlarmReceiver.class);
        alarmIntent.setAction(TesseraFocusService.ACTION_ALARM_FIRED);
        alarmIntent.putExtra(TesseraFocusService.EXTRA_TITLE, title);
        alarmIntent.putExtra(TesseraFocusService.EXTRA_ALARM_DURATION_SEC, alarmSec);
        int flags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
            ? PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
            : PendingIntent.FLAG_UPDATE_CURRENT;
        return PendingIntent.getBroadcast(service, ALARM_PENDING_INTENT_RC, alarmIntent, flags);
    }

    void scheduleCompletionAlarm(long endsAtMs, String title, int alarmSec) {
        AlarmManager am = (AlarmManager) service.getSystemService(Context.ALARM_SERVICE);
        if (am != null) {
            PendingIntent pi = buildAlarmPendingIntent(title, alarmSec);
            try {
                boolean canExact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms();
                if (canExact) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                        am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, endsAtMs, pi);
                    } else {
                        am.setExact(AlarmManager.RTC_WAKEUP, endsAtMs, pi);
                    }
                } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, endsAtMs, pi);
                } else {
                    am.set(AlarmManager.RTC_WAKEUP, endsAtMs, pi);
                }
            } catch (SecurityException ignored) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, endsAtMs, pi);
                }
            }
        }

        // Also keep an in-process Handler fallback when CPU is awake
        if (completionRunnable != null) {
            handler.removeCallbacks(completionRunnable);
        }
        long delayMs = Math.max(0L, endsAtMs - System.currentTimeMillis());
        completionRunnable = () -> service.onTimerCompleted(title, alarmSec);
        handler.postDelayed(completionRunnable, delayMs);
    }

    void cancelCompletionAlarm(String title, int alarmSec) {
        if (completionRunnable != null) {
            handler.removeCallbacks(completionRunnable);
            completionRunnable = null;
        }
        AlarmManager am = (AlarmManager) service.getSystemService(Context.ALARM_SERVICE);
        if (am != null) {
            PendingIntent pi = buildAlarmPendingIntent(title, alarmSec);
            am.cancel(pi);
        }
    }

}
