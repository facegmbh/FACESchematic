import { Klappdreieck } from "./KategorieKopf";
import { useState } from "react";
import { useSchematicStore } from "../store";
import { useT } from "../i18n";
import type { FloorplanPage, FloorplanRoom } from "../types";
import { raeumeZaehler, raumFlaecheM2, raumTitel } from "../raeume";
import { kannRaeumeErkennen, raeumeErkennenImPlan } from "../raumErkennenAktion";

const zahlText = (n: number, stellen = 2) => n.toFixed(stellen).replace(".", ",");
const FARBE = "#0369a1";
const FARBE_PRUEFEN = "#d97706";

type Vec2 = { x: number; y: number };

interface LayerProps {
  page: FloorplanPage;
  mmToPx: (mm: number) => number;
  interactive: boolean;
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** The room being drawn: corners so far and where the pointer is. */
  drawing?: { pointsMm: Vec2[]; cursorMm: Vec2 } | null;
  clientDeltaToMm: (dx: number, dy: number) => Vec2;
  snap: (p: Vec2, free: boolean) => Vec2;
  /** Sheet pixels per screen pixel, so lines and handles keep their size at any zoom. */
  pxScale: number;
}

/** Rooms on the sheet: a thin outline with the name where the stamp stands. Only the line
 *  and the name take a click, so the room never gets between the pointer and what is in it. */
