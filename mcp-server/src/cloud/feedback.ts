/**
 * Bug reports and wishes from the app, as tickets in the Odoo helpdesk team "Intern"
 * (SPEC-feedback.md). Every call runs with the signed-in user's own Odoo key: the ticket is
 * theirs (create_uid), they follow it, and Odoo's rights apply — whoever may not create
 * helpdesk tickets gets a plain 403 instead of a ticket filed under someone else's name.
 *
 * The reporter is customer and contact person of the ticket (FACE requires a contact on
 * every ticket). Customer mails stay off, as on every new ticket, so nothing leaves the house.
 */
import express from "express";
import { OdooError, type OdooClient } from "./odoo.js";
import type { UserRecord } from "./store.js";

const TICKET = "helpdesk.ticket";
const TEAM = "helpdesk.team";
/** The team the reports go to when FACE_FEEDBACK_TEAM does not name one. */
export const DEFAULT_TEAM_NAME = "Intern";

export const SUBJECT_MIN = 3;
export const SUBJECT_MAX = 120;
export const DESCRIPTION_MAX = 10_000;
export const CONTEXT_MAX_BYTES = 4096;
/** Size of the picture itself, not of its base64 text. */
export const SCREENSHOT_MAX_BYTES = 4 * 1024 * 1024;

export type FeedbackKind = "bug" | "wish";

export interface FeedbackInput {
  kind: FeedbackKind;
  subject: string;
  description: string;
  /** Technical details the app adds: version, page, browser … flat text values. */
  context: Record<string, string>;
  screenshot?: { mimetype: "image/png" | "image/jpeg"; base64: string; bytes: number };
}

export interface FeedbackTicket {
  id: number;
  ref: string;
  subject: string;
  stage: string | null;
  /** Odoo's create_date ("YYYY-MM-DD HH:MM:SS", UTC). */
  createDate: string;
  url: string;
}

export class FeedbackBadRequest extends Error {}

const KIND_PREFIX: Record<FeedbackKind, string> = { bug: "Fehler: ", wish: "Wunsch: " };

/** Check and normalise what the app sends. Throws FeedbackBadRequest with a German message. */
export function parseFeedback(body: unknown): FeedbackInput {
  const b = (body ?? {}) as Record<string, unknown>;
  if (b.kind !== "bug" && b.kind !== "wish") throw new FeedbackBadRequest("Art muss Fehler oder Wunsch sein.");
  const subject = typeof b.subject === "string" ? b.subject.trim() : "";
  if (subject.length < SUBJECT_MIN || subject.length > SUBJECT_MAX) {
    throw new FeedbackBadRequest(`Der Betreff braucht ${SUBJECT_MIN} bis ${SUBJECT_MAX} Zeichen.`);
  }
  const description = typeof b.description === "string" ? b.description.trim() : "";
  if (!description || description.length > DESCRIPTION_MAX) {
    throw new FeedbackBadRequest(`Die Beschreibung fehlt oder ist länger als ${DESCRIPTION_MAX} Zeichen.`);
  }
  const context: Record<string, string> = {};
  if (b.context !== undefined) {
    if (!b.context || typeof b.context !== "object" || Array.isArray(b.context)) {
      throw new FeedbackBadRequest("Die technischen Angaben sind kein Objekt.");
    }
    for (const [k, v] of Object.entries(b.context as Record<string, unknown>)) {
      if (typeof v !== "string" && typeof v !== "number" && typeof v !== "boolean") {
        throw new FeedbackBadRequest(`Technische Angabe „${k}“ ist kein Text.`);
      }
      context[k] = String(v);
    }
    if (Buffer.byteLength(JSON.stringify(context), "utf8") > CONTEXT_MAX_BYTES) {
      throw new FeedbackBadRequest("Die technischen Angaben sind zu lang.");
    }
  }
  let screenshot: FeedbackInput["screenshot"];
  if (b.screenshot !== undefined && b.screenshot !== null && b.screenshot !== "") {
    const m = typeof b.screenshot === "string" ? /^data:(image\/(?:png|jpeg));base64,([A-Za-z0-9+/=]+)$/.exec(b.screenshot) : null;
    if (!m) throw new FeedbackBadRequest("Das Bildschirmfoto ist kein PNG- oder JPEG-Bild.");
    const bytes = Buffer.from(m[2], "base64").length;
    if (bytes > SCREENSHOT_MAX_BYTES) throw new FeedbackBadRequest("Das Bildschirmfoto ist größer als 4 MB.");
    screenshot = { mimetype: m[1] as "image/png" | "image/jpeg", base64: m[2], bytes };
  }
  return { kind: b.kind, subject, description, context, screenshot };
}

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** The ticket text as Odoo's HTML field holds it: the report, then the technical details. */
export function ticketDescription(input: Pick<FeedbackInput, "description" | "context">): string {
  const paragraphs = input.description
    .split(/\n{2,}/)
    .map((p) => `<p>${escapeHtml(p).replace(/\n/g, "<br>")}</p>`)
    .join("");
  const rows = Object.entries(input.context)
    .map(([k, v]) => `<tr><td><b>${escapeHtml(k)}</b></td><td>${escapeHtml(v).replace(/\n/g, "<br>")}</td></tr>`)
    .join("");
  const details = rows ? `<p><b>Technische Angaben</b></p><table>${rows}</table>` : "";
  return `${paragraphs}${details}<p><i>Gemeldet aus FACESchematic.</i></p>`;
}

