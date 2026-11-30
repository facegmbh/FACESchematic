/**
 * Bug reports and wishes from the app (SPEC-feedback.md): they become tickets in the Odoo
 * helpdesk team "Intern", filed by the backend with the reporter's own Odoo key.
 *
 * This module holds what the dialog needs apart from its markup: which view is open, the
 * draft (kept until a send succeeds, so a failed one loses nothing), the screenshot taken
 * when the dialog opens, the technical details that travel with a report, and the last few
 * errors of the session.
 */
import { create } from "zustand";
import { faceApi } from "./faceBackend";
import { t } from "./i18n";
export { recentErrors } from "./errorLog";

export type FeedbackKind = "bug" | "wish";
export type FeedbackView = FeedbackKind | "sent" | "list" | null;

export interface FeedbackTicket {
  id: number;
  ref: string;
  subject: string;
  stage: string | null;
  createDate: string;
  url: string;
}

interface FeedbackState {
  view: FeedbackView;
  kind: FeedbackKind;
  subject: string;
  description: string;
  /** Attach the screenshot. On by default for a bug, off for a wish. */
  attach: boolean;
  /** JPEG data URL of what was on screen when the dialog opened; null while taking it. */
  screenshot: string | null;
  shotFailed: boolean;
  /** The ticket the last send created, for the "sent" view. */
  sent: FeedbackTicket | null;
}

export const useFeedback = create<FeedbackState>(() => ({
  view: null,
  kind: "bug",
  subject: "",
  description: "",
  attach: true,
  screenshot: null,
  shotFailed: false,
  sent: null,
}));

/** Open the dialog. A report starts with a fresh screenshot of the screen behind it. */
export function openFeedback(view: FeedbackKind | "list"): void {
  if (view === "list") {
    useFeedback.setState({ view });
    return;
  }
  useFeedback.setState({ view, kind: view, attach: view === "bug", screenshot: null, shotFailed: false });
  void captureScreenshot().then(
    (shot) => useFeedback.setState({ screenshot: shot }),
    () => useFeedback.setState({ shotFailed: true }),
  );
}

export function closeFeedback(): void {
  useFeedback.setState({ view: null, screenshot: null });
}

// ── Technical details ──────────────────────────────────────────────

export interface ContextInput {
  version: string;
  page?: { type: string; label: string };
  userAgent: string;
  viewport: { w: number; h: number };
  language: string;
  errors: string[];
}

/** The details that go with every report — shown in the dialog before they are sent. */
export function feedbackContext(input: ContextInput): Record<string, string> {
  const out: Record<string, string> = {
    [t("App version")]: input.version,
    [t("Page")]: input.page ? `${pageTypeLabel(input.page.type)} · ${input.page.label}` : "—",
    [t("Browser")]: input.userAgent,
    [t("Window")]: `${input.viewport.w} × ${input.viewport.h}`,
    [t("Language")]: input.language,
  };
  if (input.errors.length > 0) out[t("Recent errors")] = input.errors.join("\n");
  return out;
}

function pageTypeLabel(type: string): string {
  if (type === "floorplan") return t("Floorplan");
  if (type === "verteiler") return t("Distribution board");
  if (type === "schematic") return t("Schematic");
  return type;
}

// ── Screenshot ─────────────────────────────────────────────────────

/** Long edge of the screenshot, in pixels. */
export const SCREENSHOT_EDGE = 1600;

/** How much to scale a window so its long edge is at most SCREENSHOT_EDGE (never up). */
export function screenshotRatio(w: number, h: number): number {
  const edge = Math.max(w, h);
  return edge > 0 ? Math.min(1, SCREENSHOT_EDGE / edge) : 1;
}

/** What was on screen, without the feedback dialog over it. */
async function captureScreenshot(): Promise<string> {
  const { toJpeg } = await import("html-to-image");
  const root = document.body;
  return toJpeg(root, {
    quality: 0.85,
    pixelRatio: screenshotRatio(window.innerWidth, window.innerHeight),
    width: window.innerWidth,
    height: window.innerHeight,
    backgroundColor: getComputedStyle(root).backgroundColor || "#ffffff",
    filter: (node) => !(node instanceof HTMLElement && node.dataset.feedbackDialog !== undefined),
  });
}

// ── Backend ────────────────────────────────────────────────────────

export async function sendFeedback(body: {
  kind: FeedbackKind;
  subject: string;
  description: string;
  context: Record<string, string>;
  screenshot?: string;
}): Promise<FeedbackTicket> {
  return faceApi<FeedbackTicket>("/face/api/feedback", { method: "POST", body });
}

export async function listFeedback(): Promise<FeedbackTicket[]> {
  return faceApi<FeedbackTicket[]>("/face/api/feedback");
}