export function RaumLayer({ page, mmToPx, interactive, selectedId, onSelect, drawing, clientDeltaToMm, snap, pxScale }: LayerProps) {
  const t = useT();
  const update = useSchematicStore((s) => s.updateFloorplanRoom);
  const rooms = page.hideRooms ? [] : page.rooms ?? [];
  if (rooms.length === 0 && !drawing) return null;
  const schrift = mmToPx(Math.max(1.8, page.labelSizeMm * 0.7));
  /** Drag one corner of the selected room; the first move opens the undo step. */
  const zieheEcke = (e: React.MouseEvent, room: FloorplanRoom, index: number) => {
    if (!interactive || e.button !== 0 || !room.umrissMm) return;
    e.stopPropagation();
    e.preventDefault();
    const start = room.umrissMm[index];
    const ring = room.umrissMm;
    const x0 = e.clientX, y0 = e.clientY;
    let bewegt = false;
    const move = (ev: MouseEvent) => {
      if (!bewegt && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 3) return;
      const d = clientDeltaToMm(ev.clientX - x0, ev.clientY - y0);
      const neu = snap({ x: start.x + d.x, y: start.y + d.y }, ev.altKey);
      update(page.id, room.id, { umrissMm: ring.map((p, i) => (i === index ? neu : p)), geaendert: true, pruefen: undefined }, bewegt);
      bewegt = true;
    };
    const up = () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
      if (!bewegt) return;
      // The click that ends the drag lands on the sheet under the pointer: it must not deselect the room.
      const schlucke = (ev: MouseEvent) => { ev.stopPropagation(); ev.preventDefault(); };
      window.addEventListener("click", schlucke, { capture: true, once: true });
      window.setTimeout(() => window.removeEventListener("click", schlucke, { capture: true }), 0);
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  };
  const entwurf = drawing ? [...drawing.pointsMm, drawing.cursorMm] : null;
  return (
    <>
      {entwurf && (
        <svg className="absolute overflow-visible" style={{ left: 0, top: 0, width: 1, height: 1, zIndex: 33, pointerEvents: "none" }} data-testid="floorplan-raum-entwurf">
          <polygon points={entwurf.map((p) => `${mmToPx(p.x)},${mmToPx(p.y)}`).join(" ")} fill={FARBE} fillOpacity={0.1} stroke={FARBE} strokeWidth={1.5 * pxScale} strokeDasharray={`${4 * pxScale} ${3 * pxScale}`} />
          {drawing!.pointsMm.map((p, i) => <circle key={i} cx={mmToPx(p.x)} cy={mmToPx(p.y)} r={3 * pxScale} fill="white" stroke={FARBE} strokeWidth={1.5 * pxScale} />)}
        </svg>
      )}
      {rooms.map((r) => {
        const farbe = r.pruefen ? FARBE_PRUEFEN : FARBE;
        const gewaehlt = selectedId === r.id;
        const ring = r.umrissMm && r.umrissMm.length >= 3 ? r.umrissMm : undefined;
        const x0 = ring ? Math.min(...ring.map((p) => p.x)) : 0;
        const y0 = ring ? Math.min(...ring.map((p) => p.y)) : 0;
        const w = ring ? Math.max(...ring.map((p) => p.x)) - x0 : 0;
        const h = ring ? Math.max(...ring.map((p) => p.y)) - y0 : 0;
        const rand = 4 * pxScale;
        const griff = 10 * pxScale;
        const klick = (e: React.MouseEvent) => { if (!interactive) return; e.stopPropagation(); onSelect(r.id); };
        return (
          <div key={r.id} data-testid="floorplan-raum" data-raum-id={r.id} data-pruefen={r.pruefen ?? ""} data-vorschlag={r.vorschlag ? "1" : "0"}>
            {ring && (
              <svg
                className="absolute overflow-visible"
                style={{ left: mmToPx(x0) - rand, top: mmToPx(y0) - rand, width: mmToPx(w) + 2 * rand, height: mmToPx(h) + 2 * rand, zIndex: 4, pointerEvents: "none" }}
              >
                <polygon
                  points={ring.map((p) => `${mmToPx(p.x - x0) + rand},${mmToPx(p.y - y0) + rand}`).join(" ")}
                  fill={gewaehlt ? farbe : "none"}
                  fillOpacity={0.12}
                  stroke={farbe}
                  strokeWidth={(gewaehlt ? 2.5 : 1.25) * pxScale}
                  strokeDasharray={r.vorschlag ? `${5 * pxScale} ${4 * pxScale}` : undefined}
                  style={{ pointerEvents: interactive ? "stroke" : "none", cursor: interactive ? "pointer" : "default" }}
                  onMouseDown={(e) => { if (interactive) e.stopPropagation(); }}
                  onClick={klick}
                />
              </svg>
            )}
            <div
              className="absolute whitespace-nowrap select-none rounded px-0.5"
              data-testid="floorplan-raum-name"
              title={r.pruefen === "flaeche" ? t("Outline and stated area do not agree") : r.pruefen === "doppelt" ? t("Two room stamps in one outline") : r.pruefen === "ohne-umriss" ? t("The walls do not close this room in") : r.vorschlag ? t("Closed in but not labelled — give it a name to make it a room") : undefined}
              style={{
                left: mmToPx(r.ortMm.x), top: mmToPx(r.ortMm.y), transform: "translate(-50%, -50%)", zIndex: 9,
                fontSize: schrift, lineHeight: 1.1, color: farbe, background: "rgba(255,255,255,0.8)",
                outline: gewaehlt ? `${2 * pxScale}px solid ${farbe}` : undefined,
                cursor: interactive ? "pointer" : "default", pointerEvents: interactive ? "auto" : "none",
              }}
              onMouseDown={(e) => { if (interactive) e.stopPropagation(); }}
              onClick={klick}
            >
              {r.pruefen ? "⚠ " : ""}{raumTitel(r) || "?"}
            </div>
            {gewaehlt && interactive && ring && ring.map((p, i) => (
              <div
                key={i}
                className="absolute rounded-full bg-white"
                data-testid="floorplan-raum-ecke"
                style={{ left: mmToPx(p.x) - griff / 2, top: mmToPx(p.y) - griff / 2, width: griff, height: griff, zIndex: 33, border: `${2 * pxScale}px solid ${farbe}`, cursor: "move" }}
                onMouseDown={(e) => zieheEcke(e, r, i)}
                onClick={(e) => e.stopPropagation()}
              />
            ))}
          </div>
        );
      })}
    </>
  );
}

