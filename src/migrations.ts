/**
 * Schema migrations for FACESchematic save files.
 *
 * Each migration takes a raw JSON object at version N and returns version N+1.
 * Migrations run sequentially from the file's version up to CURRENT_SCHEMA_VERSION.
 *
 * When bumping the schema version (middle number in 0.x.y):
 *   1. Increment CURRENT_SCHEMA_VERSION
 *   2. Add a migration function: migrations[oldVersion] = (data) => { ... return data; }
 *   3. Update package.json version to 0.<new schema version>.0
 */

import { createDefaultLayout } from "./titleBlockLayout";
import { migrateLegacyConnectorTypes } from "./connectorTypes";
import { defaultStubPlacement } from "./stubPlacement";
import { createDefaultDrawingBlock, floorplanKindPreset, isPresetHeading } from "./floorplan";
import { getPortAbsolutePositions } from "./snapUtils";
import { adoptLegacyStrokeWidth } from "./lineWidth";
import type { SchematicNode } from "./types";
import { defaultConnector } from "./typeRegistry";
import { liftLineSettings } from "./speakerLines";
import { leeresNetzwerk, vlanNummernAbgleichen } from "./netzwerk";
import { panelReihe } from "./catVerkabelung";

export const CURRENT_SCHEMA_VERSION = 56;

/** Stub-label nodes paint at this z-index so connection lines render UNDER their
 *  white box (matches waypoint/junction z — above edge z, below the 10000 edge labels). */
export const STUB_LABEL_Z_INDEX = 100;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Migration = (data: any) => any;

