import { beforeEach } from "vitest";

/**
 * Every test is a fresh browser tab. Node (22+) has a real, in-memory sessionStorage that
 * outlives a test, where in the browser it belongs to one tab: the store keeps the tab's own
 * autosave there (store.ts, TAB_STORAGE_KEY), so without this one test's save would be the
 * next test's "reload".
 */
beforeEach(() => {
  try {
    globalThis.sessionStorage?.clear();
  } catch {
    /* no sessionStorage in this runtime */
  }
});
