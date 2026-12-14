/**
 * Writing FACESchematic's files in Odoo: drawings on a project, and (SPEC-zeichnung-versionen)
 * versions and stored contents on a drawing.
 *
 * Odoo checks an attachment through the record it hangs on, and creating or changing one needs
 * write access to the project — which only project administrators have. So the Odoo module
 * `face_schematic_library` (19.0.1.2.0) offers `face.schematic.drawing.store`: it lets anyone
 * who may read the project store these three kinds of file there, and nothing else
 * (SPEC-odoo-drawings.md, Nachtrag 01.12.2026). The checks live in Odoo, not here.
 *
 * Until that module version is installed, the store does not exist; then the files are written
 * directly as before, with the user's own rights. Whether it exists is asked once (ir.model,
 * readable for every employee) and remembered — a "no" only for a few minutes, so the backend
 * notices the module update without a restart.
 */
import type { OdooClient } from "./odoo.js";

export const DRAWING_STORE = "face.schematic.drawing.store";
const RECHECK_MISSING_MS = 5 * 60 * 1000;

/** Per Odoo URL: is the store there? A "yes" holds for good, a "no" until `until`. */
const storeByUrl = new Map<string, { present: boolean; until: number }>();

export async function hasDrawingStore(odoo: OdooClient, now = Date.now()): Promise<boolean> {
  const known = storeByUrl.get(odoo.url);
  if (known && (known.present || now < known.until)) return known.present;
  let present: boolean;
  try {
    present = (await odoo.call<number>("ir.model", "search_count", [[["model", "=", DRAWING_STORE]]])) > 0;
  } catch {
    // Cannot tell (no right to read ir.model, Odoo hiccup): take the direct way, which is
    // exactly what saving did before the store existed, and ask again later.
    present = false;
  }
  storeByUrl.set(odoo.url, { present, until: now + RECHECK_MISSING_MS });
  return present;
}

/**
 * Drawings on quotes (`sale.order`, SPEC-netzwerk-vlan.md H): Odoo's store takes them from
 * face_schematic_library 19.0.1.3.0 on, which also moves them to the project on confirmation.
 * Before that version a drawing on a quote would be refused, so quotes are offered only once
 * the installed version says so — asked like the store above, a "no" again after a few minutes.
 */
export const ANGEBOTE_AB_VERSION = "19.0.1.3.0";
const angeboteByUrl = new Map<string, { present: boolean; until: number }>();

/** "19.0.1.3.0" ≥ "19.0.1.2.0"; a bare module version ("1.3.0") counts within series 19.0. */
export function versionMindestens(version: string, mindestens: string): boolean {
  const teile = (v: string) => {
    const n = v.split(".").map((x) => Number.parseInt(x, 10) || 0);
    return n.length <= 3 ? [19, 0, ...n] : n;
  };
  const a = teile(version);
  const b = teile(mindestens);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0);
  }
  return true;
}

export async function angeboteMoeglich(odoo: OdooClient, now = Date.now()): Promise<boolean> {
  const known = angeboteByUrl.get(odoo.url);
  if (known && (known.present || now < known.until)) return known.present;
  let present = false;
  try {
    const rows = await odoo.call<{ latest_version: string | false }[]>(
      "ir.module.module",
      "search_read",
      [[["name", "=", "face_schematic_library"], ["state", "=", "installed"]]],
      { fields: ["latest_version"], limit: 1 },
    );
    const version = rows[0]?.latest_version;
    present = !!version && versionMindestens(version, ANGEBOTE_AB_VERSION) && (await hasDrawingStore(odoo, now));
  } catch {
    present = false;
  }
  angeboteByUrl.set(odoo.url, { present, until: now + RECHECK_MISSING_MS });
  return present;
}

export interface NewFile {
  name: string;
  res_model: "project.project" | "sale.order" | "ir.attachment";
  res_id: number;
  datas: string;
  mimetype: string;
  description?: string;
}

export async function createFile(odoo: OdooClient, vals: NewFile): Promise<number> {
  if (await hasDrawingStore(odoo)) return odoo.call<number>(DRAWING_STORE, "create_file", [vals]);
  return odoo.call<number>("ir.attachment", "create", [vals]);
}

export async function writeFile(
  odoo: OdooClient,
  ids: number[],
  vals: Partial<Pick<NewFile, "datas" | "description" | "name">>,
): Promise<void> {
  if (await hasDrawingStore(odoo)) await odoo.call(DRAWING_STORE, "write_file", [ids, vals]);
  else await odoo.call("ir.attachment", "write", [ids, vals]);
}

/** Versions and stored contents only — the store refuses drawings, named versions and
 *  contents a version still refers to. */
export async function unlinkFiles(odoo: OdooClient, ids: number[]): Promise<void> {
  if (ids.length === 0) return;
  if (await hasDrawingStore(odoo)) await odoo.call(DRAWING_STORE, "unlink_file", [ids]);
  else await odoo.call("ir.attachment", "unlink", [ids]);
}
