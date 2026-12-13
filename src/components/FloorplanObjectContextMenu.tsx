import { useSchematicStore } from "../store";
import { useContextMenuPosition } from "../hooks/useContextMenuPosition";
import { useDismissMenu } from "../hooks/useDismissMenu";
import { useT } from "../i18n";
import type { Vec2 } from "../floorplan";
import { structureLengthM } from "../floorplanStructures";
import { copyOnFloorplan, duplicateOnFloorplan, floorplanClipboard, pasteOnFloorplan, type FloorplanObjectRef } from "../floorplanClipboard";
import { STRUCTURE_KIND_LABELS } from "./FloorplanStructureLayer";
import { KABEL_VERLEGUNGEN, WALL_MATERIALS, WALL_MATERIAL_LABELS, type FloorplanPage } from "../types";
import { kabelBeschriftung, kabelZeilen, trasseBeschriftung, VERLEGUNG_LABELS } from "../floorplanCables";
import { kabelKontextJetzt } from "../floorplanCableContext";
import { TRASSE_LABELS } from "./FloorplanCableLayer";

/** What was right-clicked: a thing on the sheet, or the sheet itself. */
export type FloorplanMenuTarget =
  | { kind: "structure" | "wall" | "note" | "dimension" | "listening-area" | "probe" | "projection"; id: string }
  | { kind: "cable" | "trasse"; id: string }
  | { kind: "underlay" | "legend" | "drawing" }
  | { kind: "sheet"; atMm: Vec2 };

interface Props {
  page: FloorplanPage;
  /** Where the right-click landed, in client coordinates. */
  x: number;
  y: number;
  target: FloorplanMenuTarget;
  /** What a duplicate or a paste made: it becomes the selection. */
  onSelect: (ref: FloorplanObjectRef | { kind: "legend" | "drawing" | "underlay" }) => void;
  /** Open the panel on the right on what is selected. */
  onShowProperties: () => void;
  onEditNote: (noteId: string, text: string) => void;
  onCalibrate: () => void;
  onClose: () => void;
}

const MOD = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Strg+";

/**
 * Right-click on what the symbol, cover and coverage menus leave out: beams and trusses,
 * walls, notes, dimensions, a projection, the underlay, legend and title block, listening
 * areas and measuring points — and the empty sheet, for pasting and setting things down.
 * Everything here is in the panel on the right too; this is the short path while drawing.
 */