const migrations: Record<number, Migration> = {
  1: (data) => {
    // v1 → v2: add optional signalColors field (no data transform needed)
    data.version = 2;
    return data;
  },
  2: (data) => {
    // v2 → v3: add date and drawingTitle to titleBlock
    if (data.titleBlock) {
      data.titleBlock.date ??= "";
      data.titleBlock.drawingTitle ??= "";
    }
    data.version = 3;
    return data;
  },
  3: (data) => {
    // v3 → v4: add company, revision, logo to titleBlock
    if (data.titleBlock) {
      data.titleBlock.company ??= "";
      data.titleBlock.revision ??= "";
      data.titleBlock.logo ??= "";
    }
    data.version = 4;
    return data;
  },
  4: (data) => {
    // v4 → v5: add titleBlockLayout with default grid layout
    data.titleBlockLayout ??= createDefaultLayout();
    data.version = 5;
    return data;
  },
  5: (data) => {
    // v5 → v6: titleBlockLayout.widthFraction → widthIn (fixed inches)
    if (data.titleBlockLayout) {
      const frac = data.titleBlockLayout.widthFraction ?? 0.3;
      // Convert fraction to approximate inches (assuming 11" landscape - 0.8" margins)
      data.titleBlockLayout.widthIn = Math.round(frac * 10.2 * 4) / 4; // round to nearest 0.25"
      delete data.titleBlockLayout.widthFraction;
    }
    data.version = 6;
    return data;
  },
  6: (data) => {
    // v6 → v7: add customFields array to titleBlock
    if (data.titleBlock) {
      data.titleBlock.customFields ??= [];
    }
    data.version = 7;
    return data;
  },
  7: (data) => {
    // v7 → v8: add optional hiddenSignalTypes and hideDeviceTypes (both default to empty/false)
    data.version = 8;
    return data;
  },
  8: (data) => {
    // v8 → v9: add permanent `model` field to device nodes (template identity for pack lists)
    // Backfill from baseLabel if present (device still auto-numbered), otherwise from label
    if (data.nodes) {
      for (const node of data.nodes) {
        if (node.type === "device" && node.data) {
          node.data.model ??= node.data.baseLabel ?? node.data.label;
        }
      }
    }
    data.version = 9;
    return data;
  },
  9: (data) => {
    // v9 → v10: add reportLayouts for persisting report print preview settings
    data.reportLayouts ??= {};
    data.version = 10;
    return data;
  },
  10: (data) => {
    // v10 → v11: add connectorType to all ports using defaultConnector(signalType)
    if (data.nodes) {
      for (const node of data.nodes) {
        if (node.type === "device" && node.data?.ports) {
          for (const port of node.data.ports) {
            if (!port.connectorType && port.signalType) {
              port.connectorType = defaultConnector(port.signalType);
            }
          }
        }
      }
    }
    // Also migrate custom templates stored in the file
    if (data.customTemplates) {
      for (const tmpl of data.customTemplates) {
        if (tmpl.ports) {
          for (const port of tmpl.ports) {
            if (!port.connectorType && port.signalType) {
              port.connectorType = defaultConnector(port.signalType);
            }
          }
        }
      }
    }
    data.version = 11;
    return data;
  },
  11: (data) => {
    // v11 → v12: add optional templatePresets (no data transform needed)
    data.version = 12;
    return data;
  },
  13: (data) => {
    // v13 → v14: dhcpServer added as optional field on DeviceData — no transform needed
    data.version = 14;
    return data;
  },
  14: (data) => {
    // v14 → v15: multicable/cable accessory fields — all optional, no transform needed
    data.version = 15;
    return data;
  },
  15: (data) => {
    // v15 → v16: cableLength on connections — optional, no transform needed
    data.version = 16;
    return data;
  },
  16: (data) => {
    // v16 → v17: modular device slots (expansion cards) — optional field, no transform needed
    data.version = 17;
    return data;
  },
  12: (data) => {
    // v12 → v13: add addressable flag to ports
    // Network switch ports are pass-through (non-addressable)
    const NET_SIGNALS = new Set(["ethernet", "ndi", "dante", "avb", "srt", "hdbaset"]);
    for (const node of data.nodes ?? []) {
      if (node.type === "device" && node.data?.deviceType === "network-switch") {
        for (const p of node.data.ports ?? []) {
          if (NET_SIGNALS.has(p.signalType)) {
            p.addressable = false;
          }
        }
      }
    }
    data.version = 13;
    return data;
  },
  17: (data) => {
    // v17 → v18: Convert cam-lok ports from generic "power" to phase-specific signal types
    // and rename "Cam-Lok 400A Breakout" → "Lex Hammerhead 400A Splitter"
    const LABEL_MAP: Record<string, string> = {
      // Company Switch 200A
      "Cam-Lok Out A": "power-l1",
      "Cam-Lok Out B": "power-l2",
      "Cam-Lok Out C": "power-l3",
      "Cam-Lok Out N": "power-neutral",
      // Company Switch 400A
      "Cam-Lok Out A1": "power-l1",
      "Cam-Lok Out B1": "power-l2",
      "Cam-Lok Out C1": "power-l3",
      "Cam-Lok Out A2": "power-l1",
      "Cam-Lok Out B2": "power-l2",
      "Cam-Lok Out C2": "power-l3",
      // Company Switch 100A Single Phase
      "Cam-Lok Out 1": "power-l1",
      "Cam-Lok Out 2": "power-neutral",
      // 400A Breakout inputs
      "Cam-Lok In A": "power-l1",
      "Cam-Lok In B": "power-l2",
      "Cam-Lok In C": "power-l3",
    };

    for (const node of data.nodes ?? []) {
      if (node.type !== "device" || !node.data?.ports) continue;

      // Rename 400A Breakout
      if (node.data.label === "Cam-Lok 400A Breakout") {
        node.data.label = "Lex Hammerhead 400A Splitter";
        node.data.manufacturer = "Lex Products";
        node.data.modelNumber = "DB400N1J4AJ2CC-63";
      }

      // Migrate cam-lok port signal types
      for (const p of node.data.ports) {
        if (p.connectorType === "cam-lok" && p.signalType === "power") {
          const mapped = LABEL_MAP[p.label];
          if (mapped) p.signalType = mapped;
        }
      }
    }

    // Update edges whose source port was migrated
    for (const edge of data.edges ?? []) {
      if (edge.data?.signalType !== "power") continue;
      const srcNode = (data.nodes ?? []).find((n: { id: string }) => n.id === edge.source);
      if (!srcNode?.data?.ports) continue;
      const portId = edge.sourceHandle?.replace(/-(in|out|rear|front)$/, "");
      const srcPort = srcNode.data.ports.find((p: { id: string }) => p.id === portId);
      if (srcPort && srcPort.signalType !== "power") {
        edge.data.signalType = srcPort.signalType;
      }
    }

    data.version = 18;
    return data;
  },
  18: (data) => {
    // v18 → v19: adapter visibility fields — all optional, no transform needed
    data.version = 19;
    return data;
  },
  19: (data) => {
    // v19 → v20: hostname moved from PortNetworkConfig to DeviceData, notes on Port
    // Migrate any port-level hostname to device-level
    for (const node of data.nodes ?? []) {
      if (node.type !== "device" || !node.data?.ports) continue;
      for (const p of node.data.ports) {
        if (p.networkConfig?.hostname) {
          if (!node.data.hostname) node.data.hostname = p.networkConfig.hostname;
          delete p.networkConfig.hostname;
        }
      }
    }
    data.version = 20;
    return data;
  },
  20: (data) => {
    // v20 → v21: poeDrawW/linkSpeed on Port, poeBudgetW on DeviceData, aes67 signal type — all optional
    data.version = 21;
    return data;
  },
  21: (data) => {
    // v21 → v22: flipped on Port — optional, no transform needed
    data.version = 22;
    return data;
  },
  22: (data) => {
    // v22 → v23: autoRoute on SchematicFile — optional, defaults to true
    data.version = 23;
    return data;
  },
  23: (data) => {
    // v23 → v24: nested subrooms — rooms may now have a parentId pointing to
    // another room. No data transform needed; parentId is already a valid
    // React Flow node field and existing rooms simply have none.
    data.version = 24;
    return data;
  },

  24: (data) => {
    // v24 → v25: Split label visibility into cable ID / custom label controls (#61)
    // Migrate top-level showConnectionLabels → showCableIdLabels
    if (data.showConnectionLabels !== undefined) {
      data.showCableIdLabels = data.showConnectionLabels;
      delete data.showConnectionLabels;
    }
    // Migrate per-edge hideLabel → hideCableId + hideCustomLabel
    if (data.edges) {
      for (const edge of data.edges) {
        if (edge.data?.hideLabel !== undefined) {
          edge.data.hideCableId = edge.data.hideLabel;
          edge.data.hideCustomLabel = edge.data.hideLabel;
          delete edge.data.hideLabel;
        }
      }
    }
    data.version = 25;
    return data;
  },
  25: (data) => {
    // v25 → v26: introduce "avb" signal type. Historical templates (L'Acoustics LA7.16,
    // LA-RAK II AVB) carried AVB ports mislabeled as "dante". Convert any port whose
    // label starts with "AVB" and signalType is "dante" to the new "avb" type.
    for (const node of data.nodes ?? []) {
      if (node.type === "device") {
        for (const p of node.data?.ports ?? []) {
          if (p.signalType === "dante" && typeof p.label === "string" && /^avb\b/i.test(p.label)) {
            p.signalType = "avb";
          }
        }
      }
    }
    data.version = 26;
    return data;
  },
  26: (data) => {
    // v26 → v27: unify the hardcoded deviceType line under the device name into the
    // auxiliaryData pipeline and switch each row to carrying its own header/footer slot.
    //
    // Migration steps per device:
    //   1. If auxiliaryData is already a string[] (pre-v27 shape), convert each entry to
    //      an AuxRow using the device's top-level auxPosition (if any) as the default slot.
    //      Empty auxPosition falls back to "footer" — matches today's rendering.
    //   2. Remove the now-stale top-level auxPosition field.
    //   3. If the device has no aux data and wasn't explicitly suppressed via the legacy
    //      top-level hideDeviceTypes flag, seed a single header row with {{deviceType}}
    //      so new and old schematics look identical after the hardcoded line goes away.
    const legacySuppressed = data.hideDeviceTypes === true;
    for (const node of data.nodes ?? []) {
      if (node.type !== "device" || !node.data) continue;
      const raw = node.data.auxiliaryData;
      const legacySlot: "header" | "footer" =
        node.data.auxPosition === "header" ? "header" : "footer";
      if (Array.isArray(raw) && raw.length > 0) {
        node.data.auxiliaryData = raw.map((line: unknown) =>
          typeof line === "string"
            ? { text: line, position: legacySlot }
            : (line as { text: string; position?: "header" | "footer" }),
        );
      } else if (!legacySuppressed) {
        node.data.auxiliaryData = [{ text: "{{deviceType}}", position: "header" }];
      }
      delete node.data.auxPosition;
    }
    delete data.hideDeviceTypes;
    data.version = 27;
    return data;
  },
  27: (data) => {
    // v27 → v28: add optional roomDistances + distanceSettings for inter-room
    // cable-length estimation (#146). No data transform needed — fields default
    // to undefined and are populated on-demand when the user opens the new
    // Room Distances dialog.
    data.version = 28;
    return data;
  },
  28: (data) => {
    // v28 → v29: add optional currency field for multi-currency cost reports (#158).
    // No data transform needed — field defaults to "USD" on load.
    data.version = 29;
    return data;
  },
  29: (data) => {
    // v29 → v30: add stub label customization (port name + page-mode controls).
    // Behavior change: same-page stubs in print view stop showing "Pg N" by default
    // (new pageMode default is "cross-page"). Old saves get the new default.
    data.stubLabelShowPort ??= false;
    data.stubLabelPageMode ??= "cross-page";
    data.version = 30;
    return data;
  },
  30: (data) => {
    // v30 → v31: stub labels become first-class React Flow nodes. Each stubbed edge is
    // replaced by 2 stub-label nodes + 2 stub-leg edges sharing a linkedConnectionId.
    // Removes the parallel "stub renderer" infrastructure — stub legs are now routed
    // by the same A* the rest of the system uses.
    if (Array.isArray(data.edges) && Array.isArray(data.nodes)) {
      migrateStubsToNodes(data);
    }
    data.version = 31;
    return data;
  },
  31: (data) => {
    // v31 → v32: manual edge waypoints become first-class React Flow nodes (selectable,
    // box-drag-able alongside devices). The edge's manualWaypoints array stays as the
    // canonical position store; waypoint nodes mirror it 1:1 and a sync layer keeps
    // the two in step. This migration spawns the initial waypoint nodes.
    if (Array.isArray(data.edges) && Array.isArray(data.nodes)) {
      spawnWaypointNodes(data);
    }
    data.version = 32;
    return data;
  },
  32: (data) => {
    // v32 → v33: normalize edge handles to match the current bidirectional convention.
    // Bidirectional ports render two handles (`${id}-in` / `${id}-out`); unidirectional
    // ports render one (`${id}`). Template syncs that flip a port's direction preserve
    // the port id (so edges don't dangle) but leave the edge's handle id stale, so
    // React Flow logs "Couldn't create edge for target handle id" warnings. This walks
    // every edge and rewrites its sourceHandle / targetHandle to the right form.
    if (Array.isArray(data.edges) && Array.isArray(data.nodes)) {
      normalizeEdgeHandles(data);
    }
    data.version = 33;
    return data;
  },
  34: (data) => {
    // v34 → v35: no-op — introduces passthrough port direction + normalling fields.
    // Existing patch panel ports keep their input/output directions; passthrough is opt-in
    // for new templates only. No data transform needed.
    data.version = 35;
    return data;
  },
  35: (data) => {
    // v35 → v36: rescue waypoint nodes that an older reparentAllDevices swept
    // under a room. Those waypoints have parentId set and position relative to
    // the room, which syncEdgesFromWaypointNodes wrote back into manualWaypoints
    // as if they were absolute — producing spaghetti routes.
    if (Array.isArray(data.nodes) && Array.isArray(data.edges)) {
      healOrphanedWaypoints(data);
    }
    data.version = 36;
    return data;
  },
  36: (data) => {
    // v36 → v37: shift stub-label position.y +1 to match the (briefly-shipped)
    // "port Y = device.y + 1 + headerBand + 1 + 9 + …" rendering where ports
    // lived at gridY+1. v38 reverts the rendering (DeviceNode `pt-9` → `pt-8`)
    // so ports are back on gridY; the v37 → v38 migration below cancels this
    // shift. Kept here so v36 saves load through both steps with zero net shift.
    if (Array.isArray(data.nodes)) {
      for (const n of data.nodes) {
        if (n?.type === "stub-label" && n.position && typeof n.position.y === "number") {
          n.position.y = n.position.y + 1;
        }
      }
    }
    data.version = 37;
    return data;
  },
  37: (data) => {
    // v37 → v38: undo the v36 → v37 shift now that pt-8 in DeviceNode puts ports
    // exactly on gridY again. Two-step round-trip for v36 saves nets out to zero;
    // v37 saves (auto-saved by anyone running the v37 build with shifted stubs)
    // get the correction here so reload heals them.
    if (Array.isArray(data.nodes)) {
      for (const n of data.nodes) {
        if (n?.type === "stub-label" && n.position && typeof n.position.y === "number") {
          n.position.y = n.position.y - 1;
        }
      }
    }
    data.version = 38;
    return data;
  },
  38: (data) => {
    // v38 → v39: custom-label rework. `label` is now midpoint-only. Per-end labels
    // live in `sourceLabel` / `targetLabel`. The customLabelMode / customLabelGap /
    // customLabelMidOffset / hideCustomLabel knobs all go away — visibility is
    // determined by whether each slot's text is non-empty.
    const fileMode = data.customLabelMode === "midpoint" ? "midpoint" : "endpoint";
    if (Array.isArray(data.edges)) {
      for (const e of data.edges) {
        const d = e?.data;
        if (!d) continue;
        const effMode = d.customLabelMode === "midpoint"
          ? "midpoint"
          : d.customLabelMode === "endpoint"
            ? "endpoint"
            : fileMode;
        const labelText = typeof d.label === "string" ? d.label : "";
        const wasHidden = d.hideCustomLabel === true;
        if (wasHidden) {
          // Preserve hidden state: drop the text. Users can re-enter to make visible.
          delete d.label;
          delete d.sourceLabel;
          delete d.targetLabel;
        } else if (labelText) {
          if (effMode === "endpoint") {
            if (!d.sourceLabel) d.sourceLabel = labelText;
            if (!d.targetLabel) d.targetLabel = labelText;
            delete d.label;
          }
          // midpoint mode: leave d.label as-is.
        }
        delete d.customLabelMode;
        delete d.customLabelGap;
        delete d.customLabelMidOffset;
        delete d.hideCustomLabel;
      }
    }
    delete data.customLabelMode;
    delete data.customLabelGap;
    delete data.customLabelMidOffset;
    data.version = 39;
    return data;
  },

  33: (data) => {
    // v33 → v34: stamp placed=true on every existing stub-label node. The auto-place
    // effect in StubLabelNode used to fire on every mount and snap Y back to the
    // device port, clobbering any position the user had dragged the stub to. The
    // effect now bails when data.placed is true; legacy stubs are flipped wholesale
    // here so user-dragged positions survive the upgrade. New stubs created post-
    // upgrade get auto-placed once and then flipped true by the effect itself.
    if (Array.isArray(data.nodes)) {
      for (const n of data.nodes) {
        if (n?.type === "stub-label") {
          n.data ??= {};
          n.data.placed = true;
        }
      }
    }
    data.version = 34;
    return data;
  },

  39: (data) => {
    // v39 → v40: connection bundling. Additive — ensure a bundles map exists, drop any
    // dangling bundleId (references a bundle with no meta), and dissolve bundles that end
    // up with fewer than 2 members (a bundle is meaningless below 2).
    if (typeof data.bundles !== "object" || data.bundles === null) data.bundles = {};
    const counts: Record<string, number> = {};
    if (Array.isArray(data.edges)) {
      for (const e of data.edges) {
        const id = e?.data?.bundleId;
        if (typeof id === "string") counts[id] = (counts[id] ?? 0) + 1;
      }
      for (const e of data.edges) {
        const id = e?.data?.bundleId;
        if (typeof id === "string" && (!data.bundles[id] || counts[id] < 2)) {
          delete e.data.bundleId;
        }
      }
    }
    for (const id of Object.keys(data.bundles)) {
      if ((counts[id] ?? 0) < 2) delete data.bundles[id];
    }
    data.version = 40;
    return data;
  },
  40: (data) => {
    // v40 → v41: THE 16px GRID. Every layout constant scaled x0.8 (20px snap grid → 16px;
    // port row pitch 20→16; header band min 40→32; default device width 180→144), so every
    // saved pixel coordinate rescales by exactly 0.8 — a 20-multiple maps onto a 16-multiple
    // with zero rounding error, preserving all alignments. Text-sized objects (stub label
    // boxes) keep their size; their position is rescaled around the CONNECTING HANDLE so
    // they stay colinear with the partner port.
    const s = 0.8;
    const nodes = data.nodes ?? [];
    const edges = data.edges ?? [];

    // A stub-label's connecting side is the l/r handle its leg edge references.
    const stubSideById = new Map<string, "l" | "r">();
    for (const e of edges) {
      if (e.sourceHandle === "l" || e.sourceHandle === "r") stubSideById.set(e.source, e.sourceHandle);
      if (e.targetHandle === "l" || e.targetHandle === "r") stubSideById.set(e.target, e.targetHandle);
    }

    for (const n of nodes) {
      if (!n.position) continue;
      if (n.type === "stub-label") {
        // Box size is text-driven (unscaled); rescale around the handle point. Works in
        // parent-relative coords too — a scaled parent contributes uniformly.
        const w = n.measured?.width ?? n.width ?? 80;
        const h = n.measured?.height ?? n.height ?? 14;
        const side = stubSideById.get(n.id) ?? "l";
        const hx = (n.position.x ?? 0) + (side === "r" ? w : 0);
        const hy = (n.position.y ?? 0) + h / 2;
        n.position.x = Math.round(hx * s - (side === "r" ? w : 0));
        n.position.y = Math.round(hy * s - h / 2);
        continue;
      }
      n.position.x = (n.position.x ?? 0) * s;
      n.position.y = (n.position.y ?? 0) * s;
      if (typeof n.width === "number") n.width *= s;
      if (typeof n.height === "number") n.height *= s;
      if (n.style && typeof n.style.width === "number") n.style.width *= s;
      if (n.style && typeof n.style.height === "number") n.style.height *= s;
      if (n.measured) {
        if (typeof n.measured.width === "number") n.measured.width *= s;
        if (typeof n.measured.height === "number") n.measured.height *= s;
      }
    }

    for (const e of edges) {
      const d = e.data;
      if (!d) continue;
      if (Array.isArray(d.manualWaypoints)) {
        d.manualWaypoints = d.manualWaypoints.map((p: { x: number; y: number }) => ({ ...p, x: p.x * s, y: p.y * s }));
      }
      if (typeof d.cableIdGap === "number") d.cableIdGap = Math.round(d.cableIdGap * s);
      if (typeof d.cableIdMidOffset === "number") d.cableIdMidOffset = Math.round(d.cableIdMidOffset * s);
    }

    if (data.bundles) {
      for (const b of Object.values(data.bundles) as { trunkWaypoints?: { x: number; y: number }[] }[]) {
        if (Array.isArray(b?.trunkWaypoints)) {
          b.trunkWaypoints = b.trunkWaypoints.map((p) => ({ ...p, x: p.x * s, y: p.y * s }));
        }
      }
    }
    if (typeof data.cableIdGap === "number") data.cableIdGap = Math.round(data.cableIdGap * s);
    if (typeof data.cableIdMidOffset === "number") data.cableIdMidOffset = Math.round(data.cableIdMidOffset * s);

    data.version = 41;
    return data;
  },
  41: (data) => {
    // v41 → v42: project-management metadata batch. All purely additive optional fields —
    // device serialNumber/note/isSpare/procurementSource, connection gaugeAwg/cableAlias/
    // tested/testedDate, file-level status, rack unitCost, note color. No transform needed;
    // absent fields read as undefined on the new code paths.
    data.version = 42;
    return data;
  },
  42: (data) => {
    // v42 → v43: patch panel view — adds optional edge.data.patchHops/patchSegments,
    // DeviceData.offCanvas, and the "patch-panel" page variant. Purely additive.
    data.version = 43;
    return data;
  },
  43: (data) => {
    // FACE: upstream's own v43 → v44 (SchematicFile.customTypes, the definitions of the
    // non-built-in types a drawing uses) is a no-op — the field is optional and purely
    // additive — so FACE's numbering keeps going and needs no extra step for it.
    // v43 → v44: floorplan pages gain a movable drawing block (Plankopf) and free text
    // notes. Pages saved by the first floorplan build lack both — give them the
    // defaults so the renderer never meets an undefined block.
    if (Array.isArray(data.pages)) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- loosely-typed migration page
      data.pages = data.pages.map((page: any) => {
        if (page?.type !== "floorplan") return page;
        const paper = {
          paperId: page.paperId ?? "iso-a1",
          orientation: page.orientation ?? "landscape",
          customWidthIn: page.customWidthIn,
          customHeightIn: page.customHeightIn,
        };
        return {
          ...page,
          drawingBlock: page.drawingBlock ?? createDefaultDrawingBlock(paper),
          notes: Array.isArray(page.notes) ? page.notes : [],
        };
      });
    }
    data.version = 44;
    return data;
  },
  44: (data) => {
    // v44 → v45: floorplan pages gain white cover masks over the underlay, and the legend
    // box lists every group by default (onlyUsedGroups existed before, so existing
    // boxes keep their setting).
    if (Array.isArray(data.pages)) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- loosely-typed migration page
      data.pages = data.pages.map((page: any) =>
        page?.type === "floorplan" ? { ...page, masks: Array.isArray(page.masks) ? page.masks : [] } : page,
      );
    }
    data.version = 45;
    return data;
  },
  45: (data) => {
    // v45 → v46: floorplan pages gain coverage areas — what a camera sees, what a motion
    // detector reaches. Existing plans have none.
    if (Array.isArray(data.pages)) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- loosely-typed migration page
      data.pages = data.pages.map((page: any) =>
        page?.type === "floorplan" ? { ...page, coverages: Array.isArray(page.coverages) ? page.coverages : [] } : page,
      );
    }
    data.version = 46;
    return data;
  },
  46: (data) => {
    // v46 → v47: floorplan pages gain walls (build-up + thickness) and the Wi-Fi heatmap
    // they attenuate. Existing plans have no walls and the heatmap stays off.
    if (Array.isArray(data.pages)) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- loosely-typed migration page
      data.pages = data.pages.map((page: any) =>
        page?.type === "floorplan" ? { ...page, walls: Array.isArray(page.walls) ? page.walls : [] } : page,
      );
    }
    data.version = 47;
    return data;
  },
  47: (data) => {
    // v47 → v48: a coverage area's caption is no longer a copy of the device's number but
    // is read from the device every time it is drawn. Existing plans carry copies made
    // when the area was created, and every renumbering since has left them behind — which
    // is exactly the complaint: the camera says K7 and the wedge in front of it says K1.
    //
    // A stored caption that looks like a plan number ("K1", "4.12", "BM 3") is such a copy
    // and is dropped, so the area starts following its device. Anything else is the
    // planner's own words ("Zufahrt Nord") and is kept, marked as their own.
    const looksLikeANumber = (text: string) => /^[A-Za-zÄÖÜäöü]{0,4}[\s.\-_/]?\d+([.\-/]\d+)*$/.test(text.trim());
    if (Array.isArray(data.pages)) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- loosely-typed migration page
      data.pages = data.pages.map((page: any) => {
        if (page?.type !== "floorplan" || !Array.isArray(page.coverages)) return page;
        let touched = false;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- loosely-typed migration area
        const coverages = page.coverages.map((c: any) => {
          const label = typeof c?.label === "string" ? c.label : "";
          // Free-standing areas have no device to read from: their text is all they have.
          if (!c?.symbolId) {
            if (!label) return c;
            touched = true;
            return { ...c, ownLabel: true };
          }
          if (!label) return c;
          touched = true;
          if (looksLikeANumber(label)) {
            const { label: _dropped, ...rest } = c;
            return rest;
          }
          return { ...c, ownLabel: true };
        });
        // A plan with nothing to repair comes back untouched, arrays included.
        return touched ? { ...page, coverages } : page;
      });
    }
    data.version = 48;
    return data;
  },
  48: (data) => {
    // v48 → v49: FACE's own "cee-7-7" connector becomes upstream's "schuko" (#390), so a
    // Schuko port drawn before the upstream merge connects, adapts and reports like one
    // drawn after it. Ports sit on devices, slot cards and embedded templates alike.
    migrateLegacyConnectorTypes(data);
    data.version = 49;
    return data;
  },
  49: (data) => {
    // v49 → v50: a floorplan has no kind any more (SPEC-plan-gewerke.md) — speakers, access
    // points and cameras share one plan, each group with its own numbering. What the kind
    // used to decide is written down here, so an existing plan looks and numbers the same.
    if (Array.isArray(data.pages)) data.pages = data.pages.map(migratePlanKind);
    data.version = 50;
    return data;
  },
  50: (data) => {
    // v50 → v51: a camera points where its area looks. Areas aimed over MCP or with the
    // area's right-click menu turned only the area, as an offset on top of the device, and
    // the camera symbol stayed put (reported 30.11.2026). Where that is unambiguous the
    // offset moves into the symbol: the area stays exactly where it was, the camera turns.
    if (Array.isArray(data.pages)) data.pages = data.pages.map(aimDevicesAtTheirAreas);
    data.version = 51;
    return data;
  },
  51: (data) => {
    // v51 → v52: a model's mounting note stands at its own legend row (installNote on the
    // group), not in the notes block at the foot of the legend (asked for 30.11.2026).
    // The block held them as "DM6SE: Montage an der Decke" — written when the group was
    // made for the model. A note whose prefix names a group's model or label moves to
    // that group; every other note is the planner's own and stays.
    if (Array.isArray(data.pages)) data.pages = data.pages.map(moveInstallNotesToGroups);
    data.version = 52;
    return data;
  },
  52: (data) => {
    // v52 → v53: mode, tap and bridging of an amplifier line are the amplifier channel's
    // (DeviceData.ampChannels), not the plan line's — a channel has one switch, and two
    // plans showing it could disagree (asked for 02.12.2026). Lines wired to a channel
    // hand theirs over; a line wired to nothing keeps its own.
    if (Array.isArray(data.pages) && Array.isArray(data.nodes)) {
      const lifted = liftLineSettings(data.pages, data.nodes);
      data.pages = lifted.pages;
      data.nodes = lifted.nodes;
    }
    data.version = 53;
    return data;
  },
  53: (data) => {
    // v53 → v54: the drawing gets a VLAN table (netzwerk.vlans), and ports name their VLAN by
    // the table entry's fixed key instead of its number (SPEC-netzwerk-vlan.md, decided
    // 14.12.2026: network planning moves into the drawing, Odoo reads it). A port with a VLAN
    // number gets the key of the VLAN with that number; a number the table lacks becomes an
    // entry "vlan<Nr>" in profile Steuerung, marked as a suggestion.
    const netz = data.netzwerk && Array.isArray(data.netzwerk.vlans) ? data.netzwerk : leeresNetzwerk();
    if (Array.isArray(data.nodes)) {
      const r = vlanNummernAbgleichen(data.nodes, netz);
      data.nodes = r.nodes;
      data.netzwerk = r.netz;
    } else {
      data.netzwerk = netz;
    }
    data.version = 54;
    return data;
  },
  54: (data) => {
    // v54 → v55: a data outlet names its patch-panel port, not a running number
    // (SPEC-elektro-schema-verbindung.md 1a, 14.12.2026). Number n was the n-th port of
    // `panelReihe` — hiding or reordering a port moved every outlet after it silently. The
    // number becomes the port it stood for; one that found no port stays as `altNr` with an
    // empty port, so the check names it instead of the outlet vanishing.
    if (Array.isArray(data.pages)) data.pages = data.pages.map((p: unknown) => datenPortsAufPortId(p, data.nodes));
    data.version = 55;
    return data;
  },
  55: (data) => {
    // v55 → v56: library symbols are norm symbols — black as defined, at most on a white
    // background (SPEC-plansymbole-je-symbol.md, asked for 15.12.2026). A layer's tint goes,
    // and a fill other than white; a white fill stays as the white background.
    if (Array.isArray(data.pages)) data.pages = data.pages.map(normzeichenOhneFarbe);
    data.version = 56;
    return data;
  },
};

