/**
 * Small per-user settings of the app — the symbol favourites, to begin with — kept with the
 * sign-in on this backend, so they follow the user to every browser. Not in Odoo: nothing
 * here is business data, and nobody else reads it.
 */
import express from "express";
import type { Store, UserRecord } from "./store.js";

export const PREF_KEY = /^[a-z][A-Za-z0-9]{0,39}$/;
export const PREF_MAX_BYTES = 32 * 1024;
export const PREF_MAX_KEYS = 30;

/** Routes under /face/api/prefs; the caller mounts requireUser before them. */
export function createPrefsRouter(store: Store): express.Router {
  const router = express.Router();
  const uid = (res: express.Response) => (res.locals.user as UserRecord).uid;

  router.get("/prefs", (_req, res) => {
    res.json({ prefs: store.prefs(uid(res)) });
  });

  router.put("/prefs/:key", express.json({ limit: "64kb" }), (req, res) => {
    const key = String(req.params.key);
    if (!PREF_KEY.test(key)) return void res.status(400).json({ error: "Ungültiger Name der Einstellung." });
    const value = (req.body as { value?: unknown } | undefined)?.value;
    if (value !== null && value !== undefined) {
      if (Buffer.byteLength(JSON.stringify(value), "utf8") > PREF_MAX_BYTES) return void res.status(413).json({ error: "Die Einstellung ist zu groß." });
      const own = store.prefs(uid(res));
      if (!(key in own) && Object.keys(own).length >= PREF_MAX_KEYS) return void res.status(400).json({ error: "Zu viele Einstellungen." });
    }
    store.setPref(uid(res), key, value ?? null);
    res.json({ prefs: store.prefs(uid(res)) });
  });

  return router;
}