export default function FloorplanObjectContextMenu({ page, x, y, target, onSelect, onShowProperties, onEditNote, onCalibrate, onClose }: Props) {
  const t = useT();
  const { ref: menuRef, pos } = useContextMenuPosition(x, y);
  const s = useSchematicStore.getState();
  useDismissMenu(onClose);

  const act = (run: () => void) => { run(); onClose(); };
  const dup = (ref: FloorplanObjectRef) => act(() => { const made = duplicateOnFloorplan(page, ref); if (made) onSelect(made); });
  const copy = (ref: FloorplanObjectRef) => act(() => { copyOnFloorplan(page, ref); });
  const copyItems = (ref: FloorplanObjectRef) => (
    <>
      <Item label={t("Duplicate")} hint={`${MOD}D`} onClick={() => dup(ref)} title={t("Sets a copy down beside it.")} />
      <Item label={t("Copy")} hint={`${MOD}C`} onClick={() => copy(ref)} />
    </>
  );

  let header = "";
  let body: React.ReactNode = null;

  switch (target.kind) {
    case "structure": {
      const st = (page.structures ?? []).find((o) => o.id === target.id);
      if (!st) return null;
      const ref = { kind: "structure", id: st.id } as const;
      const other = st.kind === "beam" ? "truss" : "beam";
      header = `${st.label ? `${st.label} · ` : ""}${t(STRUCTURE_KIND_LABELS[st.kind])} · ${structureLengthM(st, page.scaleDenominator).toFixed(2)} m`;
      body = (
        <>
          {copyItems(ref)}
          <Divider />
          <Item label={t("90° clockwise")} disabled={st.locked} onClick={() => act(() => s.updateFloorplanStructure(page.id, st.id, { pointsMm: turnAboutMiddle(st.pointsMm, 90) }))} />
          <Item label={other === "truss" ? t("Make it a truss") : t("Make it a beam")} onClick={() => act(() => s.updateFloorplanStructure(page.id, st.id, { kind: other }))} />
          <Divider />
          <Item label={st.locked ? t("Unlock") : t("Lock in place")} onClick={() => act(() => s.updateFloorplanStructure(page.id, st.id, { locked: st.locked ? undefined : true }))} />
          <Item label={t("Remove")} danger onClick={() => act(() => s.removeFloorplanStructure(page.id, st.id))} />
        </>
      );
      break;
    }
    case "cable": {
      const c = (page.cables ?? []).find((o) => o.id === target.id);
      if (!c) return null;
      const z = kabelZeilen(page, kabelKontextJetzt()).find((x) => x.id === c.id);
      header = (z && kabelBeschriftung(z)) || t("Cable");
      const bezug = c.bezug;
      body = (
        <>
          <Item label={t("Properties")} onClick={() => act(onShowProperties)} />
          {bezug?.art === "abgang" && !z?.tot && (
            <Item label={t("Show in the circuit diagram")} onClick={() => act(() => s.setActivePage(bezug.pageId))} />
          )}
          {bezug?.art === "verbindung" && !z?.tot && (
            <Item label={t("Show in the schematic")} onClick={() => act(() => { s.setActivePage("schematic"); s.selectEdges([bezug.edgeId]); })} />
          )}
          <Divider />
          <Section>{t("Laying")}</Section>
          {KABEL_VERLEGUNGEN.map((v) => (
            <Item key={v} label={t(VERLEGUNG_LABELS[v])} selected={c.verlegung === v} onClick={() => act(() => s.updateFloorplanCable(page.id, c.id, { verlegung: v }))} />
          ))}
          <Divider />
          <Item label={t("Remove")} danger onClick={() => act(() => s.removeFloorplanCable(page.id, c.id))} />
        </>
      );
      break;
    }
    case "trasse": {
      const tr = (page.trassen ?? []).find((o) => o.id === target.id);
      if (!tr) return null;
      const other = tr.art === "kanal" ? "buehne" : "kanal";
      header = trasseBeschriftung(tr, page, t(TRASSE_LABELS[tr.art]), t("cables"));
      body = (
        <>
          <Item label={t("Properties")} onClick={() => act(onShowProperties)} />
          <Item label={other === "kanal" ? t("Make it a duct") : t("Make it a cable tray")} onClick={() => act(() => s.updateFloorplanTrasse(page.id, tr.id, { art: other }))} />
          <Divider />
          <Item label={t("Remove")} danger onClick={() => act(() => s.removeFloorplanTrasse(page.id, tr.id))} />
        </>
      );
      break;
    }
    case "wall": {
      const w = page.walls.find((o) => o.id === target.id);
      if (!w) return null;
      const ref = { kind: "wall", id: w.id } as const;
      header = `${w.label ? `${w.label} · ` : ""}${t(WALL_MATERIAL_LABELS[w.material])} · ${Math.round(w.thicknessMm)} mm`;
      body = (
        <>
          {copyItems(ref)}
          <Divider />
          <Section>{t("Build-up")}</Section>
          {WALL_MATERIALS.map((m) => (
            <Item key={m} label={t(WALL_MATERIAL_LABELS[m])} selected={w.material === m} onClick={() => act(() => s.updateFloorplanWall(page.id, w.id, { material: m }))} />
          ))}
          <Divider />
          <Item label={w.locked ? t("Unlock") : t("Lock in place")} onClick={() => act(() => s.updateFloorplanWall(page.id, w.id, { locked: w.locked ? undefined : true }))} />
          <Item label={t("Remove")} danger onClick={() => act(() => s.removeFloorplanWall(page.id, w.id))} />
        </>
      );
      break;
    }
    case "note": {
      const n = page.notes.find((o) => o.id === target.id);
      if (!n) return null;
      const ref = { kind: "note", id: n.id } as const;
      header = n.text.split("\n")[0];
      body = (
        <>
          <Item label={t("Edit text")} onClick={() => act(() => onEditNote(n.id, n.text))} />
          {copyItems(ref)}
          <Item label={t("Frame")} selected={Boolean(n.boxed)} onClick={() => act(() => s.updateFloorplanNote(page.id, n.id, { boxed: n.boxed ? undefined : true }))} />
          <Divider />
          <Item label={t("Remove")} danger onClick={() => act(() => s.removeFloorplanNote(page.id, n.id))} />
        </>
      );
      break;
    }
    case "dimension": {
      const d = (page.dimensions ?? []).find((o) => o.id === target.id);
      if (!d) return null;
      header = t("Dimension");
      body = (
        <>
          {copyItems({ kind: "dimension", id: d.id })}
          <Divider />
          <Item label={t("Remove")} danger onClick={() => act(() => s.removeFloorplanDimension(page.id, d.id))} />
        </>
      );
      break;
    }
    case "listening-area": {
      const a = (page.listeningAreas ?? []).find((o) => o.id === target.id);
      if (!a) return null;
      header = a.name || t("Listening area");
      body = (
        <>
          {copyItems({ kind: "listening-area", id: a.id })}
          <Divider />
          <Item label={t("Remove")} danger onClick={() => act(() => s.removeFloorplanListeningArea(page.id, a.id))} />
        </>
      );
      break;
    }
    case "probe": {
      const i = (page.splProbes ?? []).findIndex((o) => o.id === target.id);
      const p = (page.splProbes ?? [])[i];
      if (!p) return null;
      header = p.name || `M${i + 1}`;
      body = (
        <>
          {copyItems({ kind: "probe", id: p.id })}
          <Divider />
          <Item label={t("Remove")} danger onClick={() => act(() => s.removeFloorplanSplProbe(page.id, p.id))} />
        </>
      );
      break;
    }
    case "projection": {
      const pr = (page.projections ?? []).find((o) => o.id === target.id);
      if (!pr) return null;
      header = pr.kind === "display" ? t("Display") : t("Projection");
      body = (
        <>
          <Item label={t("Properties")} onClick={() => act(() => { onSelect({ kind: "symbols", ids: [pr.symbolId] }); onShowProperties(); })} />
          {pr.audience && (
            <Item label={t("Remove the audience area")} onClick={() => act(() => s.updateFloorplanProjection(page.id, pr.id, { audience: undefined }))} />
          )}
          <Divider />
          <Item label={pr.kind === "display" ? t("Remove the display") : t("Remove the projection")} danger onClick={() => act(() => s.removeFloorplanProjection(page.id, pr.id))} />
        </>
      );
      break;
    }
    case "legend":
    case "drawing": {
      const isLegend = target.kind === "legend";
      header = isLegend ? t("Legend") : t("Title block");
      body = (
        <>
          <Item label={t("Properties")} onClick={() => act(() => { onSelect({ kind: target.kind }); onShowProperties(); })} />
          <Item
            label={t("Hide on this sheet")}
            onClick={() => act(() => (isLegend ? s.updateFloorplanLegend(page.id, { visible: false }) : s.updateFloorplanDrawingBlock(page.id, { visible: false })))}
          />
        </>
      );
      break;
    }
    case "underlay":
      header = page.underlay?.sourceName ?? t("Underlay");
      body = <UnderlayItems page={page} act={act} onCalibrate={onCalibrate} onSelect={onSelect} onShowProperties={onShowProperties} />;
      break;
    case "sheet": {
      const at = target.atMm;
      const clip = floorplanClipboard();
      const canPaste = Boolean(clip && clip.items.some((it) =>
        it.kind === "symbol" ? clip.pageId === page.id
          : it.kind === "listening-area" || it.kind === "probe" ? Boolean(page.simulationOf)
            : true));
      body = (
        <>
          <Item label={t("Paste here")} hint={`${MOD}V`} disabled={!canPaste} onClick={() => act(() => { const made = pasteOnFloorplan(page, at); if (made) onSelect(made); })} />
          <Item label={t("Note here")} onClick={() => act(() => { const id = s.addFloorplanNote(page.id, { positionMm: at, text: t("Note") }); onSelect({ kind: "note", id }); onEditNote(id, t("Note")); })} />
          {page.simulationOf && (
            <>
              <Item label={t("Measuring point here")} onClick={() => act(() => { s.addFloorplanSplProbe(page.id, { positionMm: at }); })} />
              <Item label={t("Listening area here")} onClick={() => act(() => { s.addFloorplanListeningArea(page.id, { pointsMm: squareAround(at, 4000 / page.scaleDenominator) }); })} />
            </>
          )}
          {page.underlay && (
            <>
              <Divider />
              <Section>{page.underlay.sourceName ?? t("Underlay")}</Section>
              <UnderlayItems page={page} act={act} onCalibrate={onCalibrate} onSelect={onSelect} onShowProperties={onShowProperties} />
            </>
          )}
        </>
      );
      break;
    }
  }

  return (
    <div
      ref={menuRef}
      className="fixed z-50 bg-[var(--color-surface)] border border-[var(--color-border)] rounded shadow-lg py-1 min-w-[200px] text-xs"
      style={{
        left: pos.x,
        top: pos.y,
        maxHeight: pos.maxHeight,
        overflowY: pos.maxHeight ? "auto" : undefined,
        visibility: pos.ready ? "visible" : "hidden",
      }}
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
      data-allow-scroll
      data-testid="floorplan-object-menu"
      data-menu-kind={target.kind}
    >
      {header && (
        <div className="px-3 py-1 text-[var(--color-text-muted)] border-b border-[var(--color-border)] mb-1 truncate max-w-[280px]">{header}</div>
      )}
      {body}
    </div>
  );
}

