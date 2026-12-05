package com.tessera.flow;

import org.junit.Test;
import static org.junit.Assert.*;

public class TesseraNativeTests {
    @Test
    public void serviceInitialFlagsAreFalse() {
        assertFalse(TesseraFocusService.isTimerActive());
        assertFalse(TesseraFocusService.isAlarmRinging());
        assertFalse(TesseraFocusService.isCompletionAlarmRinging());
        assertEquals(0, TesseraFocusService.getCompletionAlarmRemainingSec());
    }

    @Test
    public void parseCredsJsonHandlesNullAndInvalidInputs() {
        assertNull(TesseraNativePlugin.parseCredsJson(null));
        assertNull(TesseraNativePlugin.parseCredsJson(""));
        assertNull(TesseraNativePlugin.parseCredsJson("   "));
        assertNull(TesseraNativePlugin.parseCredsJson("<html>502 Bad Gateway</html>"));
    }

    @Test
    public void serviceActionConstantsAreDistinct() {
        assertNotEquals(TesseraFocusService.ACTION_UPDATE, TesseraFocusService.ACTION_STOP);
        assertNotEquals(TesseraFocusService.ACTION_ALARM_FIRED, TesseraFocusService.ACTION_DISMISS_ALARM);
        assertNotEquals(TesseraFocusService.ACTION_DISMISS_ALARM, TesseraFocusService.ACTION_ALARM_DISMISSED);
        assertNotEquals(TesseraFocusService.ACTION_ALARM_FIRED, TesseraFocusService.ACTION_PREVIEW_ALARM);
        assertNotEquals(TesseraFocusService.ACTION_PREVIEW_ALARM, TesseraFocusService.ACTION_STOP_PREVIEW_ALARM);
        assertNotEquals(TesseraFocusService.ACTION_SCHEDULE_BREAK, TesseraFocusService.ACTION_CANCEL_BREAK);
        assertNotEquals(TesseraFocusService.ACTION_BREAK_FIRED, TesseraFocusService.ACTION_OVERTIME_NUDGE_FIRED);
        assertNotEquals(TesseraFocusService.ACTION_UPDATE_ALARM_VOLUME, TesseraFocusService.ACTION_UPDATE);
        assertNotEquals(TesseraFocusService.ACTION_SHOW_BUBBLE, TesseraFocusService.ACTION_HIDE_BUBBLE);
    }

    @Test
    public void alarmVolumeCalculationsScaleSmoothlyAcrossHardwareSteps() {
        assertEquals(0, FocusAlarmAudio.clampVolumePercent(-20));
        assertEquals(100, FocusAlarmAudio.clampVolumePercent(180));
        assertEquals(0, FocusAlarmAudio.computeTargetStreamIndex(0, 0, 15));
        assertEquals(0f, FocusAlarmAudio.computePlayerGain(0, 15, 0), 0.0001f);

        // 50% on a 15-step Samsung alarm stream -> step 8 with 7.5/8 = 0.9375 fine gain
        int idx50 = FocusAlarmAudio.computeTargetStreamIndex(50, 0, 15);
        assertEquals(8, idx50);
        assertEquals(0.9375f, FocusAlarmAudio.computePlayerGain(50, 15, idx50), 0.001f);

        // 100% -> max stream step at full gain
        int idx100 = FocusAlarmAudio.computeTargetStreamIndex(100, 0, 15);
        assertEquals(15, idx100);
        assertEquals(1.0f, FocusAlarmAudio.computePlayerGain(100, 15, idx100), 0.001f);

        // 5% -> step 1 with 0.75 gain (never silently rounds down to 0)
        int idx5 = FocusAlarmAudio.computeTargetStreamIndex(5, 0, 15);
        assertEquals(1, idx5);
        assertEquals(0.75f, FocusAlarmAudio.computePlayerGain(5, 15, idx5), 0.001f);
    }

    @Test
    public void fontScaleClampsToSafeAccessibilityRange() {
        assertEquals(0.85f, TesseraNativePlugin.clampFontScale(0.50f), 0.0001f);
        assertEquals(0.85f, TesseraNativePlugin.clampFontScale(0.85f), 0.0001f);
        assertEquals(1.00f, TesseraNativePlugin.clampFontScale(1.00f), 0.0001f);
        assertEquals(1.15f, TesseraNativePlugin.clampFontScale(1.15f), 0.0001f);
        assertEquals(1.35f, TesseraNativePlugin.clampFontScale(1.35f), 0.0001f);
        assertEquals(1.35f, TesseraNativePlugin.clampFontScale(2.00f), 0.0001f);
        assertEquals(1.00f, TesseraNativePlugin.clampFontScale(Float.NaN), 0.0001f);
        assertEquals(1.00f, TesseraNativePlugin.clampFontScale(-1.0f), 0.0001f);
    }

    @Test
    public void mediaStorageSanitizersAndFileNamesAreSafe() {
        assertEquals("TesseraMedia", NativeMediaStorage.sanitizeFolderName(null));
        assertEquals("TesseraMedia", NativeMediaStorage.sanitizeFolderName("   ///.. "));
        assertEquals("My_Vault-01", NativeMediaStorage.sanitizeFolderName("../My_Vault-01!"));
        assertEquals(48, NativeMediaStorage.sanitizeFolderName("x".repeat(80)).length());

        assertEquals("photo.jpg", NativeMediaStorage.sanitizeFileName("../nested/dir/.photo.jpg", "fallback.bin"));
        assertEquals("my_report_2026.pdf", NativeMediaStorage.sanitizeFileName("my report@2026.pdf", "fallback.bin"));
        assertEquals("fallback.bin", NativeMediaStorage.sanitizeFileName("...", "fallback.bin"));

        String photoName = NativeMediaStorage.buildMediaFileName("photo", 1733300000000L);
        assertTrue(photoName.startsWith("IMG_"));
        assertTrue(photoName.endsWith(".jpg"));

        String videoName = NativeMediaStorage.buildMediaFileName("video", 1733300000000L);
        assertTrue(videoName.startsWith("VID_"));
        assertTrue(videoName.endsWith(".mp4"));
    }
}
