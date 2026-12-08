/**
 * Duplicate, copy and paste on a floorplan (asked for 08.12.2026 — "Rechtsklick … an Balken,
 * die man duplizieren will"). One way for every kind of thing on the sheet: the right-click
 * menus, ⌘D, ⌘C and ⌘V all go through here.
 *
 * A clip holds the objects without their ids. Pasting adds them again, moved by an offset —
 * a few millimetres for a duplicate, or so that the first one lands where the sheet was
 * right-clicked. Names and numbers are not copied: a copy of "Balken HEB 300" is a new beam,
 * and a copied symbol takes the next number of its group.
 */
import { useSchematicStore } from "./store";
import { clampToSheet, type Vec2 } from "./floorplan";
import type {
  FloorplanDimension, FloorplanListeningArea, FloorplanMask, FloorplanNote, FloorplanPage,
  FloorplanSplProbe, FloorplanStructure, FloorplanSymbol, FloorplanWall,
} from "./types";

/** What a copy is taken of: the things on a sheet that stand on their own. */
export type FloorplanObjectRef =
  | { kind: "symbols"; ids: string[] }
  | { kind: "structure"; id: string }
  | { kind: "wall"; id: string }
  | { kind: "note"; id: string }
  | { kind: "dimension"; id: string }
  | { kind: "mask"; id: string }
  | { kind: "listening-area"; id: string }
  | { kind: "probe"; id: string };

type Without<T> = Omit<T, "id">;
export type ClipItem =
  | { kind: "symbol"; obj: Omit<FloorplanSymbol, "id" | "label"> }
  | { kind: "structure"; obj: Without<FloorplanStructure> }
  | { kind: "wall"; obj: Without<FloorplanWall> }
  | { kind: "note"; obj: Without<FloorplanNote> }
  | { kind: "dimension"; obj: Without<FloorplanDimension> }
  | { kind: "mask"; obj: Without<FloorplanMask> }
  | { kind: "listening-area"; obj: Without<FloorplanListeningArea> }
  | { kind: "probe"; obj: Without<FloorplanSplProbe> };

export interface FloorplanClip {
  /** The plan it was taken from: symbols stand for a device and a group of that plan, and
   *  only go back onto it. */
  pageId: string;
  items: ClipItem[];
}

/** How far a duplicate is set off its original, paper mm — the panel's "Duplicate" too. */
export const DUPLICATE_OFFSET_MM = 5;

/** The objects a reference points at, as a clip. Null when none of them is on the page. */
export function clipOf(page: FloorplanPage, ref: FloorplanObjectRef): FloorplanClip | null {
  const items: ClipItem[] = [];
  const strip = <T extends { id: string }>(o: T): Without<T> => {
    const { id: _id, ...rest } = o;
    return rest;
  };
  switch (ref.kind) {
    case "symbols":
      for (const s of page.symbols) {
        if (!ref.ids.includes(s.id)) continue;
        const { id: _id, label: _label, ...rest } = s;
        items.push({ kind: "symbol", obj: rest });
      }
      break;
    case "structure": {
      const o = (page.structures ?? []).find((s) => s.id === ref.id);
      if (o) items.push({ kind: "structure", obj: { ...strip(o), label: undefined } });
      break;
    }
    case "wall": {
      const o = page.walls.find((w) => w.id === ref.id);
      if (o) items.push({ kind: "wall", obj: { ...strip(o), label: undefined } });
      break;
    }
    case "note": {
      const o = page.notes.find((n) => n.id === ref.id);
      if (o) items.push({ kind: "note", obj: strip(o) });
      break;
    }
    case "dimension": {
      const o = (page.dimensions ?? []).find((d) => d.id === ref.id);
      if (o) items.push({ kind: "dimension", obj: strip(o) });
      break;
    }
    case "mask": {
      const o = page.masks.find((m) => m.id === ref.id);
      if (o) items.push({ kind: "mask", obj: strip(o) });
      break;
    }
    case "listening-area": {
      const o = (page.listeningAreas ?? []).find((a) => a.id === ref.id);
      if (o) items.push({ kind: "listening-area", obj: { ...strip(o), name: undefined } });
      break;
    }
    case "probe": {
      const o = (page.splProbes ?? []).find((p) => p.id === ref.id);
      if (o) items.push({ kind: "probe", obj: { ...strip(o), name: undefined } });
      break;
    }
  }
  return items.length > 0 ? { pageId: page.id, items } : null;
}

const add = (p: Vec2, d: Vec2): Vec2 => ({ x: p.x + d.x, y: p.y + d.y });

/** The point a clip is placed by: its first object's first point. */
export function clipAnchor(clip: FloorplanClip): Vec2 {
  const item = clip.items[0];
  switch (item.kind) {
    case "structure": case "wall": case "listening-area": return item.obj.pointsMm[0];
    case "dimension": return item.obj.fromMm;
    default: return item.obj.positionMm;
  }
}