/** Fade, lock, calibrate, remove: the underlay's own items, also on the empty sheet — a locked
 *  underlay lets clicks through, so a right-click on it lands on the sheet. */
function UnderlayItems({ page, act, onCalibrate, onSelect, onShowProperties }: {
  page: FloorplanPage;
  act: (run: () => void) => void;
  onCalibrate: () => void;
  onSelect: Props["onSelect"];
  onShowProperties: () => void;
}) {
  const t = useT();
  const s = useSchematicStore.getState();
  const u = page.underlay;
  if (!u) return null;
  const fade = Math.round((u.opacity ?? 1) * 100);
  return (
    <>
      <Item label={t("Properties")} onClick={() => act(() => { onSelect({ kind: "underlay" }); onShowProperties(); })} />
      <Item label={u.locked ? t("Unlock") : t("Lock in place")} onClick={() => act(() => s.updateFloorplanUnderlay(page.id, { locked: u.locked ? undefined : true }))} />
      <Item label={t("Calibrate")} onClick={() => act(onCalibrate)} />
      <div className="flex items-center gap-1 px-3 py-1">
        <span className="text-[var(--color-text-muted)] mr-1">{t("Opacity")}</span>
        {[100, 75, 50, 25].map((p) => (
          <button
            key={p}
            className={`px-1.5 py-0.5 rounded border ${fade === p ? "border-blue-500 text-blue-600" : "border-[var(--color-border)] hover:border-slate-400"}`}
            onClick={() => act(() => s.updateFloorplanUnderlay(page.id, { opacity: p === 100 ? undefined : p / 100 }))}
          >
            {p}
          </button>
        ))}
      </div>
      <Item
        label={t("Remove the underlay")}
        danger
        onClick={() => act(() => { if (confirm(t("Remove the underlay? Symbols stay where they are."))) s.setFloorplanUnderlay(page.id, undefined); })}
      />
    </>
  );
}

