import test from "node:test";
import assert from "node:assert/strict";
import { detectAndroidUi } from "../src/hooks/useAndroidUi.ts";

function withMockWindow(mockWindow: Record<string, unknown> | undefined, fn: () => void) {
  const prev = (globalThis as { window?: unknown }).window;
  if (mockWindow === undefined) {
    delete (globalThis as { window?: unknown }).window;
  } else {
    (globalThis as { window?: unknown }).window = mockWindow;
  }
  try {
    fn();
  } finally {
    if (prev === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prev;
    }
  }
}

test("detectAndroidUi returns false on regular desktop/web browsers", () => {
  withMockWindow({ location: { search: "" } }, () => {
    assert.equal(detectAndroidUi(), false);
  });
});

test("detectAndroidUi returns true on Capacitor native Android", () => {
  withMockWindow(
    {
      location: { search: "" },
      Capacitor: {
        isNativePlatform: () => true,
        Plugins: { TesseraNative: {} }
      }
    },
    () => {
      assert.equal(detectAndroidUi(), true);
    }
  );
});

test("detectAndroidUi returns true only when explicit ?android-ui=1 preview query is set", () => {
  withMockWindow({ location: { search: "?android-ui=1" } }, () => {
    assert.equal(detectAndroidUi(), true);
  });
  withMockWindow({ location: { search: "?android-ui=0" } }, () => {
    assert.equal(detectAndroidUi(), false);
  });
});