// ---------- v55 → v56 helpers ----------

/* eslint-disable @typescript-eslint/no-explicit-any -- loosely-typed migration page */
function normzeichenOhneFarbe(page: any): any {
  if (page?.type !== "floorplan" || !Array.isArray(page.groups)) return page;
  let changed = false;
  const groups = page.groups.map((g: any) => {
    if (!g || (g.tintSymbol === undefined && g.symbolFill === undefined)) return g;
    const { tintSymbol: _t, symbolFill, ...rest } = g;
    changed = true;
    const weiss = typeof symbolFill === "string" && symbolFill.toLowerCase() === "#ffffff";
    return weiss ? { ...rest, symbolFill: "#ffffff" } : rest;
  });
  return changed ? { ...page, groups } : page;
}
/* eslint-enable @typescript-eslint/no-explicit-any */

// ---------- v54 → v55 helpers ----------

/* eslint-disable @typescript-eslint/no-explicit-any -- loosely-typed migration page */
function datenPortsAufPortId(page: any, nodes: any): any {
  if (page?.type !== "floorplan" || !Array.isArray(page.symbols)) return page;
  if (!page.symbols.some((s: any) => Array.isArray(s?.daten?.ports))) return page;
  const reihe = new Map<string, string[]>();
  for (const n of Array.isArray(nodes) ? nodes : []) {
    if (n?.type === "device" && Array.isArray(n.data?.ports)) reihe.set(n.id, panelReihe(n.data));
  }
  const symbols = page.symbols.map((s: any) => {
    if (!Array.isArray(s?.daten?.ports)) return s;
    const ports = s.daten.ports.map((p: any) => {
      if (typeof p?.portId === "string" || typeof p?.nr !== "number") return p;
      const { nr, ...rest } = p;
      const portId = reihe.get(p.panelNodeId)?.[nr - 1];
      return portId ? { ...rest, portId } : { ...rest, portId: "", altNr: nr };
    });
    return { ...s, daten: { ...s.daten, ports } };
  });
  return { ...page, symbols };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

// ---------- v51 → v52 helpers ----------

/* eslint-disable @typescript-eslint/no-explicit-any -- loosely-typed migration page */
function moveInstallNotesToGroups(page: any): any {
  if (page?.type !== "floorplan" || !Array.isArray(page.groups) || !Array.isArray(page.legend?.notes)) return page;
  const keysOf = (g: any): string[] =>
    [g?.imageCaption, g?.label].filter((k): k is string => typeof k === "string" && k.trim().length > 0).map((k) => k.trim());
  const kept: string[] = [];
  const noteFor = new Map<any, string>();
  for (const raw of page.legend.notes) {
    const note = typeof raw === "string" ? raw.trim() : "";
    const colon = note.indexOf(": ");
    const key = colon > 0 ? note.slice(0, colon).trim() : "";
    const text = colon > 0 ? note.slice(colon + 2).trim() : "";
    // Every group of that model gets it — two groups of one speaker each have their row.
    const owners = key && text ? page.groups.filter((g: any) => !g?.installNote && keysOf(g).includes(key)) : [];
    if (owners.length === 0) { kept.push(raw); continue; }
    for (const g of owners) if (!noteFor.has(g)) noteFor.set(g, text);
  }
  if (noteFor.size === 0) return page;
  return {
    ...page,
    groups: page.groups.map((g: any) => (noteFor.has(g) ? { ...g, installNote: noteFor.get(g) } : g)),
    legend: { ...page.legend, notes: kept },
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

// ---------- v50 → v51 helpers ----------

/* eslint-disable @typescript-eslint/no-explicit-any -- loosely-typed migration page */
function aimDevicesAtTheirAreas(page: any): any {
  if (page?.type !== "floorplan" || !Array.isArray(page.coverages) || !Array.isArray(page.symbols)) return page;
  const areasBySymbol = new Map<string, any[]>();
  for (const c of page.coverages) {
    if (typeof c?.symbolId === "string") areasBySymbol.set(c.symbolId, [...(areasBySymbol.get(c.symbolId) ?? []), c]);
  }
  const withPicture = new Set((Array.isArray(page.projections) ? page.projections : []).map((p: any) => p?.symbolId));
  const turnBy = new Map<string, number>();
  const cleared = new Set<string>();
  for (const sym of page.symbols) {
    const areas = areasBySymbol.get(sym?.id) ?? [];
    // Only the plain case: one directional area on the device, no microphone, no picture
    // planned on it — a second area or a projection would swing along with the device.
    if (areas.length !== 1 || withPicture.has(sym.id)) continue;
    const area = areas[0];
    const offset = Number(area.rotationDeg) || 0;
    if (!offset || area.mic || (area.shape !== "sector" && area.shape !== "rect")) continue;
    turnBy.set(sym.id, offset);
    cleared.add(area.id);
  }
  if (turnBy.size === 0) return page;
  const norm = (d: number) => {
    const r = Math.round((((d % 360) + 360) % 360) * 100) / 100;
    return r === 360 ? 0 : r;
  };
  return {
    ...page,
    symbols: page.symbols.map((s: any) => turnBy.has(s.id) ? { ...s, rotationDeg: norm((Number(s.rotationDeg) || 0) + turnBy.get(s.id)!) } : s),
    coverages: page.coverages.map((c: any) => {
      if (!cleared.has(c.id)) return c;
      const { rotationDeg: _dropped, ...rest } = c;
      void _dropped;
      return rest;
    }),
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

// ---------- v49 → v50 helpers ----------

/* eslint-disable @typescript-eslint/no-explicit-any -- loosely-typed migration page */
function migratePlanKind(page: any): any {
  if (page?.type !== "floorplan") return page;
  const kind: "generic" | "loudspeaker" | "wifi" =
    page.kind === "loudspeaker" || page.kind === "wifi" ? page.kind : "generic";
  const { kind: _dropped, ...next } = page;
  void _dropped;
  const legend = { ...(page.legend ?? {}) };
  const symbols: any[] = Array.isArray(page.symbols) ? page.symbols : [];

  // Headings the kind supplied are written out in the language of the moment, so a
  // Beschallungsplan keeps "BESCHALLUNG - LEGENDE & MONTAGE". A heading a person typed stays.
  if (kind !== "generic") {
    const preset = floorplanKindPreset(kind);
    const write = (stored: unknown, text: string) =>
      typeof stored !== "string" || !stored.trim() || isPresetHeading(stored) ? text : stored;
    legend.title = write(legend.title, preset.legendTitle);
    legend.notesTitle = write(legend.notesTitle, preset.legendNotesTitle);
    legend.linesTitle = write(legend.linesTitle, preset.legendLinesTitle);
  }
  // The line table used to print only on loudspeaker plans, the Wi-Fi key only on Wi-Fi
  // plans. Both now follow the content; where that would add one, it is switched off.
  const hasLines = (Array.isArray(page.lines) && page.lines.length > 0) || symbols.some((s) => typeof s?.lineNo === "string" && s.lineNo.trim());
  if (kind !== "loudspeaker" && legend.showLines === undefined && hasLines) legend.showLines = false;
  if (kind !== "wifi" && legend.showRssiScale === undefined && page.heatmap?.visible) legend.showRssiScale = false;
  next.legend = legend;

  // Every symbol of a loudspeaker plan numbered per line; that now belongs to the groups.
  if (kind === "loudspeaker" && Array.isArray(page.groups)) {
    next.groups = page.groups.map((g: any) => ({ ...g, numbering: "line" }));
  }
  // The old default templates, kept where a symbol with a line would otherwise read
  // differently from now on ("{{line}}.{{n}}" is the new default).
  const ownTemplate = typeof page.labelTemplate === "string" && page.labelTemplate.trim();
  if (!ownTemplate && kind !== "loudspeaker" && symbols.some((s) => typeof s?.lineNo === "string" && s.lineNo.trim())) {
    next.labelTemplate = kind === "wifi" ? "AP{{n}}" : "{{n}}";
  }
  return next;
}
/* eslint-enable @typescript-eslint/no-explicit-any */

// ---------- v35 → v36 helpers ----------

/* eslint-disable @typescript-eslint/no-explicit-any */
function healOrphanedWaypoints(data: any): void {
  const nodeMap = new Map<string, any>(data.nodes.map((n: any) => [n.id, n]));
  const absPos = (n: any): { x: number; y: number } => {
    let x = n.position?.x ?? 0;
    let y = n.position?.y ?? 0;
    let p = n.parentId;
    while (p) {
      const parent = nodeMap.get(p);
      if (!parent) break;
      x += parent.position?.x ?? 0;
      y += parent.position?.y ?? 0;
      p = parent.parentId;
    }
    return { x, y };
  };

  // Step 1: any waypoint with a parentId — recover its absolute position
  // and unparent it. Other top-level types could in principle be similarly
  // miscreparented, but stub-labels/notes/annotations *intentionally* live
  // inside rooms, so we only normalize waypoints here.
  for (const n of data.nodes) {
    if (n?.type !== "waypoint") continue;
    if (!n.parentId) continue;
    const { x, y } = absPos(n);
    n.position = { x, y };
    delete n.parentId;
  }

  // Step 2: rebuild edge.data.manualWaypoints from the now-absolute waypoint
  // node positions, sorted by data.index. This overwrites any corrupted
  // manualWaypoints the bad-sync pass had written.
  const byEdge = new Map<string, { x: number; y: number; index: number }[]>();
  for (const n of data.nodes) {
    if (n?.type !== "waypoint") continue;
    const edgeId = n.data?.edgeId;
    const index = n.data?.index;
    if (typeof edgeId !== "string" || typeof index !== "number") continue;
    const list = byEdge.get(edgeId) ?? [];
    list.push({ x: n.position.x, y: n.position.y, index });
    byEdge.set(edgeId, list);
  }
  for (const edge of data.edges) {
    const list = byEdge.get(edge.id);
    if (!list || list.length === 0) continue;
    list.sort((a, b) => a.index - b.index);
    edge.data ??= {};
    edge.data.manualWaypoints = list.map((p) => ({ x: p.x, y: p.y }));
  }
}
/* eslint-enable @typescript-eslint/no-explicit-any */

// ---------- v32 → v33 helpers ----------

/* eslint-disable @typescript-eslint/no-explicit-any */
function normalizeEdgeHandles(data: any): void {
  const nodeMap = new Map<string, any>(data.nodes.map((n: any) => [n.id, n]));

  const fix = (
    nodeId: string | undefined,
    handle: string | undefined,
    end: "source" | "target",
  ): string | undefined => {
    if (!nodeId || !handle) return handle;
    const node = nodeMap.get(nodeId);
    if (!node || node.type !== "device") return handle;
    const ports: any[] = node.data?.ports ?? [];
    const baseId = handle.replace(/-(in|out|rear|front)$/, "");
    const port = ports.find((p) => p.id === baseId);
    if (!port) return handle;
    if (port.direction === "bidirectional") {
      return end === "source" ? `${baseId}-out` : `${baseId}-in`;
    }
    return baseId;
  };

  for (const edge of data.edges) {
    const newSource = fix(edge.source, edge.sourceHandle, "source");
    const newTarget = fix(edge.target, edge.targetHandle, "target");
    if (newSource !== edge.sourceHandle) edge.sourceHandle = newSource;
    if (newTarget !== edge.targetHandle) edge.targetHandle = newTarget;
  }
}
/* eslint-enable @typescript-eslint/no-explicit-any */

// ---------- v31 → v32 helpers ----------

/* eslint-disable @typescript-eslint/no-explicit-any */
function spawnWaypointNodes(data: any): void {
  const newNodes: any[] = [];
  for (const edge of data.edges) {
    const wps = edge.data?.manualWaypoints;
    if (!Array.isArray(wps) || wps.length === 0) continue;
    for (let i = 0; i < wps.length; i++) {
      const p = wps[i];
      newNodes.push({
        id: `wp-${edge.id}-${i}`,
        type: "waypoint",
        position: { x: p.x, y: p.y },
        data: { edgeId: edge.id, index: i },
        zIndex: 100,
      });
    }
  }
  if (newNodes.length > 0) data.nodes = [...data.nodes, ...newNodes];
}
/* eslint-enable @typescript-eslint/no-explicit-any */

// ---------- v30 → v31 helpers ----------

/* eslint-disable @typescript-eslint/no-explicit-any */
function migrateStubsToNodes(data: any): void {
  const nodes: any[] = data.nodes;
  const edges: any[] = data.edges;
  const nodeMap = new Map<string, any>(nodes.map((n) => [n.id, n]));

  const newNodes: any[] = [];
  const newEdges: any[] = [];

  // Approximate absolute position by walking parent chain.
  const absPos = (n: any): { x: number; y: number } => {
    let x = n.position?.x ?? 0;
    let y = n.position?.y ?? 0;
    let parentId = n.parentId;
    while (parentId) {
      const parent = nodeMap.get(parentId);
      if (!parent) break;
      x += parent.position?.x ?? 0;
      y += parent.position?.y ?? 0;
      parentId = parent.parentId;
    }
    return { x, y };
  };

  // nodeMap typed as SchematicNode — the v30 device shape is structurally
  // compatible with what getPortAbsolutePositions reads (data.ports / data.slots
  // / data.deviceType / data.auxiliaryData all predate v31).
  const schematicNodeMap = nodeMap as unknown as Map<string, SchematicNode>;

  // Resolve a handle's absolute position by mirroring DeviceNode's render layout.
  // Falls back to a device-center approximation if the handle id is unknown.
  const handlePosFor = (
    deviceNode: any,
    handleId: string | undefined,
  ): { x: number; y: number; side: "left" | "right" } => {
    const positions = getPortAbsolutePositions(
      deviceNode as SchematicNode,
      schematicNodeMap,
    );
    const match = positions.find((p) => p.handleId === handleId);
    if (match) {
      // FROZEN-WORLD CORRECTION: this migration runs on pre-v41 (20px-grid) data, but
      // getPortAbsolutePositions is live code and computes the 16px-grid layout since
      // v41. Every band/row constant scaled by exactly 0.8, so the legacy node-local
      // port offset is the new offset x 1.25 (exact for default display settings;
      // within a few px when header aux rows change the band rounding — close enough
      // for stub placement, which only needs the port row).
      const dTop = absPos(deviceNode).y;
      return { x: match.absX, y: dTop + (match.absY - dTop) * 1.25, side: match.side };
    }
    // Fallback for malformed handle ids.
    const dPos = absPos(deviceNode);
    const w = deviceNode.measured?.width ?? deviceNode.width ?? 180;
    const h = deviceNode.measured?.height ?? deviceNode.height ?? 60;
    const ports = deviceNode.data?.ports ?? [];
    const baseId = (handleId ?? "").replace(/-(in|out|rear|front)$/, "");
    const port = ports.find((p: any) => p.id === baseId);
    let side: "left" | "right" = "right";
    if (port) {
      if (port.direction === "input") side = port.flipped ? "right" : "left";
      else if (port.direction === "output") side = port.flipped ? "left" : "right";
      else side = port.flipped ? "right" : "left";
    }
    return { x: side === "right" ? dPos.x + w : dPos.x, y: dPos.y + h / 2, side };
  };

  // Stubs always connect via left or right — top/bottom would produce visually awkward
  // perpendicular runs into the label box. Pick whichever side faces the device.
  const pickStubSide = (stubAbs: { x: number; y: number }, deviceHandleAbs: { x: number; y: number }): "l" | "r" => {
    return deviceHandleAbs.x >= stubAbs.x ? "r" : "l";
  };

  let nextStubSeq = 0;
  const newStubId = (edgeId: string, side: "src" | "tgt") => `stub-${edgeId}-${side}-${nextStubSeq++}`;

  for (const edge of edges) {
    if (!edge.data?.stubbed) {
      newEdges.push(edge);
      continue;
    }

    const srcDevice = nodeMap.get(edge.source);
    const tgtDevice = nodeMap.get(edge.target);
    if (!srcDevice || !tgtDevice) {
      // Dangling edge — skip stubification, drop the stubbed flag
      const cleaned = { ...edge, data: { ...edge.data } };
      delete cleaned.data.stubbed;
      delete cleaned.data.stubSourceEnd;
      delete cleaned.data.stubTargetEnd;
      delete cleaned.data.stubSourceWaypoints;
      delete cleaned.data.stubTargetWaypoints;
      delete cleaned.data.stubLabelShowPort;
      delete cleaned.data.stubLabelPageMode;
      newEdges.push(cleaned);
      continue;
    }

    const linkedConnectionId =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `link-${edge.id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const srcHandle = handlePosFor(srcDevice, edge.sourceHandle);
    const tgtHandle = handlePosFor(tgtDevice, edge.targetHandle);
    const srcHandlePos = { x: srcHandle.x, y: srcHandle.y };
    const tgtHandlePos = { x: tgtHandle.x, y: tgtHandle.y };

    let srcStubAbs: { x: number; y: number };
    let srcSide: "t" | "r" | "b" | "l";
    if (edge.data.stubSourceEnd) {
      // Legacy file: keep the user's saved position and pick handle from geometry.
      srcStubAbs = { x: edge.data.stubSourceEnd.x, y: edge.data.stubSourceEnd.y };
      srcSide = pickStubSide(srcStubAbs, srcHandlePos);
    } else {
      const place = defaultStubPlacement(srcHandlePos, srcHandle.side);
      srcStubAbs = place.pos;
      srcSide = place.handle;
    }

    let tgtStubAbs: { x: number; y: number };
    let tgtSide: "t" | "r" | "b" | "l";
    if (edge.data.stubTargetEnd) {
      tgtStubAbs = { x: edge.data.stubTargetEnd.x, y: edge.data.stubTargetEnd.y };
      tgtSide = pickStubSide(tgtStubAbs, tgtHandlePos);
    } else {
      const place = defaultStubPlacement(tgtHandlePos, tgtHandle.side);
      tgtStubAbs = place.pos;
      tgtSide = place.handle;
    }

    const srcParentId = srcDevice.parentId;
    const tgtParentId = tgtDevice.parentId;
    const srcParentAbs = srcParentId
      ? absPos(nodeMap.get(srcParentId))
      : { x: 0, y: 0 };
    const tgtParentAbs = tgtParentId
      ? absPos(nodeMap.get(tgtParentId))
      : { x: 0, y: 0 };

    const srcStubId = newStubId(edge.id, "src");
    const tgtStubId = newStubId(edge.id, "tgt");

    const baseStubData = {
      signalType: edge.data.signalType,
      linkedConnectionId,
      showPort: edge.data.stubLabelShowPort,
      pageMode: edge.data.stubLabelPageMode,
    };
    // Stamp placed:true only when honoring a user-saved end position. For
    // default-placed stubs, leave placed undefined so StubLabelNode's tryPlace
    // can correct X-overlap after the real label width is measured.
    const srcPlaced = !!edge.data.stubSourceEnd;
    const tgtPlaced = !!edge.data.stubTargetEnd;

    newNodes.push({
      id: srcStubId,
      type: "stub-label",
      position: { x: srcStubAbs.x - srcParentAbs.x, y: srcStubAbs.y - srcParentAbs.y },
      ...(srcParentId ? { parentId: srcParentId } : {}),
      data: { ...baseStubData, side: "source", ...(srcPlaced ? { placed: true } : {}) },
    });
    newNodes.push({
      id: tgtStubId,
      type: "stub-label",
      position: { x: tgtStubAbs.x - tgtParentAbs.x, y: tgtStubAbs.y - tgtParentAbs.y },
      ...(tgtParentId ? { parentId: tgtParentId } : {}),
      data: { ...baseStubData, side: "target", ...(tgtPlaced ? { placed: true } : {}) },
    });

    // Carry-over edge data, dropping the stub-specific fields and keeping cable ID
    // on the source-leg edge only (so cableSchedule sees one canonical record).
    const baseData: any = { ...edge.data };
    delete baseData.stubbed;
    delete baseData.stubSourceEnd;
    delete baseData.stubTargetEnd;
    delete baseData.stubSourceWaypoints;
    delete baseData.stubTargetWaypoints;
    delete baseData.stubLabelShowPort;
    delete baseData.stubLabelPageMode;
    // manualWaypoints on a stubbed edge applied to the unused full path — discard.
    delete baseData.manualWaypoints;
    delete baseData.autoRouteWaypoints;

    const srcLegData: any = { ...baseData, linkedConnectionId };
    if (Array.isArray(edge.data.stubSourceWaypoints) && edge.data.stubSourceWaypoints.length > 0) {
      srcLegData.manualWaypoints = edge.data.stubSourceWaypoints.map((p: any) => ({ x: p.x, y: p.y }));
    }
    const tgtLegData: any = { ...baseData, linkedConnectionId };
    delete tgtLegData.cableId;
    delete tgtLegData.label;
    delete tgtLegData.cableLength;
    delete tgtLegData.multicableLabel;
    if (Array.isArray(edge.data.stubTargetWaypoints) && edge.data.stubTargetWaypoints.length > 0) {
      tgtLegData.manualWaypoints = edge.data.stubTargetWaypoints.map((p: any) => ({ x: p.x, y: p.y }));
    }

    newEdges.push({
      id: `${edge.id}-src`,
      source: edge.source,
      target: srcStubId,
      sourceHandle: edge.sourceHandle,
      targetHandle: srcSide,
      data: srcLegData,
      style: edge.style,
    });
    newEdges.push({
      id: `${edge.id}-tgt`,
      source: tgtStubId,
      target: edge.target,
      sourceHandle: tgtSide,
      targetHandle: edge.targetHandle,
      data: tgtLegData,
      style: edge.style,
    });
  }

  data.nodes = [...nodes, ...newNodes];
  data.edges = newEdges;
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/**
 * Migrate a schematic file from its current version to CURRENT_SCHEMA_VERSION.
 * Returns the migrated data (mutated in place).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function migrateSchematic(data: any): any {
  let version = data.version ?? 1;

  while (version < CURRENT_SCHEMA_VERSION) {
    const migrate = migrations[version];
    if (!migrate) {
      console.warn(
        `No migration for schema version ${version} → ${version + 1}. Skipping.`,
      );
      version++;
      continue;
    }
    data = migrate(data);
    version = data.version;
  }

  // Version-independent invariant: stub-label nodes must paint ABOVE connection
  // lines. React Flow elevates edges whose endpoints sit inside a room, so a
  // z-index-less stub tag ends up under those lines — the cable then renders over
  // the tag (and the target-leg tail overlaps it). A fixed z-index above edge z
  // (matching waypoints/junctions) fixes both, and re-applies on every load so
  // pre-existing files are healed too. (#178)
  if (Array.isArray(data.nodes)) {
    let changed = false;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- loosely-typed migration node
    const nodes = data.nodes.map((n: any) => {
      if (n?.type === "stub-label" && n.zIndex !== STUB_LABEL_Z_INDEX) {
        changed = true;
        return { ...n, zIndex: STUB_LABEL_Z_INDEX };
      }
      return n;
    });
    if (changed) data = { ...data, nodes };
  }

  // Version-independent (FACE, SPEC-netzwerk-vlan.md): a port's VLAN number is only the
  // display of the VLAN its key names — set it from the table on every load, so a number the
  // IT changed in the table shows on every port.
  if (data.netzwerk && Array.isArray(data.netzwerk.vlans) && Array.isArray(data.nodes)) {
    const r = vlanNummernAbgleichen(data.nodes, data.netzwerk);
    if (r.geaendert) data = { ...data, nodes: r.nodes, netzwerk: r.netz };
  }

  // Version-independent: adopt a hand-edited legacy connection width (top-level
  // `edge.strokeWidth`, or a non-default `edge.style.strokeWidth`) into
  // `data.strokeWidth`, which is what the canvas and exports read (#415).
  if (Array.isArray(data.edges)) {
    const edges = data.edges.map(adoptLegacyStrokeWidth);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- loosely-typed migration edge
    if (edges.some((e: any, i: number) => e !== data.edges[i])) data = { ...data, edges };
  }

  // Version-independent invariant: `selected` is transient UI state. Saves now
  // strip it (#384 follow-up), but autosaves and exported files written before
  // that fix still carry it — restoring one would resurrect a stale selection
  // that the next Delete keypress operates on. Strip on the way in so legacy
  // blobs are healed forever.
  for (const key of ["nodes", "edges"] as const) {
    if (!Array.isArray(data[key])) continue;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- loosely-typed migration element
    if (data[key].some((el: any) => el?.selected !== undefined)) {
      data = {
        ...data,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- loosely-typed migration element
        [key]: data[key].map(({ selected: _s, ...rest }: any) => rest),
      };
    }
  }

  return data;
}