/** A run turned about its middle — R does the same. */
function turnAboutMiddle(points: readonly Vec2[], deg: number): Vec2[] {
  if (points.length === 0) return [];
  const cx = points.reduce((a, p) => a + p.x, 0) / points.length;
  const cy = points.reduce((a, p) => a + p.y, 0) / points.length;
  const rad = (deg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return points.map((p) => ({ x: cx + (p.x - cx) * cos - (p.y - cy) * sin, y: cy + (p.x - cx) * sin + (p.y - cy) * cos }));
}

/** A square of `sideMm` paper mm centred on a point. */
function squareAround(at: Vec2, sideMm: number): Vec2[] {
  const h = sideMm / 2;
  return [
    { x: at.x - h, y: at.y - h }, { x: at.x + h, y: at.y - h },
    { x: at.x + h, y: at.y + h }, { x: at.x - h, y: at.y + h },
  ];
}

function Section({ children }: { children: React.ReactNode }) {
  return (
    <div className="px-3 pt-1 pb-0.5 font-semibold text-[var(--color-text-muted)] uppercase tracking-wider truncate" style={{ fontSize: 9 }}>
      {children}
    </div>
  );
}

function Divider() {
  return <div className="border-t border-[var(--color-border)] my-1" />;
}

function Item({ label, onClick, danger, title, selected, hint, disabled }: {
  label: string; onClick: () => void; danger?: boolean; title?: string; selected?: boolean; hint?: string; disabled?: boolean;
}) {
  return (
    <button
      className={`w-full text-left px-3 py-1.5 flex items-center gap-1.5 ${
        disabled
          ? "text-[var(--color-text-muted)] opacity-50 cursor-default"
          : danger
            ? "cursor-pointer text-red-600 hover:bg-red-500/10 hover:text-red-700"
            : "cursor-pointer text-[var(--color-text)] hover:bg-[var(--color-surface-hover)]"
      }`}
      onClick={disabled ? undefined : onClick}
      disabled={disabled}
      title={title}
    >
      <span className="w-3 shrink-0 text-emerald-600">{selected ? "✓" : ""}</span>
      <span className="truncate flex-1">{label}</span>
      {hint && <span className="text-[var(--color-text-muted)] shrink-0 pl-3">{hint}</span>}
    </button>
  );
}
