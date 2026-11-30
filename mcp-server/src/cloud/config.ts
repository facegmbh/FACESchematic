/** Backend configuration, read once from the environment (see SPEC-backend-deploy.md). */

export interface Config {
  /** Encrypts the stored Odoo API keys — changing it signs everybody out. */
  secret: string;
  /** Where users reach the app, e.g. https://schematic.face-gmbh.com (no trailing slash). */
  publicUrl: string;
  odooUrl: string;
  /** Set when /web/database/list is switched off on the Odoo instance. */
  odooDb?: string;
  dataDir: string;
  port: number;
  /** Shared with the Odoo connector (system parameter face_schematic.token); unset → /face/service is off. */
  serviceToken?: string;
  /** helpdesk.team id that bug reports and wishes go to; unset → the team named "Intern". */
  feedbackTeamId?: number;
}

const LOOPBACK = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

export function loadConfig(env: NodeJS.ProcessEnv): Config {
  const secret = env.FACE_SECRET ?? "";
  if (secret.length < 32) {
    throw new Error("FACE_SECRET fehlt oder ist kürzer als 32 Zeichen — der Server startet nicht.");
  }
  const publicUrl = (env.FACE_PUBLIC_URL ?? "").replace(/\/+$/, "");
  // https is required — except on loopback, which the OAuth spec exempts and local dev uses.
  if (!/^https:\/\//.test(publicUrl) && !LOOPBACK.test(publicUrl)) {
    throw new Error("FACE_PUBLIC_URL fehlt oder ist keine https-Adresse — der Server startet nicht.");
  }
  const serviceToken = env.FACE_SERVICE_TOKEN || undefined;
  if (serviceToken !== undefined && serviceToken.length < 32) {
    throw new Error("FACE_SERVICE_TOKEN ist kürzer als 32 Zeichen — der Server startet nicht.");
  }
  return {
    secret,
    serviceToken,
    publicUrl,
    odooUrl: (env.ODOO_URL || "https://facegmbh-odoo.odoo.com").replace(/\/+$/, ""),
    odooDb: env.ODOO_DB || undefined,
    dataDir: env.DATA_DIR || "/data",
    port: Number(env.PORT) || 8787,
    feedbackTeamId: Number(env.FACE_FEEDBACK_TEAM) > 0 ? Number(env.FACE_FEEDBACK_TEAM) : undefined,
  };
}
