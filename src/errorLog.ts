/**
 * The last few uncaught errors of this page, so a bug report (SPEC-feedback.md) carries what
 * went wrong without anyone copying it out of the console. Its own tiny module: main.tsx
 * starts it before anything else, and must not pull the store or the dictionaries in.
 */
export const RECENT_ERRORS_MAX = 5;
export const ERROR_TEXT_MAX = 300;
const recent: string[] = [];

export function recordError(message: unknown): void {
  const text = String(message ?? "").trim();
  if (!text) return;
  recent.push(text.length > ERROR_TEXT_MAX ? `${text.slice(0, ERROR_TEXT_MAX - 1)}…` : text);
  while (recent.length > RECENT_ERRORS_MAX) recent.shift();
}

export function recentErrors(): string[] {
  return [...recent];
}

export function clearRecentErrors(): void {
  recent.length = 0;
}

let installed = false;
/** Keep the last few uncaught errors, so a bug report carries what went wrong. Once per page. */
export function installErrorCapture(target: Pick<Window, "addEventListener"> = window): void {
  if (installed) return;
  installed = true;
  target.addEventListener("error", (e) => {
    const ev = e as ErrorEvent;
    recordError(ev.message || (ev.error instanceof Error ? ev.error.message : ev.error));
  });
  target.addEventListener("unhandledrejection", (e) => {
    const reason = (e as PromiseRejectionEvent).reason;
    recordError(reason instanceof Error ? reason.message : reason);
  });
}