type Many2one = [number, string] | false;

export function ticketUrl(odooUrl: string, id: number): string {
  return `${odooUrl}/web#id=${id}&model=${TICKET}&view_type=form`;
}

/** Find the helpdesk team once per process: the configured id, else the one named "Intern". */
export function teamResolver(configured: number | undefined) {
  let cached: number | undefined = configured;
  return async (odoo: OdooClient): Promise<number> => {
    if (cached) return cached;
    const rows = await odoo.call<{ id: number }[]>(TEAM, "search_read", [[["name", "=", DEFAULT_TEAM_NAME]]], { fields: ["id"], limit: 1 });
    if (!rows.length) throw new FeedbackBadRequest(`Das Kundendienst-Team „${DEFAULT_TEAM_NAME}“ gibt es in Odoo nicht.`);
    cached = rows[0].id;
    return cached;
  };
}

export async function createFeedbackTicket(
  odoo: OdooClient,
  teamId: number,
  input: FeedbackInput,
): Promise<FeedbackTicket> {
  const uid = await odoo.authenticate();
  const [me] = await odoo.call<{ id: number; partner_id: Many2one }[]>("res.users", "read", [[uid]], { fields: ["partner_id"] });
  const partnerId = me?.partner_id ? me.partner_id[0] : false;
  const name = KIND_PREFIX[input.kind] + input.subject;
  const id = await odoo.call<number>(TICKET, "create", [{
    name,
    team_id: teamId,
    partner_id: partnerId,
    contact_person_id: partnerId,
    description: ticketDescription(input),
  }]);
  if (input.screenshot) {
    const ext = input.screenshot.mimetype === "image/png" ? "png" : "jpg";
    await odoo.call("ir.attachment", "create", [{
      name: `Bildschirmfoto.${ext}`,
      res_model: TICKET,
      res_id: id,
      mimetype: input.screenshot.mimetype,
      datas: input.screenshot.base64,
    }]);
  }
  const [row] = await odoo.call<{ id: number; ticket_ref: string | false }[]>(TICKET, "read", [[id]], { fields: ["ticket_ref"] });
  return {
    id,
    ref: row?.ticket_ref ? String(row.ticket_ref) : String(id),
    subject: name,
    stage: null,
    createDate: "",
    url: ticketUrl(odoo.url, id),
  };
}

export async function listFeedbackTickets(odoo: OdooClient, teamId: number): Promise<FeedbackTicket[]> {
  const uid = await odoo.authenticate();
  const rows = await odoo.call<{ id: number; ticket_ref: string | false; name: string; stage_id: Many2one; create_date: string }[]>(
    TICKET,
    "search_read",
    [[["team_id", "=", teamId], ["create_uid", "=", uid]]],
    { fields: ["ticket_ref", "name", "stage_id", "create_date"], order: "create_date desc", limit: 50 },
  );
  return rows.map((r) => ({
    id: r.id,
    ref: r.ticket_ref ? String(r.ticket_ref) : String(r.id),
    subject: r.name,
    stage: r.stage_id ? r.stage_id[1] : null,
    createDate: r.create_date,
    url: ticketUrl(odoo.url, r.id),
  }));
}

const NO_RIGHTS =
  "Für Meldungen braucht dein Odoo-Konto das Recht „Kundendienst / Benutzer“. Ein Odoo-Administrator kann es freischalten.";

export function createFeedbackRouter(
  odooFor: (user: UserRecord) => OdooClient,
  opts: { teamId?: number } = {},
): express.Router {
  const router = express.Router();
  const odoo = (res: express.Response) => odooFor(res.locals.user as UserRecord);
  const team = teamResolver(opts.teamId);

  const handle =
    (fn: (req: express.Request, res: express.Response) => Promise<unknown>, status = 200): express.RequestHandler =>
    async (req, res) => {
      try {
        res.status(status).json(await fn(req, res));
      } catch (err) {
        if (err instanceof FeedbackBadRequest) res.status(400).json({ error: err.message });
        else if (err instanceof OdooError && err.kind === "credentials") res.status(401).json({ error: err.message });
        else if (err instanceof OdooError && err.kind === "access") res.status(403).json({ error: NO_RIGHTS });
        else if (err instanceof OdooError && err.kind === "network") res.status(502).json({ error: err.message });
        else if (err instanceof OdooError && /ValidationError|UserError/.test(err.odooName)) res.status(400).json({ error: err.message });
        else {
          console.error("[feedback]", req.method, req.originalUrl, err);
          res.status(502).json({ error: "Odoo hat die Meldung nicht angenommen. Bitte erneut versuchen." });
        }
      }
    };

  // The picture travels as base64 inside JSON: 4 MB of image is about 5.4 MB of text.
  router.post(
    "/feedback",
    express.json({ limit: "6mb" }),
    handle(async (req, res) => {
      const input = parseFeedback(req.body);
      const client = odoo(res);
      return createFeedbackTicket(client, await team(client), input);
    }, 201),
  );

  router.get("/feedback", handle(async (_req, res) => {
    const client = odoo(res);
    return listFeedbackTickets(client, await team(client));
  }));

  return router;
}
