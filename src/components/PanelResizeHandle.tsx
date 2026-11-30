import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "../i18n";

/**
 * A side panel whose width the user drags. Asked for 30.11.2026: "Seitenleiste … lässt
 * sich nicht breiter machen" — the floorplan panels were fixed at 224 and 256 px, and a
 * camera's coverage settings or a long device name had no room.
 *
 * The width is a per-browser convenience, kept in localStorage; a browser that refuses
 * storage starts at the default every time.
 */
export const PANEL_MIN_PX = 200;
export const PANEL_MAX_PX = 640;

export function clampPanelWidth(px: number, fallback: number): number {
  if (!Number.isFinite(px)) return fallback;
  return Math.min(PANEL_MAX_PX, Math.max(PANEL_MIN_PX, Math.round(px)));
}

function load(key: string, fallback: number): number {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : clampPanelWidth(Number(raw), fallback);
  } catch {
    return fallback;
  }
}

function save(key: string, px: number): void {
  try {
    localStorage.setItem(key, String(px));
  } catch {
    // Private window or blocked storage: the width lasts until the page is left.
  }
}

/** The panel's width and a setter that keeps it within bounds and remembers it. */
export function usePanelWidth(storageKey: string, defaultPx: number): [number, (px: number) => void, () => void] {
  const [width, setWidth] = useState(() => load(storageKey, defaultPx));
  const set = useCallback((px: number) => {
    const next = clampPanelWidth(px, defaultPx);
    setWidth(next);
    save(storageKey, next);
  }, [storageKey, defaultPx]);
  const reset = useCallback(() => set(defaultPx), [set, defaultPx]);
  return [width, set, reset];
}

/**
 * The grab strip on a panel's inner edge. `side` is where the panel sits: a left panel is
 * grabbed on its right edge and grows to the right, a right panel the other way round.
 */
export function PanelResizeHandle({ side, width, onWidth, onReset }: {
  side: "left" | "right";
  width: number;
  onWidth: (px: number) => void;
  onReset: () => void;
}) {
  const t = useT();
  const start = useRef<{ x: number; width: number } | null>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (!dragging) return;
    const move = (e: PointerEvent) => {
      if (!start.current) return;
      const dx = e.clientX - start.current.x;
      onWidth(start.current.width + (side === "left" ? dx : -dx));
    };
    const up = () => { start.current = null; setDragging(false); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    // While dragging, the whole page shows the resize cursor and selects no text.
    const prev = { cursor: document.body.style.cursor, select: document.body.style.userSelect };
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      document.body.style.cursor = prev.cursor;
      document.body.style.userSelect = prev.select;
    };
  }, [dragging, side, onWidth]);

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-valuenow={width}
      aria-valuemin={PANEL_MIN_PX}
      aria-valuemax={PANEL_MAX_PX}
      aria-label={t("Panel width")}
      tabIndex={0}
      title={t("Drag to make the panel wider or narrower — double-click for the standard width")}
      data-testid={`panel-resize-${side}`}
      className={`absolute top-0 bottom-0 w-1.5 z-20 cursor-col-resize transition-colors ${dragging ? "bg-emerald-400/60" : "hover:bg-emerald-400/40"} ${side === "left" ? "-right-0.5" : "-left-0.5"}`}
      onPointerDown={(e) => {
        e.preventDefault();
        start.current = { x: e.clientX, width };
        setDragging(true);
      }}
      onDoubleClick={onReset}
      onKeyDown={(e) => {
        // Arrow keys for keyboard users: 16 px a step, toward the canvas or away from it.
        const grow = side === "left" ? "ArrowRight" : "ArrowLeft";
        const shrink = side === "left" ? "ArrowLeft" : "ArrowRight";
        if (e.key === grow) { e.preventDefault(); onWidth(width + 16); }
        if (e.key === shrink) { e.preventDefault(); onWidth(width - 16); }
      }}
    />
  );
}

/** Height of the pinned part at a panel's top (the floorplan's layers), between these. */
export const SPLIT_MIN_PX = 72;
export const SPLIT_MAX_PX = 560;

function clampSplit(px: number, fallback: number): number {
  if (!Number.isFinite(px)) return fallback;
  return Math.min(SPLIT_MAX_PX, Math.max(SPLIT_MIN_PX, Math.round(px)));
}

/** Like usePanelWidth, for the height of a panel's pinned top part. */
export function usePanelHeight(storageKey: string, defaultPx: number): [number, (px: number) => void, () => void] {
  const [height, setHeight] = useState(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw === null ? defaultPx : clampSplit(Number(raw), defaultPx);
    } catch {
      return defaultPx;
    }
  });
  const set = useCallback((px: number) => {
    const next = clampSplit(px, defaultPx);
    setHeight(next);
    save(storageKey, next);
  }, [storageKey, defaultPx]);
  const reset = useCallback(() => set(defaultPx), [set, defaultPx]);
  return [height, set, reset];
}

/** The grab strip under a panel's pinned top part: drag down to give it more room. */
export function PanelSplitHandle({ height, onHeight, onReset }: {
  height: number;
  onHeight: (px: number) => void;
  onReset: () => void;
}) {
  const t = useT();
  const start = useRef<{ y: number; height: number } | null>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (!dragging) return;
    const move = (e: PointerEvent) => {
      if (start.current) onHeight(start.current.height + e.clientY - start.current.y);
    };
    const up = () => { start.current = null; setDragging(false); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    const prev = { cursor: document.body.style.cursor, select: document.body.style.userSelect };
    document.body.style.cursor = "row-resize";
    document.body.style.userSelect = "none";
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      document.body.style.cursor = prev.cursor;
      document.body.style.userSelect = prev.select;
    };
  }, [dragging, onHeight]);

  return (
    <div
      role="separator"
      aria-orientation="horizontal"
      aria-valuenow={height}
      aria-valuemin={SPLIT_MIN_PX}
      aria-valuemax={SPLIT_MAX_PX}
      aria-label={t("Height of the layers")}
      tabIndex={0}
      title={t("Drag to give the layers more or less room — double-click for the standard height")}
      data-testid="panel-split"
      className={`shrink-0 h-1.5 -mt-1 relative z-10 cursor-row-resize transition-colors ${dragging ? "bg-emerald-400/60" : "hover:bg-emerald-400/40"}`}
      onPointerDown={(e) => {
        e.preventDefault();
        start.current = { y: e.clientY, height };
        setDragging(true);
      }}
      onDoubleClick={onReset}
      onKeyDown={(e) => {
        if (e.key === "ArrowDown") { e.preventDefault(); onHeight(height + 16); }
        if (e.key === "ArrowUp") { e.preventDefault(); onHeight(height - 16); }
      }}
    />
  );
}
