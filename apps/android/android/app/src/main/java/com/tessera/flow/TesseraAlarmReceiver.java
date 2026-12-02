package com.tessera.flow;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

public class TesseraAlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || intent.getAction() == null) return;
        String action = intent.getAction();

        if (TesseraFocusService.ACTION_ALARM_FIRED.equals(action)) {
            Intent svc = new Intent(context, TesseraFocusService.class);
            svc.setAction(TesseraFocusService.ACTION_ALARM_FIRED);
            svc.putExtra(TesseraFocusService.EXTRA_TITLE, intent.getStringExtra(TesseraFocusService.EXTRA_TITLE));
            svc.putExtra(TesseraFocusService.EXTRA_ALARM_DURATION_SEC, intent.getIntExtra(TesseraFocusService.EXTRA_ALARM_DURATION_SEC, 30));
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    context.startForegroundService(svc);
                } else {
                    context.startService(svc);
                }
            } catch (Exception ignored) {
            }
        } else if (TesseraFocusService.ACTION_DISMISS_ALARM.equals(action)) {
            Intent svc = new Intent(context, TesseraFocusService.class);
            svc.setAction(TesseraFocusService.ACTION_DISMISS_ALARM);
            try {
                context.startService(svc);
            } catch (Exception ignored) {
            }
        }
    }
}
