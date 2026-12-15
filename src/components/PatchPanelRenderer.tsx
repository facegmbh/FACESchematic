import { useEffect, useMemo, useState } from "react";
import type { ConnectionEdge, DeviceData, Port, SchematicNode } from "../types";
import { useSchematicStore } from "../store";
import {
  getPanelOccupancy,
  resolvePortDisplay,
  checkHopConnectors,
  devicePoint,
  patchableConnections,
  segmentsForEdge,
  nimmtVerbindung,
  type PortDisplay,
  type PortFaceDisplay,
} from "../patchCircuits";
import { dosenAnPorts, panelPlaetze } from "../patchDosen";
import { KEYSTONE_MODULE, mitModul, modulVon } from "../keystoneModule";
import PatchPanelFace from "./PatchPanelFace";
import { exportPatchPanelStripsPdf } from "../patchPanelPdf";
import { useT } from "../i18n";
import { connectorLabel, signalCssColor } from "../typeRegistry";
import { useTypeRegistryVersion } from "../hooks/useTypeRegistryVersion";
import { useDisplayLabel } from "../labelCaseUtils";

/** Every word of the query somewhere in the text. */
const trifft = (text: string, query: string) => {
  const s = text.toLowerCase();
  return query.toLowerCase().split(/\s+/).filter(Boolean).every((w) => s.includes(w));
};

type Sel = { panelId: string; portId: string } | null;

/** Main area of the Patchfeld page: per panel its face, the selected port's details and a
 *  table of every port, plus the assign-mode banner and hover circuit tracing. */
