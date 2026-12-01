import { useCallback } from "react";
import { useSchematicStore } from "../store";
import type { RoomData } from "../types";
import { useContextMenuPosition } from "../hooks/useContextMenuPosition";
import { useT } from "../i18n";
import { useContextMenuDismiss } from "../hooks/useContextMenuDismiss";
import { canRestackRoom, type RoomStackMove } from "../roomStacking";

const closeMenu = () => useSchematicStore.setState({ roomContextMenu: null });

export default function RoomContextMenu() {
  const t = useT();
  const menu = useSchematicStore((s) => s.roomContextMenu);
  const { ref: menuRef, pos: menuPos } = useContextMenuPosition(
    menu?.screenX ?? 0,
    menu?.screenY ?? 0,
  );

  // One menu at a time; a press or right-click outside it, or Escape, closes it (#411).
  useContextMenuDismiss(!!menu, closeMenu);

  const editProperties = useCallback(() => {
    if (!menu) return;
    useSchematicStore.getState().setEditingNodeId(menu.nodeId);
    useSchematicStore.setState({ roomContextMenu: null });
  }, [menu]);

  const toggleLock = useCallback(() => {
    if (!menu) return;
    useSchematicStore.getState().toggleRoomLock(menu.nodeId);
    useSchematicStore.setState({ roomContextMenu: null });
  }, [menu]);

  const toggleEquipmentRack = useCallback(() => {
    if (!menu) return;
    useSchematicStore.getState().toggleEquipmentRack(menu.nodeId);
    useSchematicStore.setState({ roomContextMenu: null });
  }, [menu]);

  const deleteRoom = useCallback(() => {
    if (!menu) return;
    useSchematicStore.setState({ roomContextMenu: null });
    useSchematicStore.getState().deleteNode(menu.nodeId);
  }, [menu]);

  const deleteRoomAndContents = useCallback(() => {
    if (!menu) return;
    useSchematicStore.setState({ roomContextMenu: null });
    useSchematicStore.getState().deleteNodeAndChildren(menu.nodeId);
  }, [menu]);

  if (!menu) return null;

  const nodes = useSchematicStore.getState().nodes;
  const node = nodes.find((n) => n.id === menu.nodeId);
  // Where boxes overlap: which one lies in front (roomStacking.ts). A step that would change
  // nothing visible is greyed out.
  const restack = (move: RoomStackMove) => () => {
    useSchematicStore.getState().restackRoom(menu.nodeId, move);
    closeMenu();
  };
  const can = (move: RoomStackMove) => canRestackRoom(nodes, menu.nodeId, move);
  const roomData = node?.data as RoomData | undefined;
  const isLocked = !!roomData?.locked;
  const isEquipmentRack = !!roomData?.isEquipmentRack;

  return (
    <div
      ref={menuRef}
      data-context-menu=""
      className="fixed z-50 bg-white border border-gray-300 rounded shadow-lg py-1 min-w-[160px]"
      style={{
        left: menuPos.x,
        top: menuPos.y,
        maxHeight: menuPos.maxHeight,
        overflowY: menuPos.maxHeight ? "auto" : undefined,
        visibility: menuPos.ready ? "visible" : "hidden",
      }}
      onClick={(e) => e.stopPropagation()}
    >
      <MenuItem label={t("Edit Properties...")} onClick={editProperties} />
      <MenuItem label={isLocked ? t("Unlock Room") : t("Lock Room")} onClick={toggleLock} />
      <MenuItem
        label={isEquipmentRack ? t("Remove Equipment Rack") : t("Mark as Equipment Rack")}
        onClick={toggleEquipmentRack}
      />
      <div className="border-t border-gray-200 my-1" />
      <MenuItem label={t("Bring to Front")} onClick={restack("front")} disabled={!can("front")} />
      <MenuItem label={t("Bring Forward")} onClick={restack("forward")} disabled={!can("forward")} />
      <MenuItem label={t("Send Backward")} onClick={restack("backward")} disabled={!can("backward")} />
      <MenuItem label={t("Send to Back")} onClick={restack("back")} disabled={!can("back")} />
      <div className="border-t border-gray-200 my-1" />
      <MenuItem label={t("Delete Room")} onClick={deleteRoom} danger />
      <MenuItem label={t("Delete Room & Contents")} onClick={deleteRoomAndContents} danger />
    </div>
  );
}

function MenuItem({ label, onClick, danger, disabled }: { label: string; onClick: () => void; danger?: boolean; disabled?: boolean }) {
  return (
    <button
      disabled={disabled}
      className={`w-full text-left px-3 py-1.5 text-xs ${
        disabled
          ? "text-gray-300 cursor-default"
          : danger
            ? "cursor-pointer text-red-600 hover:bg-red-50 hover:text-red-700"
            : "cursor-pointer text-gray-700 hover:bg-blue-50 hover:text-blue-700"
      }`}
      onClick={onClick}
    >
      {label}
    </button>
  );
}