/** The same objects, moved by `d` paper mm. */
export function shiftClip(clip: FloorplanClip, d: Vec2): FloorplanClip {
  return {
    ...clip,
    items: clip.items.map((item): ClipItem => {
      switch (item.kind) {
        case "structure": return { ...item, obj: { ...item.obj, pointsMm: item.obj.pointsMm.map((p) => add(p, d)) } };
        case "wall": return { ...item, obj: { ...item.obj, pointsMm: item.obj.pointsMm.map((p) => add(p, d)) } };
        case "listening-area": return { ...item, obj: { ...item.obj, pointsMm: item.obj.pointsMm.map((p) => add(p, d)) } };
        case "dimension": return { ...item, obj: { ...item.obj, fromMm: add(item.obj.fromMm, d), toMm: add(item.obj.toMm, d) } };
        case "symbol": return { ...item, obj: { ...item.obj, positionMm: add(item.obj.positionMm, d) } };
        case "note": return { ...item, obj: { ...item.obj, positionMm: add(item.obj.positionMm, d) } };
        case "mask": return { ...item, obj: { ...item.obj, positionMm: add(item.obj.positionMm, d) } };
        case "probe": return { ...item, obj: { ...item.obj, positionMm: add(item.obj.positionMm, d) } };
      }
    }),
  };
}

/**
 * Puts a clip onto a plan, moved by `d`. Returns what is new, as the selection to make —
 * or null when nothing could go there (symbols of another plan, say).
 */
export function pasteClip(page: FloorplanPage, clip: FloorplanClip, d: Vec2): FloorplanObjectRef | null {
  const s = useSchematicStore.getState();
  const moved = shiftClip(clip, d);
  const symbolIds: string[] = [];
  let last: FloorplanObjectRef | null = null;
  for (const item of moved.items) {
    switch (item.kind) {
      case "symbol":
        // A symbol is a device in one of this plan's groups: elsewhere it would point nowhere.
        if (clip.pageId !== page.id || !page.groups.some((g) => g.id === item.obj.groupId)) continue;
        symbolIds.push(s.addFloorplanSymbol(page.id, { ...item.obj, positionMm: clampToSheet(item.obj.positionMm, page) }));
        break;
      case "structure": last = { kind: "structure", id: s.addFloorplanStructures(page.id, [item.obj])[0] }; break;
      case "wall": last = { kind: "wall", id: s.addFloorplanWall(page.id, item.obj) }; break;
      case "note": last = { kind: "note", id: s.addFloorplanNote(page.id, item.obj) }; break;
      case "mask": last = { kind: "mask", id: s.addFloorplanMask(page.id, item.obj) }; break;
      case "dimension": {
        const id = s.addFloorplanDimension(page.id, item.obj);
        if (id) last = { kind: "dimension", id };
        break;
      }
      case "listening-area":
        if (!page.simulationOf) continue;
        last = { kind: "listening-area", id: s.addFloorplanListeningArea(page.id, item.obj) };
        break;
      case "probe":
        if (!page.simulationOf) continue;
        last = { kind: "probe", id: s.addFloorplanSplProbe(page.id, item.obj) };
        break;
    }
  }
  return symbolIds.length > 0 ? { kind: "symbols", ids: symbolIds } : last;
}

/** A copy of what the reference points at, set down beside it. Symbols step by most of
 *  their own size, so the copy does not hide under the original. */
export function duplicateOnFloorplan(page: FloorplanPage, ref: FloorplanObjectRef): FloorplanObjectRef | null {
  const clip = clipOf(page, ref);
  if (!clip) return null;
  const step = ref.kind === "symbols" ? page.symbolSizeMm * 0.9 : DUPLICATE_OFFSET_MM;
  return pasteClip(page, clip, { x: step, y: step });
}

// ⌘C / ⌘V: one clipboard for all plans, while the app is open. Not the system clipboard —
// what is on it is part of a project, not text.
let clipboard: FloorplanClip | null = null;
/** How often the clipboard was pasted since it was filled: each paste lands a step further. */
let pastes = 0;

export function copyOnFloorplan(page: FloorplanPage, ref: FloorplanObjectRef): boolean {
  const clip = clipOf(page, ref);
  if (!clip) return false;
  clipboard = clip;
  pastes = 0;
  return true;
}

export function floorplanClipboard(): FloorplanClip | null {
  return clipboard;
}

/** Pastes the clipboard: at `atMm` (the first object's first point lands there), or a step
 *  further from the original with each paste. */
export function pasteOnFloorplan(page: FloorplanPage, atMm?: Vec2): FloorplanObjectRef | null {
  if (!clipboard) return null;
  let d: Vec2;
  if (atMm) {
    const a = clipAnchor(clipboard);
    d = { x: atMm.x - a.x, y: atMm.y - a.y };
  } else {
    pastes++;
    const step = DUPLICATE_OFFSET_MM * pastes;
    d = { x: step, y: step };
  }
  return pasteClip(page, clipboard, d);
}

/** Selections the renderer knows that a reference maps onto (listening areas and measuring
 *  points have no selection of their own on the sheet). */
export function isFloorplanObjectRef(sel: { kind: string }): sel is FloorplanObjectRef {
  return ["symbols", "structure", "wall", "note", "dimension", "mask", "listening-area", "probe"].includes(sel.kind);
}
