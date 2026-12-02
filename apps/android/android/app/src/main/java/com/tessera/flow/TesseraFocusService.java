package com.tessera.flow;

import android.app.Notification;
import android.app.Service;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.content.res.Configuration;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;

public class TesseraFocusService extends Service {
    public static final int ALARM_PENDING_INTENT_RC = 4103;
    public static final String ACTION_UPDATE = "com.tessera.flow.ACTION_FOCUS_UPDATE";
    public static final String ACTION_STOP = "com.tessera.flow.ACTION_FOCUS_STOP";
    public static final String ACTION_DISMISS_ALARM = "com.tessera.flow.ACTION_DISMISS_ALARM";
    public static final String ACTION_ALARM_FIRED = "com.tessera.flow.ACTION_ALARM_FIRED";
    public static final String ACTION_FOCUS_COMPLETED = "com.tessera.flow.ACTION_FOCUS_COMPLETED";
    public static final String ACTION_SHOW_BUBBLE = "com.tessera.flow.ACTION_SHOW_BUBBLE";
    public static final String ACTION_HIDE_BUBBLE = "com.tessera.flow.ACTION_HIDE_BUBBLE";

    public static final String EXTRA_RUNNING = "running";
    public static final String EXTRA_TITLE = "taskTitle";
    public static final String EXTRA_ENDS_AT = "endsAtEpochMs";
    public static final String EXTRA_REMAINING_SEC = "remainingSec";
    public static final String EXTRA_ALARM_DURATION_SEC = "alarmDurationSec";
    public static final String EXTRA_IS_OVERTIME = "isOvertime";
    public static final String EXTRA_FROM_NOTIFICATION = "fromNotification";

    private static final int FOCUS_NOTIFICATION_ID = 4101;
    public static final String TIMER_STATE_PREFS = "tessera_focus_service_state";

    private static volatile boolean timerActive = false;
    static volatile boolean alarmRinging = false;

    public static boolean isTimerActive() {
        return timerActive;
    }

    public static boolean isAlarmRinging() {
        return alarmRinging;
    }

    private final Handler handler = new Handler(Looper.getMainLooper());

    boolean currentRunning = false;
    boolean currentOvertime = false;
    private String currentTitle = "Deep Focus";
    long currentEndsAtMs = 0L;
    int currentRemainingSec = 0;
    private int currentAlarmDurationSec = 30;


    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent != null ? intent.getAction() : null;

        if (intent == null) {
            restoreTimerState(null, 30);
            if (!timerActive) {
                stopSelf(startId);
                return START_NOT_STICKY;
            }
            Notification restored = buildOngoingNotification(currentRunning, currentTitle, currentEndsAtMs, currentRemainingSec, currentOvertime);
            if (Build.VERSION.SDK_INT >= 34) {
                startForeground(FOCUS_NOTIFICATION_ID, restored, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
            } else {
                startForeground(FOCUS_NOTIFICATION_ID, restored);
            }
            if (currentRunning && !currentOvertime && currentEndsAtMs > System.currentTimeMillis()) {
                scheduleCompletionAlarm(currentEndsAtMs, currentTitle, currentAlarmDurationSec);
            }
            updateBubbleText();
            return START_STICKY;
        }

        if (ACTION_STOP.equals(action)) {
            timerActive = false;
            clearPersistedTimerState();
            cancelCompletionAlarm();
            stopAlarmSound();
            cancelCompletionNotification();
            hideBubble();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                stopForeground(STOP_FOREGROUND_REMOVE);
            } else {
                stopForeground(true);
            }
            stopSelf();
            return START_NOT_STICKY;
        }

