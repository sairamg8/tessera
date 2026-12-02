package com.tessera.flow;

import org.junit.Test;
import static org.junit.Assert.*;

public class TesseraNativeTests {
    @Test
    public void serviceInitialFlagsAreFalse() {
        assertFalse(TesseraFocusService.isTimerActive());
        assertFalse(TesseraFocusService.isAlarmRinging());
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
        assertNotEquals(TesseraFocusService.ACTION_SHOW_BUBBLE, TesseraFocusService.ACTION_HIDE_BUBBLE);
    }
}
