import { useSchematicStore } from "../store";
import { useContextMenuPosition } from "../hooks/useContextMenuPosition";
import { useDismissMenu } from "../hooks/useDismissMenu";
import { useT } from "../i18n";
import { kennwerteText } from "../verteiler/layout";
import { findElement, kennzeichen, kinder, planOrdnung, vorfahren, VerteilerFehler } from "../verteiler/model";
import type { VerteilerPage } from "../types";

/** What was right-clicked in a Verteiler: a device (in the plan, the Aufbauplan or the tree)
 *  or a note on a sheet. */
export type VerteilerMenuTarget = { kind: "element"; id: string } | { kind: "notiz"; id: string };

interface Props {
  page: VerteilerPage;
  x: number;
  y: number;
  target: VerteilerMenuTarget;
  /** The copy just made, or null after a removal: the new selection. */
  onSelect: (sel: VerteilerMenuTarget | null) => void;
  onClose: () => void;
}

/**
 * Right-click in a Verteiler (asked for 08.12.2026): duplicate a circuit — alone or with
 * everything behind it — move it among its neighbours, undo a moved label or place, remove
 * it. The tree on the left has the same buttons; this is the short path on the sheet.
 */
export default function VerteilerContextMenu({ page, x, y, target, onSelect, onClose }: Props) {
  const t = useT();
  const { ref: menuRef, pos } = useContextMenuPosition(x, y);
  const s = useSchematicStore.getState();
  useDismissMenu(onClose);

  const act = (run: () => void) => {
    try {
      run();
    } catch (err) {
      if (err instanceof VerteilerFehler) s.addToast(err.message, "error");
      else throw err;
    }
    onClose();
  };

  let header = "";
  let body: React.ReactNode = null;

  if (target.kind === "element") {
    const e = findElement(page, target.id);
    if (!e) return null;
    const kz = kennzeichen(page).get(e.id) ?? "";
    header = [kz, kennwerteText(e), e.bezeichnung].filter(Boolean).join(" · ");
    const siblings = kinder(page, e.parentId);
    const i = siblings.indexOf(e);
    const behind = planOrdnung(page).filter((x) => vorfahren(page, x.id).some((v) => v.id === e.id)).length;
    const textMoved = Boolean(page.layout.textVersatzMm?.[e.id]);
    const placed = Boolean(page.aufbau?.platz?.[e.id]);
    const move = (j: number) => act(() => s.moveVerteilerElement(page.id, e.id, e.parentId, j));
    const duplicate = (mitDahinter: boolean) => act(() => {
      const ids = s.duplicateVerteilerElement(page.id, e.id, mitDahinter);
      if (ids[0]) onSelect({ kind: "element", id: ids[0] });
    });
    body = (
      <>
        <Item label={t("Duplicate")} onClick={() => duplicate(false)} title={t("Sets a copy right behind it, on the next free terminals.")} />
        {behind > 0 && <Item label={t("Duplicate with the {n} behind it", { n: behind })} onClick={() => duplicate(true)} />}
        <Divider />
        <Item label={t("Move left")} disabled={i <= 0} onClick={() => move(i - 1)} />
        <Item label={t("Move right")} disabled={i < 0 || i >= siblings.length - 1} onClick={() => move(i + 1)} />
        {textMoved && (
          <Item
            label={t("Put the label back")}
            onClick={() => act(() => {
              const { [e.id]: _gone, ...rest } = page.layout.textVersatzMm ?? {};
              s.setVerteilerLayout(page.id, { textVersatzMm: rest });
            })}
          />
        )}
        {placed && page.aufbau && (
          <Item
            label={t("Put it back in its place on the rail")}
            onClick={() => act(() => {
              const { [e.id]: _gone, ...platz } = page.aufbau!.platz ?? {};
              s.updateVerteilerPage(page.id, { aufbau: { ...page.aufbau!, platz } });
            })}
          />
        )}
        <Divider />
        <Item
          label={t("Remove")}
          danger
          onClick={() => act(() => {
            const name = `${kz} ${e.bezeichnung ?? ""}`.trim();
            const msg = behind ? t('Remove "{name}" and the {n} elements behind it?', { name, n: behind }) : t('Remove "{name}"?', { name });
            if (!confirm(msg)) return;
            s.removeVerteilerElement(page.id, e.id);
            onSelect(null);
          })}
        />
      </>
    );
  } else {
    const n = page.notizen.find((x) => x.id === target.id);
    if (!n) return null;
    header = n.text.split("\n")[0];
    body = (
      <>
        <Item label={t("Frame")} selected={Boolean(n.rahmen)} onClick={() => act(() => s.updateVerteilerNotiz(page.id, n.id, { rahmen: !n.rahmen }))} />
        <Divider />
        <Item label={t("Remove")} danger onClick={() => act(() => { s.removeVerteilerNotiz(page.id, n.id); onSelect(null); })} />
      </>
    );
  }

  return (
    <div
      ref={menuRef}
      className="fixed z-50 bg-[var(--color-surface)] border border-[var(--color-border)] rounded shadow-lg py-1 min-w-[200px] text-xs"
      style={{ left: pos.x, top: pos.y, maxHeight: pos.maxHeight, overflowY: pos.maxHeight ? "auto" : undefined, visibility: pos.ready ? "visible" : "hidden" }}
      onClick={(ev) => ev.stopPropagation()}
      onPointerDown={(ev) => ev.stopPropagation()}
      onContextMenu={(ev) => ev.preventDefault()}
      data-testid="verteiler-menu"
    >
      {header && <div className="px-3 py-1 text-[var(--color-text-muted)] border-b border-[var(--color-border)] mb-1 truncate max-w-[280px]">{header}</div>}
      {body}
    </div>
  );
}

function Divider() {
  return <div className="border-t border-[var(--color-border)] my-1" />;
}

function Item({ label, onClick, danger, title, selected, disabled }: {
  label: string; onClick: () => void; danger?: boolean; title?: string; selected?: boolean; disabled?: boolean;
}) {
  return (
    <button
      type="button"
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
      <span className="truncate">{label}</span>
    </button>
  );
}