export default function PatchPanelRenderer() {
  const t = useT();
  useTypeRegistryVersion(); // community signal labels / colours resolve once registered
  const nodes = useSchematicStore((s) => s.nodes);
  const edges = useSchematicStore((s) => s.edges);
  const pages = useSchematicStore((s) => s.pages);
  const cableIdMap = useSchematicStore((s) => s.cableIdMap);
  const patchAssignEdgeId = useSchematicStore((s) => s.patchAssignEdgeId);
  const patchTracedEdgeId = useSchematicStore((s) => s.patchTracedEdgeId);
  const setPatchAssignEdge = useSchematicStore((s) => s.setPatchAssignEdge);
  const setPatchTracedEdge = useSchematicStore((s) => s.setPatchTracedEdge);
  const addEdgePatchHop = useSchematicStore((s) => s.addEdgePatchHop);
  const removePatchHop = useSchematicStore((s) => s.removePatchHop);
  const setPatchSegmentOverride = useSchematicStore((s) => s.setPatchSegmentOverride);
  const updateDevice = useSchematicStore((s) => s.updateDevice);
  const setActivePage = useSchematicStore((s) => s.setActivePage);
  const addToast = useSchematicStore((s) => s.addToast);
  const displayLabel = useDisplayLabel();

  const [sel, setSel] = useState<Sel>(null);
  const [query, setQuery] = useState("");
  const [freieZeigen, setFreieZeigen] = useState(false);
  // Inline label-override editing: which cable label is being edited.
  const [editing, setEditing] = useState<{ edgeId: string; segIndex: number; value: string } | null>(null);

  const panels = useMemo(
    () =>
      nodes
        .filter((n) => n.type === "device" && (n.data as DeviceData).deviceType === "patch-panel")
        .sort((a, b) => ((a.data as DeviceData).label || "").localeCompare((b.data as DeviceData).label || "")),
    [nodes],
  );

  const occupancy = useMemo(() => getPanelOccupancy(nodes, edges), [nodes, edges]);
  const dosen = useMemo(() => dosenAnPorts(nodes, pages), [nodes, pages]);
  const baseIdFor = useMemo(
    () => (edge: { id: string; data?: { cableId?: unknown } }) =>
      cableIdMap[edge.id] ?? (edge.data?.cableId as string | undefined) ?? "—",
    [cableIdMap],
  );

  // Per-panel port displays, keyed by panel node id. Hover tracing re-renders the
  // component (patchTracedEdgeId churn) but is NOT an input here — memoizing keeps
  // pointer moves from re-deriving every segment on every panel.
  const displaysByPanel = useMemo(() => {
    const m = new Map<string, (PortDisplay | null)[]>();
    for (const panel of panels) {
      m.set(panel.id, panelPlaetze(panel.data as DeviceData).map((port) =>
        resolvePortDisplay(panel.id, port.id, occupancy, nodes, edges, baseIdFor, dosen.get(panel.id)?.get(port.id)),
      ));
    }
    return m;
  }, [panels, occupancy, dosen, nodes, edges, baseIdFor]);

  const connections = useMemo(() => patchableConnections(edges, nodes), [edges, nodes]);

  const assignEdge = patchAssignEdgeId ? edges.find((e) => e.id === patchAssignEdgeId) : undefined;
  const assigning = !!assignEdge;

  // Esc cancels assign mode, else the selection. Leaving the page clears assign/trace state
  // in setActivePage — doing it in an unmount cleanup here would let StrictMode's
  // double-invoked effects wipe an arm set by "Patch via Panel..." on the schematic.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (assigning) setPatchAssignEdge(null);
      else setSel(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [assigning, setPatchAssignEdge]);

  /** Whether `edge` fits through the port; a toast says why not when `melden`. */
  const passt = (edge: ConnectionEdge, panelNodeId: string, portId: string, melden: boolean) => {
    const mismatch = checkHopConnectors(
      edge, nodes, { panelNodeId, portId },
      devicePoint(nodes, edge.source, edge.sourceHandle),
      devicePoint(nodes, edge.target, edge.targetHandle),
    );
    if (mismatch && melden) {
      addToast(
        t("Won't fit — this port's {face} is {panelConnector}, but {other} is {otherConnector}.", {
          face: mismatch.face === "rear" ? t("rear") : t("front"),
          panelConnector: connectorLabel(mismatch.panelConnector),
          other: mismatch.otherLabel,
          otherConnector: connectorLabel(mismatch.otherConnector),
        }),
        "error",
      );
    }
    return !mismatch;
  };

  const durchfuehren = (edge: ConnectionEdge, panelNodeId: string, portId: string) => {
    if (!passt(edge, panelNodeId, portId, true)) return false;
    const ok = addEdgePatchHop(edge.id, { panelNodeId, portId });
    if (!ok) addToast(t("That port is already occupied"), "info");
    return ok;
  };

  const clickPort = (panelNodeId: string, port: Port, display: PortDisplay | null) => {
    if (assigning && assignEdge) {
      if (nimmtVerbindung(display)) durchfuehren(assignEdge, panelNodeId, port.id);
      return;
    }
    setQuery("");
    setSel(sel?.panelId === panelNodeId && sel.portId === port.id ? null : { panelId: panelNodeId, portId: port.id });
  };

  const commitEdit = () => {
    if (editing) setPatchSegmentOverride(editing.edgeId, editing.segIndex, { label: editing.value });
    setEditing(null);
  };

  const setModul = (panel: SchematicNode, portId: string, connector: string) => {
    const data = panel.data as DeviceData;
    updateDevice(panel.id, { ...data, ports: data.ports.map((p) => (p.id === portId ? mitModul(p, connector) : p)) });
  };

  /** One face of a port in the table: cable, far end, its port or room. */
  const faceCell = (display: PortDisplay | null, face: PortFaceDisplay | undefined) => {
    if (!display || !face) return <span className="text-neutral-300">—</span>;
    const editable = display.kind === "hop" && face.segIndex !== undefined;
    const isEditing = editing && editing.edgeId === display.edgeId && editing.segIndex === face.segIndex;
    return (
      <span className="flex items-baseline gap-1.5 min-w-0">
        {isEditing ? (
          <input
            autoFocus
            className="w-20 font-mono font-bold text-[11px] border border-blue-400 rounded px-0.5 outline-none"
            value={editing.value}
            onChange={(e) => setEditing({ ...editing, value: e.target.value })}
            onBlur={commitEdit}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter") commitEdit();
              if (e.key === "Escape") setEditing(null);
            }}
          />
        ) : (
          <span
            className="font-mono font-bold whitespace-nowrap"
            title={editable ? t("Double-click to override the cable label") : undefined}
            onDoubleClick={(e) => {
              if (!editable) return;
              e.stopPropagation();
              setEditing({ edgeId: display.edgeId, segIndex: face.segIndex!, value: face.cableLabel });
            }}
          >
            {face.cableLabel}{face.overridden ? " ✏️" : ""}
          </span>
        )}
        <span className="text-neutral-700 truncate">{face.farLabel}</span>
        {face.farPortLabel && <span className="text-neutral-400 truncate">{face.farPortLabel}</span>}
      </span>
    );
  };

  /** The selected port: module, both faces, what can be done with it. */
  const detail = (panel: SchematicNode, port: Port, nr: number, display: PortDisplay | null) => {
    const modul = modulVon(port);
    const optionen = KEYSTONE_MODULE.map((m) => m.connector);
    if (modul && !optionen.includes(modul)) optionen.unshift(modul);
    const durch = display?.kind === "hop" || (display?.kind === "wired");
    const kandidaten = !nimmtVerbindung(display)
      ? []
      : connections
          .filter((e) => !(e.data?.patchHops ?? []).some((h) => h.panelNodeId === panel.id))
          .filter((e) => passt(e, panel.id, port.id, false))
          .map((e) => {
            const segs = segmentsForEdge(e, nodes, edges, baseIdFor(e));
            const von = segs[0]?.from;
            const nach = segs[segs.length - 1]?.to;
            const text = `${baseIdFor(e)} ${von?.label ?? ""} ${von?.portLabel ?? ""} ${nach?.label ?? ""} ${nach?.portLabel ?? ""}`;
            return { e, von, nach, text };
          })
          .filter((k) => trifft(k.text, query))
          .slice(0, 8);
    return (
      <div className="mt-2 border border-blue-200 bg-white rounded shadow-sm p-3 text-xs">
        <div className="flex items-center gap-3 mb-2">
          <span className="font-bold text-neutral-800">{String(nr).padStart(2, "0")}</span>
          {port.label && <span className="text-neutral-500">{displayLabel(port.label)}</span>}
          <label className="flex items-center gap-1.5 ml-2 text-neutral-500">
            {t("Module")}
            <select
              className="border border-neutral-300 rounded px-1 py-0.5 text-neutral-800 disabled:opacity-50"
              value={modul}
              disabled={durch}
              title={durch ? t("Take the connection out first") : undefined}
              onChange={(e) => setModul(panel, port.id, e.target.value)}
            >
              <option value="">{t("blank")}</option>
              {optionen.map((c) => <option key={c} value={c}>{connectorLabel(c)}</option>)}
            </select>
          </label>
          <button className="ml-auto text-neutral-400 hover:text-neutral-700" onClick={() => setSel(null)} aria-label={t("Close")}>✕</button>
        </div>

        {display && (
          <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 mb-2">
            <span className="text-neutral-400">{t("Rear::patch face")}</span>{faceCell(display, display.rear)}
            <span className="text-neutral-400">{t("Front::patch face")}</span>{faceCell(display, display.front)}
          </div>
        )}

        <div className="flex items-center gap-3">
          {display?.kind === "hop" && (
            <button className="text-blue-600 hover:underline" onClick={() => removePatchHop(panel.id, port.id)}>
              {t("Take out of this port")}
            </button>
          )}
          {display?.dose && (
            <button className="text-blue-600 hover:underline" onClick={() => setActivePage(display.dose!.planId)}>
              {t("Open floor plan {plan}", { plan: display.dose.plan })}
            </button>
          )}
          {display?.kind === "wired" && <span className="text-neutral-400">{t("Wired on the schematic — edit there")}</span>}
        </div>

        {nimmtVerbindung(display) && (
          modul === "" ? (
            <div className="text-neutral-400">{t("Pick a module first.")}</div>
          ) : (
            <div>
              <input
                autoFocus
                className="w-72 border border-neutral-300 rounded px-2 py-1 mb-1 outline-none focus:border-blue-400"
                placeholder={t("Run a connection through this port…")}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {kandidaten.length === 0 && <div className="text-neutral-400 px-1 py-1">{t("No connection fits.")}</div>}
              {kandidaten.map(({ e, von, nach }) => (
                <button
                  key={e.id}
                  className="flex items-baseline gap-2 w-full text-left px-1.5 py-1 rounded hover:bg-blue-50"
                  onMouseEnter={() => setPatchTracedEdge(e.id)}
                  onMouseLeave={() => setPatchTracedEdge(null)}
                  onClick={() => { if (durchfuehren(e, panel.id, port.id)) setQuery(""); }}
                >
                  <span className="inline-block w-2 h-2 rounded-full shrink-0" style={{ background: signalCssColor(e.data?.signalType ?? "custom") }} />
                  <span className="font-mono font-bold">{baseIdFor(e)}</span>
                  <span className="truncate">{von?.label} <span className="text-neutral-400">{von?.portLabel}</span> → {nach?.label} <span className="text-neutral-400">{nach?.portLabel}</span></span>
                  {(e.data?.patchHops?.length ?? 0) > 0 && <span className="ml-auto text-[10px] text-neutral-400 whitespace-nowrap">{t("+ another panel")}</span>}
                </button>
              ))}
            </div>
          )
        )}
      </div>
    );
  };

  return (
    <div className="flex-1 overflow-auto bg-neutral-50 relative">
      {/* Assign-mode banner */}
      {assigning && (
        <div className="sticky top-0 z-10 flex items-center gap-3 bg-blue-600 text-white px-4 py-2 text-xs shadow">
          <span>
            {t("Patching")} <b className="font-mono">{assignEdge ? baseIdFor(assignEdge) : ""}</b>{" "}
            {t("— click a free port.")}
          </span>
          <button className="ml-auto bg-white/20 hover:bg-white/30 rounded px-2 py-0.5" onClick={() => setPatchAssignEdge(null)}>
            {t("Done")}
          </button>
        </div>
      )}

      {/* Toolbar */}
      <div className="flex items-center gap-2 px-4 py-2 bg-white border-b border-neutral-200 text-xs" data-print-hide>
        <span className="font-semibold text-neutral-700">{t("Patch Bay")}</span>
        <div className="ml-auto flex gap-2">
          <label className="flex items-center gap-1.5 px-1 text-neutral-600 cursor-pointer">
            <input type="checkbox" checked={freieZeigen} onChange={(e) => setFreieZeigen(e.target.checked)} />
            {t("Free ports in the list")}
          </label>
          <button
            className="border border-neutral-300 rounded px-2.5 py-1 hover:border-blue-400 hover:text-blue-600 disabled:opacity-40"
            disabled={panels.length === 0}
            onClick={() => {
              const name = useSchematicStore.getState().schematicName || "Schematic";
              exportPatchPanelStripsPdf(nodes, edges, cableIdMap, name, pages);
            }}
            title={t("Designation strips at 100% physical scale — cut and slide into the panel's label holder")}
          >
            🖨 {t("Print strips (PDF)")}
          </button>
          <button
            className="bg-blue-600 text-white rounded px-2.5 py-1 hover:bg-blue-700"
            onClick={() => window.dispatchEvent(new CustomEvent("easyschematic:open-reports", { detail: "patchPanel" }))}
          >
            {t("Schedule report…")}
          </button>
        </div>
      </div>

      <div className="p-5 pb-16">
        {panels.length === 0 && (
          <div className="text-center text-neutral-400 text-sm mt-16">
            {t("No patch panels in this project yet.")}
          </div>
        )}

        {panels.map((panel) => {
          const data = panel.data as DeviceData;
          const visiblePorts = panelPlaetze(data);
          const label = data.label || t("Unnamed Panel");

          if (visiblePorts.length === 0) {
            return (
              <div key={panel.id} id={`ppblk-${panel.id}`} className="mb-8">
                <div className="text-sm font-bold text-neutral-800">{label}</div>
                <div className="text-xs text-neutral-400">
                  {t("Legacy paired-port panel — shown in the Patch Panel Schedule report only.")}
                </div>
              </div>
            );
          }

          const displays = displaysByPanel.get(panel.id) ?? [];
          const selIdx = sel?.panelId === panel.id ? visiblePorts.findIndex((p) => p.id === sel.portId) : -1;
          const zeilen = visiblePorts.map((port, i) => ({ port, i })).filter(({ i }) => freieZeigen || displays[i] || i === selIdx);

          return (
            <div key={panel.id} id={`ppblk-${panel.id}`} className="mb-10">
              <div className="flex items-baseline gap-2 mb-2">
                <span className="text-sm font-bold text-neutral-800">{label}</span>
                <span className="text-[11px] text-neutral-400">
                  {data.offCanvas ? t("virtual (not on schematic)") : t("on schematic")} ·{" "}
                  {t("{used}/{total} used", { used: displays.filter(Boolean).length, total: visiblePorts.length })}
                </span>
              </div>

              <PatchPanelFace
                data={data}
                ports={visiblePorts}
                displays={displays}
                selectedIdx={selIdx}
                tracedEdgeId={patchTracedEdgeId}
                assigning={assigning}
                ariaLabel={t("{name} panel face", { name: label })}
                tooltip={(i) => {
                  const port = visiblePorts[i];
                  const c = modulVon(port);
                  return [String(i + 1).padStart(2, "0") + (port.label ? ` · ${displayLabel(port.label)}` : ""), c ? connectorLabel(c) : t("blank")].join("\n");
                }}
                onPort={(i) => clickPort(panel.id, visiblePorts[i], displays[i])}
                onHover={setPatchTracedEdge}
              />

              {selIdx >= 0 && detail(panel, visiblePorts[selIdx], selIdx + 1, displays[selIdx])}

              {/* Every port */}
              {zeilen.length > 0 && <table className="mt-2 w-full text-xs bg-white border border-neutral-200 rounded" style={{ tableLayout: "fixed" }}>
                <colgroup>
                  <col style={{ width: 40 }} />
                  <col style={{ width: 84 }} />
                  <col />
                  <col />
                </colgroup>
                <thead>
                  <tr className="text-[10px] uppercase tracking-wider text-neutral-400 text-left">
                    <th className="px-2 py-1 font-semibold">{t("No.")}</th>
                    <th className="px-2 py-1 font-semibold">{t("Module")}</th>
                    <th className="px-2 py-1 font-semibold">{t("Rear::patch face")}</th>
                    <th className="px-2 py-1 font-semibold">{t("Front::patch face")}</th>
                  </tr>
                </thead>
                <tbody>
                  {zeilen.map(({ port, i }) => {
                    const display = displays[i];
                    const traced = !!display?.edgeId && patchTracedEdgeId === display.edgeId;
                    const connector = modulVon(port);
                    return (
                      <tr
                        key={port.id}
                        className={`border-t border-neutral-100 cursor-pointer ${selIdx === i ? "bg-blue-50" : traced ? "bg-amber-50" : "hover:bg-neutral-50"}`}
                        onClick={() => clickPort(panel.id, port, display)}
                        onMouseEnter={() => { if (display?.edgeId) setPatchTracedEdge(display.edgeId); }}
                        onMouseLeave={() => { if (display?.edgeId) setPatchTracedEdge(null); }}
                      >
                        <td className="px-2 py-0.5 font-mono text-neutral-500">{String(i + 1).padStart(2, "0")}</td>
                        <td className="px-2 py-0.5 text-neutral-500 truncate">{connector ? connectorLabel(connector) : <span className="text-neutral-300">{t("blank")}</span>}</td>
                        <td className="px-2 py-0.5 overflow-hidden">{faceCell(display, display?.rear)}</td>
                        <td className="px-2 py-0.5 overflow-hidden">{faceCell(display, display?.front)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