/** The layer row "Rooms": detect, count, eye, and the list behind it. */
export function RaumEbene({ page, selectedId, onSelect }: { page: FloorplanPage; selectedId: string | null; onSelect: (roomId: string) => void }) {
  const t = useT();
  const updateFloorplanPage = useSchematicStore((s) => s.updateFloorplanPage);
  const addToast = useSchematicStore((s) => s.addToast);
  const raumKaestenAusPlan = useSchematicStore((s) => s.raumKaestenAusPlan);
  const [offen, setOffen] = useState(false);
  const [laeuft, setLaeuft] = useState(false);
  // What the last detection found: its layers, and whether one of them gave the outlines.
  const [stand, setStand] = useState<{ pageId: string; wandEbene?: string; ebenen: { id: string; name: string; count: number }[] } | null>(null);
  const rooms = page.rooms ?? [];
  const kann = kannRaeumeErkennen(page);
  if (rooms.length === 0 && !kann) return null;
  const z = raeumeZaehler(rooms);
  const erkennen = async (wandEbene?: string) => {
    setLaeuft(true);
    try {
      const r = await raeumeErkennenImPlan(page.id, wandEbene);
      if (r.ok) {
        setStand({ pageId: page.id, wandEbene: r.wandEbene, ebenen: r.ebenen });
        addToast([
          t("{n} rooms", { n: r.raeume }),
          r.pruefen ? t("{n} to check", { n: r.pruefen }) : "",
          r.vorschlaege ? t("{n} without a label", { n: r.vorschlaege }) : "",
          r.waende ? t("{n} walls", { n: r.waende }) : "",
        ].filter(Boolean).join(" · "), "success", 5000);
      } else {
        addToast(r.grund === "keine-quelle" ? t("Re-import the plan to change this — its source file isn't available any more.")
          : r.grund === "nichts" ? t("No room labels and no closed areas found in this plan.")
          : t("Could not read the geometry of this PDF."), r.grund === "nichts" ? "info" : "error", 5000);
      }
    } finally {
      setLaeuft(false);
    }
  };
  return (
    <div className="mb-0.5 rounded border border-transparent hover:border-[var(--color-border)]" data-testid="floorplan-layer-raeume">
      <div className="flex items-center gap-1.5 px-1.5 py-0.5">
        <button className="shrink-0 text-[var(--color-text-muted)] disabled:opacity-30" disabled={rooms.length === 0} onClick={() => setOffen(!offen)} data-testid="floorplan-raeume-liste-toggle" title={t("Rooms of this plan")}><Klappdreieck offen={offen} /></button>
        <span className={`flex-1 min-w-0 truncate py-0.5 ${page.hideRooms ? "text-[var(--color-text-muted)] line-through" : "text-[var(--color-text)]"}`}>{t("Rooms")}</span>
        {kann && (
          <button
            className="px-1.5 shrink-0 rounded border border-[var(--color-border)] text-[var(--color-text)] hover:border-emerald-400 disabled:opacity-50"
            disabled={laeuft}
            data-testid="floorplan-raeume-erkennen"
            onClick={() => void erkennen()}
            title={t("Read the rooms off the plan: labels with number, name, area and room height, outlines from the wall layer. Takes the walls along when the plan has none. Rooms changed by hand stay.")}
          >
            {laeuft ? "…" : t("Detect")}
          </button>
        )}
        {rooms.length > 0 && (
          <>
            <span className="text-[var(--color-text-muted)] shrink-0 tabular-nums" data-testid="floorplan-raeume-summe" title={t("Rooms · to check · offered without a label")}>
              {z.raeume}{z.pruefen ? ` · ⚠ ${z.pruefen}` : ""}{z.vorschlaege ? ` · +${z.vorschlaege}` : ""}
            </span>
            <button
              className="px-1 shrink-0 rounded text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
              data-testid="floorplan-raeume-schema"
              onClick={() => {
                const r = raumKaestenAusPlan(page.id);
                addToast(r.geraete
                  ? [r.kaesten ? t("{n} boxes", { n: r.kaesten }) : "", t("{n} devices", { n: r.geraete })].filter(Boolean).join(" · ")
                  : t("No device of the schematic stands in a room that is not filed already."), r.geraete ? "success" : "info", 4000);
              }}
              title={t("Make a box on the schematic for every room devices stand in, and file those devices in it. Devices already filed in a box of their own stay.")}
            >
              ▭→
            </button>
            <button
              className={`px-1 shrink-0 rounded ${page.roomsInPdf ? "text-emerald-700 bg-emerald-500/15" : "text-[var(--color-text-muted)]"}`}
              aria-pressed={!!page.roomsInPdf}
              data-testid="floorplan-raeume-pdf"
              onClick={() => updateFloorplanPage(page.id, { roomsInPdf: page.roomsInPdf ? undefined : true })}
              title={page.roomsInPdf ? t("Rooms are drawn into the PDF — click to leave them out") : t("Rooms are left out of the PDF — click to draw them in")}
            >
              PDF
            </button>
            <button
              className={`px-1 shrink-0 ${page.hideRooms ? "text-[var(--color-text-muted)]" : "text-emerald-600 hover:text-emerald-700"}`}
              aria-pressed={!page.hideRooms}
              data-testid="floorplan-raeume-auge"
              onClick={() => updateFloorplanPage(page.id, { hideRooms: page.hideRooms ? undefined : true })}
              title={page.hideRooms ? t("Rooms are off — click to draw them again") : t("Rooms are on the sheet — click to switch them off")}
            >
              {page.hideRooms ? "🚫" : "👁"}
            </button>
          </>
        )}
      </div>
      {/* Only when it is needed: no layer is named after walls, or one was chosen by hand. */}
      {stand && stand.pageId === page.id && stand.ebenen.length > 0 && (!stand.wandEbene || page.raumWandEbene) && (
        <label className="flex items-center gap-1.5 px-1.5 pb-1" title={t("The layer of the drawing the walls are on. The room outlines are taken from it.")}>
          <span className="shrink-0 text-[var(--color-text-muted)]">{t("Wall layer")}</span>
          <select
            className="flex-1 min-w-0 rounded border border-[var(--color-border)] bg-transparent"
            data-testid="floorplan-raeume-wandebene"
            disabled={laeuft}
            value={stand.wandEbene ?? ""}
            onChange={(e) => { if (e.target.value) void erkennen(e.target.value); }}
          >
            {!stand.wandEbene && <option value="">–</option>}
            {stand.ebenen.map((l) => <option key={l.id} value={l.id}>{l.name} ({l.count})</option>)}
          </select>
        </label>
      )}
      {offen && rooms.length > 0 && (
        <table className="w-full text-left mx-1.5 mb-1.5" data-testid="floorplan-raeume-liste">
          <tbody>
            {rooms.map((r) => {
              const f = raumFlaecheM2(r, page.scaleDenominator);
              return (
                <tr key={r.id} className={`cursor-pointer ${selectedId === r.id ? "bg-emerald-500/15" : "hover:bg-[var(--color-border)]/40"}`} onClick={() => onSelect(r.id)}>
                  <td className={`pr-2 truncate ${r.vorschlag ? "text-[var(--color-text-muted)] italic" : "text-[var(--color-text)]"}`}>{r.pruefen ? "⚠ " : ""}{raumTitel(r) || "?"}</td>
                  <td className="text-right tabular-nums text-[var(--color-text-muted)] whitespace-nowrap">{f !== undefined ? `${zahlText(f)} m²` : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}

const ROW = "flex items-center gap-2 text-[var(--color-text-muted)]";
const LABEL = "shrink-0 w-[5.25rem] leading-tight";
const FIELD = "flex-1 min-w-0 border border-[var(--color-border)] rounded px-1 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400";

/** Properties of one room: number, name, height, and its area next to the stated one. */
export function RaumProperties({ page, id, onGone }: { page: FloorplanPage; id: string; onGone: () => void }) {
  const t = useT();
  const update = useSchematicStore((s) => s.updateFloorplanRoom);
  const remove = useSchematicStore((s) => s.removeFloorplanRoom);
  const room = page.rooms?.find((r) => r.id === id);
  if (!room) return null;
  const flaeche = raumFlaecheM2(room, page.scaleDenominator);
  // A change by hand settles the room: detecting again leaves it alone, and a named offer is a room.
  const setze = (patch: Partial<FloorplanRoom>) => update(page.id, id, { ...patch, geaendert: true, ...(patch.name ? { vorschlag: undefined } : {}) });
  const hinweis = room.pruefen === "flaeche" ? t("Outline and stated area do not agree")
    : room.pruefen === "doppelt" ? t("Two room stamps in one outline")
    : room.pruefen === "ohne-umriss" ? t("The walls do not close this room in") : "";
  return (
    <div className="px-2 py-2 flex flex-col gap-1.5 border-b-2 border-sky-400/60 bg-sky-500/5" data-testid="raum-properties">
      <div className="font-semibold text-[var(--color-text-muted)] uppercase tracking-wider" style={{ fontSize: 9 }}>{t("Room")}</div>
      <label className={ROW}>
        <span className={LABEL}>{t("Number")}</span>
        <input className={FIELD} data-testid="raum-nummer" defaultValue={room.nummer ?? ""} key={`n-${room.nummer ?? ""}`} onBlur={(e) => { const v = e.target.value.trim(); if (v !== (room.nummer ?? "")) setze({ nummer: v || undefined }); }} />
      </label>
      <label className={ROW}>
        <span className={LABEL}>{t("Name")}</span>
        <input className={FIELD} data-testid="raum-name" defaultValue={room.name} key={`m-${room.name}`} onBlur={(e) => { const v = e.target.value.trim(); if (v !== room.name) setze({ name: v }); }} />
      </label>
      <label className={ROW} title={t("Clear height of this room. Empty: the plan's room height applies.")}>
        <span className={LABEL}>{t("Room height")}</span>
        <input
          className={FIELD}
          data-testid="raum-hoehe"
          inputMode="decimal"
          placeholder={page.deckenhoeheM !== undefined ? zahlText(page.deckenhoeheM) : ""}
          defaultValue={room.hoeheM !== undefined ? zahlText(room.hoeheM) : ""}
          key={`h-${room.hoeheM ?? ""}`}
          onBlur={(e) => {
            const v = e.target.value.trim() === "" ? undefined : Number(e.target.value.replace(",", "."));
            if (v !== undefined && !(v > 0)) return;
            if (v !== room.hoeheM) setze({ hoeheM: v });
          }}
        />
        <span>m</span>
      </label>
      <div className={ROW} title={t("Area of the outline · area stated on the plan")}>
        <span className={LABEL}>{t("Area")}</span>
        <span className="text-[var(--color-text)] tabular-nums" data-testid="raum-flaeche">
          {flaeche !== undefined ? `${zahlText(flaeche)} m²` : "—"}{room.flaecheStempelM2 !== undefined ? ` · ${zahlText(room.flaecheStempelM2)} m²` : ""}
        </span>
      </div>
      {hinweis && (
        <div className="flex items-center gap-2 text-amber-700" data-testid="raum-pruefen">
          <span className="flex-1">⚠ {hinweis}</span>
          <button type="button" className="px-1.5 rounded border border-amber-500 hover:bg-amber-500/10" data-testid="raum-geprueft" title={t("Looked at it — it is right as it is")} onClick={() => update(page.id, id, { pruefen: undefined, geaendert: true })}>✓</button>
        </div>
      )}
      <div>
        <button type="button" className="px-2 py-0.5 rounded border border-[var(--color-border)] hover:border-red-400 hover:text-red-700" data-testid="raum-entfernen" onClick={() => { remove(page.id, id); onGone(); }}>
          {t("Remove")}
        </button>
      </div>
    </div>
  );
}