        if (ACTION_DISMISS_ALARM.equals(action)) {
            stopAlarmSound();
            cancelCompletionNotification();
            Notification ongoing = buildOngoingNotification(currentRunning, currentTitle, currentEndsAtMs, currentRemainingSec, currentOvertime);
            if (Build.VERSION.SDK_INT >= 34) {
                startForeground(FOCUS_NOTIFICATION_ID, ongoing, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
            } else {
                startForeground(FOCUS_NOTIFICATION_ID, ongoing);
            }
            if (!timerActive) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                    stopForeground(STOP_FOREGROUND_REMOVE);
                } else {
                    stopForeground(true);
                }
                stopSelf(startId);
                return START_NOT_STICKY;
            }
            return START_STICKY;
        }

        if (ACTION_ALARM_FIRED.equals(action)) {
            String titleExtra = intent.getStringExtra(EXTRA_TITLE);
            int alarmSec = intent.getIntExtra(EXTRA_ALARM_DURATION_SEC, currentAlarmDurationSec);
            if (alarmSec < 10) alarmSec = 30;
            restoreTimerState(titleExtra, alarmSec);
            if (!timerActive || !currentRunning || currentOvertime) {
                // Must call startForeground before stopSelf when started via startForegroundService on Android 8+
                Notification stub = buildOngoingNotification(false, currentTitle, currentEndsAtMs, 0, false);
                if (Build.VERSION.SDK_INT >= 34) {
                    startForeground(FOCUS_NOTIFICATION_ID, stub, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
                } else {
                    startForeground(FOCUS_NOTIFICATION_ID, stub);
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                    stopForeground(STOP_FOREGROUND_REMOVE);
                } else {
                    stopForeground(true);
                }
                stopSelf(startId);
                return START_NOT_STICKY;
            }
            if (currentEndsAtMs > System.currentTimeMillis() + 1000L) {
                Notification ongoing = buildOngoingNotification(true, currentTitle, currentEndsAtMs, currentRemainingSec, false);
                if (Build.VERSION.SDK_INT >= 34) {
                    startForeground(FOCUS_NOTIFICATION_ID, ongoing, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
                } else {
                    startForeground(FOCUS_NOTIFICATION_ID, ongoing);
                }
                scheduleCompletionAlarm(currentEndsAtMs, currentTitle, currentAlarmDurationSec);
                return START_STICKY;
            }
            onTimerCompleted(currentTitle, currentAlarmDurationSec);
            return START_STICKY;
        }

        if (ACTION_SHOW_BUBBLE.equals(action)) {
            if (timerActive) {
                showBubble();
            }
            return START_STICKY;
        }

        if (ACTION_HIDE_BUBBLE.equals(action)) {
            hideBubble();
            return START_STICKY;
        }

        timerActive = true;
        currentRunning = intent != null && intent.getBooleanExtra(EXTRA_RUNNING, false);
        String titleExtra = intent != null ? intent.getStringExtra(EXTRA_TITLE) : null;
        currentTitle = (titleExtra == null || titleExtra.trim().isEmpty()) ? "Deep Focus" : titleExtra;
        currentEndsAtMs = intent != null ? intent.getLongExtra(EXTRA_ENDS_AT, System.currentTimeMillis()) : System.currentTimeMillis();
        currentRemainingSec = intent != null ? intent.getIntExtra(EXTRA_REMAINING_SEC, 0) : 0;
        currentAlarmDurationSec = intent != null ? intent.getIntExtra(EXTRA_ALARM_DURATION_SEC, 30) : 30;
        if (currentAlarmDurationSec < 10) currentAlarmDurationSec = 30;
        currentOvertime = intent != null && intent.getBooleanExtra(EXTRA_IS_OVERTIME, false);
        persistTimerState();

        if (currentRunning) {
            stopAlarmSound();
            cancelCompletionNotification();
        }

        Notification notification = buildOngoingNotification(currentRunning, currentTitle, currentEndsAtMs, currentRemainingSec, currentOvertime);
        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(FOCUS_NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        } else {
            startForeground(FOCUS_NOTIFICATION_ID, notification);
        }

        cancelCompletionAlarm();
        long now = System.currentTimeMillis();
        if (currentRunning && !currentOvertime && currentEndsAtMs > now) {
            scheduleCompletionAlarm(currentEndsAtMs, currentTitle, currentAlarmDurationSec);
        }

        updateBubbleText();
        return START_STICKY;
    }

    void onTimerCompleted(String titleCopy, int alarmSecCopy) {
        if (!timerActive || !currentRunning || currentOvertime) {
            return;
        }
        cancelCompletionAlarm();
        currentRunning = false;
        currentRemainingSec = 0;
        persistTimerState();

        Notification ongoing = buildOngoingNotification(false, titleCopy, currentEndsAtMs, 0, false);
        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(FOCUS_NOTIFICATION_ID, ongoing, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        } else {
            startForeground(FOCUS_NOTIFICATION_ID, ongoing);
        }

        startContinuousAlarm(alarmSecCopy);
        showCompletionNotification(titleCopy);
        updateBubbleText();

        Intent completedBroadcast = new Intent(ACTION_FOCUS_COMPLETED);
        completedBroadcast.setPackage(getPackageName());
        completedBroadcast.putExtra(EXTRA_TITLE, titleCopy);
        sendBroadcast(completedBroadcast);
    }

    private void persistTimerState() {
        SharedPreferences prefs = getSharedPreferences(TIMER_STATE_PREFS, MODE_PRIVATE);
        prefs.edit()
            .putBoolean("timerActive", timerActive)
            .putBoolean("running", currentRunning)
            .putBoolean("overtime", currentOvertime)
            .putString("title", currentTitle)
            .putLong("endsAt", currentEndsAtMs)
            .putInt("remainingSec", currentRemainingSec)
            .putInt("alarmDurationSec", currentAlarmDurationSec)
            .commit();
    }

    private void restoreTimerState(String titleFallback, int alarmDurationFallback) {
        SharedPreferences prefs = getSharedPreferences(TIMER_STATE_PREFS, MODE_PRIVATE);
        timerActive = prefs.getBoolean("timerActive", false);
        currentRunning = prefs.getBoolean("running", false);
        currentOvertime = prefs.getBoolean("overtime", false);
        currentTitle = prefs.getString("title", "Deep Focus");
        if (titleFallback != null && !titleFallback.trim().isEmpty()) currentTitle = titleFallback;
        currentEndsAtMs = prefs.getLong("endsAt", 0L);
        currentRemainingSec = prefs.getInt("remainingSec", 0);
        currentAlarmDurationSec = prefs.getInt("alarmDurationSec", alarmDurationFallback);
        if (currentAlarmDurationSec < 10) currentAlarmDurationSec = 30;
    }

    private void clearPersistedTimerState() {
        getSharedPreferences(TIMER_STATE_PREFS, MODE_PRIVATE).edit().clear().commit();
    }

    private FocusAlarmScheduler alarmScheduler;

    private FocusAlarmScheduler alarmScheduler() {
        if (alarmScheduler == null) {
            alarmScheduler = new FocusAlarmScheduler(this, handler);
        }
        return alarmScheduler;
    }

    private void scheduleCompletionAlarm(long endsAtMs, String title, int alarmSec) {
        alarmScheduler().scheduleCompletionAlarm(endsAtMs, title, alarmSec);
    }

    private void cancelCompletionAlarm() {
        alarmScheduler().cancelCompletionAlarm(currentTitle, currentAlarmDurationSec);
    }

    private FocusAlarmAudio alarmAudio;

    private FocusAlarmAudio audio() {
        if (alarmAudio == null) {
            alarmAudio = new FocusAlarmAudio(this, handler);
        }
        return alarmAudio;
    }

    private void startContinuousAlarm(int durationSec) {
        audio().startContinuousAlarm(durationSec);
    }

    private void stopAlarmSound() {
        if (alarmAudio != null) {
            alarmAudio.stopAlarmSound();
        }
    }

    private FocusNotificationFactory notificationFactory;

    private FocusNotificationFactory notifications() {
        if (notificationFactory == null) {
            notificationFactory = new FocusNotificationFactory(this);
        }
        return notificationFactory;
    }

    private void showCompletionNotification(String taskTitle) {
        notifications().showCompletionNotification(taskTitle);
    }

    private void cancelCompletionNotification() {
        notifications().cancelCompletionNotification();
    }

    private Notification buildOngoingNotification(boolean running, String taskTitle, long endsAtEpochMs, int remainingSec, boolean isOvertime) {
        return notifications().buildOngoingNotification(running, taskTitle, endsAtEpochMs, remainingSec, isOvertime);
    }

    private FocusBubbleController bubbleController;

    private FocusBubbleController bubble() {
        if (bubbleController == null) {
            bubbleController = new FocusBubbleController(this, handler);
        }
        return bubbleController;
    }

    private void showBubble() {
        bubble().show();
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        if (bubbleController != null) {
            bubbleController.onConfigurationChanged(newConfig);
        }
    }

    private void startBubbleTicker() {
        bubble().startTicker();
    }

    private void stopBubbleTicker() {
        if (bubbleController != null) {
            bubbleController.stopTicker();
        }
    }

    private void updateBubbleText() {
        if (bubbleController != null) {
            bubbleController.updateTimerText();
        }
    }

    void dismissBubbleAndStopIfCompleted() {
        hideBubble();
        if (!currentRunning && currentRemainingSec == 0) {
            timerActive = false;
            clearPersistedTimerState();
            cancelCompletionAlarm();
            stopAlarmSound();
            cancelCompletionNotification();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                stopForeground(STOP_FOREGROUND_REMOVE);
            } else {
                stopForeground(true);
            }
            stopSelf();
        }
    }

    private void hideBubble() {
        if (bubbleController != null) {
            bubbleController.hide();
        }
    }

    @Override
    public void onDestroy() {
        timerActive = false;
        cancelCompletionAlarm();
        stopAlarmSound();
        hideBubble();
        super.onDestroy();
    }
}
