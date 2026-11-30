import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { ERROR_TEXT_MAX, RECENT_ERRORS_MAX, clearRecentErrors, installErrorCapture, recentErrors, recordError } from "../errorLog";
import { SCREENSHOT_EDGE, feedbackContext, screenshotRatio } from "../feedback";
import { setLocale } from "../i18n";

describe("errors of this session (SPEC-feedback.md)", () => {
  beforeEach(() => clearRecentErrors());

  it("keeps the last five, newest last, each cut to 300 characters", () => {
    for (let i = 1; i <= 7; i++) recordError(`Fehler ${i}`);
    expect(recentErrors()).toEqual(["Fehler 3", "Fehler 4", "Fehler 5", "Fehler 6", "Fehler 7"]);
    expect(recentErrors()).toHaveLength(RECENT_ERRORS_MAX);
    recordError("x".repeat(1000));
    expect(recentErrors().at(-1)).toHaveLength(ERROR_TEXT_MAX);
    expect(recentErrors().at(-1)!.endsWith("…")).toBe(true);
  });

  it("ignores empty messages", () => {
    recordError("");
    recordError(undefined);
    recordError("   ");
    expect(recentErrors()).toEqual([]);
  });

  it("collects uncaught errors and rejected promises once installed", () => {
    const handlers: Record<string, (e: unknown) => void> = {};
    installErrorCapture({ addEventListener: ((type: string, fn: (e: unknown) => void) => { handlers[type] = fn; }) as Window["addEventListener"] });
    handlers.error({ message: "TypeError: x is undefined" });
    handlers.unhandledrejection({ reason: new Error("Odoo nicht erreichbar") });
    expect(recentErrors()).toEqual(["TypeError: x is undefined", "Odoo nicht erreichbar"]);
  });
});

describe("technical details of a report", () => {
  afterEach(() => setLocale("en"));

  const input = {
    version: "0.45.0 (c00e73d)",
    page: { type: "floorplan", label: "EG" },
    userAgent: "Mozilla/5.0 Test",
    viewport: { w: 1440, h: 900 },
    language: "de",
    errors: [] as string[],
  };

  it("names version, page, browser, window and language, in the interface language", () => {
    setLocale("de");
    expect(feedbackContext(input)).toEqual({
      "App-Version": "0.45.0 (c00e73d)",
      Seite: "Grundriss · EG",
      Browser: "Mozilla/5.0 Test",
      Fenster: "1440 × 900",
      Sprache: "de",
    });
  });

  it("adds the recent errors only when there are some", () => {
    const ctx = feedbackContext({ ...input, page: undefined, errors: ["a", "b"] });
    expect(ctx["Recent errors"]).toBe("a\nb");
    expect(ctx.Page).toBe("—");
  });
});

describe("screenshot size", () => {
  it("shrinks the long edge to 1600 px and never enlarges", () => {
    expect(screenshotRatio(3200, 1800)).toBe(0.5);
    expect(screenshotRatio(1000, 2400)).toBeCloseTo(SCREENSHOT_EDGE / 2400);
    expect(screenshotRatio(1280, 720)).toBe(1);
    expect(screenshotRatio(0, 0)).toBe(1);
  });
});
