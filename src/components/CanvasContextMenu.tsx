import { useSchematicStore } from "../store";
import { useContextMenuPosition } from "../hooks/useContextMenuPosition";
import { useDismissMenu } from "../hooks/useDismissMenu";
import { useT } from "../i18n";

interface Props {
  /** Where the right-click landed: on screen, and on the canvas. */
  x: number;
  y: number;
  at: { x: number; y: number };
  /** Open the quick search for a device at that point — what a double-click does. */
  onAddDevice: (at: { x: number; y: number }) => void;
  onClose: () => void;
}

const MOD = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Strg+";

/** Right-click on the empty schematic: set something down where the pointer is. */
export default function CanvasContextMenu({ x, y, at, onAddDevice, onClose }: Props) {
  const t = useT();
  const { ref: menuRef, pos } = useContextMenuPosition(x, y);
  const s = useSchematicStore.getState();
  useDismissMenu(onClose);
  const act = (run: () => void) => { run(); onClose(); };
  const canPaste = s.hasClipboard();

  return (
    <div
      ref={menuRef}
      className="fixed z-50 bg-[var(--color-surface)] border border-[var(--color-border)] rounded shadow-lg py-1 min-w-[180px] text-xs"
      style={{ left: pos.x, top: pos.y, visibility: pos.ready ? "visible" : "hidden" }}
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
      data-testid="canvas-menu"
    >
      <Item label={t("Add device…")} onClick={() => act(() => onAddDevice(at))} />
      <Item label={t("Paste here")} hint={`${MOD}V`} disabled={!canPaste} onClick={() => act(() => s.pasteClipboard(at))} />
      <div className="border-t border-[var(--color-border)] my-1" />
      <Item label={t("Note here")} onClick={() => act(() => s.addNote(at))} />
      <Item label={t("Room here")} onClick={() => act(() => s.addRoom(t("Room"), at))} />
    </div>
  );
}

function Item({ label, onClick, hint, disabled }: { label: string; onClick: () => void; hint?: string; disabled?: boolean }) {
  return (
    <button
      className={`w-full text-left px-3 py-1.5 flex items-center ${
        disabled ? "text-[var(--color-text-muted)] opacity-50 cursor-default" : "cursor-pointer text-[var(--color-text)] hover:bg-[var(--color-surface-hover)]"
      }`}
      onClick={disabled ? undefined : onClick}
      disabled={disabled}
    >
      <span className="truncate flex-1">{label}</span>
      {hint && <span className="text-[var(--color-text-muted)] shrink-0 pl-3">{hint}</span>}
    </button>
  );
}
