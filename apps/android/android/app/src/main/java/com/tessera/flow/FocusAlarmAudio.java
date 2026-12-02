package com.tessera.flow;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;

final class FocusAlarmAudio {
    private final Context context;
    private final Handler handler;
    private Runnable alarmTimeoutRunnable;
    private Runnable ringtoneLoopRunnable;
    private Ringtone activeRingtone;
    private Vibrator activeVibrator;

    FocusAlarmAudio(Context context, Handler handler) {
        this.context = context.getApplicationContext();
        this.handler = handler;
    }

    private Vibrator resolveVibrator() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            VibratorManager vm = (VibratorManager) context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
            return vm != null ? vm.getDefaultVibrator() : null;
        }
        return (Vibrator) context.getSystemService(Context.VIBRATOR_SERVICE);
    }

    @SuppressWarnings("deprecation")
    private void startVibrationAlarm() {
        try {
            activeVibrator = resolveVibrator();
            if (activeVibrator == null || !activeVibrator.hasVibrator()) return;
            long[] pattern = new long[]{0L, 450L, 450L, 450L, 1200L};
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                activeVibrator.vibrate(VibrationEffect.createWaveform(pattern, 0));
            } else {
                activeVibrator.vibrate(pattern, 0);
            }
        } catch (Exception ignored) {
        }
    }

    void startContinuousAlarm(int durationSec) {
        stopAlarmSound();
        TesseraFocusService.alarmRinging = true;
        try {
            AudioManager am = (AudioManager) context.getSystemService(Context.AUDIO_SERVICE);
            if (am != null && am.getRingerMode() != AudioManager.RINGER_MODE_NORMAL) {
                if (am.getRingerMode() == AudioManager.RINGER_MODE_VIBRATE) {
                    startVibrationAlarm();
                }
                alarmTimeoutRunnable = this::stopAlarmSound;
                handler.postDelayed(alarmTimeoutRunnable, durationSec * 1000L);
                return;
            }
            Uri alarmUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
            if (alarmUri == null) {
                alarmUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
            }
            if (alarmUri != null) {
                activeRingtone = RingtoneManager.getRingtone(context, alarmUri);
                if (activeRingtone != null) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                        activeRingtone.setAudioAttributes(
                            new AudioAttributes.Builder()
                                .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                                .build()
                        );
                    }
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                        activeRingtone.setLooping(true);
                        activeRingtone.play();
                    } else {
                        activeRingtone.play();
                        ringtoneLoopRunnable = new Runnable() {
                            @Override
                            public void run() {
                                if (!TesseraFocusService.alarmRinging || activeRingtone == null) return;
                                try {
                                    if (!activeRingtone.isPlaying()) {
                                        activeRingtone.play();
                                    }
                                } catch (Exception ignored) {
                                }
                                handler.postDelayed(this, 2500L);
                            }
                        };
                        handler.postDelayed(ringtoneLoopRunnable, 2500L);
                    }
                }
            }
        } catch (Exception ignored) {
        }

        alarmTimeoutRunnable = this::stopAlarmSound;
        handler.postDelayed(alarmTimeoutRunnable, durationSec * 1000L);
    }

    void stopAlarmSound() {
        TesseraFocusService.alarmRinging = false;
        if (alarmTimeoutRunnable != null) {
            handler.removeCallbacks(alarmTimeoutRunnable);
            alarmTimeoutRunnable = null;
        }
        if (ringtoneLoopRunnable != null) {
            handler.removeCallbacks(ringtoneLoopRunnable);
            ringtoneLoopRunnable = null;
        }
        if (activeRingtone != null) {
            try {
                if (activeRingtone.isPlaying()) {
                    activeRingtone.stop();
                }
            } catch (Exception ignored) {
            }
            activeRingtone = null;
        }
        if (activeVibrator != null) {
            try {
                activeVibrator.cancel();
            } catch (Exception ignored) {
            }
            activeVibrator = null;
        }
    }

}
