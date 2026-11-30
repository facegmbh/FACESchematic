import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useT } from "../i18n";

/**
 * A small "?" that explains a control when the pointer rests on it.
 *
 * Asked for 30.11.2026 after a field test: "Zu viel Erklärungstext. Besser mit ? zum hovern
 * arbeiten." Instructions that used to stand as paragraphs in the plan's panels now sit
 * behind one of these. The panel shows what is needed to work; the "how" is one hover away.
 *
 * Hover and keyboard focus show it, a click pins it (for touch screens, and to read a long
 * one without holding the mouse still), Esc or a click elsewhere closes it. Rendered into
 * <body> with fixed positioning, so a scrolling side panel cannot clip it. Inside a
 * <summary> the click does not open or close the section.
 */
export default function HelpTip({ children, className = "" }: { children: ReactNode; className?: string }) {
  const t = useT();
  const id = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [place, setPlace] = useState<{ left: number; top?: number; bottom?: number } | null>(null);
  const open = hover || pinned;
  // Leaving the "?" for the text crosses a few pixels of nothing; a short grace keeps the
  // tip from vanishing on the way.
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback(() => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = null;
    setHover(true);
  }, []);
  const hide = useCallback(() => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setHover(false), 120);
  }, []);
  useEffect(() => () => { if (hideTimer.current) clearTimeout(hideTimer.current); }, []);

  const measure = useCallback(() => {
    const r = buttonRef.current?.getBoundingClientRect();
    if (!r) return;
    const width = Math.min(TIP_WIDTH, window.innerWidth - 2 * EDGE);
    const left = Math.min(Math.max(EDGE, r.left + r.width / 2 - width / 2), window.innerWidth - width - EDGE);
    // Below the "?" unless that runs off the bottom of the window.
    const below = window.innerHeight - r.bottom > 160 || r.top < 160;
    setPlace(below ? { left, top: r.bottom + 6 } : { left, bottom: window.innerHeight - r.top + 6 });
  }, []);

  useLayoutEffect(() => {
    if (open) measure();
  }, [open, measure]);

  useEffect(() => {
    if (!pinned) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setPinned(false); };
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (buttonRef.current?.contains(target) || tipRef.current?.contains(target)) return;
      setPinned(false);
    };
    const onMove = () => measure();
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onDown, true);
    window.addEventListener("scroll", onMove, true);
    window.addEventListener("resize", onMove);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onDown, true);
      window.removeEventListener("scroll", onMove, true);
      window.removeEventListener("resize", onMove);
    };
  }, [pinned, measure]);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={`inline-flex items-center justify-center shrink-0 w-3.5 h-3.5 rounded-full border text-[9px] font-semibold leading-none align-middle normal-case tracking-normal transition-colors ${open ? "border-emerald-500 text-emerald-700 bg-emerald-500/10" : "border-[var(--color-border)] text-[var(--color-text-muted)] hover:border-emerald-400 hover:text-emerald-700"} ${className}`}
        aria-label={t("Help")}
        aria-describedby={open ? id : undefined}
        aria-expanded={pinned}
        data-help-tip
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        onClick={(e) => {
          // In a <summary> a click would also open or close the section.
          e.preventDefault();
          e.stopPropagation();
          setPinned((p) => !p);
        }}
        onKeyDown={(e) => { if (e.key === "Escape") { setHover(false); setPinned(false); } }}
      >
        ?
      </button>
      {open && place && createPortal(
        <div
          ref={tipRef}
          id={id}
          role="tooltip"
          data-help-tip-text
          className="fixed z-[1000] rounded border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] shadow-lg px-2.5 py-2 text-xs leading-snug normal-case tracking-normal font-normal text-left"
          style={{ left: place.left, top: place.top, bottom: place.bottom, width: Math.min(TIP_WIDTH, window.innerWidth - 2 * EDGE) }}
          onMouseEnter={show}
          onMouseLeave={hide}
        >
          {children}
        </div>,
        document.body,
      )}
    </>
  );
}

const TIP_WIDTH = 280;
const EDGE = 8;
