import { useState, useEffect, useCallback, useRef, useMemo, type DragEvent } from "react";
import { SPEAKER_LOAD_PROFILES } from "../types";
import { PROFILE_LABELS } from "../speakerLoad";
import DeviceAcousticsFields from "./DeviceAcousticsFields";
import { useSchematicStore } from "../store";
import { buildBulkSlots, bulkLabel } from "../slotBulk";
import { buildBulkPorts, type BulkPortSpec } from "../portBulk";
import { MAX_PORTS } from "../import/validate";
import { autoNamePorts, duplicatePortLabel } from "../portNaming";
import {
  type SignalType,
  type ConnectorType,
  type Gender,
  type Port,
  type PortDirection,
  type PortNetworkConfig,
  type PortCapabilities,
  type AuxRow,
  type DeviceData,
  type DeviceNode,
  type DeviceTemplate,
  type DhcpServerConfig,
  type SlotDefinition,
} from "../types";
import { CONNECTORS_WITH_GENDER_VARIATION, NETWORK_SIGNAL_TYPES, VIDEO_SIGNAL_TYPES, resolvePortGender, shouldDefaultMultiConnect } from "../connectorTypes";
import { rackUnitLabel } from "../rackUtils";
import { getBundledTemplates, getTemplateById, getCardsByFamily, fetchTemplates, checkSession, createDraft, createHandoff } from "../templateApi";
import { getTemplateDrift } from "../templateSync";
import { templateIdentityPatch } from "../inventoryKey";
import LoginDialog from "./LoginDialog";
import CardCreatorDialog from "./CardCreatorDialog";
import TemplateSyncDialog from "./TemplateSyncDialog";
import ConfirmDialog from "./ConfirmDialog";
import { isValidIpv4, isValidSubnetMask, isValidVlan, findDuplicateIps } from "../networkValidation";
import IpInput from "./IpInput";
import FacePlateEditor from "./FacePlateEditor";
import { FLOORPLAN_SYMBOL_SHAPES } from "../types";
import { DEFAULT_SYMBOL_OUTLINE, FLOORPLAN_SYMBOL_SHAPE_LABELS } from "../floorplan";
import { importSymbolImage } from "../floorplanUnderlay";
import type { AmplifierLoadSpec, SpeakerAcousticSpec, SpeakerLoadSpec, FloorplanSymbolShape, PlanSymbolSpec, VerteilerGeraetSpec } from "../types";
import VerteilerGeraetFields from "./VerteilerGeraetFields";
import SwitchAbschnitt from "./SwitchAbschnitt";
import type { FacePlateLayout, OdooDeviceLink, ProtectionClass } from "../types";
import { AUX_FIELD_GROUPS, normalizeAuxRows, resolveAuxiliaryLine, trimTrailingEmpty } from "../auxiliaryData";
import { deriveThermalBtuh } from "../thermal";
import { useT } from "../i18n";
import { symbolLibraryName, symbolLibraryUrl } from "../symbolLibrary";
import SymbolLibraryPicker from "./SymbolLibraryPicker";
import { HEADER_COLOR_SWATCH_FALLBACK, headerColorAfterRevert, normalizeHeaderColor, resolveDeviceHeaderColor, type HeaderColorCapture } from "../deviceHeaderColor";
import { buildDeviceTemplate, buildTemplatePreset, type PortDraft } from "../deviceTemplateBuild";
import { installedSlotsToDefinitions, slotOwnedPortIds } from "../slotDefinitions";
import { carriesPowerCapacity } from "../deviceTypeCategories";
import { editorPortsMatch, visibleSaveActions, SAVE_ACTION_LABELS, SAVE_ACTION_TITLES, type SaveActionId } from "../deviceEditorActions";
import { visiblePortRowControls, PORT_ROW_CONTROL_TITLES, type PortRowControlId } from "../portRowControls";
import TemplateProductField from "./TemplateProductField";
import { normalizeExclusiveGroup } from "../exclusivePorts";
import { connectorGroups, connectorLabel, connectorsByLabel, defaultConnector, perRegistryVersion, signalCssColor, signalLabel, signalsByLabel } from "../typeRegistry";
import { useTypeRegistryVersion } from "../hooks/useTypeRegistryVersion";
import { NEW_TYPE_OPTION_LABEL, NEW_TYPE_VALUE, requestNewType, useTypeDialogRequest } from "../newTypeRequest";
import DeviceTypeField from "./DeviceTypeField";
import {
  edgesTouching,
  editorShortcut,
  emptyHistory,
  isTextEditingTarget,
  movePortInList,
  ownsEditorKey,
  EDITOR_LAYER_SELECTOR,
  recordEntry,
  redoStep,
  restorePortStructure,
  restoreSlotStructure,
  samePortStructure,
  undoStep,
  type DeviceSlotSnapshot,
  type EditorHistory,
  type EditorHistoryEntry,
  type EditorShortcut,
} from "../deviceEditorHistory";
import { deviceEditorFields, isDeviceEditorDirty, planCadOf, type DeviceEditorFields, type DeviceEditorPorts } from "../deviceEditorDirty";

/** Grouped connector dropdown order — preserves `connectorGroups()` ordering, alphabetizes within each
 *  group, and sweeps any connector missing from its groups into "Other" so a new ConnectorType
 *  never silently disappears from the dropdown. */
const connectorGroupEntries: () => Array<[string, ConnectorType[]]> = perRegistryVersion(() => {
  const groups = Object.entries(connectorGroups()).map(
    ([name, list]) => [name, [...list].sort((a, b) => connectorLabel(a).localeCompare(connectorLabel(b)))] as [string, ConnectorType[]],
  );
  const grouped = new Set<ConnectorType>(groups.flatMap(([, list]) => list));
  const orphans = connectorsByLabel().filter((c) => !grouped.has(c));
  if (orphans.length > 0) {
    const otherIdx = groups.findIndex(([name]) => name === "Other");
    if (otherIdx >= 0) {
      groups[otherIdx] = [
        "Other",
        [...groups[otherIdx][1], ...orphans].sort((a, b) => connectorLabel(a).localeCompare(connectorLabel(b))),
      ];
    } else {
      groups.push(["Other", orphans.sort((a, b) => connectorLabel(a).localeCompare(connectorLabel(b)))]);
    }
  }
  return groups;
});

function newPortDraft(direction: PortDirection): PortDraft {
  const signalType: SignalType = "sdi";
  const connectorType = defaultConnector(signalType);
  if (direction === "passthrough") {
    return {
      id: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label: "",
      signalType: "custom",
      direction,
      inheritsSignal: true,
    };
  }
  return {
    id: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    label: "",
    signalType,
    direction,
    connectorType,
    multiConnect: shouldDefaultMultiConnect(signalType, connectorType) || undefined,
  };
}

const MIME = "application/easyschematic-port";

export default function DeviceEditor() {
  const t = useT();
  useTypeRegistryVersion(); // the signal / connector pickers list community types
  const typeDialogRequest = useTypeDialogRequest(); // "+ New … type" dialog open over the editor
  const editingNodeId = useSchematicStore((s) => s.editingNodeId);
  const wrapDeviceLabels = useSchematicStore((s) => s.wrapDeviceLabels);
  const nodes = useSchematicStore((s) => s.nodes);
  const updateDevice = useSchematicStore((s) => s.updateDevice);
  const syncDeviceFromTemplate = useSchematicStore((s) => s.syncDeviceFromTemplate);
  const edges = useSchematicStore((s) => s.edges);
  const setEditingNodeId = useSchematicStore((s) => s.setEditingNodeId);
  const setCreatingNodeId = useSchematicStore((s) => s.setCreatingNodeId);
  const discardProvisionalDevice = useSchematicStore((s) => s.discardProvisionalDevice);
  const addCustomTemplate = useSchematicStore((s) => s.addCustomTemplate);
  const updateCustomTemplate = useSchematicStore((s) => s.updateCustomTemplate);
  const propagateTemplateToInstances = useSchematicStore((s) => s.propagateTemplateToInstances);
  const addToast = useSchematicStore((s) => s.addToast);
  const customTemplates = useSchematicStore((s) => s.customTemplates);
  const templateHiddenSignals = useSchematicStore((s) => s.templateHiddenSignals);
  const currency = useSchematicStore((s) => s.currency);
  const projectHeaderColor = useSchematicStore((s) => s.defaultDeviceHeaderColor);
  const appHeaderColor = useSchematicStore((s) => s.appDefaultDeviceHeaderColor);
  const setTemplateHiddenSignals = useSchematicStore((s) => s.setTemplateHiddenSignals);
  const templatePresets = useSchematicStore((s) => s.templatePresets);
  const setTemplatePreset = useSchematicStore((s) => s.setTemplatePreset);
  const patchDeviceData = useSchematicStore((s) => s.patchDeviceData);
  const restoreDeviceSlotState = useSchematicStore((s) => s.restoreDeviceSlotState);

  const node = nodes.find((n) => n.id === editingNodeId && n.type === "device") as DeviceNode | undefined;
  // Set only while THIS editor is showing a device. `editingNodeId` alone is shared with
  // the Room / Annotation editors and text-stub inline edit.
  const deviceSessionId = node ? editingNodeId : null;

  // Bumped after an in-editor template sync so the metadata effect below re-reads the
  // freshly-synced node.data. The effect is keyed on editingNodeId (which doesn't change
  // on sync), so without this the form keeps its pre-sync values and Save clobbers the sync.
  const [syncNonce, setSyncNonce] = useState(0);
  // Bumped once the community library resolves so template lookups (dirty-check,
  // spec-sheet link, slot defs) re-evaluate against the warm cache. Community
  // (API-only) templates aren't in the bundled fallback, so without warming the
  // cache a device placed from one finds no source template and the "Submit to
  // Community"/"Revert to Template" affordances never appear.
  const [templatesLoaded, setTemplatesLoaded] = useState(0);
  const [label, setLabel] = useState("");
  const [shortName, setShortName] = useState("");
  /** Tri-state per-instance toggle: undefined = inherit schematic default. */
  const [useShortName, setUseShortName] = useState<boolean | undefined>(undefined);
  const [wrapLabel, setWrapLabelState] = useState<boolean | undefined>(undefined);
  const [hostname, setHostname] = useState("");
  const [deviceType, setDeviceType] = useState("");
  const [manufacturer, setManufacturer] = useState("");
  const [modelNumber, setModelNumber] = useState("");
  const [referenceUrl, setReferenceUrl] = useState("");
  const [installCable, setInstallCable] = useState("");
  const [installNotes, setInstallNotes] = useState("");
  const [speakerLoad, setSpeakerLoad] = useState<SpeakerLoadSpec | undefined>(undefined);
  const [speakerAcoustics, setSpeakerAcoustics] = useState<SpeakerAcousticSpec | undefined>(undefined);
  const [ampLoad, setAmpLoad] = useState<AmplifierLoadSpec | undefined>(undefined);
  // FACE: terminal layout for the Verteilerplan (SPEC-verteilerplan.md, „REG-Geräte“).
  const [verteilerSpec, setVerteilerSpec] = useState<VerteilerGeraetSpec | undefined>(undefined);
  const [planShape, setPlanShape] = useState<"" | FloorplanSymbolShape>("");
  const [planColor, setPlanColor] = useState("");
  const [planGlyph, setPlanGlyph] = useState("");
  const [planImage, setPlanImage] = useState("");
  const [planLibraryId, setPlanLibraryId] = useState("");
  const [planLibraryOpen, setPlanLibraryOpen] = useState(false);
  const [planOutline, setPlanOutline] = useState("");
  const [planOutlineWidth, setPlanOutlineWidth] = useState("");
  const [planCad, setPlanCad] = useState<DeviceEditorFields["planCad"]>(undefined);
  const planSymbolInputRef = useRef<HTMLInputElement>(null);

  // The model's floorplan symbol, saved with the template. An uploaded picture alone is
  // enough — the shape then only matters as what the symbol falls back to if the picture
  // is ever removed.
  const planSymbolSpec = useMemo<PlanSymbolSpec | undefined>(() => {
    if (!planShape && !planImage && !planLibraryId && !planCad) return undefined;
    const width = planOutlineWidth.trim() === "" ? undefined : Math.max(0, Number(planOutlineWidth));
    return {
      shape: planShape || "circle",
      ...(planColor ? { color: planColor } : {}),
      ...(planGlyph.trim() ? { glyph: planGlyph.trim().slice(0, 2) } : {}),
      ...(planImage ? { imageSrc: planImage } : {}),
      ...(planLibraryId ? { libraryId: planLibraryId } : {}),
      ...(planOutline ? { outlineColor: planOutline } : {}),
      ...(width !== undefined && Number.isFinite(width) ? { outlineWidthMm: width } : {}),
      ...planCad,
    };
  }, [planShape, planColor, planGlyph, planImage, planLibraryId, planOutline, planOutlineWidth, planCad]);

  const handlePlanSymbolPicked = async (file: File | undefined) => {
    if (!file) return;
    try {
      setPlanImage(await importSymbolImage(file));
    } catch (e) {
      addToast(e instanceof Error ? e.message : t("Could not load that symbol image."), "error");
    }
  };
  const [category, setCategory] = useState("");
  const [color, setColor] = useState<string | undefined>(undefined);
  const [headerColor, setHeaderColor] = useState<string | undefined>(undefined);
  const [knxAddress, setKnxAddress] = useState("");
  const [daliAddress, setDaliAddress] = useState("");
  const [busAddress, setBusAddress] = useState("");
  const [assetCode, setAssetCode] = useState("");
  // Preserves import-managed Odoo fields (productRef, orderRef, …) across an edit.
  const [odooLink, setOdooLink] = useState<OdooDeviceLink | undefined>(undefined);
  // True once the user has worked the header-color picker on this device. Placement stamps the
  // resolved default header color onto every device (#354), so a device showing a color is not
  // by itself evidence anyone chose that color for it — without this flag a template or preset
  // saved from such a device would bake the default in, and the project override would then be
  // dead for that template with nothing on screen to say why.
  const [headerColorEdited, setHeaderColorEdited] = useState(false);
  const [ports, setPorts] = useState<PortDraft[]>([]);

  // Port visibility local state
  const [showAllPorts, setShowAllPorts] = useState(false);
  const [hiddenPorts, setHiddenPorts] = useState<string[]>([]);
  const [portVisOpen, setPortVisOpen] = useState(false);

  // Footer save/revert split-button menu
  const [saveMenuOpen, setSaveMenuOpen] = useState(false);
  const saveMenuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!saveMenuOpen) return;
    const handler = (e: MouseEvent) => {
      if (saveMenuRef.current && !saveMenuRef.current.contains(e.target as Node)) setSaveMenuOpen(false);
    };
    const keyHandler = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSaveMenuOpen(false);
    };
    document.addEventListener("mousedown", handler);
    document.addEventListener("keydown", keyHandler);
    return () => {
      document.removeEventListener("mousedown", handler);
      document.removeEventListener("keydown", keyHandler);
    };
  }, [saveMenuOpen]);

  // DHCP server config
  const [dhcpServer, setDhcpServer] = useState<DhcpServerConfig | undefined>(undefined);

  // Power fields
  const [powerDrawW, setPowerDrawW] = useState<number | undefined>(undefined);
  const [powerCapacityW, setPowerCapacityW] = useState<number | undefined>(undefined);
  const [voltage, setVoltage] = useState<string | undefined>(undefined);
  const [protectionClass, setProtectionClass] = useState<ProtectionClass | undefined>(undefined);
  const [thermalBtuh, setThermalBtuh] = useState<number | undefined>(undefined);
  const [poeBudgetW, setPoeBudgetW] = useState<number | undefined>(undefined);
  const [poeDrawW, setPoeDrawW] = useState<number | undefined>(undefined);

  // Cost
  const [unitCost, setUnitCost] = useState<number | undefined>(undefined);

  // Commercial / logistics metadata
  const [serialNumber, setSerialNumber] = useState("");
  const [note, setNote] = useState("");
  const [isSpare, setIsSpare] = useState(false);
  const [netzStatus, setNetzStatus] = useState<DeviceData["netzStatus"]>(undefined);
  const [procurementSource, setProcurementSource] = useState<DeviceData["procurementSource"]>(undefined);

  // Physical dimensions
  const [heightMm, setHeightMm] = useState<number | undefined>(undefined);
  const [widthMm, setWidthMm] = useState<number | undefined>(undefined);
  const [depthMm, setDepthMm] = useState<number | undefined>(undefined);
  const [weightKg, setWeightKg] = useState<number | undefined>(undefined);
  // Rack-form override — undefined means "auto" (infer from size heuristic)
  const [rackForm, setRackForm] = useState<DeviceData["rackForm"]>(undefined);

  // Cable accessory flags
  const [isCableAccessory, setIsCableAccessory] = useState(false);
  const [integratedWithCable, setIntegratedWithCable] = useState(false);
  const [isVenueProvided, setIsVenueProvided] = useState(false);
  const [adapterVisibility, setAdapterVisibility] = useState<"default" | "force-show" | "force-hide">("default");

  // Search terms — raw string kept as-is so commas can be typed freely; parsed to array at save
  const [searchTermsRaw, setSearchTermsRaw] = useState("");

  // Auxiliary data rows — each row carries its own header/footer slot.
  const [auxiliaryData, setAuxiliaryData] = useState<AuxRow[]>([]);
  const [auxFieldMenuIdx, setAuxFieldMenuIdx] = useState<number | null>(null);
  const auxInputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const auxMenuRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (auxFieldMenuIdx === null) return;
    const onDown = (e: MouseEvent) => {
      if (!auxMenuRef.current) return;
      if (!auxMenuRef.current.contains(e.target as Node)) setAuxFieldMenuIdx(null);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [auxFieldMenuIdx]);

  // Login dialog for community submission
  const [showLoginDialog, setShowLoginDialog] = useState(false);
  const [showSyncDialog, setShowSyncDialog] = useState(false);
  // In-app stand-in for window.confirm() on the "update N other instances?" prompts (#328) —
  // native confirm() clashed with the app's design language and blocked agentic testing.
  const [pendingInstanceUpdate, setPendingInstanceUpdate] = useState<{ message: string; run: () => void } | null>(null);
  // "Discard changes?" — shown instead of closing when the form has unsaved edits (#413).
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  // What the form loaded, for the unsaved-changes check (#413). Re-taken whenever the form
  // re-syncs from the store (open, in-editor template sync, a card install changing ports).
  const baselineFieldsRef = useRef<DeviceEditorFields | null>(null);
  const baselinePortsRef = useRef<DeviceEditorPorts | null>(null);
  // Form-local structural undo/redo (#412). A ref, not state: nothing renders from it.
  const historyRef = useRef<EditorHistory<EditorHistoryEntry>>(emptyHistory());
  const wrapperRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  // Face-plate editor
  const [showFacePlateEditor, setShowFacePlateEditor] = useState(false);

  // Drag state — which port is being dragged and where it would drop
  const [draggedPortId, setDraggedPortId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{ direction: PortDirection; index: number } | null>(null);

  /* eslint-disable react-hooks/set-state-in-effect, react-hooks/exhaustive-deps -- syncing props to local editor state */
  // Keyed on editingNodeId, NOT the node object: re-sync the form only when the
  // editor opens a different device. Keying on `node` re-ran this on every store
  // mutation to the node (e.g. adding an expansion slot), wiping unsaved edits to
  // Name/Manufacturer/ports/etc. (#180). Slots render live from node.data.slots,
  // so they still update without this effect re-firing.
  useEffect(() => {
    if (!node) return;
    const tpl = node.data.templateId
      ? getTemplateById(node.data.templateId, customTemplates)
      : undefined;
    const init = deviceEditorFields(node.data, tpl);
    baselineFieldsRef.current = init;
    // A different device, or the form just re-read this one from the store: earlier undo
    // steps no longer describe what's on screen (#412).
    historyRef.current = emptyHistory();
    setConfirmDiscard(false);
    setLabel(init.label);
    setShortName(init.shortName);
    setUseShortName(init.useShortName);
    setWrapLabelState(init.wrapLabel);
    setHostname(init.hostname);
    setDeviceType(init.deviceType);
    setManufacturer(init.manufacturer);
    setModelNumber(init.modelNumber);
    setReferenceUrl(init.referenceUrl);
    setInstallCable(init.installCable);
    setInstallNotes(init.installNotes);
    setSpeakerLoad(init.speakerLoad);
    setSpeakerAcoustics(init.speakerAcoustics);
    setAmpLoad(init.ampLoad);
    setVerteilerSpec(init.verteiler);
    setPlanShape(init.planShape);
    setPlanColor(init.planColor);
    setPlanGlyph(init.planGlyph);
    setPlanImage(init.planImage);
    setPlanLibraryId(init.planLibraryId);
    setPlanOutline(init.planOutline);
    setPlanOutlineWidth(init.planOutlineWidth);
    setPlanCad(init.planCad);
    setCategory(init.category);
    setColor(init.color);
    setHeaderColor(init.headerColor);
    setHeaderColorEdited(false);
    setKnxAddress(init.knxAddress);
    setDaliAddress(init.daliAddress);
    setBusAddress(init.busAddress);
    setOdooLink(init.odooLink);
    setAssetCode(init.assetCode);
    setShowAllPorts(init.showAllPorts);
    setPortVisOpen(false);
    setDhcpServer(init.dhcpServer);
    setPowerDrawW(init.powerDrawW);
    setPowerCapacityW(init.powerCapacityW);
    setVoltage(init.voltage);
    setProtectionClass(init.protectionClass);
    setThermalBtuh(init.thermalBtuh);
    setPoeBudgetW(init.poeBudgetW);
    setPoeDrawW(init.poeDrawW);
    setUnitCost(init.unitCost);
    setSerialNumber(init.serialNumber);
    setNote(init.note);
    setIsSpare(init.isSpare);
    setNetzStatus(init.netzStatus);
    setProcurementSource(init.procurementSource);
    setHeightMm(init.heightMm);
    setWidthMm(init.widthMm);
    setDepthMm(init.depthMm);
    setWeightKg(init.weightKg);
    setRackForm(init.rackForm);
    setIsCableAccessory(init.isCableAccessory);
    setIntegratedWithCable(init.integratedWithCable);
    setIsVenueProvided(init.isVenueProvided);
    setAdapterVisibility(init.adapterVisibility);
    setAuxiliaryData(init.auxiliaryData);
    setSearchTermsRaw(init.searchTermsRaw);
  }, [editingNodeId, syncNonce]);
  /* eslint-enable react-hooks/set-state-in-effect, react-hooks/exhaustive-deps */

  // Ports + hiddenPorts sync on a SEPARATE effect keyed on the live port-id signature,
  // not just editingNodeId. Slot/card operations (swapCard/addSlot/removeSlot) mutate
  // node.data.ports directly in the store; without re-syncing here the editor's local
  // `ports` went stale and handleSave wrote the old list back, wiping a freshly-installed
  // card's ports (#180). Keeping this off editingNodeId-only also preserves the original
  // #180 fix — adding a slot adds no ports, so the signature is unchanged and in-progress
  // text edits (Name/etc., synced above) survive. Unsaved draft ports are carried across
  // re-syncs of the same device so a card install mid-edit doesn't drop them.
  const portSignature = node ? node.data.ports.map((p) => p.id).join("|") : "";
  const syncedPortsNodeRef = useRef<string | null>(null);
  /* eslint-disable react-hooks/set-state-in-effect, react-hooks/exhaustive-deps -- syncing store ports to local editor state */
  useEffect(() => {
    if (!node) return;
    const synced = node.data.ports.map((p) => ({
      id: p.id,
      label: p.label,
      signalType: p.signalType,
      direction: p.direction,
      section: p.section,
      connectorType: p.connectorType,
      gender: p.gender,
      networkConfig: p.networkConfig ? { ...p.networkConfig } : undefined,
      capabilities: p.capabilities ? { ...p.capabilities } : undefined,
      isMulticable: p.isMulticable,
      channelCount: p.channelCount,
      multiConnect: p.multiConnect,
      directAttach: p.directAttach,
      notes: p.notes,
      poeDrawW: p.poeDrawW,
      poeUnbekannt: p.poeUnbekannt,
      danteNetz: p.danteNetz,
      usbcPowerSourceW: p.usbcPowerSourceW,
      usbcPowerDrawW: p.usbcPowerDrawW,
      linkSpeed: p.linkSpeed,
      flipped: p.flipped,
      exclusiveGroup: p.exclusiveGroup,
      addressable: p.addressable,
      rearConnectorType: p.rearConnectorType,
      rearGender: p.rearGender,
      frontConnectorType: p.frontConnectorType,
      frontGender: p.frontGender,
      inheritsSignal: p.inheritsSignal,
    }));
    const sameNode = syncedPortsNodeRef.current === editingNodeId;
    syncedPortsNodeRef.current = editingNodeId;
    setPorts((prev) =>
      sameNode ? [...synced, ...prev.filter((p) => p.id.startsWith("draft-"))] : synced,
    );
    setHiddenPorts(node.data.hiddenPorts ?? []);
    // The store's ports are what Apply would leave untouched; carried-over drafts are not.
    baselinePortsRef.current = { ports: synced, hiddenPorts: node.data.hiddenPorts ?? [] };
  }, [editingNodeId, portSignature]);
  /* eslint-enable react-hooks/set-state-in-effect, react-hooks/exhaustive-deps */

  // Warm the community library when the editor opens so template-backed lookups
  // resolve even if the DeviceLibrary sidebar never mounted (e.g. editing from the
  // rack page) or hasn't finished fetching yet. fetchTemplates is idempotent and
  // returns immediately on a warm, non-degraded cache, so this is cheap.
  useEffect(() => {
    if (!editingNodeId) return;
    let cancelled = false;
    fetchTemplates()
      .then(() => { if (!cancelled) setTemplatesLoaded((n) => n + 1); })
      .catch(() => { /* degraded — lookups fall back to bundled/custom */ });
    return () => { cancelled = true; };
  }, [editingNodeId]);

  const close = useCallback(() => {
    // Read live store state — a stale closure here would make handleSave
    // (which clears creatingNodeId just before calling close) trigger the
    // provisional-undo branch and revert the user's just-saved data.
    const { editingNodeId: eId, creatingNodeId: cId } = useSchematicStore.getState();
    if (eId && eId === cId) {
      // Provisional node — user cancelled without saving: take the device back off the
      // schematic. Not a single undo(): slot edits (and editor undo of them) push canvas
      // steps of their own, so the placement isn't necessarily on top (#413).
      discardProvisionalDevice(eId);
      setCreatingNodeId(null);
    }
    // Reset the port-sync session marker so REOPENING this device does a clean
    // replace from the store instead of merging stale `draft-` ports back in.
    // The mid-edit draft-carry (#180) only needs the marker WITHIN one session
    // (a card install while the editor is open); across close/reopen, any drafts
    // were already either committed (under new IDs) or discarded, so re-merging
    // them duplicates ports on every Apply→reopen cycle.
    syncedPortsNodeRef.current = null;
    // Apply and Cancel both end the editor's undo history (#412), and the dirty baseline
    // goes with the session so nothing can read a stale one (#413).
    historyRef.current = emptyHistory();
    baselineFieldsRef.current = null;
    baselinePortsRef.current = null;
    setConfirmDiscard(false);
    setEditingNodeId(null);
  }, [discardProvisionalDevice, setCreatingNodeId, setEditingNodeId]);

  // Build the DeviceData for the node under edit from the current form state. `overrides`
  // let the template-update flows re-point templateId / bump templateVersion on the edited
  // device without duplicating this whole builder. (#127)
  const buildDeviceData = useCallback((overrides?: Partial<DeviceData>): DeviceData | null => {
    if (!editingNodeId) return null;

    // Build old→new ID map for draft ports. Unnamed ports are auto-named (not
    // dropped) so a row you added never silently vanishes on Apply.
    const idMap = new Map<string, string>();
    // A switch port's setting is edited live in the switch table, not in the port drafts:
    // take it from the device as it is now (SPEC-netzwerk-vlan.md, C).
    const switchPortJetzt = new Map((node?.data.ports ?? []).flatMap((p) => (p.switchPort ? [[p.id, p.switchPort] as const] : [])));
    const finalPorts: Port[] = autoNamePorts(ports)
      .map((p, i) => {
        const newId = p.id.startsWith("draft-") ? `p${Date.now()}-${i}` : p.id;
        if (newId !== p.id) idMap.set(p.id, newId);
        const sp = switchPortJetzt.get(p.id);
        return { ...p, id: newId, label: p.label.trim(), ...(sp ? { switchPort: sp } : {}) };
      });

    // Remap and prune stale IDs from hiddenPorts
    const finalPortIds = new Set(finalPorts.map((p) => p.id));
    const finalHiddenPorts = hiddenPorts
      .map((id) => idMap.get(id) ?? id)
      .filter((id) => finalPortIds.has(id));

    // Preserve existing metadata fields from the node
    const existing = node?.data;
    const templateAcoustics = existing?.templateId ? getTemplateById(existing.templateId, customTemplates)?.speakerAcoustics : undefined;
    const data: DeviceData = {
      label: label.trim() || "Untitled",
      ...(shortName.trim() ? { shortName: shortName.trim() } : {}),
      ...(useShortName !== undefined ? { useShortName } : {}),
      ...(wrapLabel !== undefined ? { wrapLabel } : {}),
      ...(hostname.trim() ? { hostname: hostname.trim() } : {}),
      deviceType: deviceType.trim() || "custom",
      ports: finalPorts,
      ...(manufacturer.trim() ? { manufacturer: manufacturer.trim() } : {}),
      ...(modelNumber.trim() ? { modelNumber: modelNumber.trim() } : {}),
      ...(referenceUrl.trim() ? { referenceUrl: referenceUrl.trim() } : {}),
      ...(installCable.trim() ? { installCable: installCable.trim() } : {}),
      ...(installNotes.trim() ? { installNotes: installNotes.trim() } : {}),
      ...(speakerLoad ? { speakerLoad } : {}),
      // Acoustic data goes on the device only when it is this device's own. What the form
      // merely shows from the template stays with the template: twenty loudspeakers of one
      // model must not each carry the pattern.
      ...(speakerAcoustics && JSON.stringify(speakerAcoustics) !== JSON.stringify(templateAcoustics ?? null) ? { speakerAcoustics } : {}),
      ...(ampLoad ? { ampLoad } : {}),
      ...(verteilerSpec ? { verteiler: verteilerSpec } : {}),
      ...(planSymbolSpec ? { planSymbol: planSymbolSpec } : {}),
      ...(category.trim() ? { category: category.trim() } : {}),
      ...(existing?.templateId ? { templateId: existing.templateId } : {}),
      ...(existing?.templateVersion ? { templateVersion: existing.templateVersion } : {}),
      ...(color ? { color } : {}),
      ...(headerColor ? { headerColor } : {}),
      ...(knxAddress.trim() ? { knxAddress: knxAddress.trim() } : {}),
      ...(daliAddress.trim() ? { daliAddress: daliAddress.trim() } : {}),
      ...(busAddress.trim() ? { busAddress: busAddress.trim() } : {}),
      ...(() => {
        // Merge the editable asset code back into the preserved Odoo link; drop if empty.
        const merged: OdooDeviceLink = { ...(odooLink ?? {}) };
        if (assetCode.trim()) merged.assetCode = assetCode.trim();
        else delete merged.assetCode;
        return Object.keys(merged).length > 0 ? { odoo: merged } : {};
      })(),
      ...(existing?.model ? { model: existing.model } : {}),
      ...(showAllPorts ? { showAllPorts: true } : {}),
      ...(finalHiddenPorts.length > 0 ? { hiddenPorts: finalHiddenPorts } : {}),
      // Always persist dhcpServer if set (preserves range config when toggling off)
      ...(dhcpServer ? { dhcpServer } : {}),
      ...(powerDrawW != null ? { powerDrawW } : {}),
      ...(powerCapacityW != null && carriesPowerCapacity(deviceType) ? { powerCapacityW } : {}),
      ...(poeBudgetW != null ? { poeBudgetW } : {}),
      ...(poeDrawW != null ? { poeDrawW } : {}),
      ...(voltage ? { voltage } : {}),
      ...(protectionClass ? { protectionClass } : {}),
      ...(thermalBtuh != null ? { thermalBtuh } : {}),
      ...(unitCost != null ? { unitCost } : {}),
      ...(serialNumber.trim() ? { serialNumber: serialNumber.trim() } : {}),
      ...(note.trim() ? { note: note.trim() } : {}),
      ...(isSpare ? { isSpare: true } : {}),
      ...(netzStatus ? { netzStatus } : {}),
      ...(procurementSource ? { procurementSource } : {}),
      ...(heightMm != null ? { heightMm } : {}),
      ...(widthMm != null ? { widthMm } : {}),
      ...(depthMm != null ? { depthMm } : {}),
      ...(weightKg != null ? { weightKg } : {}),
      ...(rackForm ? { rackForm } : {}),
      ...(isCableAccessory ? { isCableAccessory: true } : {}),
      ...(integratedWithCable ? { integratedWithCable: true } : {}),
      ...(isVenueProvided ? { isVenueProvided: true } : {}),
      ...(adapterVisibility !== "default" ? { adapterVisibility } : {}),
      ...(existing?.baseLabel ? { baseLabel: existing.baseLabel } : {}),
      ...(existing?.slots ? { slots: existing.slots } : {}),
      // Width mode isn't on the form; keep whatever the device has (#418).
      ...(existing?.fitWidth ? { fitWidth: true } : {}),
      // Switch-wide settings are edited live in the switch section (SPEC-netzwerk-vlan.md, D).
      ...(existing?.switchConfig ? { switchConfig: existing.switchConfig } : {}),
      ...((() => {
        const trimmed = trimTrailingEmpty(auxiliaryData);
        return trimmed.some((r) => r.text.trim()) ? { auxiliaryData: trimmed } : {};
      })()),
      ...(() => { const t = searchTermsRaw.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 20); return t.length > 0 ? { searchTerms: t } : {}; })(),
    };
    return overrides ? { ...data, ...overrides } : data;
  }, [editingNodeId, ports, label, shortName, useShortName, wrapLabel, hostname, deviceType, manufacturer, modelNumber, referenceUrl, installCable, installNotes, speakerLoad, speakerAcoustics, ampLoad, verteilerSpec, planSymbolSpec, category, color, headerColor, node, showAllPorts, hiddenPorts, dhcpServer, powerDrawW, powerCapacityW, voltage, protectionClass, thermalBtuh, poeBudgetW, poeDrawW, unitCost, serialNumber, note, isSpare, netzStatus, procurementSource, heightMm, widthMm, depthMm, weightKg, rackForm, isCableAccessory, integratedWithCable, isVenueProvided, adapterVisibility, auxiliaryData, searchTermsRaw, knxAddress, daliAddress, busAddress, assetCode, odooLink, customTemplates]);

  const handleSave = useCallback(() => {
    if (!editingNodeId) return;
    const data = buildDeviceData();
    if (!data) return;
    updateDevice(editingNodeId, data);
    setCreatingNodeId(null); // commit the node — close won't undo it
    close();
  }, [editingNodeId, buildDeviceData, updateDevice, setCreatingNodeId, close]);

  // Ctrl+Enter anywhere in the editor → Apply & Close. The confirm dialog nests INSIDE
  // this wrapper, so its own handlers can never beat this capture-phase one; while it is
  // open the shortcut has to stand down, or the editor saves and unmounts underneath it
  // and the stashed instance update is dropped without ever running. (window.confirm()
  // got this for free by blocking the page — #328.)
  const onCtrlEnter = useCallback((e: React.KeyboardEvent) => {
    if (pendingInstanceUpdate || confirmDiscard) return;
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      e.stopPropagation();
      handleSave();
    }
  }, [handleSave, pendingInstanceUpdate, confirmDiscard]);

  // What a template-family save should record as the header color. `savedHeaderColor` is
  // whatever the object being written already carried, so updating a template that owns a
  // color never silently erases it (#354).
  const headerColorCapture = useCallback(
    (savedHeaderColor: string | undefined): HeaderColorCapture => ({
      deviceHeaderColor: headerColor,
      edited: headerColorEdited,
      savedHeaderColor,
      projectDefault: projectHeaderColor,
      appDefault: appHeaderColor,
    }),
    [headerColor, headerColorEdited, projectHeaderColor, appHeaderColor],
  );

  // Shared builder for the "save as template", "update template" and "fork built-in" flows.
  // `overrides` carries the id (always) and, for updates/forks, version + a renamed label.
  // The object itself is assembled by the pure builder in deviceTemplateBuild.ts.
  const buildTemplateFromForm = useCallback(
    (overrides: Partial<DeviceTemplate> & Pick<DeviceTemplate, "id">): DeviceTemplate => {
      // The editor has no fields for a terminal block's data (Aufbauplan); it rides along.
      const klemme = node?.data.templateId ? getTemplateById(node.data.templateId, customTemplates)?.klemme : undefined;
      return buildDeviceTemplate(
        {
          ports,
          label,
          shortName,
          deviceType,
          color,
          headerColor: headerColorCapture(
            node?.data.templateId
              ? getTemplateById(node.data.templateId, customTemplates)?.headerColor
              : undefined,
          ),
          category,
          manufacturer,
          modelNumber,
          referenceUrl,
          installCable,
          installNotes,
          speakerLoad,
          speakerAcoustics,
          ampLoad,
          verteiler: verteilerSpec,
          planSymbol: planSymbolSpec,
          hostname,
          powerDrawW,
          powerCapacityW,
          voltage,
          protectionClass,
          thermalBtuh,
          poeBudgetW,
          poeDrawW,
          unitCost,
          heightMm,
          widthMm,
          depthMm,
          weightKg,
          rackForm,
          isVenueProvided,
          auxiliaryData,
          searchTermsRaw,
          existing: node?.data,
        },
        { ...(klemme ? { klemme } : {}), ...overrides },
      );
    },
    [ports, label, shortName, hostname, node, customTemplates, powerDrawW, powerCapacityW, voltage, protectionClass, thermalBtuh, poeBudgetW, poeDrawW, unitCost, heightMm, widthMm, depthMm, weightKg, rackForm, isVenueProvided, deviceType, color, headerColorCapture, manufacturer, modelNumber, referenceUrl, installCable, installNotes, speakerLoad, speakerAcoustics, ampLoad, verteilerSpec, planSymbolSpec, category, auxiliaryData, searchTermsRaw],
  );

  const handleSaveAsTemplate = useCallback(() => {
    const newTemplate = buildTemplateFromForm({ id: `custom-${Date.now()}` });
    addCustomTemplate(newTemplate);

    // Re-identify the on-canvas device as an instance of the new user template so
    // reports keyed on device identity (pack list / BOQ derive the name from
    // `model ?? baseLabel ?? label`) immediately reflect the template name instead
    // of the original library device's. Mirrors a freshly-placed template instance
    // (see `addDevice`), which is why the delete-and-re-add workaround shows the
    // correct name. (#137)
    if (editingNodeId) {
      patchDeviceData(editingNodeId, templateIdentityPatch(newTemplate));
    }
  }, [addCustomTemplate, buildTemplateFromForm, patchDeviceData, editingNodeId]);

  // Overwrite the stored user template with the edited definition and push the change out
  // to every other instance of it on the current schematic. Bumping the version keeps the
  // edited device itself off the drift banner and marks the propagated instances current. (#127)
  const handleUpdateUserTemplate = useCallback(() => {
    const templateId = node?.data.templateId;
    if (!templateId || !editingNodeId) return;
    const prev = customTemplates.find((t) => t.id === templateId);
    const nextVersion = (prev?.version ?? 0) + 1;
    const template = buildTemplateFromForm({ id: templateId, version: nextVersion });

    const others = nodes.filter(
      (n) => n.type === "device" && (n.data as DeviceData).templateId === templateId && n.id !== editingNodeId,
    ).length;

    const apply = () => {
      updateCustomTemplate(templateId, template);
      // Persist the edited device with the bumped version so it doesn't read as drifted.
      const data = buildDeviceData({ templateVersion: nextVersion });
      if (data) updateDevice(editingNodeId, data);
      setCreatingNodeId(null);
      if (others > 0) {
        const { updated } = propagateTemplateToInstances(templateId, template, editingNodeId);
        if (updated > 0)
          addToast(
            updated === 1
              ? t("Updated 1 other instance on this schematic")
              : t("Updated {n} other instances on this schematic", { n: updated }),
            "success",
          );
      }
      close();
    };

    if (others > 0) {
      setPendingInstanceUpdate({
        message:
          others === 1
            ? t("Update 1 other instance of this device on the current schematic?")
            : t("Update {n} other instances of this device on the current schematic?", { n: others }),
        run: apply,
      });
      return;
    }
    apply();
  }, [node, editingNodeId, customTemplates, buildTemplateFromForm, nodes, updateCustomTemplate, buildDeviceData, updateDevice, setCreatingNodeId, propagateTemplateToInstances, addToast, close]);

  // Built-in device: fork it into a "(Custom)" user template, re-point the edited device at
  // the fork, and propagate to the other built-in instances on the schematic. (#127)
  const handleForkBuiltInToCustom = useCallback(() => {
    const builtInId = node?.data.templateId;
    if (!builtInId || !editingNodeId) return;
    const newId = `custom-${Date.now()}`;
    const forkLabel = `${label.trim() || "Custom Device"} (Custom)`;

    const others = nodes.filter(
      (n) => n.type === "device" && (n.data as DeviceData).templateId === builtInId && n.id !== editingNodeId,
    ).length;

    const apply = () => {
      const template = buildTemplateFromForm({ id: newId, version: 1, label: forkLabel });
      addCustomTemplate(template);
      // Re-point the edited device at the fork (keeping its instance-level fields).
      const data = buildDeviceData({ templateId: newId, templateVersion: 1 });
      if (data) updateDevice(editingNodeId, data);
      setCreatingNodeId(null);
      if (others > 0) {
        const { updated } = propagateTemplateToInstances(builtInId, template, editingNodeId);
        addToast(
          updated === 0
            ? t('Created "{name}"', { name: forkLabel })
            : updated === 1
              ? t('Created "{name}" and updated 1 other instance', { name: forkLabel })
              : t('Created "{name}" and updated {n} other instances', { name: forkLabel, n: updated }),
          "success",
        );
      } else {
        addToast(t('Created "{name}"', { name: forkLabel }), "success");
      }
      close();
    };

    if (others > 0) {
      setPendingInstanceUpdate({
        message:
          others === 1
            ? t('Create a "(Custom)" user template and update 1 other instance on the current schematic?')
            : t('Create a "(Custom)" user template and update {n} other instances on the current schematic?', { n: others }),
        run: apply,
      });
      return;
    }
    apply();
  }, [node, editingNodeId, label, nodes, buildTemplateFromForm, addCustomTemplate, buildDeviceData, updateDevice, setCreatingNodeId, propagateTemplateToInstances, addToast, close]);

  const handleSubmitToCommunity = useCallback(async () => {
    // A card installed in one of this device's slots is not part of the hardware being
    // submitted: its ports stay out of the chassis' port list (the library card carries them).
    const cardPortIds = slotOwnedPortIds(node?.data.slots);
    const finalPorts: Port[] = ports
      .filter((p) => p.label.trim() && !cardPortIds.has(p.id))
      .map((p, i) => ({
        ...p,
        id: `tpl-${i}`,
        label: p.label.trim(),
      }));

    const existing = node?.data;
    const slotDefs = installedSlotsToDefinitions(existing?.slots, { keepCard: () => false });
    // A modular frame whose only ports come from its cards is still a valid submission — its
    // slots are the point. A device with neither has nothing to submit; say so (it used to
    // just do nothing).
    if (finalPorts.length === 0 && slotDefs.length === 0) {
      addToast(t("Add at least one port or expansion slot before submitting this device"), "info");
      return;
    }

    let dt = deviceType.trim() || "custom";
    if (dt.startsWith("custom-")) dt = "";

    const trimmedAux = trimTrailingEmpty(auxiliaryData);

    const draftData: Record<string, unknown> = {
      label: label.trim() || "Custom Device",
      ...(shortName.trim() ? { shortName: shortName.trim() } : {}),
      deviceType: dt,
      ports: finalPorts,
      ...(color ? { color } : {}),
      ...(headerColor ? { headerColor } : {}),
      ...(manufacturer.trim() ? { manufacturer: manufacturer.trim() } : {}),
      ...(modelNumber.trim() ? { modelNumber: modelNumber.trim() } : {}),
      ...(referenceUrl.trim() ? { referenceUrl: referenceUrl.trim() } : {}),
      ...(installCable.trim() ? { installCable: installCable.trim() } : {}),
      ...(installNotes.trim() ? { installNotes: installNotes.trim() } : {}),
      ...(speakerLoad ? { speakerLoad } : {}),
      ...(speakerAcoustics ? { speakerAcoustics } : {}),
      ...(ampLoad ? { ampLoad } : {}),
      ...(verteilerSpec ? { verteiler: verteilerSpec } : {}),
      ...(planSymbolSpec ? { planSymbol: planSymbolSpec } : {}),
      ...(category.trim() ? { category: category.trim() } : {}),
      // The API takes slot definitions ({ id, label, slotFamily }), not this device's installed
      // slots ({ slotId, portIds, … }) — sending those failed with "slots[0].id must be a
      // string" (#427). Only the chassis' own slots, and no default cards: the card you fitted
      // is your configuration, not what the hardware ships with.
      ...(slotDefs.length > 0 ? { slots: slotDefs } : {}),
      ...(existing?.slotFamily ? { slotFamily: existing.slotFamily } : {}),
      ...(hostname.trim() ? { hostname: hostname.trim() } : {}),
      ...(powerDrawW != null ? { powerDrawW } : {}),
      ...(powerCapacityW != null && carriesPowerCapacity(dt) ? { powerCapacityW } : {}),
      ...(voltage ? { voltage } : {}),
      ...(protectionClass ? { protectionClass } : {}),
      ...(thermalBtuh != null ? { thermalBtuh } : {}),
      ...(poeBudgetW != null ? { poeBudgetW } : {}),
      ...(poeDrawW != null ? { poeDrawW } : {}),
      ...(unitCost != null ? { unitCost } : {}),
      ...(heightMm != null ? { heightMm } : {}),
      ...(widthMm != null ? { widthMm } : {}),
      ...(depthMm != null ? { depthMm } : {}),
      ...(weightKg != null ? { weightKg } : {}),
      ...(rackForm ? { rackForm } : {}),
      ...(isVenueProvided ? { isVenueProvided: true } : {}),
      ...(trimmedAux.some((r) => r.text.trim()) ? { auxiliaryData: trimmedAux } : {}),
      ...(() => { const t = searchTermsRaw.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 20); return t.length > 0 ? { searchTerms: t } : {}; })(),
    };

    const devicesUrl = import.meta.env.VITE_DEVICES_URL ?? "https://devices.easyschematic.live";

    const user = await checkSession();
    if (!user) {
      // Save to localStorage and show login dialog
      localStorage.setItem("easyschematic-pending-submission", JSON.stringify({
        data: draftData,
        timestamp: Date.now(),
      }));
      setShowLoginDialog(true);
      return;
    }

    try {
      const draftId = await createDraft(draftData);
      let url = `${devicesUrl}/#/submit?draft=${draftId}`;
      try {
        const authToken = await createHandoff();
        url += `&auth=${authToken}`;
      } catch { /* cookie domain should handle it */ }
      window.open(url, "_blank");
    } catch (e) {
      console.error("Failed to create draft:", e);
    }
  }, [ports, label, shortName, deviceType, color, headerColor, node, hostname, poeBudgetW, poeDrawW, unitCost, manufacturer, modelNumber, referenceUrl, installCable, installNotes, speakerLoad, speakerAcoustics, ampLoad, verteilerSpec, planSymbolSpec, category, powerDrawW, powerCapacityW, voltage, protectionClass, thermalBtuh, heightMm, widthMm, depthMm, weightKg, rackForm, isVenueProvided, auxiliaryData, searchTermsRaw, addToast]);

  const handleSaveAsPreset = useCallback(() => {
    if (!editingNodeId || !node?.data.templateId) return;
    const templateId = node.data.templateId;

    setTemplatePreset(templateId, buildTemplatePreset({
      ports,
      hiddenPorts,
      color,
      headerColor: headerColorCapture(templatePresets[templateId]?.headerColor),
    }));

    // Also apply changes to current device
    handleSave();
  }, [editingNodeId, node, ports, hiddenPorts, color, headerColorCapture, templatePresets, setTemplatePreset, handleSave]);

  const handleRevertToTemplate = useCallback(() => {
    if (!node) return;
    const templateId = node.data.templateId;
    const tpl = templateId
      ? getTemplateById(templateId, customTemplates)
      : undefined;
    if (!tpl) return;

    // Reuse the device-side port id for any template port that still matches an
    // existing port (by templatePortId, else label), so connections to surviving
    // ports stay attached — edges reference device-side handles, and adopting the
    // template's ids wholesale would orphan every connection. Ports the template no
    // longer has are dropped along with their edges (revert is a reset to template).
    const existingPorts = node.data.ports ?? [];
    const usedDeviceIds = new Set<string>();
    const matchDeviceId = (tp: { id: string; label: string }): string | undefined => {
      const byId = existingPorts.find((dp) => dp.templatePortId === tp.id && !usedDeviceIds.has(dp.id));
      if (byId) return byId.id;
      const byLabel = existingPorts.find((dp) => !dp.templatePortId && dp.label === tp.label && !usedDeviceIds.has(dp.id));
      return byLabel?.id;
    };
    // A revert replaces the whole form, not just ports; earlier steps would restore a
    // half-reverted mix, so it starts a fresh history (#412).
    historyRef.current = emptyHistory();
    setPorts(tpl.ports.map((p) => {
      const deviceId = matchDeviceId(p);
      if (deviceId) usedDeviceIds.add(deviceId);
      return {
        id: deviceId ?? p.id,
        templatePortId: p.id,
        label: p.label,
        signalType: p.signalType,
        direction: p.direction,
        section: p.section,
        connectorType: p.connectorType,
        gender: p.gender,
        networkConfig: p.networkConfig ? { ...p.networkConfig } : undefined,
        capabilities: p.capabilities ? { ...p.capabilities } : undefined,
        multiConnect: p.multiConnect,
        directAttach: p.directAttach,
        notes: p.notes,
        poeDrawW: p.poeDrawW,
        poeUnbekannt: p.poeUnbekannt,
        danteNetz: p.danteNetz,
        usbcPowerSourceW: p.usbcPowerSourceW,
        usbcPowerDrawW: p.usbcPowerDrawW,
        linkSpeed: p.linkSpeed,
        flipped: p.flipped,
        exclusiveGroup: p.exclusiveGroup,
        addressable: p.addressable,
      };
    }));
    setHiddenPorts([]);
    setColor(tpl.color);
    // Header color too (#382): drop whatever was picked on this device and take what a freshly
    // placed one would get. Clearing the edited flag means a later save treats it as inherited.
    setHeaderColor(headerColorAfterRevert("template", {
      presetHeaderColor: undefined,
      templateHeaderColor: tpl.headerColor,
      projectDefault: projectHeaderColor,
      appDefault: appHeaderColor,
    }));
    setHeaderColorEdited(false);

    // For user templates, also revert all editable metadata fields
    if (customTemplates.some((t) => t.id === templateId)) {
      setLabel(tpl.label ?? "");
      setShortName(tpl.shortName ?? "");
      setManufacturer(tpl.manufacturer ?? "");
      setModelNumber(tpl.modelNumber ?? "");
      setReferenceUrl(tpl.referenceUrl ?? "");
      setInstallCable(tpl.installCable ?? "");
      setInstallNotes(tpl.installNotes ?? "");
      setSpeakerLoad(tpl.speakerLoad);
      setSpeakerAcoustics(tpl.speakerAcoustics);
      setAmpLoad(tpl.ampLoad);
      setVerteilerSpec(tpl.verteiler);
      setPlanShape(tpl.planSymbol?.shape ?? "");
      setPlanColor(tpl.planSymbol?.color ?? "");
      setPlanGlyph(tpl.planSymbol?.glyph ?? "");
      setPlanImage(tpl.planSymbol?.imageSrc ?? "");
      setPlanOutline(tpl.planSymbol?.outlineColor ?? "");
      setPlanOutlineWidth(tpl.planSymbol?.outlineWidthMm === undefined ? "" : String(tpl.planSymbol.outlineWidthMm));
      setPlanCad(planCadOf(tpl.planSymbol));
      setCategory(tpl.category ?? "");
      setHostname(tpl.hostname ?? "");
      setPowerDrawW(tpl.powerDrawW);
      setPowerCapacityW(tpl.powerCapacityW);
      setVoltage(tpl.voltage);
      setProtectionClass(tpl.protectionClass);
      setThermalBtuh(tpl.thermalBtuh);
      setPoeBudgetW(tpl.poeBudgetW);
      setPoeDrawW(tpl.poeDrawW);
      setUnitCost(tpl.unitCost);
      setHeightMm(tpl.heightMm);
      setWidthMm(tpl.widthMm);
      setDepthMm(tpl.depthMm);
      setWeightKg(tpl.weightKg);
      setRackForm(tpl.rackForm);
      setIsVenueProvided(tpl.isVenueProvided ?? false);
      setAuxiliaryData(normalizeAuxRows(tpl.auxiliaryData));
      setSearchTermsRaw((tpl.searchTerms ?? []).join(", "));
    }
  }, [node, customTemplates, projectHeaderColor, appHeaderColor]);

  const handleRevertToPreset = useCallback(() => {
    if (!node?.data.templateId) return;
    const preset = templatePresets[node.data.templateId];
    if (!preset) return;

    historyRef.current = emptyHistory(); // see handleRevertToTemplate (#412)
    setPorts(preset.ports.map((p) => ({
      id: p.id,
      label: p.label,
      signalType: p.signalType,
      direction: p.direction,
      section: p.section,
      connectorType: p.connectorType,
      gender: p.gender,
      networkConfig: p.networkConfig ? { ...p.networkConfig } : undefined,
      capabilities: p.capabilities ? { ...p.capabilities } : undefined,
      directAttach: p.directAttach,
      notes: p.notes,
      poeDrawW: p.poeDrawW,
      poeUnbekannt: p.poeUnbekannt,
      danteNetz: p.danteNetz,
      usbcPowerSourceW: p.usbcPowerSourceW,
      usbcPowerDrawW: p.usbcPowerDrawW,
      linkSpeed: p.linkSpeed,
      flipped: p.flipped,
      exclusiveGroup: p.exclusiveGroup,
      addressable: p.addressable,
    })));
    setHiddenPorts(preset.hiddenPorts ?? []);
    setColor(preset.color);
    setHeaderColor(headerColorAfterRevert("preset", {
      presetHeaderColor: preset.headerColor,
      templateHeaderColor: getTemplateById(node.data.templateId, customTemplates)?.headerColor,
      projectDefault: projectHeaderColor,
      appDefault: appHeaderColor,
    }));
    setHeaderColorEdited(false);
  }, [node, templatePresets, customTemplates, projectHeaderColor, appHeaderColor]);

  // Structural port edits record the list from before the change on the editor's own
  // undo stack (#412); per-field edits (updatePort) deliberately don't.
  const recordPortsChange = () => {
    historyRef.current = recordEntry(historyRef.current, { kind: "ports", ports });
  };

  const addPort = (direction: PortDirection) => {
    recordPortsChange();
    setPorts([...ports, newPortDraft(direction)]);
  };

  const removePort = (id: string) => {
    if (!ports.some((p) => p.id === id)) return;
    recordPortsChange();
    setPorts(ports.filter((p) => p.id !== id));
  };

  // Duplicate a port row, copying every property and inserting the clone right
  // after the original. The clone gets a fresh draft id (so it saves as a new
  // port) and a uniquified name derived from the source (e.g. "Input 1" → "Input 2").
  const duplicatePort = (id: string) => {
    if (!ports.some((p) => p.id === id)) return;
    recordPortsChange();
    setPorts((prev) => {
      const idx = prev.findIndex((p) => p.id === id);
      if (idx === -1) return prev;
      const orig = prev[idx];
      const clone: PortDraft = {
        ...orig,
        id: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        label: duplicatePortLabel(orig.label, prev.map((p) => p.label)),
        // Deep-copy nested objects so editing the clone can't mutate the original.
        networkConfig: orig.networkConfig ? { ...orig.networkConfig } : undefined,
        capabilities: orig.capabilities ? { ...orig.capabilities } : undefined,
      };
      const next = [...prev];
      next.splice(idx + 1, 0, clone);
      return next;
    });
  };

  // Functional: a "+ New … type" pick lands after the create dialog closes.
  const updatePort = (id: string, updates: Partial<PortDraft>) => {
    setPorts((ps) => ps.map((p) => (p.id === id ? { ...p, ...updates } : p)));
  };

  const bulkAddPorts = (spec: BulkPortSpec) => {
    // Cap at the API's port limit so a typo'd range can't build a device the library rejects.
    const count = Math.min(Math.floor(spec.count), Math.max(0, MAX_PORTS - ports.length));
    if (count < 1) return;
    const stamp = Date.now();
    const newPorts = buildBulkPorts({ ...spec, start: Math.floor(spec.start), count }, (i) => `draft-${stamp}-${Math.random().toString(36).slice(2, 6)}-${i}`);
    recordPortsChange();
    setPorts([...ports, ...newPorts]);
  };

  // Drag-and-drop: move a port to a new position/section. A drop back where it started
  // isn't a change and doesn't take an undo step.
  const handleDragEnd = useCallback(() => {
    if (draggedPortId && dropTarget) {
      const next = movePortInList(ports, draggedPortId, dropTarget.direction, dropTarget.index);
      if (!samePortStructure(ports, next)) {
        historyRef.current = recordEntry(historyRef.current, { kind: "ports", ports });
        setPorts(next);
      }
    }
    setDraggedPortId(null);
    setDropTarget(null);
  }, [draggedPortId, dropTarget, ports]);

  // Snapshot of the store-side state an expansion-slot edit touches. Slot edits write to
  // the store straight away (they always have), so their undo step restores it there.
  const captureSlotState = useCallback((): DeviceSlotSnapshot | null => {
    if (!editingNodeId) return null;
    const s = useSchematicStore.getState();
    const n = s.nodes.find((x) => x.id === editingNodeId && x.type === "device") as DeviceNode | undefined;
    if (!n) return null;
    return { slots: n.data.slots, ports: n.data.ports, edges: edgesTouching(s.edges, editingNodeId) };
  }, [editingNodeId]);

  const recordSlotChange = useCallback(() => {
    const snap = captureSlotState();
    if (snap) historyRef.current = recordEntry(historyRef.current, { kind: "slots", ...snap });
  }, [captureSlotState]);

  // Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y inside the editor (#412).
  const applyHistoryStep = (direction: "undo" | "redo") => {
    const capture = (entry: EditorHistoryEntry): EditorHistoryEntry => {
      if (entry.kind === "ports") return { kind: "ports", ports };
      const snap = captureSlotState();
      return snap ? { kind: "slots", ...snap } : entry;
    };
    const step = direction === "undo"
      ? undoStep(historyRef.current, capture)
      : redoStep(historyRef.current, capture);
    if (!step) return;
    historyRef.current = step.history;
    const r = step.restore;
    if (r.kind === "ports") {
      setPorts(restorePortStructure(r.ports, ports));
    } else if (editingNodeId) {
      restoreDeviceSlotState(editingNodeId, {
        slots: restoreSlotStructure(r.slots, captureSlotState()?.slots),
        ports: r.ports,
        edges: r.edges,
      });
    }
  };

  // Current form values, in the same shape `deviceEditorFields` loads them in (#413).
  const currentFields = (): DeviceEditorFields => ({
    label, shortName, useShortName, wrapLabel, hostname, deviceType, manufacturer, modelNumber,
    referenceUrl, category, color, headerColor, showAllPorts, dhcpServer, powerDrawW,
    powerCapacityW, voltage, thermalBtuh, poeBudgetW, poeDrawW, unitCost, serialNumber, note,
    isSpare, netzStatus, procurementSource, heightMm, widthMm, depthMm, weightKg, rackForm,
    isCableAccessory, integratedWithCable, isVenueProvided, adapterVisibility, auxiliaryData,
    searchTermsRaw,
    installCable, installNotes, speakerLoad, speakerAcoustics, ampLoad, planShape, planColor, planGlyph, planImage,
    planLibraryId, planOutline, planOutlineWidth, planCad, knxAddress, daliAddress, busAddress, odooLink,
    assetCode, protectionClass, verteiler: verteilerSpec,
  });

  // Cancel, ×, Esc and a click outside all come through here: they close straight away
  // when nothing has changed, and ask first when closing would throw edits away (#413).
  const requestClose = () => {
    const fields = baselineFieldsRef.current;
    const portsBase = baselinePortsRef.current;
    const dirty = !!fields && !!portsBase && isDeviceEditorDirty(
      { fields, ports: portsBase },
      { fields: currentFields(), ports: { ports, hiddenPorts } },
    );
    if (dirty) setConfirmDiscard(true);
    else close();
  };

  // Editor keys: Esc, and Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z, Ctrl/Cmd+Y. Listened for on the
  // window in the capture phase — with nothing focused the key's target is <body>, which
  // no handler inside the dialog would ever see but the canvas undo shortcut would.
  const handleShortcut = (shortcut: EditorShortcut, e: KeyboardEvent) => {
    const el = e.target instanceof Element ? e.target : null;
    const editor = wrapperRef.current;
    // The key belongs to the editor only when its nearest marked layer is the editor
    // itself — a dialog stacked on top (discard / instance prompts, card creator, template
    // sync, face-plate editor, the custom-type dialog, …) handles its own keys. A target in
    // no layer (body, or the canvas device just double-clicked) is the editor's unless one
    // of those dialogs is open. No editor rendered → nothing is ours.
    const nestedOpen = !!typeDialogRequest || !!editor?.querySelector(EDITOR_LAYER_SELECTOR);
    if (!ownsEditorKey({ editor, targetLayer: el?.closest(EDITOR_LAYER_SELECTOR) ?? null, nestedOpen })) return;
    if (shortcut === "close") {
      if (saveMenuOpen) return; // the split-button menu closes itself on Esc
      e.preventDefault();
      e.stopPropagation();
      if (auxFieldMenuIdx !== null) setAuxFieldMenuIdx(null);
      else requestClose();
      return;
    }
    // Typing undo stays with the field (the canvas shortcut skips text fields too).
    if (isTextEditingTarget(el)) return;
    e.preventDefault();
    e.stopPropagation();
    applyHistoryStep(shortcut);
  };
  const shortcutRef = useRef(handleShortcut);
  useEffect(() => {
    shortcutRef.current = handleShortcut;
  });
  useEffect(() => {
    if (!deviceSessionId) return;
    const onKey = (e: KeyboardEvent) => {
      const shortcut = editorShortcut(e);
      if (shortcut) shortcutRef.current(shortcut, e);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [deviceSessionId]);

  // Opening by double-click leaves focus on the device on the canvas, behind the dialog.
  // Pull it into the editor so the first Esc / Ctrl+Z lands here — but only from outside
  // the editor, never out of a field or a dialog already open over it.
  useEffect(() => {
    if (!deviceSessionId) return;
    const editor = wrapperRef.current;
    const active = document.activeElement;
    if (!editor || (active && editor.contains(active))) return;
    if (active instanceof Element && active.closest(EDITOR_LAYER_SELECTOR)) return;
    panelRef.current?.focus({ preventScroll: true });
  }, [deviceSessionId]);

  // Dirty detection: compare current editor state against the effective default
  // (preset if one exists, otherwise raw template)
  // Must be above the early return to satisfy rules of hooks.
  const templateId = node?.data.templateId;
  const { dirtyVsPreset, dirtyVsTemplate } = useMemo(() => {
    if (!templateId) return { dirtyVsPreset: false, dirtyVsTemplate: false };

    // getTemplateById reads the module-level community-library cache, so this memo
    // must recompute when the library finishes loading, not just when props change.
    void templatesLoaded;
    const tpl = getTemplateById(templateId, customTemplates);
    const preset = templatePresets[templateId];

    const portsMatch = editorPortsMatch;

    const isUserTemplate = customTemplates.some((t) => t.id === templateId);

    // Placement stamps the resolved default header color onto every device (#354), so the
    // header color only counts as a change when it differs from what a revert would restore.
    const headerColorSources = {
      presetHeaderColor: preset?.headerColor,
      templateHeaderColor: tpl?.headerColor,
      projectDefault: projectHeaderColor,
      appDefault: appHeaderColor,
    };
    const ownHeaderColor = normalizeHeaderColor(headerColor);

    const dirtyVsTemplate = !!tpl && (
      !portsMatch(ports, tpl.ports) ||
      hiddenPorts.length > 0 ||
      (color ?? undefined) !== (tpl.color ?? undefined) ||
      ownHeaderColor !== headerColorAfterRevert("template", headerColorSources) ||
      // For user templates, also check all editable metadata fields
      (isUserTemplate && (
        label !== (tpl.label ?? "") ||
        (manufacturer ?? "") !== (tpl.manufacturer ?? "") ||
        (modelNumber ?? "") !== (tpl.modelNumber ?? "") ||
        (referenceUrl ?? "") !== (tpl.referenceUrl ?? "") ||
        JSON.stringify(speakerLoad ?? null) !== JSON.stringify(tpl.speakerLoad ?? null) ||
        JSON.stringify(speakerAcoustics ?? null) !== JSON.stringify(tpl.speakerAcoustics ?? null) ||
        JSON.stringify(ampLoad ?? null) !== JSON.stringify(tpl.ampLoad ?? null) ||
        JSON.stringify(verteilerSpec ?? null) !== JSON.stringify(tpl.verteiler ?? null) ||
        (category ?? "") !== (tpl.category ?? "") ||
        (hostname ?? "") !== (tpl.hostname ?? "") ||
        powerDrawW !== tpl.powerDrawW ||
        powerCapacityW !== tpl.powerCapacityW ||
        (voltage ?? undefined) !== (tpl.voltage ?? undefined) ||
        thermalBtuh !== tpl.thermalBtuh ||
        poeBudgetW !== tpl.poeBudgetW ||
        poeDrawW !== tpl.poeDrawW ||
        unitCost !== tpl.unitCost ||
        heightMm !== tpl.heightMm ||
        widthMm !== tpl.widthMm ||
        depthMm !== tpl.depthMm ||
        weightKg !== tpl.weightKg ||
        (rackForm ?? undefined) !== (tpl.rackForm ?? undefined) ||
        isVenueProvided !== (tpl.isVenueProvided ?? false)
      ))
    );

    const dirtyVsPreset = !!preset && (
      !portsMatch(ports, preset.ports) ||
      JSON.stringify([...hiddenPorts].sort()) !== JSON.stringify([...(preset.hiddenPorts ?? [])].sort()) ||
      (color ?? undefined) !== (preset.color ?? undefined) ||
      ownHeaderColor !== headerColorAfterRevert("preset", headerColorSources)
    );

    return { dirtyVsPreset, dirtyVsTemplate };
  }, [templateId, ports, hiddenPorts, color, headerColor, projectHeaderColor, appHeaderColor, templatePresets, customTemplates, label, manufacturer, modelNumber, referenceUrl, speakerLoad, speakerAcoustics, ampLoad, verteilerSpec, category, hostname, powerDrawW, powerCapacityW, voltage, thermalBtuh, poeBudgetW, poeDrawW, unitCost, heightMm, widthMm, depthMm, weightKg, rackForm, isVenueProvided, templatesLoaded]);

  if (!editingNodeId || !node) return null;

  const drift = getTemplateDrift(node.data, customTemplates);
  const hasPreset = !!(templateId && templatePresets[templateId]);
  const saveActionHandlers: Record<SaveActionId, () => void> = {
    "save-user-template": handleSaveAsTemplate,
    "submit-community": handleSubmitToCommunity,
    "update-user-template": handleUpdateUserTemplate,
    "update-as-custom": handleForkBuiltInToCustom,
    "save-preset": handleSaveAsPreset,
    "revert-preset": handleRevertToPreset,
    "revert-template": handleRevertToTemplate,
  };
  const [primarySaveAction, ...menuSaveActions] = visibleSaveActions({
    templateId,
    isUserTemplate: customTemplates.some((t) => t.id === templateId),
    hasLabeledPort: ports.some((p) => p.label.trim().length > 0),
    hasPreset,
    dirtyVsPreset,
    dirtyVsTemplate,
  });
  const inputs = ports.filter((p) => p.direction === "input");
  const outputs = ports.filter((p) => p.direction === "output");
  const bidir = ports.filter((p) => p.direction === "bidirectional");
  const passthroughPorts = ports.filter((p) => p.direction === "passthrough");

  return (
    <div data-editor-layer className="fixed inset-0 z-50 flex items-center justify-center bg-black/30" ref={wrapperRef} onMouseDown={(e) => { if (e.target === e.currentTarget && !saveMenuOpen) requestClose(); }} onKeyDownCapture={onCtrlEnter}>
      <div
        ref={panelRef}
        tabIndex={-1}
        className="bg-[var(--color-bg)] border border-[var(--color-border)] rounded-lg shadow-2xl w-[760px] max-w-[92vw] max-h-[85vh] flex flex-col outline-none"
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-[var(--color-border)] flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[var(--color-text-heading)]">{t("Device Properties")}</h2>
          <button
            onClick={requestClose}
            className="text-[var(--color-text-muted)] hover:text-[var(--color-text-heading)] text-lg leading-none cursor-pointer"
          >
            &times;
          </button>
        </div>

        {/* Template-drift notice */}
        {drift && (
          <div className="px-4 py-2 border-b border-[var(--color-border)] bg-blue-50 dark:bg-blue-900/20 flex items-center justify-between gap-2">
            <span className="text-xs text-blue-900 dark:text-blue-200">
              {t("Template updated — v{from} → v{to} available", {
                from: drift.deviceVersion,
                to: drift.currentVersion,
              })}
            </span>
            <button
              onClick={() => setShowSyncDialog(true)}
              className="px-2.5 py-1 text-xs rounded bg-blue-600 text-white hover:bg-blue-700 transition-colors cursor-pointer"
            >
              {t("Update")}
            </button>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("Device Name")}>
              <input
                className="w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-2 py-1.5 text-xs text-[var(--color-text-heading)] outline-none focus:border-blue-500"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder={t("e.g. Camera 1")}
              />
              {node.data.model && label.trim() !== node.data.model && (
                <div className="text-[10px] text-[var(--color-text-muted)] mt-0.5">
                  {t("Template: {name}", { name: node.data.model })}
                </div>
              )}
            </Field>
            <Field label={t("Short Name")}>
              <input
                className="w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-2 py-1.5 text-xs text-[var(--color-text-heading)] outline-none focus:border-blue-500"
                value={shortName}
                onChange={(e) => setShortName(e.target.value)}
                placeholder={t("e.g. HDC-5500")}
              />
            </Field>
            <div className="col-span-2 flex flex-wrap gap-x-4 gap-y-1 -mt-1">
              {(() => {
                const hasCompact = !!(shortName.trim() || modelNumber.trim());
                const fallbackLabel = !shortName.trim() && modelNumber.trim()
                  ? t(' — falls back to model number "{model}"', { model: modelNumber.trim() })
                  : "";
                return (
                  <label
                    className={`flex items-center gap-1.5 text-[11px] ${hasCompact ? "text-[var(--color-text)] cursor-pointer" : "text-[var(--color-text-muted)] opacity-60 cursor-not-allowed"}`}
                    title={hasCompact
                      ? t("Use the short name on this device{fallback}. Leave unchecked to inherit the schematic-wide default.", { fallback: fallbackLabel })
                      : t("Set a Short Name (or Model Number) above to enable this toggle.")}
                  >
                    <input
                      type="checkbox"
                      disabled={!hasCompact}
                      checked={useShortName === true}
                      ref={(el) => { if (el) el.indeterminate = useShortName === undefined; }}
                      onChange={(e) => setUseShortName(e.target.checked ? true : (useShortName === undefined ? false : undefined))}
                    />
                    {t("Use short name")} {useShortName === undefined && hasCompact && <span className="text-[var(--color-text-muted)]">{t("(inherit)")}</span>}
                  </label>
                );
              })()}
              <label
                className="flex items-center gap-1.5 text-[11px] text-[var(--color-text)] cursor-pointer"
                title={wrapLabel === undefined
                  ? t("Inheriting the schematic-wide default (currently {state}). Click to set this device explicitly.", { state: wrapDeviceLabels ? t("on") : t("off") })
                  : t("Wrap the device label across two lines on this device. Uncheck twice to go back to inheriting the schematic-wide default.")}
              >
                {/* Shows the *effective* state, so an inherited "on" reads as ticked rather than as an
                    indeterminate dash that looks switched off. The "(inherit)" hint carries the distinction. */}
                <input
                  type="checkbox"
                  checked={wrapLabel ?? wrapDeviceLabels}
                  onChange={(e) => setWrapLabelState(e.target.checked ? true : (wrapLabel === undefined ? false : undefined))}
                />
                {t("Wrap label")} {wrapLabel === undefined && <span className="text-[var(--color-text-muted)]">{t("(inherit)")}</span>}
              </label>
            </div>
            <Field label={t("Device Type")}>
              <DeviceTypeField
                value={deviceType}
                onChange={(type, cat) => {
                  setDeviceType(type);
                  if (cat && cat !== "Other") setCategory((c) => c || cat);
                }}
              />
            </Field>
            <Field label={t("Manufacturer")}>
              <input
                className="w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-2 py-1.5 text-xs text-[var(--color-text-heading)] outline-none focus:border-blue-500"
                value={manufacturer}
                onChange={(e) => setManufacturer(e.target.value)}
                placeholder={t("e.g. Sony")}
              />
            </Field>
            <Field label={t("Model Number")}>
              <input
                className="w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-2 py-1.5 text-xs text-[var(--color-text-heading)] outline-none focus:border-blue-500"
                value={modelNumber}
                onChange={(e) => setModelNumber(e.target.value)}
                placeholder={t("e.g. FX9")}
              />
            </Field>
            <Field label={t("Category")}>
              <input
                className="w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-2 py-1.5 text-xs text-[var(--color-text-heading)] outline-none focus:border-blue-500"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder={t("e.g. video")}
              />
            </Field>
            <Field label={t("Reference URL")}>
              <input
                type="url"
                className="w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-2 py-1.5 text-xs text-[var(--color-text-heading)] outline-none focus:border-blue-500"
                value={referenceUrl}
                onChange={(e) => setReferenceUrl(e.target.value)}
                placeholder="https://…"
              />
            </Field>
            <Field label={t("Install cable")}>
              <input
                className="w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-2 py-1.5 text-xs text-[var(--color-text-heading)] outline-none focus:border-blue-500"
                value={installCable}
                onChange={(e) => setInstallCable(e.target.value)}
                placeholder={t("e.g. Kabel aus Decke: 2x2,5 mm²")}
                title={t("Fixed installation cable for this model — appears in the floorplan legend row (saved with the template)")}
              />
            </Field>
            <Field label={t("Plan symbol")}>
              <div className="flex items-center gap-1.5">
                <select
                  className="flex-1 bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-2 py-1.5 text-xs text-[var(--color-text-heading)] outline-none focus:border-blue-500"
                  value={planShape}
                  onChange={(e) => setPlanShape(e.target.value as "" | FloorplanSymbolShape)}
                  title={t("Symbol on floorplans — abstract shape or a top-view pictogram; empty follows the device type")}
                >
                  <option value="">{t("Auto (by type)")}</option>
                  {FLOORPLAN_SYMBOL_SHAPES.map((sh) => <option key={sh} value={sh}>{t(FLOORPLAN_SYMBOL_SHAPE_LABELS[sh])}</option>)}
                </select>
                <input
                  type="color"
                  className="w-8 h-7 border border-[var(--color-border)] rounded cursor-pointer disabled:opacity-40"
                  value={planColor || "#e11d1d"}
                  disabled={!planShape}
                  onChange={(e) => setPlanColor(e.target.value)}
                  title={t("Symbol color on floorplans")}
                />
                <input
                  className="w-12 bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-2 py-1.5 text-xs text-[var(--color-text-heading)] outline-none focus:border-blue-500 disabled:opacity-40"
                  value={planGlyph}
                  maxLength={2}
                  disabled={!planShape}
                  onChange={(e) => setPlanGlyph(e.target.value)}
                  placeholder="S"
                  title={t("Up to two characters drawn inside the symbol")}
                />
              </div>
              <div className="flex items-center gap-1.5 mt-1.5 text-[var(--color-text-muted)]">
                <span className="shrink-0 text-[10px]">{t("Outline")}</span>
                <input
                  type="color"
                  className="w-8 h-7 border border-[var(--color-border)] rounded cursor-pointer disabled:opacity-40"
                  value={planOutline || DEFAULT_SYMBOL_OUTLINE}
                  disabled={!planShape && !planImage}
                  onChange={(e) => setPlanOutline(e.target.value)}
                  title={t("Outline color around the symbol body on floorplans")}
                />
                <input
                  type="number"
                  min={0}
                  max={2}
                  step={0.05}
                  className="w-16 bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-2 py-1.5 text-xs text-[var(--color-text-heading)] outline-none focus:border-blue-500 disabled:opacity-40"
                  value={planOutlineWidth}
                  disabled={!planShape && !planImage}
                  onChange={(e) => setPlanOutlineWidth(e.target.value)}
                  placeholder={t("auto")}
                  title={t("Outline thickness on paper in mm. 0 draws no outline; empty scales with the symbol size.")}
                />
                <span className="text-[10px]">mm</span>
              </div>
              <div className="flex items-center gap-1.5 mt-1.5">
                {planImage && (
                  <img src={planImage} alt="" className="w-7 h-7 object-contain border border-[var(--color-border)] rounded bg-white" />
                )}
                <button
                  type="button"
                  className="px-2 py-1 rounded border border-[var(--color-border)] text-xs text-[var(--color-text)] hover:border-blue-500"
                  onClick={() => planSymbolInputRef.current?.click()}
                  title={t("Upload your own symbol for this model (PNG, JPG, WebP or SVG). Every plan that uses the model draws the picture instead of the shape.")}
                >
                  {planImage ? t("Replace symbol…") : t("Upload symbol…")}
                </button>
                {planImage && (
                  <button
                    type="button"
                    className="px-1 py-0.5 text-[var(--color-text-muted)] hover:text-red-600"
                    onClick={() => setPlanImage("")}
                    title={t("Back to the drawn shape")}
                  >
                    ✕
                  </button>
                )}
                <input
                  ref={planSymbolInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => { void handlePlanSymbolPicked(e.target.files?.[0]); e.target.value = ""; }}
                />
              </div>
              {/* The library symbol (BHE, EN 60617-11) is what a German plan is read against, so it
                  is chosen on the model: every plan that uses this device then draws it. */}
              <div className="flex items-center gap-1.5 mt-1.5">
                {planLibraryId && (
                  <span className="flex w-7 h-7 items-center justify-center border border-[var(--color-border)] rounded bg-white">
                    <img src={symbolLibraryUrl(planLibraryId)} alt="" className="w-6 h-6 object-contain" />
                  </span>
                )}
                <button
                  type="button"
                  className="px-2 py-1 rounded border border-[var(--color-border)] text-xs text-[var(--color-text)] hover:border-blue-500"
                  onClick={() => setPlanLibraryOpen(true)}
                  title={t("Pick the plan symbol for this model — BHE for security engineering, EN 60617-11 for electrical and telecom installation. An uploaded picture wins over it.")}
                >
                  {planLibraryId ? symbolLibraryName(planLibraryId) : t("Plan symbol…")}
                </button>
                {planLibraryId && (
                  <button
                    type="button"
                    className="px-1 py-0.5 text-[var(--color-text-muted)] hover:text-red-600"
                    onClick={() => setPlanLibraryId("")}
                    title={t("Back to the drawn shape")}
                  >
                    ✕
                  </button>
                )}
              </div>
              {planLibraryOpen && (
                <SymbolLibraryPicker
                  selectedId={planLibraryId || undefined}
                  onPick={(id) => setPlanLibraryId(id ?? "")}
                  onClose={() => setPlanLibraryOpen(false)}
                />
              )}
            </Field>
            <Field label={t("Install notes")}>
              <input
                className="w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-2 py-1.5 text-xs text-[var(--color-text-heading)] outline-none focus:border-blue-500"
                value={installNotes}
                onChange={(e) => setInstallNotes(e.target.value)}
                placeholder={t("e.g. Montage an der Decke; Kabel 5 cm von der Wand")}
                title={t("Standing installation note for this model — listed under the floorplan legend's installation notes")}
              />
            </Field>
            <LoadSpecFields deviceType={deviceType} speakerLoad={speakerLoad} ampLoad={ampLoad} onSpeakerLoad={setSpeakerLoad} onAmpLoad={setAmpLoad} />
            <DeviceAcousticsFields deviceType={deviceType} manufacturer={manufacturer} modelNumber={modelNumber} value={speakerAcoustics} onChange={setSpeakerAcoustics} />
            <details open={Boolean(verteilerSpec)} className="mt-2">
              <summary className="cursor-pointer text-xs text-[var(--color-text-muted)]">{t("Distribution board (DIN rail)")}</summary>
              <VerteilerGeraetFields
                spec={verteilerSpec}
                onChange={setVerteilerSpec}
                onModel={(typ) => { if (!modelNumber.trim() && typ) setModelNumber(typ); }}
              />
            </details>
            {ports.some((p) => p.signalType === "knx") && (
              <Field label="KNX-Adresse">
                <input
                  className="w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-2 py-1.5 text-xs text-[var(--color-text-heading)] outline-none focus:border-blue-500"
                  value={knxAddress}
                  onChange={(e) => setKnxAddress(e.target.value)}
                  placeholder="z. B. 1.1.5"
                />
              </Field>
            )}
            {ports.some((p) => p.signalType === "dali") && (
              <Field label="DALI-Adresse">
                <input
                  className="w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-2 py-1.5 text-xs text-[var(--color-text-heading)] outline-none focus:border-blue-500"
                  value={daliAddress}
                  onChange={(e) => setDaliAddress(e.target.value)}
                  placeholder="z. B. 0–7 oder 12"
                />
              </Field>
            )}
            {ports.some((p) => ["bus-2", "com2bus", "bus-1", "dss2", "fibra", "jeweller"].includes(p.signalType)) && (
              <Field label="Bus-/Melderadresse">
                <input
                  className="w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-2 py-1.5 text-xs text-[var(--color-text-heading)] outline-none focus:border-blue-500"
                  value={busAddress}
                  onChange={(e) => setBusAddress(e.target.value)}
                  placeholder="z. B. BUS-2 Linie 1 / Adresse 7"
                />
              </Field>
            )}
            <Field label="FACE Asset-ID (Odoo)">
              <input
                className="w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-2 py-1.5 text-xs text-[var(--color-text-heading)] outline-none focus:border-blue-500"
                value={assetCode}
                onChange={(e) => setAssetCode(e.target.value)}
                placeholder="z. B. FACE-2026/00284"
              />
            </Field>
            {(odooLink?.productRef || odooLink?.orderRef) && (
              <div className="text-[10px] text-[var(--color-text-muted)] -mt-1">
                {odooLink?.productRef ? `Odoo-Produkt: ${odooLink.productRef}` : ""}
                {odooLink?.orderRef ? ` · Auftrag ${odooLink.orderRef}` : ""}
              </div>
            )}
            <TemplateProductField templateKey={node?.data.templateId} />
          </div>

          {/* Header color picker */}
          <div className="flex items-center gap-2 -mt-1">
            <span className="text-[10px] text-[var(--color-text-muted)]">{t("Header Color")}</span>
            <input
              type="color"
              className="w-6 h-6 rounded border border-[var(--color-border)] cursor-pointer p-0"
              value={headerColor ?? HEADER_COLOR_SWATCH_FALLBACK}
              onChange={(e) => { setHeaderColor(e.target.value); setHeaderColorEdited(true); }}
            />
            {headerColor ? (
              <button
                className="text-[10px] text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
                onClick={() => { setHeaderColor(undefined); setHeaderColorEdited(true); }}
              >
                {t("Reset")}
              </button>
            ) : (
              // This device has no header color of its own — show what a device placed now
              // would get, as a hint beside the picker rather than inside it, so the swatch
              // never claims a color the device isn't actually painted with. Resolved the
              // same way placement does, and named for the rung it came from so a template's
              // or preset's own color is never labeled as a Preferences setting (#354).
              (() => {
                const presetColor = templateId ? templatePresets[templateId]?.headerColor : undefined;
                const templateColor = templateId ? getTemplateById(templateId, customTemplates)?.headerColor : undefined;
                const fallback = resolveDeviceHeaderColor(presetColor, templateColor, projectHeaderColor, appHeaderColor);
                if (!fallback) return null;
                const source = normalizeHeaderColor(presetColor)
                  ? t("from this preset")
                  : normalizeHeaderColor(templateColor)
                    ? t("from this template")
                    : t("default for new devices");
                return (
                  <span className="flex items-center gap-1 text-[10px] text-[var(--color-text-muted)]">
                    <span
                      className="w-3 h-3 shrink-0 rounded-sm border border-[var(--color-border)]"
                      style={{ backgroundColor: fallback }}
                    />
                    {source}
                  </span>
                );
              })()
            )}
          </div>

          {/* Background (body) color picker */}
          <div className="flex items-center gap-2 -mt-1">
            <span className="text-[10px] text-[var(--color-text-muted)]">{t("Background Color")}</span>
            <input
              type="color"
              className="w-6 h-6 rounded border border-[var(--color-border)] cursor-pointer p-0"
              value={color ?? "#ffffff"}
              onChange={(e) => setColor(e.target.value)}
            />
            {color && (
              <button
                className="text-[10px] text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
                onClick={() => setColor(undefined)}
              >
                {t("Reset")}
              </button>
            )}
          </div>

          {(() => {
            const tpl = node.data.templateId
              ? getTemplateById(node.data.templateId, customTemplates)
              : undefined;
            const url = referenceUrl.trim() || tpl?.referenceUrl;
            return url ? (
              <div className="text-[10px] text-[var(--color-text-muted)] -mt-2 flex items-center gap-1">
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-500 hover:text-blue-600 transition-colors flex items-center gap-1"
                  title={t("View manufacturer spec page")}
                  onClick={(e) => e.stopPropagation()}
                >
                  <svg viewBox="0 0 16 16" className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth={1.5}>
                    <path d="M6 3H3.5A1.5 1.5 0 0 0 2 4.5v8A1.5 1.5 0 0 0 3.5 14h8a1.5 1.5 0 0 0 1.5-1.5V10" />
                    <path d="M9 2h5v5" />
                    <path d="M14 2L7 9" />
                  </svg>
                  <span>{t("Spec sheet")}</span>
                </a>
              </div>
            ) : null;
          })()}

          {/* Preset indicator */}
          {hasPreset && templateId && (
            <div className="text-[10px] text-blue-700 dark:text-blue-200 bg-blue-50 dark:bg-blue-900/20 border border-blue-200/60 dark:border-blue-800/60 rounded px-2 py-1 flex items-center justify-between -mt-1">
              <span>{t("Preset active for all “{name}” devices", { name: node.data.model || t("this template") })}</span>
              <button
                onClick={() => setTemplatePreset(templateId, null)}
                className="text-blue-500 hover:text-blue-600 cursor-pointer ml-2"
              >
                {t("Clear")}
              </button>
            </div>
          )}

          {/* Port Visibility */}
          <PortVisibilitySection
            showAllPorts={showAllPorts}
            setShowAllPorts={setShowAllPorts}
            hiddenPorts={hiddenPorts}
            setHiddenPorts={setHiddenPorts}
            ports={ports}
            node={node}
            nodes={nodes}
            templateHiddenSignals={templateHiddenSignals}
            setTemplateHiddenSignals={setTemplateHiddenSignals}
            open={portVisOpen}
            setOpen={setPortVisOpen}
          />

          {/* A patch panel's circuits are passthrough ports (one rear + front jack pair each).
              The separate Rear/Front lists are the legacy paired-port model the Patch Bay
              can't patch through, so on a panel they only show here when it already has such
              ports — otherwise they're the obvious-looking wrong place to start (#424). An
              empty one collapses to the "Other ports" row under Passthrough Circuits. */}
          {(deviceType !== "patch-panel" || inputs.length > 0) && (
            <PortSection
              title={deviceType === "patch-panel" ? t("Rear") : t("Inputs")}
              direction="input"
              deviceType={deviceType}
              ports={inputs}
              onAdd={() => addPort("input")}
              onBulkAdd={bulkAddPorts}
              bulkRoom={Math.max(0, MAX_PORTS - ports.length)}
              onRemove={removePort}
              onDuplicate={duplicatePort}
              onUpdate={updatePort}
              draggedPortId={draggedPortId}
              setDraggedPortId={setDraggedPortId}
              dropTarget={dropTarget}
              setDropTarget={setDropTarget}
              onDragEnd={handleDragEnd}
              hiddenPorts={hiddenPorts}
              setHiddenPorts={setHiddenPorts}
            />
          )}

          {(deviceType !== "patch-panel" || outputs.length > 0) && (
            <PortSection
              title={deviceType === "patch-panel" ? t("Front") : t("Outputs")}
              direction="output"
              deviceType={deviceType}
              ports={outputs}
              onAdd={() => addPort("output")}
              onBulkAdd={bulkAddPorts}
              bulkRoom={Math.max(0, MAX_PORTS - ports.length)}
              onRemove={removePort}
              onDuplicate={duplicatePort}
              onUpdate={updatePort}
              draggedPortId={draggedPortId}
              setDraggedPortId={setDraggedPortId}
              dropTarget={dropTarget}
              setDropTarget={setDropTarget}
              onDragEnd={handleDragEnd}
              hiddenPorts={hiddenPorts}
              setHiddenPorts={setHiddenPorts}
            />
          )}

          {(deviceType !== "patch-panel" || bidir.length > 0) && (
            <PortSection
              title={t("Bidirectional")}
              direction="bidirectional"
              deviceType={deviceType}
              ports={bidir}
              onAdd={() => addPort("bidirectional")}
              onBulkAdd={bulkAddPorts}
              bulkRoom={Math.max(0, MAX_PORTS - ports.length)}
              onRemove={removePort}
              onDuplicate={duplicatePort}
              onUpdate={updatePort}
              draggedPortId={draggedPortId}
              setDraggedPortId={setDraggedPortId}
              dropTarget={dropTarget}
              setDropTarget={setDropTarget}
              onDragEnd={handleDragEnd}
              hiddenPorts={hiddenPorts}
              setHiddenPorts={setHiddenPorts}
            />
          )}

          {(deviceType === "patch-panel" || deviceType === "wall-plate" || passthroughPorts.length > 0) && (
            <PortSection
              title={t("Passthrough Circuits")}
              direction="passthrough"
              deviceType={deviceType}
              ports={passthroughPorts}
              hint={deviceType === "patch-panel"
                ? t("Each circuit is one jack pair: a rear (field) connector and a front (patch) connector. Use + Bulk Add to build the whole panel, then Save as User Template to offer it in the Patch Bay's + Add panel list.")
                : undefined}
              onAdd={() => addPort("passthrough")}
              onBulkAdd={bulkAddPorts}
              bulkRoom={Math.max(0, MAX_PORTS - ports.length)}
              onRemove={removePort}
              onDuplicate={duplicatePort}
              onUpdate={updatePort}
              draggedPortId={draggedPortId}
              setDraggedPortId={setDraggedPortId}
              dropTarget={dropTarget}
              setDropTarget={setDropTarget}
              onDragEnd={handleDragEnd}
              hiddenPorts={hiddenPorts}
              setHiddenPorts={setHiddenPorts}
            />
          )}

          {/* Patch panel with an empty Rear and/or Front list: keep those reachable for the
              ports that aren't circuits (IEC inlet, control / network port) and for extending a
              legacy paired panel — collapsed, and below the circuits so those stay the first
              step (#424). Adding one opens the regular section above. */}
          {deviceType === "patch-panel" && (inputs.length === 0 || outputs.length === 0) && (
            <div className="flex items-center justify-between" data-testid="patch-panel-other-ports">
              <span className="text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
                {t("Other ports (power, control, network)")}
              </span>
              <div className="flex items-center gap-2">
                {inputs.length === 0 && (
                  <button
                    onClick={() => addPort("input")}
                    className="text-[10px] text-blue-600 hover:text-blue-500 cursor-pointer"
                    title={t("Add an input port (listed under Rear)")}
                  >
                    {t("+ Input")}
                  </button>
                )}
                {outputs.length === 0 && (
                  <button
                    onClick={() => addPort("output")}
                    className="text-[10px] text-blue-600 hover:text-blue-500 cursor-pointer"
                    title={t("Add an output port (listed under Front)")}
                  >
                    {t("+ Output")}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Hostname */}
          <div className="flex items-center gap-2 mt-2">
            <span className="text-[10px] text-[var(--color-text-muted)] shrink-0">{t("Hostname:")}</span>
            <input
              className="flex-1 bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-1.5 py-0.5 text-xs outline-none focus:border-blue-500"
              value={hostname}
              onChange={(e) => setHostname(e.target.value)}
              placeholder={t("e.g. nvx-room101")}
              onKeyDown={(e) => e.stopPropagation()}
            />
          </div>

          {/* Physical Dimensions */}
          <details className="text-xs">
            <summary className="cursor-pointer text-[var(--color-text-secondary)] hover:text-[var(--color-text)] select-none py-1">
              {t("Physical Dimensions")}
            </summary>
            <div className="pt-1 pl-2 grid grid-cols-4 gap-3">
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-[var(--color-text-muted)] mb-0.5">
                  {t("Height (mm)")}
                </label>
                <input
                  type="number"
                  className="w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-1.5 py-1 text-xs outline-none focus:border-blue-500"
                  value={heightMm ?? ""}
                  onChange={(e) => setHeightMm(e.target.value ? Number(e.target.value) : undefined)}
                  placeholder={t("e.g. 44")}
                  min={1}
                  step={1}
                  onKeyDown={(e) => e.stopPropagation()}
                />
              </div>
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-[var(--color-text-muted)] mb-0.5">
                  {t("Width (mm)")}
                </label>
                <input
                  type="number"
                  className="w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-1.5 py-1 text-xs outline-none focus:border-blue-500"
                  value={widthMm ?? ""}
                  onChange={(e) => setWidthMm(e.target.value ? Number(e.target.value) : undefined)}
                  placeholder={t("e.g. 482")}
                  min={1}
                  step={1}
                  onKeyDown={(e) => e.stopPropagation()}
                />
              </div>
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-[var(--color-text-muted)] mb-0.5">
                  {t("Depth (mm)")}
                </label>
                <input
                  type="number"
                  className="w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-1.5 py-1 text-xs outline-none focus:border-blue-500"
                  value={depthMm ?? ""}
                  onChange={(e) => setDepthMm(e.target.value ? Number(e.target.value) : undefined)}
                  placeholder={t("e.g. 350")}
                  min={1}
                  step={1}
                  onKeyDown={(e) => e.stopPropagation()}
                />
              </div>
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-[var(--color-text-muted)] mb-0.5">
                  {t("Weight (kg)")}
                </label>
                <input
                  type="number"
                  className="w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-1.5 py-1 text-xs outline-none focus:border-blue-500"
                  value={weightKg ?? ""}
                  onChange={(e) => setWeightKg(e.target.value ? Number(e.target.value) : undefined)}
                  placeholder={t("e.g. 2.5")}
                  min={0}
                  step={0.1}
                  onKeyDown={(e) => e.stopPropagation()}
                />
              </div>
            </div>
            {(() => {
              const rackU = node ? rackUnitLabel({ ...node.data, heightMm, widthMm }) : null;
              if (!rackU) return null;
              return (
                <div className="pt-1.5 pl-2 text-[10px] text-[var(--color-text-muted)]">
                  {t("Rack height:")}{" "}
                  <span className="text-[var(--color-text-secondary)] font-medium">{rackU}</span>
                  <span className="ml-1 opacity-70">{t("(1U = 44.45 mm)")}</span>
                </div>
              );
            })()}
            <div className="pt-2 pl-2">
              <label className="block text-[10px] uppercase tracking-wider text-[var(--color-text-muted)] mb-0.5">
                {t("Rack Form")}
              </label>
              <select
                className="w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-1.5 py-1 text-xs outline-none focus:border-blue-500"
                value={rackForm ?? ""}
                onChange={(e) =>
                  setRackForm(e.target.value ? (e.target.value as DeviceData["rackForm"]) : undefined)
                }
              >
                <option value="">{t("Auto (from size)")}</option>
                <option value="full">{t('Full width (19")')}</option>
                <option value="half">{t('Half width (9.5")')}</option>
                <option value="shelf-only">{t("Shelf only")}</option>
              </select>
              <p className="text-[10px] text-[var(--color-text-muted)] mt-0.5 leading-tight">
                {t("Overrides how this device mounts in a rack. Auto infers from width & height.")}
              </p>
            </div>
          </details>

          {ports.some((p) => p.connectorType === "rj45" || p.connectorType === "ethercon") && (
            <>
              <DhcpServerSection dhcpServer={dhcpServer} onChange={setDhcpServer} />
              <div className="flex items-center gap-2 mt-1">
                <label className="flex items-center gap-1 text-[10px] text-[var(--color-text-muted)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={poeBudgetW != null}
                    onChange={(e) => setPoeBudgetW(e.target.checked ? 0 : undefined)}
                    className="cursor-pointer"
                  />
                  {t("PoE Source")}
                </label>
                {poeBudgetW != null && (
                  <input
                    className="w-20 bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-1.5 py-0.5 text-xs outline-none focus:border-blue-500"
                    type="number"
                    value={poeBudgetW || ""}
                    onChange={(e) => setPoeBudgetW(e.target.value ? Number(e.target.value) : 0)}
                    placeholder={t("Budget (W)")}
                    min={0}
                    onKeyDown={(e) => e.stopPropagation()}
                  />
                )}
              </div>
              <div className="flex items-center gap-2">
                <label className="flex items-center gap-1 text-[10px] text-[var(--color-text-muted)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={poeDrawW != null}
                    onChange={(e) => setPoeDrawW(e.target.checked ? 0 : undefined)}
                    className="cursor-pointer"
                  />
                  {t("Powered by PoE")}
                </label>
                {poeDrawW != null && (
                  <input
                    className="w-20 bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-1.5 py-0.5 text-xs outline-none focus:border-blue-500"
                    type="number"
                    value={poeDrawW || ""}
                    onChange={(e) => setPoeDrawW(e.target.value ? Number(e.target.value) : 0)}
                    placeholder={t("Draw (W)")}
                    min={0}
                    step={0.1}
                    onKeyDown={(e) => e.stopPropagation()}
                  />
                )}
              </div>
            </>
          )}

          {node && (deviceType === "network-switch" || deviceType === "network-router") && <SwitchAbschnitt nodeId={node.id} />}

          {/* Expansion Slots */}
          {(() => {
            const templateDef = node.data.templateId
              ? getTemplateById(node.data.templateId, customTemplates)
              : undefined;
            const slotDefs = templateDef?.slots ?? [];
            return (
              <SlotEditSection
                nodeId={node.id}
                installedSlots={node.data.slots ?? []}
                slotDefs={slotDefs}
                onBeforeChange={recordSlotChange}
              />
            );
          })()}

          {/* Power */}
          {(ports.some((p) => p.signalType === "power") || deviceType.includes("power") || carriesPowerCapacity(deviceType)) && (
            <details className="text-xs">
              <summary className="cursor-pointer text-[var(--color-text-secondary)] hover:text-[var(--color-text)] select-none py-1">
                {t("Power")}
              </summary>
              <div className="grid grid-cols-2 gap-2 pt-1 pl-2">
                <div>
                  <label className="block text-[10px] uppercase tracking-wider text-[var(--color-text-muted)] mb-0.5">
                    {t("Power Draw (W)")}
                  </label>
                  <input
                    type="number"
                    className="w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-2 py-1 text-xs outline-none focus:border-blue-500"
                    value={powerDrawW ?? ""}
                    onChange={(e) => setPowerDrawW(e.target.value ? Number(e.target.value) : undefined)}
                    placeholder="0"
                    onKeyDown={(e) => e.stopPropagation()}
                  />
                </div>
                <div>
                  <label className="block text-[10px] uppercase tracking-wider text-[var(--color-text-muted)] mb-0.5">
                    {t("Voltage")}
                  </label>
                  <input
                    type="text"
                    className="w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-2 py-1 text-xs outline-none focus:border-blue-500"
                    value={voltage ?? ""}
                    onChange={(e) => setVoltage(e.target.value || undefined)}
                    placeholder="100-240V"
                    onKeyDown={(e) => e.stopPropagation()}
                  />
                </div>
                <div className="col-span-2">
                  <label
                    className="block text-[10px] uppercase tracking-wider text-[var(--color-text-muted)] mb-0.5"
                    title={t("Electrical protection class (IEC 61140). Carried into the Geräteprüfung in Odoo. Leave blank where it does not apply — passive speakers, patch panels, adapters.")}
                  >
                    {t("Protection Class")}
                  </label>
                  <select
                    className="w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-2 py-1 text-xs outline-none focus:border-blue-500 cursor-pointer"
                    value={protectionClass ?? ""}
                    onChange={(e) =>
                      setProtectionClass(
                        (e.target.value || undefined) as ProtectionClass | undefined,
                      )
                    }
                  >
                    <option value="">{t("— not applicable / unknown")}</option>
                    <option value="1">{t("I — earthed (PE)")}</option>
                    <option value="2">{t("II — double insulated")}</option>
                    <option value="3">{t("III — SELV")}</option>
                  </select>
                </div>
                <div className="col-span-2">
                  <label
                    className="block text-[10px] uppercase tracking-wider text-[var(--color-text-muted)] mb-0.5"
                    title={t("Thermal load for HVAC sizing. Auto-derived from Power Draw × 3.412 if left blank.")}
                  >
                    {t("Thermal (BTU/h)")}
                  </label>
                  <input
                    type="number"
                    className="w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-2 py-1 text-xs outline-none focus:border-blue-500"
                    value={thermalBtuh ?? ""}
                    onChange={(e) => setThermalBtuh(e.target.value ? Number(e.target.value) : undefined)}
                    placeholder={(() => {
                      const auto = deriveThermalBtuh(powerDrawW);
                      return auto != null ? t("auto: {n}", { n: auto }) : "0";
                    })()}
                    onKeyDown={(e) => e.stopPropagation()}
                  />
                </div>
                {carriesPowerCapacity(deviceType) && (
                  <div className="col-span-2">
                    <label className="block text-[10px] uppercase tracking-wider text-[var(--color-text-muted)] mb-0.5">
                      {t("Power Capacity (W)")}
                    </label>
                    <input
                      type="number"
                      className="w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-2 py-1 text-xs outline-none focus:border-blue-500"
                      value={powerCapacityW ?? ""}
                      onChange={(e) => setPowerCapacityW(e.target.value ? Number(e.target.value) : undefined)}
                      placeholder="0"
                      onKeyDown={(e) => e.stopPropagation()}
                    />
                  </div>
                )}
              </div>
            </details>
          )}

          {/* Search Terms */}
          <details className="text-xs">
            <summary className="cursor-pointer text-[var(--color-text-secondary)] hover:text-[var(--color-text)] select-none py-1">
              {(() => { const n = searchTermsRaw.split(",").map((s) => s.trim()).filter(Boolean).length; return n > 0 ? t("Search Terms ({n})", { n }) : t("Search Terms"); })()}
            </summary>
            <div className="pt-1 pl-2">
              <p className="text-[10px] text-[var(--color-text-muted)] mb-1">
                {t('Comma-separated keywords used to find this device in the library. Edit here and "Submit to Community" to contribute improvements back.')}
              </p>
              <input
                type="text"
                className="w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-2 py-1 text-xs outline-none focus:border-blue-500"
                value={searchTermsRaw}
                onChange={(e) => setSearchTermsRaw(e.target.value)}
                placeholder={t("e.g. matrix, router, video switcher")}
                onKeyDown={(e) => e.stopPropagation()}
              />
            </div>
          </details>

          {/* Cost & Procurement */}
          <details className="text-xs">
            <summary className="cursor-pointer text-[var(--color-text-secondary)] hover:text-[var(--color-text)] select-none py-1">
              {t("Cost & Procurement")}
            </summary>
            <div className="pt-1 pl-2 flex flex-col gap-2">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] uppercase tracking-wider text-[var(--color-text-muted)] mb-0.5">
                    {t("Unit Cost ({currency})", { currency })}
                  </label>
                  <input
                    type="number"
                    className="w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-2 py-1 text-xs outline-none focus:border-blue-500"
                    value={unitCost ?? ""}
                    onChange={(e) => setUnitCost(e.target.value ? Number(e.target.value) : undefined)}
                    placeholder="0.00"
                    min={0}
                    step={0.01}
                    onKeyDown={(e) => e.stopPropagation()}
                  />
                </div>
                <div>
                  <label className="block text-[10px] uppercase tracking-wider text-[var(--color-text-muted)] mb-0.5">
                    {t("Serial Number")}
                  </label>
                  <input
                    type="text"
                    className="w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-2 py-1 text-xs outline-none focus:border-blue-500"
                    value={serialNumber}
                    onChange={(e) => setSerialNumber(e.target.value)}
                    placeholder={t("e.g. SN-00123")}
                    onKeyDown={(e) => e.stopPropagation()}
                  />
                </div>
              </div>
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-[var(--color-text-muted)] mb-0.5">
                  {t("Source::procurement")}
                </label>
                <select
                  className="w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-2 py-1 text-xs outline-none focus:border-blue-500 cursor-pointer"
                  value={procurementSource ?? ""}
                  onChange={(e) => setProcurementSource((e.target.value || undefined) as DeviceData["procurementSource"])}
                >
                  <option value="">—</option>
                  <option value="stock">{t("Own stock")}</option>
                  <option value="procuring">{t("Being procured")}</option>
                  <option value="contractor">{t("Other contractor")}</option>
                </select>
              </div>
              <label className="flex items-center gap-1.5 text-[11px] text-[var(--color-text)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isSpare}
                  onChange={(e) => setIsSpare(e.target.checked)}
                />
                {t("Cold spare")}
              </label>
              <label className="flex items-center gap-1.5 text-[11px] text-[var(--color-text)] cursor-pointer" title={t("Reserve: the model is still open. Odoo lists such devices apart in the network documents.")}>
                <input
                  type="checkbox"
                  checked={netzStatus === "reserve"}
                  onChange={(e) => setNetzStatus(e.target.checked ? "reserve" : undefined)}
                />
                {t("Network: reserve (model still open)")}
              </label>
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-[var(--color-text-muted)] mb-0.5">
                  {t("Note")}
                </label>
                <textarea
                  className="w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-2 py-1 text-xs outline-none focus:border-blue-500 resize-y"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={t("Free-text note")}
                  rows={2}
                  onKeyDown={(e) => e.stopPropagation()}
                />
                <p className="text-[10px] text-[var(--color-text-muted)] mt-0.5">
                  {t("Shows in the pack list / device report.")}
                </p>
              </div>
            </div>
          </details>

          {/* Auxiliary Data */}
          <details className="text-xs">
            <summary className="cursor-pointer text-[var(--color-text-secondary)] hover:text-[var(--color-text)] select-none py-1">
              {t("Auxiliary Data")}
            </summary>
            <div className="flex flex-col gap-1.5 pt-1 pl-2">
              <p className="text-[10px] text-[var(--color-text-muted)] -mb-0.5">
                {t("Up to 5 custom lines. Use the")} <span className="font-mono">+</span> {t("button to insert a device field. Leave a line blank to add a separator. Toggle")} <span className="font-mono">H</span>/<span className="font-mono">F</span> {t("to pin a row to the header or footer of the device.")}
              </p>
              {(() => {
                const previewDevice = {
                  label,
                  hostname,
                  manufacturer,
                  modelNumber: node?.data.modelNumber,
                  deviceType,
                  powerDrawW,
                  powerCapacityW,
                  poeBudgetW,
                  poeDrawW,
                  voltage,
                  thermalBtuh,
                  weightKg,
                  widthMm,
                  heightMm,
                  depthMm,
                  unitCost,
                  ports,
                } as unknown as DeviceData;
                return [0, 1, 2, 3, 4].map((i) => {
                  const row = auxiliaryData[i] ?? { text: "", position: "footer" as const };
                  const text = row.text;
                  const position = row.position ?? "footer";
                  const hasToken = text.indexOf("{{") !== -1;
                  const preview = hasToken ? resolveAuxiliaryLine(text, previewDevice) : "";
                  const setRow = (next: Partial<AuxRow>) => {
                    const newData = [...auxiliaryData];
                    while (newData.length <= i) newData.push({ text: "", position: "footer" });
                    newData[i] = { ...newData[i], ...next };
                    setAuxiliaryData(newData);
                  };
                  return (
                    <div key={i} className="relative">
                      <div className="flex gap-1">
                        <input
                          ref={(el) => { auxInputRefs.current[i] = el; }}
                          type="text"
                          className="flex-1 min-w-0 bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-2 py-1 text-xs outline-none focus:border-blue-500"
                          value={text}
                          onChange={(e) => setRow({ text: e.target.value })}
                          placeholder={t("Auxiliary Data")}
                          onKeyDown={(e) => e.stopPropagation()}
                        />
                        <button
                          type="button"
                          title={t("Insert device field")}
                          className="px-2 py-1 text-xs rounded bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:text-[var(--color-text)] cursor-pointer shrink-0"
                          onClick={() => setAuxFieldMenuIdx(auxFieldMenuIdx === i ? null : i)}
                        >
                          +
                        </button>
                        <button
                          type="button"
                          title={position === "header" ? t("Pinned to header — click to move to footer") : t("Pinned to footer — click to move to header")}
                          className={`px-2 py-1 text-[10px] font-semibold rounded border cursor-pointer shrink-0 w-7 ${position === "header" ? "bg-blue-500 border-blue-500 text-white" : "bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"}`}
                          onClick={() => setRow({ position: position === "header" ? "footer" : "header" })}
                        >
                          {position === "header" ? "H" : "F"}
                        </button>
                      </div>
                      {hasToken && (
                        <div className="text-[10px] text-[var(--color-text-muted)] pl-1 truncate" title={preview}>
                          → {preview || <span className="italic">{t("(empty)")}</span>}
                        </div>
                      )}
                      {auxFieldMenuIdx === i && (
                        <div
                          ref={auxMenuRef}
                          className="absolute right-0 z-20 mt-1 w-56 max-h-64 overflow-y-auto bg-[var(--color-surface)] border border-[var(--color-border)] rounded shadow-lg"
                        >
                          {AUX_FIELD_GROUPS.map(({ group, fields }) => (
                            <div key={group} className="py-1">
                              <div className="px-2 text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
                                {t(group)}
                              </div>
                              {fields.map((f) => (
                                <button
                                  key={f.token}
                                  type="button"
                                  className="block w-full text-left px-2 py-1 text-xs text-[var(--color-text)] hover:bg-[var(--color-bg)] cursor-pointer"
                                  onClick={() => {
                                    const input = auxInputRefs.current[i];
                                    const token = `{{${f.token}}}`;
                                    const start = input?.selectionStart ?? text.length;
                                    const end = input?.selectionEnd ?? text.length;
                                    const nextText = text.slice(0, start) + token + text.slice(end);
                                    setRow({ text: nextText });
                                    setAuxFieldMenuIdx(null);
                                    // Restore focus + caret after the inserted token
                                    requestAnimationFrame(() => {
                                      const el = auxInputRefs.current[i];
                                      if (el) {
                                        el.focus();
                                        const pos = start + token.length;
                                        el.setSelectionRange(pos, pos);
                                      }
                                    });
                                  }}
                                >
                                  {t(f.label)}
                                </button>
                              ))}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                });
              })()}
            </div>
          </details>

          {/* Flags */}
          <details className="text-xs">
            <summary className="cursor-pointer text-[var(--color-text-secondary)] hover:text-[var(--color-text)] select-none py-1">
              {t("Flags")}
            </summary>
            <div className="flex flex-col gap-2 pt-1 pl-2">
              <label className="flex items-center gap-1.5 text-[var(--color-text)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isCableAccessory}
                  onChange={(e) => {
                    setIsCableAccessory(e.target.checked);
                    if (!e.target.checked) setIntegratedWithCable(false);
                  }}
                  className="cursor-pointer"
                />
                {t("Cable accessory")}
              </label>
              {isCableAccessory && (
                <label className="flex items-center gap-1.5 text-[var(--color-text)] cursor-pointer select-none ml-4">
                  <input
                    type="checkbox"
                    checked={integratedWithCable}
                    onChange={(e) => setIntegratedWithCable(e.target.checked)}
                    className="cursor-pointer"
                  />
                  {t("Integrated with cable")}
                </label>
              )}
              {deviceType === "adapter" && (
                <label className="flex items-center gap-1.5 text-[var(--color-text)] select-none">
                  <span className="text-[var(--color-text-muted)]">{t("Visibility:")}</span>
                  <select
                    value={adapterVisibility}
                    onChange={(e) => setAdapterVisibility(e.target.value as "default" | "force-show" | "force-hide")}
                    className="text-xs border border-[var(--color-border)] rounded px-1.5 py-0.5 bg-[var(--color-surface)] text-[var(--color-text)] cursor-pointer"
                  >
                    <option value="default">{t("Default")}</option>
                    <option value="force-show">{t("Always Show")}</option>
                    <option value="force-hide">{t("Always Hide")}</option>
                  </select>
                </label>
              )}
              <label className="flex items-center gap-1.5 text-[var(--color-text)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isVenueProvided}
                  onChange={(e) => setIsVenueProvided(e.target.checked)}
                  className="cursor-pointer"
                />
                {t("Venue provided (exclude from pack list)")}
              </label>
            </div>
          </details>
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-[var(--color-border)] flex items-center gap-2">
          <div ref={saveMenuRef} className="relative flex items-stretch">
            <button
              onClick={saveActionHandlers[primarySaveAction]}
              className={`px-3 py-1.5 text-xs ${menuSaveActions.length > 0 ? "rounded-l" : "rounded"} bg-[var(--color-surface)] text-[var(--color-text)] hover:text-[var(--color-text-heading)] border border-[var(--color-border)] transition-colors cursor-pointer`}
              title={t(SAVE_ACTION_TITLES[primarySaveAction])}
            >
              {t(SAVE_ACTION_LABELS[primarySaveAction])}
            </button>
            {menuSaveActions.length > 0 && (
              <>
                <button
                  onClick={() => setSaveMenuOpen((o) => !o)}
                  className="px-1.5 rounded-r flex items-center bg-[var(--color-surface)] text-[var(--color-text)] hover:text-[var(--color-text-heading)] border border-l-0 border-[var(--color-border)] transition-colors cursor-pointer"
                  title={t("More save and revert actions")}
                  aria-haspopup="menu"
                  aria-expanded={saveMenuOpen}
                  aria-label={t("More save and revert actions")}
                >
                  <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 15l7-7 7 7" />
                  </svg>
                </button>
                {saveMenuOpen && (
                  <div
                    role="menu"
                    className="absolute left-0 bottom-full mb-1 w-56 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] shadow-lg py-1 z-50"
                  >
                    {menuSaveActions.map((id) => (
                      <button
                        key={id}
                        role="menuitem"
                        onClick={() => {
                          setSaveMenuOpen(false);
                          saveActionHandlers[id]();
                        }}
                        className="block w-full text-left px-3 py-2 text-xs text-[var(--color-text)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-heading)] transition-colors cursor-pointer"
                        title={t(SAVE_ACTION_TITLES[id])}
                      >
                        {t(SAVE_ACTION_LABELS[id])}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
          <div className="flex-1" />
          <button
            onClick={requestClose}
            className="px-3 py-1.5 text-xs rounded bg-[var(--color-surface)] text-[var(--color-text)] hover:text-[var(--color-text-heading)] border border-[var(--color-border)] transition-colors cursor-pointer"
          >
            {t("Cancel")}
          </button>
          <button
            onClick={handleSave}
            className="px-3 py-1.5 text-xs rounded bg-blue-600 text-white border border-transparent hover:bg-blue-500 transition-colors cursor-pointer"
          >
            {t("Apply")}
          </button>
        </div>
      </div>
      <LoginDialog open={showLoginDialog} onClose={() => setShowLoginDialog(false)} />
      {showFacePlateEditor && node && (
        <FacePlateEditor
          deviceData={node.data as DeviceData}
          onSave={(layout: FacePlateLayout) => {
            patchDeviceData(editingNodeId!, { facePlateLayout: layout });
            setShowFacePlateEditor(false);
          }}
          onClose={() => setShowFacePlateEditor(false)}
        />
      )}
      {showSyncDialog && drift && editingNodeId && (
        <TemplateSyncDialog
          deviceId={editingNodeId}
          device={node.data}
          template={drift.template}
          edges={edges}
          onConfirm={() => {
            syncDeviceFromTemplate(editingNodeId);
            // Re-sync the metadata form from the just-updated node.data, otherwise
            // Save would rebuild DeviceData from stale fields and overwrite the sync.
            setSyncNonce((n) => n + 1);
            setShowSyncDialog(false);
          }}
          onCancel={() => setShowSyncDialog(false)}
        />
      )}
      {pendingInstanceUpdate && (
        <ConfirmDialog
          title={t("Update Other Instances?")}
          message={pendingInstanceUpdate.message}
          confirmLabel={t("Update")}
          onConfirm={() => {
            const { run } = pendingInstanceUpdate;
            setPendingInstanceUpdate(null);
            run();
          }}
          onCancel={() => setPendingInstanceUpdate(null)}
        />
      )}
      {confirmDiscard && (
        <ConfirmDialog
          title={t("Discard changes?")}
          message={t("This device has changes that haven't been applied. Close the editor and discard them?")}
          confirmLabel={t("Discard")}
          cancelLabel={t("Keep editing")}
          initialFocus="cancel"
          onConfirm={close}
          onCancel={() => setConfirmDiscard(false)}
        />
      )}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-[10px] uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
        {label}
      </label>
      {children}
    </div>
  );
}

function BulkAddForm({
  direction,
  deviceType,
  onBulkAdd,
  bulkRoom,
  onClose,
}: {
  direction: PortDirection;
  /** Picks the passthrough defaults: wall plates terminate on solder cups at the rear. */
  deviceType: string;
  onBulkAdd: (spec: BulkPortSpec) => void;
  bulkRoom: number;
  onClose: () => void;
}) {
  const t = useT();
  useTypeRegistryVersion(); // the signal / connector pickers list community types
  // Passthrough circuits (patch panels, wall plates) get the library panels' per-face
  // shape — a rear and a front connector — with the signal inheriting from the connection
  // unless one is picked (#424). Wall plates default the rear to solder cups, as the
  // library's wall plates (wallPlatePorts) do.
  const passthrough = direction === "passthrough";
  const [prefix, setPrefix] = useState(passthrough ? "Port" : "Input");
  const [start, setStart] = useState(1);
  const [end, setEnd] = useState(8);
  const [signalType, setSignalType] = useState<SignalType>("sdi");
  const [inheritsSignal, setInheritsSignal] = useState(passthrough);
  const [connectorType, setConnectorType] = useState<ConnectorType>(
    passthrough ? (deviceType === "wall-plate" ? "solder-cup" : "rj45") : defaultConnector("sdi"),
  );
  const [frontConnectorType, setFrontConnectorType] = useState<ConnectorType>(passthrough ? "rj45" : defaultConnector("sdi"));
  const [spaceBeforeNumber, setSpaceBeforeNumber] = useState(true);
  const [section, setSection] = useState("");

  const handleSubmit = () => {
    const count = end - start + 1;
    if (count < 1 || !prefix.trim() || bulkRoom < 1) return;
    onBulkAdd({
      direction, prefix: prefix.trim(), start, count, signalType, connectorType, section: section.trim() || undefined, spaceBeforeNumber,
      ...(passthrough ? { inheritsSignal, rearConnectorType: connectorType, frontConnectorType } : {}),
    });
    onClose();
  };

  // `connectorType` doubles as the rear face for passthrough; the front follows it until
  // the user picks a different front connector.
  const pickRear = (next: ConnectorType) => {
    if (frontConnectorType === connectorType) setFrontConnectorType(next);
    setConnectorType(next);
  };

  const connectorSelect = (
    value: ConnectorType,
    onPick: (c: ConnectorType) => void,
    title: string,
  ) => (
    <select
      className="bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border)] rounded px-1 py-1 text-xs outline-none focus:border-blue-500 cursor-pointer max-w-[140px]"
      value={value}
      title={title}
      onChange={(e) => {
        if (e.target.value === NEW_TYPE_VALUE) requestNewType("connector", onPick);
        else onPick(e.target.value as ConnectorType);
      }}
    >
      {connectorGroupEntries().map(([groupName, types]) => (
        <optgroup key={groupName} label={t(groupName)}>
          {types.map((c) => (
            <option key={c} value={c}>
              {connectorLabel(c)}{!(passthrough && inheritsSignal) && c === defaultConnector(signalType) ? ` ${t("(default)")}` : ""}
            </option>
          ))}
        </optgroup>
      ))}
      <option value={NEW_TYPE_VALUE}>{t(NEW_TYPE_OPTION_LABEL.connector)}</option>
    </select>
  );

  return (
    <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded p-2 space-y-2 mb-2">
      <div className="flex items-center gap-1.5 flex-wrap">
        <input
          className="w-20 bg-[var(--color-surface)] text-[var(--color-text-heading)] border border-[var(--color-border)] rounded px-1.5 py-1 text-xs outline-none focus:border-blue-500"
          value={prefix}
          onChange={(e) => setPrefix(e.target.value)}
          placeholder={t("Prefix")}
          onKeyDown={(e) => e.stopPropagation()}
        />
        <div className="flex items-center gap-0.5">
          <span className="text-[10px] text-[var(--color-text-muted)]">{t("from")}</span>
          <input
            type="number"
            className="w-12 bg-[var(--color-surface)] text-[var(--color-text-heading)] border border-[var(--color-border)] rounded px-1.5 py-1 text-xs outline-none focus:border-blue-500"
            value={start}
            onChange={(e) => setStart(parseInt(e.target.value) || 1)}
            min={0}
            onKeyDown={(e) => e.stopPropagation()}
          />
        </div>
        <div className="flex items-center gap-0.5">
          <span className="text-[10px] text-[var(--color-text-muted)]">{t("to")}</span>
          <input
            type="number"
            className="w-12 bg-[var(--color-surface)] text-[var(--color-text-heading)] border border-[var(--color-border)] rounded px-1.5 py-1 text-xs outline-none focus:border-blue-500"
            value={end}
            onChange={(e) => setEnd(parseInt(e.target.value) || 1)}
            min={start}
            max={999}
            onKeyDown={(e) => e.stopPropagation()}
          />
        </div>
        <select
          className="bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border)] rounded px-1 py-1 text-xs outline-none focus:border-blue-500 cursor-pointer"
          value={passthrough && inheritsSignal ? "" : signalType}
          title={t("Signal type")}
          onChange={(e) => {
            if (passthrough && e.target.value === "") {
              setInheritsSignal(true);
              return;
            }
            const pick = (next: SignalType) => {
              setSignalType(next);
              setInheritsSignal(false);
              // A wall plate's rear stays on its field termination; only the jack follows.
              if (!(passthrough && deviceType === "wall-plate")) setConnectorType(defaultConnector(next));
              if (passthrough) setFrontConnectorType(defaultConnector(next));
            };
            if (e.target.value === NEW_TYPE_VALUE) requestNewType("signal", pick);
            else pick(e.target.value as SignalType);
          }}
        >
          {passthrough && <option value="">{t("(inherits from connection)")}</option>}
          {signalsByLabel().map((t) => (
            <option key={t} value={t}>{signalLabel(t)}</option>
          ))}
          <option value={NEW_TYPE_VALUE}>{t(NEW_TYPE_OPTION_LABEL.signal)}</option>
        </select>
        {!passthrough && connectorSelect(connectorType, setConnectorType, t("Connector type"))}
      </div>
      {passthrough && (
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[10px] text-[var(--color-text-muted)]">{t("Rear")}</span>
          {connectorSelect(connectorType, pickRear, t("Rear connector type"))}
          <span className="text-[10px] text-[var(--color-text-muted)]">{t("Front")}</span>
          {connectorSelect(frontConnectorType, setFrontConnectorType, t("Front connector type"))}
        </div>
      )}
      <label className="flex items-center gap-1.5 text-[10px] text-[var(--color-text-muted)] cursor-pointer">
        <input
          type="checkbox"
          checked={spaceBeforeNumber}
          onChange={(e) => setSpaceBeforeNumber(e.target.checked)}
        />
        {t("Space before number")}
      </label>
      <div className="flex items-center gap-1.5">
        <span className="text-[10px] text-[var(--color-text-muted)]">{t("Section:")}</span>
        <input
          className="flex-1 bg-[var(--color-surface)] text-[var(--color-text-heading)] border border-[var(--color-border)] rounded px-1.5 py-1 text-xs outline-none focus:border-blue-500"
          value={section}
          onChange={(e) => setSection(e.target.value)}
          placeholder={t("(optional)")}
          onKeyDown={(e) => e.stopPropagation()}
        />
        <button
          onClick={handleSubmit}
          className="px-2 py-1 text-xs rounded bg-blue-600 text-white hover:bg-blue-500 transition-colors cursor-pointer"
        >
          {t("Add")}
        </button>
        <button
          onClick={onClose}
          className="px-2 py-1 text-xs rounded bg-[var(--color-surface)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] border border-[var(--color-border)] transition-colors cursor-pointer"
        >
          {t("Cancel")}
        </button>
      </div>
      <div className="text-[10px] text-[var(--color-text-muted)]">
        {t("Preview:")} {bulkLabel(prefix, start, spaceBeforeNumber)}, {bulkLabel(prefix, start + 1, spaceBeforeNumber)}, ... {bulkLabel(prefix, end, spaceBeforeNumber)}
      </div>
      {!spaceBeforeNumber && /\d$/.test(prefix.trim()) && (
        <div className="text-[10px] text-amber-500">
          {t("Prefix ends in a digit — consider the space option")}
        </div>
      )}
      {bulkRoom < 1 ? (
        <div className="text-[10px] text-amber-500">{t("A device can have at most {max} ports.", { max: MAX_PORTS })}</div>
      ) : end - start + 1 > bulkRoom ? (
        <div className="text-[10px] text-amber-500">
          {bulkRoom === 1
            ? t("Only 1 more port fits (max {max}); the count will be capped.", { max: MAX_PORTS })
            : t("Only {n} more ports fit (max {max}); the count will be capped.", { n: bulkRoom, max: MAX_PORTS })}
        </div>
      ) : null}
    </div>
  );
}

function BulkAddSlotsForm({
  nodeId,
  defaultStart,
  onBulkAdd,
  onClose,
}: {
  nodeId: string;
  defaultStart: number;
  onBulkAdd: (prefix: string, start: number, count: number, slotFamily: string) => void;
  onClose: () => void;
}) {
  const t = useT();
  const [prefix, setPrefix] = useState("Slot");
  const [start, setStart] = useState(defaultStart);
  const [end, setEnd] = useState(defaultStart + 3);
  const [slotFamily, setSlotFamily] = useState("");

  const handleSubmit = () => {
    const count = end - start + 1;
    if (count < 1 || !prefix.trim()) return;
    onBulkAdd(prefix.trim(), start, count, slotFamily.trim());
    onClose();
  };

  return (
    <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded p-2 space-y-2">
      <div className="flex items-center gap-1.5 flex-wrap">
        <input
          className="w-20 bg-[var(--color-surface)] text-[var(--color-text-heading)] border border-[var(--color-border)] rounded px-1.5 py-1 text-xs outline-none focus:border-blue-500"
          value={prefix}
          onChange={(e) => setPrefix(e.target.value)}
          placeholder={t("Prefix")}
          onKeyDown={(e) => e.stopPropagation()}
        />
        <div className="flex items-center gap-0.5">
          <span className="text-[10px] text-[var(--color-text-muted)]">{t("from")}</span>
          <input
            type="number"
            className="w-12 bg-[var(--color-surface)] text-[var(--color-text-heading)] border border-[var(--color-border)] rounded px-1.5 py-1 text-xs outline-none focus:border-blue-500"
            value={start}
            onChange={(e) => setStart(parseInt(e.target.value) || 1)}
            min={0}
            onKeyDown={(e) => e.stopPropagation()}
          />
        </div>
        <div className="flex items-center gap-0.5">
          <span className="text-[10px] text-[var(--color-text-muted)]">{t("to")}</span>
          <input
            type="number"
            className="w-12 bg-[var(--color-surface)] text-[var(--color-text-heading)] border border-[var(--color-border)] rounded px-1.5 py-1 text-xs outline-none focus:border-blue-500"
            value={end}
            onChange={(e) => setEnd(parseInt(e.target.value) || 1)}
            min={start}
            max={999}
            onKeyDown={(e) => e.stopPropagation()}
          />
        </div>
      </div>
      <div className="flex items-center gap-1.5">
        <span className="text-[10px] text-[var(--color-text-muted)]">{t("Family:")}</span>
        <input
          className="flex-1 bg-[var(--color-surface)] text-[var(--color-text-heading)] border border-[var(--color-border)] rounded px-1.5 py-1 text-xs outline-none focus:border-blue-500"
          value={slotFamily}
          onChange={(e) => setSlotFamily(e.target.value)}
          placeholder={t("(optional, e.g. yamaha-my)")}
          list={`slot-families-${nodeId}`}
          onKeyDown={(e) => e.stopPropagation()}
        />
      </div>
      <div className="flex items-center gap-1.5">
        <button
          onClick={handleSubmit}
          className="px-2 py-1 text-xs rounded bg-blue-600 text-white hover:bg-blue-500 transition-colors cursor-pointer"
        >
          {t("Add {n}", { n: Math.max(0, end - start + 1) })}
        </button>
        <button
          onClick={onClose}
          className="px-2 py-1 text-xs rounded bg-[var(--color-surface)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] border border-[var(--color-border)] transition-colors cursor-pointer"
        >
          {t("Cancel")}
        </button>
        <span className="text-[10px] text-[var(--color-text-muted)]">
          {prefix} {start} … {prefix} {end}
        </span>
      </div>
    </div>
  );
}

function PortVisibilitySection({
  showAllPorts,
  setShowAllPorts,
  hiddenPorts: _hiddenPorts,
  setHiddenPorts,
  ports,
  node,
  nodes,
  templateHiddenSignals,
  setTemplateHiddenSignals,
  open,
  setOpen,
}: {
  showAllPorts: boolean;
  setShowAllPorts: (v: boolean) => void;
  hiddenPorts: string[];
  setHiddenPorts: React.Dispatch<React.SetStateAction<string[]>>;
  ports: PortDraft[];
  node: DeviceNode | undefined;
  nodes: import("../types").SchematicNode[];
  templateHiddenSignals: Record<string, SignalType[]>;
  setTemplateHiddenSignals: (templateId: string, hidden: SignalType[]) => void;
  open: boolean;
  setOpen: (v: boolean) => void;
}) {
  const t = useT();
  const templateId = node?.data.templateId;
  const modelLabel = node?.data.model;

  // Signal types present across all devices with this templateId
  const templateSignalTypes = useMemo(() => {
    if (!templateId) return [];
    const types = new Set<SignalType>();
    for (const n of nodes) {
      if (n.type !== "device") continue;
      if ((n.data as DeviceData).templateId !== templateId) continue;
      for (const p of (n.data as DeviceData).ports) types.add(p.signalType);
    }
    return [...types].sort() as SignalType[];
  }, [nodes, templateId]);

  const tplHidden = templateId ? (templateHiddenSignals[templateId] ?? []) : [];

  const namedPorts = ports.filter((p) => p.label.trim());

  return (
    <div>
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer transition-colors"
      >
        <span>{open ? "▾" : "▸"}</span>
        <span>{t("Port Visibility")}</span>
      </button>
      {open && (
        <div className="mt-2 space-y-3 pl-3">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={showAllPorts}
              onChange={(e) => setShowAllPorts(e.target.checked)}
              className="w-3 h-3 accent-blue-500 cursor-pointer"
            />
            <span className="text-xs text-[var(--color-text)]">{t("Show all ports (override filters)")}</span>
          </label>

          {namedPorts.length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-[9px] text-[var(--color-text-muted)]">{t("Quick:")}</span>
                <div className="flex gap-2">
                  <button
                    onClick={() => setHiddenPorts([])}
                    className="text-[9px] text-blue-600 hover:text-blue-500 cursor-pointer"
                  >
                    {t("Show All")}
                  </button>
                  <button
                    onClick={() => setHiddenPorts(namedPorts.map((p) => p.id))}
                    className="text-[9px] text-blue-600 hover:text-blue-500 cursor-pointer"
                  >
                    {t("Hide All")}
                  </button>
                </div>
              </div>
            </div>
          )}

          {templateId && templateSignalTypes.length > 0 && (
            <div>
              <div className="text-[9px] text-[var(--color-text-muted)] mb-1">
                {t("Hide on all “{name}” devices:", { name: modelLabel || t("this template") })}
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-1">
                {templateSignalTypes.map((st) => (
                  <label key={st} className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!tplHidden.includes(st)}
                      onChange={() => {
                        const next = tplHidden.includes(st)
                          ? tplHidden.filter((s) => s !== st)
                          : [...tplHidden, st];
                        setTemplateHiddenSignals(templateId, next);
                      }}
                      className="w-3 h-3 accent-blue-500 cursor-pointer"
                    />
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ background: signalCssColor(st) }}
                    />
                    <span className="text-[10px] text-[var(--color-text)]">{signalLabel(st)}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function PortSection({
  title,
  direction,
  deviceType,
  ports,
  onAdd,
  onBulkAdd,
  bulkRoom,
  onRemove,
  onDuplicate,
  onUpdate,
  draggedPortId,
  setDraggedPortId,
  dropTarget,
  setDropTarget,
  onDragEnd,
  hiddenPorts,
  setHiddenPorts,
  hint,
}: {
  title: string;
  direction: PortDirection;
  deviceType: string;
  ports: PortDraft[];
  /** One-line guidance under the section header. */
  hint?: string;
  onAdd: () => void;
  onBulkAdd: (spec: BulkPortSpec) => void;
  bulkRoom: number;
  onRemove: (id: string) => void;
  onDuplicate: (id: string) => void;
  onUpdate: (id: string, updates: Partial<PortDraft>) => void;
  draggedPortId: string | null;
  setDraggedPortId: (id: string | null) => void;
  dropTarget: { direction: PortDirection; index: number } | null;
  setDropTarget: (target: { direction: PortDirection; index: number } | null) => void;
  onDragEnd: () => void;
  hiddenPorts: string[];
  setHiddenPorts: React.Dispatch<React.SetStateAction<string[]>>;
}) {
  const t = useT();
  const sectionRef = useRef<HTMLDivElement>(null);
  const [showBulkAdd, setShowBulkAdd] = useState(false);

  const handleSectionDragOver = (e: DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (ports.length === 0) {
      setDropTarget({ direction, index: 0 });
    }
  };

  const handleSectionDrop = (e: DragEvent) => {
    e.preventDefault();
    onDragEnd();
  };

  const handleSectionDragLeave = (e: DragEvent) => {
    if (sectionRef.current && !sectionRef.current.contains(e.relatedTarget as Node)) {
      if (dropTarget?.direction === direction) {
        setDropTarget(null);
      }
    }
  };

  const showDropIndicator = dropTarget?.direction === direction;

  // Group ports by section for visual grouping in editor
  const groups: { section: string | undefined; ports: PortDraft[] }[] = [];
  for (const port of ports) {
    const lastGroup = groups[groups.length - 1];
    if (lastGroup && lastGroup.section === port.section) {
      lastGroup.ports.push(port);
    } else {
      groups.push({ section: port.section, ports: [port] });
    }
  }

  // Track running index across groups for drop targeting
  let runningIndex = 0;

  return (
    <div
      ref={sectionRef}
      onDragOver={handleSectionDragOver}
      onDrop={handleSectionDrop}
      onDragLeave={handleSectionDragLeave}
    >
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
          {title}
        </span>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowBulkAdd(!showBulkAdd)}
            className="text-[10px] text-blue-600 hover:text-blue-500 cursor-pointer"
          >
            + {t("Bulk Add")}
          </button>
          <button
            onClick={onAdd}
            className="text-[10px] text-blue-600 hover:text-blue-500 cursor-pointer"
          >
            + {t("Add")}
          </button>
        </div>
      </div>

      {hint && (
        <div className="text-[10px] text-[var(--color-text-muted)] px-1 pb-1.5">{hint}</div>
      )}

      {showBulkAdd && (
        <BulkAddForm
          direction={direction}
          deviceType={deviceType}
          onBulkAdd={onBulkAdd}
          bulkRoom={bulkRoom}
          onClose={() => setShowBulkAdd(false)}
        />
      )}

      {ports.length === 0 && !showDropIndicator && (
        <div className="text-[10px] text-[var(--color-text-muted)] italic px-1 py-2">
          {t('No {kind} — click "+ Add" or drag a port here', { kind: title.toLowerCase() })}
        </div>
      )}
      {ports.length === 0 && showDropIndicator && (
        <div className="h-1 bg-blue-500 rounded-full my-1" />
      )}

      <div className="space-y-0">
        {groups.map((group, gi) => {
          const startIndex = runningIndex;
          runningIndex += group.ports.length;

          return (
            <div key={gi}>
              {group.section && (
                <div className="text-[9px] text-[var(--color-text-muted)] uppercase tracking-wider bg-[var(--color-surface)] px-1.5 py-0.5 mt-1 mb-0.5 rounded border-b border-[var(--color-border)]/30">
                  {group.section}
                </div>
              )}
              {group.ports.map((port, i) => (
                <PortRow
                  key={port.id}
                  port={port}
                  index={startIndex + i}
                  direction={direction}
                  deviceType={deviceType}
                  onRemove={() => onRemove(port.id)}
                  onDuplicate={() => onDuplicate(port.id)}
                  onUpdate={(u) => onUpdate(port.id, u)}
                  isDragging={draggedPortId === port.id}
                  setDraggedPortId={setDraggedPortId}
                  dropTarget={dropTarget}
                  setDropTarget={setDropTarget}
                  onDragEnd={onDragEnd}
                  isLast={startIndex + i === ports.length - 1}
                  isHidden={hiddenPorts.includes(port.id)}
                  onToggleVisibility={() => {
                    setHiddenPorts((prev) =>
                      prev.includes(port.id)
                        ? prev.filter((id) => id !== port.id)
                        : [...prev, port.id]
                    );
                  }}
                />
              ))}
              {/* Close a section that runs into unsectioned ports, so the next
                  port doesn't read as part of this section. A following section
                  needs nothing — its own header is the boundary. */}
              {group.section && groups[gi + 1] && !groups[gi + 1].section && (
                <div
                  className="border-b border-[var(--color-border)]/30 mx-1 mt-1 mb-0.5"
                  aria-hidden
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function PortRow({
  port,
  index,
  direction,
  deviceType,
  onRemove,
  onDuplicate,
  onUpdate,
  isDragging,
  setDraggedPortId,
  dropTarget,
  setDropTarget,
  onDragEnd,
  isLast,
  isHidden,
  onToggleVisibility,
}: {
  port: PortDraft;
  index: number;
  direction: PortDirection;
  deviceType: string;
  onRemove: () => void;
  onDuplicate: () => void;
  onUpdate: (updates: Partial<PortDraft>) => void;
  isDragging: boolean;
  setDraggedPortId: (id: string | null) => void;
  dropTarget: { direction: PortDirection; index: number } | null;
  setDropTarget: (target: { direction: PortDirection; index: number } | null) => void;
  onDragEnd: () => void;
  isLast: boolean;
  isHidden: boolean;
  onToggleVisibility: () => void;
}) {
  const t = useT();
  useTypeRegistryVersion(); // the signal / connector pickers list community types
  const rowRef = useRef<HTMLDivElement>(null);
  const [showSection, setShowSection] = useState(false);
  const [showNotes, setShowNotes] = useState(false);
  const [showExclusiveGroup, setShowExclusiveGroup] = useState(false);

  const handleDragStart = (e: DragEvent) => {
    e.dataTransfer.setData(MIME, port.id);
    e.dataTransfer.effectAllowed = "move";
    setDraggedPortId(port.id);
  };

  const handleDragOver = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "move";

    const rect = rowRef.current?.getBoundingClientRect();
    if (!rect) return;
    const midY = rect.top + rect.height / 2;
    const insertIndex = e.clientY < midY ? index : index + 1;
    setDropTarget({ direction, index: insertIndex });
  };

  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onDragEnd();
  };

  const showIndicatorBefore =
    dropTarget?.direction === direction && dropTarget.index === index;
  const showIndicatorAfter =
    isLast && dropTarget?.direction === direction && dropTarget.index === index + 1;

  // Secondary controls share one compact line under the port, so the name input
  // keeps the primary row to itself instead of being squeezed by every badge
  // that accumulates to its right (#303). Unset badges stay faint rather than
  // hidden until hover: they hold their space either way, so hiding them would
  // only leave a blank strip under every port on a long list.
  const badgeClass = (active: boolean, activeClass: string) =>
    `text-[9px] px-1 py-0.5 rounded cursor-pointer transition-colors shrink-0 select-none ${
      active
        ? activeClass
        : "text-[var(--color-text-muted)] opacity-70 group-hover:opacity-100 hover:text-[var(--color-text)] hover:bg-[var(--color-surface)]"
    }`;

  const secondaryControl = (id: PortRowControlId) => {
    const title = t(PORT_ROW_CONTROL_TITLES[id]);
    switch (id) {
      case "trunk":
        return (
          <label
            key={id}
            className={badgeClass(!!port.isMulticable, "bg-purple-100 text-purple-600")}
            title={title}
          >
            <input
              type="checkbox"
              checked={port.isMulticable ?? false}
              onChange={(e) => onUpdate({ isMulticable: e.target.checked || undefined, channelCount: e.target.checked ? (port.channelCount ?? 0) : undefined })}
              className="hidden"
            />
            {port.isMulticable ? `T${port.channelCount ?? 0}` : "T"}
          </label>
        );
      case "channel-count":
        return (
          <input
            key={id}
            type="number"
            min={0}
            className="w-8 bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-1 py-0.5 text-[10px] text-[var(--color-text-heading)] outline-none focus:border-blue-500 shrink-0"
            value={port.channelCount ?? 0}
            onChange={(e) => onUpdate({ channelCount: parseInt(e.target.value) || 0 })}
            title={title}
            onKeyDown={(e) => e.stopPropagation()}
          />
        );
      case "multi-connect":
        return (
          <label
            key={id}
            className={badgeClass(!!port.multiConnect, "bg-amber-100 text-amber-700")}
            title={title}
          >
            <input
              type="checkbox"
              checked={port.multiConnect ?? false}
              onChange={(e) => onUpdate({ multiConnect: e.target.checked || undefined })}
              className="hidden"
            />
            M
          </label>
        );
      case "direct-attach":
        return (
          <label
            key={id}
            className={badgeClass(!!port.directAttach, "bg-green-100 text-green-700")}
            title={title}
          >
            <input
              type="checkbox"
              checked={port.directAttach ?? false}
              onChange={(e) => onUpdate({ directAttach: e.target.checked || undefined })}
              className="hidden"
            />
            DA
          </label>
        );
      case "section":
        return (
          <button
            key={id}
            onClick={() => setShowSection(!showSection)}
            className={badgeClass(!!port.section, "bg-blue-100 text-blue-600 hover:bg-blue-200")}
            title={title}
          >
            {port.section || "§"}
          </button>
        );
      case "exclusive-group":
        return (
          <button
            key={id}
            onClick={() => setShowExclusiveGroup(!showExclusiveGroup)}
            className={badgeClass(!!port.exclusiveGroup, "bg-neutral-200 text-neutral-900 hover:bg-neutral-100")}
            title={port.exclusiveGroup ? t("Exclusive group: {group}", { group: port.exclusiveGroup }) : title}
          >
            {port.exclusiveGroup ? `Ex: ${port.exclusiveGroup}` : "Ex"}
          </button>
        );
      case "notes":
        return (
          <button
            key={id}
            onClick={() => setShowNotes(!showNotes)}
            className={badgeClass(!!port.notes, "bg-amber-100 text-amber-700 hover:bg-amber-200")}
            title={port.notes || title}
          >
            N
          </button>
        );
      case "flip":
        return (
          <button
            key={id}
            onClick={() => onUpdate({ flipped: !port.flipped || undefined })}
            className={badgeClass(!!port.flipped, "bg-purple-100 text-purple-700 hover:bg-purple-200")}
            title={title}
          >
            ⇄
          </button>
        );
      default: {
        // Adding an id to portRowControls.ts without rendering it here is a
        // compile error, not a silently missing control.
        const unhandled: never = id;
        return unhandled;
      }
    }
  };

  return (
    <>
      {showIndicatorBefore && (
        <div className="h-0.5 bg-blue-500 rounded-full my-0.5" />
      )}
      <div
        ref={rowRef}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
        className={`group pt-0.5 pb-1.5 ${
          isDragging ? "opacity-30" : ""
        } ${isHidden ? "opacity-50" : ""}`}
      >
        {/* Never wrap: the actions sit at the end of this line, and a wrapped
            line would reserve blank height on every row (they only appear on
            hover). Every control here is width-capped so the row always fits. */}
        <div className="flex items-center gap-1.5">
          {/* Drag handle */}
          <span
            draggable
            onDragStart={handleDragStart}
            onDragEnd={() => {
              setDraggedPortId(null);
              setDropTarget(null);
            }}
            className="text-[var(--color-text-muted)] cursor-grab active:cursor-grabbing text-[10px] select-none shrink-0"
            title={t("Drag to reorder")}
          >
            ⠿
          </span>

          {/* Eye toggle for port visibility */}
          <button
            onClick={onToggleVisibility}
            className="shrink-0 cursor-pointer transition-colors"
            title={isHidden ? t("Show port on schematic") : t("Hide port on schematic")}
          >
            {isHidden ? (
              <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 text-[var(--color-text-muted)]" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
                <path d="M2 2l12 12" />
                <path d="M6.5 6.5a2 2 0 0 0 2.8 2.8" />
                <path d="M4.2 4.2C3 5.1 2 6.4 2 8c1.3 3 3.5 5 6 5 1.2 0 2.3-.4 3.3-1.2M13.4 11.4C14.6 10.4 15.3 9.2 16 8c-1.3-3-3.5-5-6-5-.7 0-1.4.1-2 .4" />
              </svg>
            ) : (
              <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 text-[var(--color-text)]" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
                <path d="M2 8c1.3-3 3.5-5 6-5s4.7 2 6 5c-1.3 3-3.5 5-6 5S3.3 11 2 8z" />
                <circle cx="8" cy="8" r="2" />
              </svg>
            )}
          </button>

          <div
            className="w-2.5 h-2.5 rounded-full shrink-0"
            style={{ background: signalCssColor(port.signalType) }}
          />

          {/* min-w floor, not min-w-0: flex-1 with no minimum let every other
              control take its content width and leave the name whatever was
              left, which is how it collapsed to a few characters (#303, #235). */}
          <input
            className="flex-1 min-w-[112px] bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-2 py-1 text-xs text-[var(--color-text-heading)] outline-none focus:border-blue-500"
            value={port.label}
            onChange={(e) => onUpdate({ label: e.target.value })}
            placeholder={t("Port label")}
            onKeyDown={(e) => e.stopPropagation()}
          />

          {direction === "passthrough" ? (
            <select
              className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-1.5 py-1 text-xs text-[var(--color-text-heading)] outline-none focus:border-blue-500 cursor-pointer"
              value={port.inheritsSignal ? "" : port.signalType}
              onChange={(e) => {
                const v = e.target.value;
                if (v === "") {
                  onUpdate({ signalType: "custom", inheritsSignal: true });
                } else if (v === NEW_TYPE_VALUE) {
                  requestNewType("signal", (id) => onUpdate({ signalType: id, inheritsSignal: undefined }));
                } else {
                  onUpdate({ signalType: v as SignalType, inheritsSignal: undefined });
                }
              }}
            >
              <option value="">{t("(inherits from connection)")}</option>
              {signalsByLabel().map((t) => (
                <option key={t} value={t}>{signalLabel(t)}</option>
              ))}
              <option value={NEW_TYPE_VALUE}>{t(NEW_TYPE_OPTION_LABEL.signal)}</option>
            </select>
          ) : (
            <select
              className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-1.5 py-1 text-xs text-[var(--color-text-heading)] outline-none focus:border-blue-500 cursor-pointer max-w-[120px]"
              value={port.signalType}
              onChange={(e) => {
                const pick = (newSignal: SignalType) => onUpdate({
                  signalType: newSignal,
                  connectorType: defaultConnector(newSignal),
                });
                if (e.target.value === NEW_TYPE_VALUE) requestNewType("signal", pick);
                else pick(e.target.value as SignalType);
              }}
              data-testid="port-signal-select"
            >
              {signalsByLabel().map((t) => (
                <option key={t} value={t}>
                  {signalLabel(t)}
                </option>
              ))}
              <option value={NEW_TYPE_VALUE}>{t(NEW_TYPE_OPTION_LABEL.signal)}</option>
            </select>
          )}

          {direction !== "passthrough" && (
            <select
              className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-1 py-1 text-[10px] text-[var(--color-text-heading)] outline-none focus:border-blue-500 cursor-pointer max-w-[80px]"
              value={port.connectorType ?? defaultConnector(port.signalType)}
              onChange={(e) => {
                if (e.target.value === NEW_TYPE_VALUE) requestNewType("connector", (id) => onUpdate({ connectorType: id }));
                else onUpdate({ connectorType: e.target.value as ConnectorType });
              }}
              title={t("Connector type")}
              data-testid="port-connector-select"
            >
              {connectorGroupEntries().map(([groupName, types]) => (
                <optgroup key={groupName} label={t(groupName)}>
                  {types.map((c) => (
                    <option key={c} value={c}>
                      {connectorLabel(c)}
                    </option>
                  ))}
                </optgroup>
              ))}
              <option value={NEW_TYPE_VALUE}>{t(NEW_TYPE_OPTION_LABEL.connector)}</option>
            </select>
          )}

          {/* Connector gender — only shown for connectors where M/F genuinely varies */}
          {direction !== "passthrough" && (() => {
            const ct = port.connectorType ?? defaultConnector(port.signalType);
            if (!CONNECTORS_WITH_GENDER_VARIATION.has(ct)) return null;
            const resolved = resolvePortGender({
              id: port.id,
              label: port.label,
              signalType: port.signalType,
              direction: port.direction,
              connectorType: ct,
              gender: port.gender,
            });
            const isOverride = port.gender != null;
            return (
              <select
                className={`border border-[var(--color-border)] rounded px-1 py-1 text-[10px] outline-none focus:border-blue-500 cursor-pointer shrink-0 max-w-[76px] ${
                  isOverride
                    ? "bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300"
                    : "bg-[var(--color-surface)] text-[var(--color-text-muted)]"
                }`}
                value={port.gender ?? ""}
                onChange={(e) => {
                  const v = e.target.value;
                  onUpdate({ gender: v === "" ? undefined : (v as Gender) });
                }}
                title={isOverride
                  ? t("Connector gender (overridden)")
                  : t("Connector gender (auto: {value})", { value: resolved ?? "—" })}
              >
                <option value="">{resolved ? t("{value} (auto)", { value: resolved === "male" ? t("M") : t("F") }) : "—"}</option>
                <option value="male">{t("Male")}</option>
                <option value="female">{t("Female")}</option>
              </select>
            );
          })()}

          {/* Duplicate port */}
          <button
            onClick={onDuplicate}
            className="text-[var(--color-text-muted)] hover:text-blue-500 cursor-pointer px-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
            title={t("Duplicate port")}
          >
            <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
              <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" />
              <path d="M10.5 5.5V4A1.5 1.5 0 0 0 9 2.5H4A1.5 1.5 0 0 0 2.5 4v5A1.5 1.5 0 0 0 4 10.5h1.5" />
            </svg>
          </button>

          <button
            onClick={onRemove}
            className="text-red-400/60 hover:text-red-500 text-sm cursor-pointer px-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
            title={t("Remove port")}
          >
            &times;
          </button>
        </div>

        {/* Secondary per-port controls, on the same pl-6 indent the section and
            note editors below use. The rule and the tight gap above it tie the
            line to the port it belongs to — the row's pb keeps the next port
            further away than this line is. */}
        <div className="flex flex-wrap items-center gap-1 ml-[7px] pl-4 pt-0.5 border-l border-[var(--color-border)]/40">
          {visiblePortRowControls({ deviceType, isMulticable: !!port.isMulticable }).map(secondaryControl)}
        </div>
      </div>

      {showSection && (
        <div className="flex items-center gap-1.5 pl-6 pb-1">
          <span className="text-[9px] text-[var(--color-text-muted)]">{t("Section:")}</span>
          <input
            className="flex-1 bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-1.5 py-0.5 text-[10px] outline-none focus:border-blue-500"
            value={port.section || ""}
            onChange={(e) => onUpdate({ section: e.target.value || undefined })}
            placeholder={t("e.g. Cameras")}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter") setShowSection(false);
            }}
            autoFocus
          />
          <button
            onClick={() => setShowSection(false)}
            className="text-[10px] text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
          >
            {t("Done")}
          </button>
        </div>
      )}

      {showExclusiveGroup && (
        <div className="flex items-center gap-1.5 pl-6 pb-1">
          <span className="text-[9px] text-[var(--color-text-muted)]">{t("Exclusive group:")}</span>
          <input
            className="flex-1 bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-1.5 py-0.5 text-[10px] outline-none focus:border-blue-500"
            value={port.exclusiveGroup || ""}
            onChange={(e) => onUpdate({ exclusiveGroup: e.target.value.trim() ? e.target.value : undefined })}
            onBlur={(e) => onUpdate({ exclusiveGroup: normalizeExclusiveGroup(e.target.value) })}
            placeholder={t("e.g. in1 — same name on the front and rear jack")}
            maxLength={100}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter") setShowExclusiveGroup(false);
            }}
            autoFocus
          />
          <button
            onClick={() => setShowExclusiveGroup(false)}
            className="text-[10px] text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
          >
            {t("Done")}
          </button>
        </div>
      )}

      {showNotes && (
        <div className="flex items-center gap-1.5 pl-6 pb-1">
          <span className="text-[9px] text-[var(--color-text-muted)]">{t("Note:")}</span>
          <input
            className="flex-1 bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-1.5 py-0.5 text-[10px] outline-none focus:border-blue-500"
            value={port.notes || ""}
            onChange={(e) => onUpdate({ notes: e.target.value || undefined })}
            placeholder={t("e.g. East wall plate, Drop 3")}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter") setShowNotes(false);
            }}
            autoFocus
          />
          <button
            onClick={() => setShowNotes(false)}
            className="text-[10px] text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
          >
            {t("Done")}
          </button>
        </div>
      )}

      {/* Passthrough rear/front connector block */}
      {direction === "passthrough" && (
        <div className="pl-6 pb-1 grid grid-cols-2 gap-x-4 gap-y-1">
          <div>
            <span className="block text-[9px] text-[var(--color-text-muted)] mb-0.5">{t("Rear Connector")}</span>
            <div className="flex items-center gap-1">
              <select
                className="flex-1 bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-1 py-1 text-[10px] text-[var(--color-text-heading)] outline-none focus:border-blue-500 cursor-pointer"
                value={port.rearConnectorType ?? ""}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v === NEW_TYPE_VALUE) requestNewType("connector", (id) => onUpdate({ rearConnectorType: id }));
                  else onUpdate({ rearConnectorType: v ? (v as ConnectorType) : undefined });
                }}
                title={t("Rear connector type")}
              >
                <option value="">{t("(unset)")}</option>
                {connectorGroupEntries().map(([groupName, types]) => (
                  <optgroup key={groupName} label={t(groupName)}>
                    {types.map((c) => (
                      <option key={c} value={c}>{connectorLabel(c)}</option>
                    ))}
                  </optgroup>
                ))}
                <option value={NEW_TYPE_VALUE}>{t(NEW_TYPE_OPTION_LABEL.connector)}</option>
              </select>
              {port.rearConnectorType && CONNECTORS_WITH_GENDER_VARIATION.has(port.rearConnectorType) && (
                <select
                  className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-1 py-1 text-[10px] text-[var(--color-text-heading)] outline-none focus:border-blue-500 cursor-pointer shrink-0"
                  value={port.rearGender ?? ""}
                  onChange={(e) => {
                    const v = e.target.value;
                    onUpdate({ rearGender: v === "" ? undefined : (v as Gender) });
                  }}
                  title={t("Rear gender")}
                >
                  <option value="">—</option>
                  <option value="male">M</option>
                  <option value="female">F</option>
                </select>
              )}
            </div>
          </div>
          <div>
            <span className="block text-[9px] text-[var(--color-text-muted)] mb-0.5">{t("Front Connector")}</span>
            <div className="flex items-center gap-1">
              <select
                className="flex-1 bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-1 py-1 text-[10px] text-[var(--color-text-heading)] outline-none focus:border-blue-500 cursor-pointer"
                value={port.frontConnectorType ?? ""}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v === NEW_TYPE_VALUE) requestNewType("connector", (id) => onUpdate({ frontConnectorType: id }));
                  else onUpdate({ frontConnectorType: v ? (v as ConnectorType) : undefined });
                }}
                title={t("Front connector type")}
              >
                <option value="">{t("(unset)")}</option>
                {connectorGroupEntries().map(([groupName, types]) => (
                  <optgroup key={groupName} label={t(groupName)}>
                    {types.map((c) => (
                      <option key={c} value={c}>{connectorLabel(c)}</option>
                    ))}
                  </optgroup>
                ))}
                <option value={NEW_TYPE_VALUE}>{t(NEW_TYPE_OPTION_LABEL.connector)}</option>
              </select>
              {port.frontConnectorType && CONNECTORS_WITH_GENDER_VARIATION.has(port.frontConnectorType) && (
                <select
                  className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-1 py-1 text-[10px] text-[var(--color-text-heading)] outline-none focus:border-blue-500 cursor-pointer shrink-0"
                  value={port.frontGender ?? ""}
                  onChange={(e) => {
                    const v = e.target.value;
                    onUpdate({ frontGender: v === "" ? undefined : (v as Gender) });
                  }}
                  title={t("Front gender")}
                >
                  <option value="">—</option>
                  <option value="male">M</option>
                  <option value="female">F</option>
                </select>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Network Config (collapsible, only for addressable network signal types) */}
      {NETWORK_SIGNAL_TYPES.has(port.signalType) && (
        <>
          <label className="pl-6 flex items-center gap-1 text-[9px] text-[var(--color-text-muted)]">
            <input
              type="checkbox"
              checked={port.addressable !== false}
              onChange={(e) => onUpdate({ addressable: e.target.checked ? undefined : false })}
              className="cursor-pointer"
            />
            {t("Addressable (has IP)")}
          </label>
          {port.addressable !== false && (
            <PortNetworkSection
              config={port.networkConfig}
              onChange={(nc) => onUpdate({ networkConfig: nc })}
              portId={port.id}
              poeDrawW={port.poeDrawW}
              onPoeDrawChange={(v) => onUpdate({ poeDrawW: v })}
              linkSpeed={port.linkSpeed}
              onLinkSpeedChange={(v) => onUpdate({ linkSpeed: v })}
              signalType={port.signalType}
              danteNetz={port.danteNetz}
              onDanteNetzChange={(v) => onUpdate({ danteNetz: v })}
              poeUnbekannt={port.poeUnbekannt}
              onPoeUnbekanntChange={(v) => onUpdate({ poeUnbekannt: v })}
            />
          )}
        </>
      )}

      {/* USB-C Power Delivery (per-port — USB-C doesn't pool a shared budget like PoE) */}
      {port.connectorType === "usb-c" && (
        <div className="pl-6 mb-0.5 flex items-center gap-1.5">
          <span className="text-[9px] text-[var(--color-text-muted)] shrink-0">{t("USB-C PD (W):")}</span>
          <input
            className="w-20 bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-1.5 py-0.5 text-[10px] outline-none focus:border-blue-500"
            type="number"
            value={port.usbcPowerSourceW ?? ""}
            onChange={(e) => onUpdate({ usbcPowerSourceW: e.target.value ? Number(e.target.value) : undefined })}
            placeholder={t("Delivers")}
            min={0}
            onKeyDown={(e) => e.stopPropagation()}
            title={t("Watts this port can deliver (source — charger, dock, laptop)")}
          />
          <input
            className="w-20 bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-1.5 py-0.5 text-[10px] outline-none focus:border-blue-500"
            type="number"
            value={port.usbcPowerDrawW ?? ""}
            onChange={(e) => onUpdate({ usbcPowerDrawW: e.target.value ? Number(e.target.value) : undefined })}
            placeholder={t("Draws")}
            min={0}
            onKeyDown={(e) => e.stopPropagation()}
            title={t("Watts this port consumes (sink — bus-powered device)")}
          />
        </div>
      )}

      {/* Capabilities (collapsible, only for video signal types) */}
      {VIDEO_SIGNAL_TYPES.has(port.signalType) && (
        <PortCapabilitiesSection
          capabilities={port.capabilities}
          onChange={(caps) => onUpdate({ capabilities: caps })}
        />
      )}

      {showIndicatorAfter && (
        <div className="h-0.5 bg-blue-500 rounded-full my-0.5" />
      )}
    </>
  );
}

const LINK_SPEED_OPTIONS = ["", "100M", "1G", "2.5G", "5G", "10G", "25G", "40G", "100G"];

function PortNetworkSection({
  config,
  onChange,
  portId,
  poeDrawW,
  onPoeDrawChange,
  linkSpeed,
  onLinkSpeedChange,
  signalType,
  danteNetz,
  onDanteNetzChange,
  poeUnbekannt,
  onPoeUnbekanntChange,
}: {
  config?: PortNetworkConfig;
  onChange: (config: PortNetworkConfig) => void;
  portId: string;
  poeDrawW?: number;
  onPoeDrawChange: (v: number | undefined) => void;
  linkSpeed?: string;
  onLinkSpeedChange: (v: string | undefined) => void;
  signalType: string;
  danteNetz?: "primary" | "secondary";
  onDanteNetzChange: (v: "primary" | "secondary" | undefined) => void;
  poeUnbekannt?: boolean;
  onPoeUnbekanntChange: (v: boolean | undefined) => void;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const c = config ?? {};
  const hasData = c.ip || c.subnetMask || c.gateway || c.vlan || c.vlanKey || c.tagged?.length || c.dhcp;
  const vlans = useSchematicStore((s) => s.netzwerk.vlans);
  const vlanUnbekannt = !!c.vlanKey && !vlans.some((v) => v.key === c.vlanKey);

  // Duplicate IP detection
  const nodes = useSchematicStore((s) => s.nodes);
  const editingNodeId = useSchematicStore((s) => s.editingNodeId);
  const duplicateWarning = useMemo(() => {
    const ip = c.ip?.trim();
    if (!ip) return undefined;
    const dupes = findDuplicateIps(nodes);
    const entries = dupes.get(ip);
    if (!entries) return undefined;
    const others = entries.filter((e) => !(e.nodeId === editingNodeId && e.portId === portId));
    if (others.length === 0) return undefined;
    return t("Duplicate IP — also used by: {devices}", {
      devices: others.map((e) => `${e.deviceLabel} (${e.portLabel})`).join(", "),
    });
  }, [nodes, c.ip, editingNodeId, portId]);

  const vlanInvalid = c.vlan != null && !isValidVlan(c.vlan);

  return (
    <div className="pl-6 mb-0.5">
      <button
        onClick={() => setOpen(!open)}
        className={`text-[9px] cursor-pointer transition-colors ${
          hasData ? "text-blue-600" : "text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
        }`}
      >
        {open ? "▾" : "▸"} {hasData ? t("Network (configured)") : t("Network")}
      </button>
      {open && (
        <div className="grid grid-cols-2 gap-1 mt-1">
          <label className="flex items-center gap-1 col-span-2 text-[9px] text-[var(--color-text-muted)]">
            <input
              type="checkbox"
              checked={c.dhcp ?? false}
              onChange={(e) => onChange({ ...c, dhcp: e.target.checked })}
              className="cursor-pointer"
            />
            {t("DHCP")}
          </label>
          <IpInput
            value={c.ip ?? ""}
            onChange={(v) => {
              const update: typeof c = { ...c, ip: v || undefined };
              if (v && isValidIpv4(v) && !c.subnetMask) update.subnetMask = "255.255.255.0";
              onChange(update);
            }}
            placeholder={t("IP Address")}
            disabled={c.dhcp}
            duplicateWarning={duplicateWarning}
          />
          <IpInput
            value={c.subnetMask ?? ""}
            onChange={(v) => onChange({ ...c, subnetMask: v || undefined })}
            placeholder={t("Subnet Mask")}
            disabled={c.dhcp}
            validate={isValidSubnetMask}
          />
          <IpInput
            value={c.gateway ?? ""}
            onChange={(v) => onChange({ ...c, gateway: v || undefined })}
            placeholder={t("Gateway")}
            disabled={c.dhcp}
          />
          {/* A port names its VLAN by the table's key; the number follows the table (SPEC-netzwerk-vlan.md). */}
          <select
            className={`bg-[var(--color-surface)] border rounded px-1 py-0.5 text-[10px] outline-none cursor-pointer ${
              vlanInvalid || vlanUnbekannt ? "border-red-400" : "border-[var(--color-border)] focus:border-blue-500"
            }`}
            value={c.vlanKey ?? ""}
            onChange={(e) => {
              const key = e.target.value || undefined;
              const nummer = vlans.find((v) => v.key === key)?.nummer;
              const next: PortNetworkConfig = { ...c, vlanKey: key, vlan: nummer };
              if (!key) delete next.vlanKey;
              if (nummer === undefined) delete next.vlan;
              onChange(next);
            }}
            title={vlanUnbekannt ? t("This VLAN is not in the drawing's VLAN table.") : t("VLAN (from Edit > Network...)")}
          >
            <option value="">{vlans.length > 0 ? t("VLAN —") : t("VLAN (no table yet)")}</option>
            {vlans.map((v) => (
              <option key={v.key} value={v.key}>{v.nummer !== undefined ? `${v.name} (${v.nummer})` : v.name}</option>
            ))}
            {vlanUnbekannt && <option value={c.vlanKey}>{c.vlanKey}?</option>}
          </select>
          <select
            className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-1 py-0.5 text-[10px] outline-none focus:border-blue-500 cursor-pointer"
            value={linkSpeed ?? ""}
            onChange={(e) => onLinkSpeedChange(e.target.value || undefined)}
          >
            {LINK_SPEED_OPTIONS.map((s) => (
              <option key={s} value={s}>{s || t("Speed")}</option>
            ))}
          </select>
          <input
            className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-1 py-0.5 text-[10px] outline-none focus:border-blue-500"
            type="number"
            value={poeDrawW ?? ""}
            onChange={(e) => onPoeDrawChange(e.target.value ? Number(e.target.value) : undefined)}
            placeholder={t("PoE (W)")}
            min={0}
            onKeyDown={(e) => e.stopPropagation()}
          />
          <label className="flex items-center gap-1 col-span-2 text-[9px] text-[var(--color-text-muted)]" title={t("The PoE draw depends on the model; Odoo lists it as an open point.")}>
            <input
              type="checkbox"
              checked={poeUnbekannt ?? false}
              onChange={(e) => onPoeUnbekanntChange(e.target.checked ? true : undefined)}
              className="cursor-pointer"
            />
            {t("PoE draw depends on the model")}
          </label>
          {vlans.length > 0 && (
            <details className="col-span-2 text-[9px] text-[var(--color-text-muted)]" title={t("VLANs this port also carries tagged (access point, hypervisor, PC with tagging). The switch port becomes a trunk.")}>
              <summary className="cursor-pointer">
                {t("Also tagged")}: {(c.tagged ?? []).length ? (c.tagged ?? []).map((k) => vlans.find((v) => v.key === k)?.name ?? `${k}?`).join(", ") : "—"}
              </summary>
              <div className="flex flex-wrap gap-x-2">
                {vlans.filter((v) => v.key !== c.vlanKey).map((v) => (
                  <label key={v.key} className="flex items-center gap-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={(c.tagged ?? []).includes(v.key)}
                      onChange={(e) => {
                        const alt = c.tagged ?? [];
                        const tagged = e.target.checked ? [...alt, v.key] : alt.filter((k) => k !== v.key);
                        const next: PortNetworkConfig = { ...c, tagged };
                        if (tagged.length === 0) delete next.tagged;
                        onChange(next);
                      }}
                    />
                    {v.name}
                  </label>
                ))}
              </div>
            </details>
          )}
          {signalType === "dante" && (
            <label className="flex items-center gap-1 col-span-2 text-[9px] text-[var(--color-text-muted)]">
              {t("Dante network")}
              <select
                className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-1 py-0.5 text-[10px] outline-none focus:border-blue-500 cursor-pointer"
                value={danteNetz ?? ""}
                onChange={(e) => onDanteNetzChange((e.target.value || undefined) as "primary" | "secondary" | undefined)}
              >
                <option value="">—</option>
                <option value="primary">{t("Primary")}</option>
                <option value="secondary">{t("Secondary")}</option>
              </select>
            </label>
          )}
        </div>
      )}
    </div>
  );
}

function DhcpServerSection({
  dhcpServer,
  onChange,
}: {
  dhcpServer: DhcpServerConfig | undefined;
  onChange: (cfg: DhcpServerConfig | undefined) => void;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const cfg = dhcpServer ?? { enabled: false };
  const enabled = cfg.enabled;

  const startInvalid = cfg.rangeStart ? !isValidIpv4(cfg.rangeStart) : false;
  const endInvalid = cfg.rangeEnd ? !isValidIpv4(cfg.rangeEnd) : false;
  const maskInvalid = cfg.subnetMask ? !isValidSubnetMask(cfg.subnetMask) : false;
  const gatewayInvalid = cfg.gateway ? !isValidIpv4(cfg.gateway) : false;

  const handleToggle = (checked: boolean) => {
    if (checked) {
      onChange({ ...cfg, enabled: true });
    } else {
      onChange({ ...cfg, enabled: false });
    }
  };

  return (
    <div>
      <button
        onClick={() => setOpen(!open)}
        className={`flex items-center gap-1 text-[10px] uppercase tracking-wider cursor-pointer transition-colors ${
          enabled
            ? "text-blue-600 hover:text-blue-500"
            : "text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
        }`}
      >
        <span>{open ? "▾" : "▸"}</span>
        <span>{enabled ? t("DHCP Server (active)") : t("DHCP Server")}</span>
      </button>
      {open && (
        <div className="mt-2 space-y-2 pl-3">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => handleToggle(e.target.checked)}
              className="w-3 h-3 accent-blue-500 cursor-pointer"
            />
            <span className="text-xs text-[var(--color-text)]">{t("This device serves DHCP on its network")}</span>
          </label>
          {enabled && (
            <div className="grid grid-cols-2 gap-1">
              <div>
                <IpInput
                  value={cfg.rangeStart ?? ""}
                  onChange={(v) => onChange({ ...cfg, rangeStart: v || undefined })}
                  placeholder={t("Pool Start")}
                />
                {startInvalid && (
                  <div className="text-[9px] text-red-500 mt-0.5">{t("Invalid IP")}</div>
                )}
              </div>
              <div>
                <IpInput
                  value={cfg.rangeEnd ?? ""}
                  onChange={(v) => onChange({ ...cfg, rangeEnd: v || undefined })}
                  placeholder={t("Pool End")}
                />
                {endInvalid && (
                  <div className="text-[9px] text-red-500 mt-0.5">{t("Invalid IP")}</div>
                )}
              </div>
              <div>
                <IpInput
                  value={cfg.subnetMask ?? ""}
                  onChange={(v) => onChange({ ...cfg, subnetMask: v || undefined })}
                  placeholder={t("Subnet Mask")}
                  validate={isValidSubnetMask}
                />
                {maskInvalid && (
                  <div className="text-[9px] text-red-500 mt-0.5">{t("Invalid mask")}</div>
                )}
              </div>
              <div>
                <IpInput
                  value={cfg.gateway ?? ""}
                  onChange={(v) => onChange({ ...cfg, gateway: v || undefined })}
                  placeholder={t("Gateway")}
                />
                {gatewayInvalid && (
                  <div className="text-[9px] text-red-500 mt-0.5">{t("Invalid IP")}</div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function SlotEditSection({
  nodeId,
  installedSlots,
  slotDefs,
  onBeforeChange,
}: {
  nodeId: string;
  installedSlots: NonNullable<DeviceData["slots"]>;
  slotDefs: SlotDefinition[];
  /** Called just before a structural slot edit (add, bulk add, remove, card swap) so the
   *  editor can put an undo step on its own stack (#412). Not for label/family typing. */
  onBeforeChange: () => void;
}) {
  const t = useT();
  const swapCard = useSchematicStore((s) => s.swapCard);
  const addSlot = useSchematicStore((s) => s.addSlot);
  const addSlots = useSchematicStore((s) => s.addSlots);
  const updateSlot = useSchematicStore((s) => s.updateSlot);
  const removeSlot = useSchematicStore((s) => s.removeSlot);
  const edges = useSchematicStore((s) => s.edges);
  const customTemplates = useSchematicStore((s) => s.customTemplates);

  const [creatingCardForSlot, setCreatingCardForSlot] = useState<string | null>(null);
  const [showBulkAdd, setShowBulkAdd] = useState(false);
  const topLevelCount = installedSlots.filter((s) => !s.parentSlotId).length;

  const knownFamilies = useMemo(
    () => [
      ...new Set([
        ...getBundledTemplates().map((t) => t.slotFamily),
        ...customTemplates.map((t) => t.slotFamily),
      ].filter((f): f is string => !!f)),
    ],
    [customTemplates],
  );

  const creatingSlot = creatingCardForSlot ? installedSlots.find((s) => s.slotId === creatingCardForSlot) : undefined;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <div className="text-[10px] uppercase tracking-wider text-[var(--color-text-muted)] font-medium">
          {installedSlots.length > 0
            ? t("Expansion Slots ({n})", { n: topLevelCount })
            : t("Expansion Slots")}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              onBeforeChange();
              addSlot(nodeId, { label: `Slot ${topLevelCount + 1}`, slotFamily: "" });
            }}
            className="text-[10px] text-blue-600 hover:text-blue-700 cursor-pointer"
          >
            + {t("Add Slot")}
          </button>
          <button
            type="button"
            onClick={() => setShowBulkAdd((v) => !v)}
            className="text-[10px] text-blue-600 hover:text-blue-700 cursor-pointer"
          >
            + {t("Bulk Add")}
          </button>
        </div>
      </div>
      {showBulkAdd && (
        <BulkAddSlotsForm
          nodeId={nodeId}
          defaultStart={topLevelCount + 1}
          onBulkAdd={(prefix, start, count, slotFamily) => {
            const slots = buildBulkSlots(prefix, start, count, slotFamily);
            if (slots.length === 0) return;
            onBeforeChange();
            addSlots(nodeId, slots);
          }}
          onClose={() => setShowBulkAdd(false)}
        />
      )}
      {installedSlots.length === 0 && (
        <div className="text-[10px] text-[var(--color-text-muted)] italic">
          {t("No expansion slots. Add a slot for devices with modular card bays.")}
        </div>
      )}
      <datalist id={`slot-families-${nodeId}`}>
        {knownFamilies.map((f) => <option key={f} value={f} />)}
      </datalist>
      {installedSlots.map((slot) => {
        // Use slotFamily from the slot itself (works for both top-level and nested)
        const family = slot.slotFamily ?? slotDefs.find((d) => d.id === slot.slotId)?.slotFamily;
        const familyCards = family ? getCardsByFamily(family, customTemplates) : [];
        const isNested = !!slot.parentSlotId;

        // Count connections to this slot's ports (including descendant ports for parent slots).
        // Match descendants on whole path segments, not a raw prefix, so a sibling whose id
        // merely starts with this one (e.g. "p1" vs "p10/...") isn't counted here. (Mirrors the
        // descendant match in swapCard / removeSlot.)
        const descendantPortIds = isNested ? [] : installedSlots
          .filter((s) => !!s.parentSlotId && (s.parentSlotId === slot.slotId || s.parentSlotId.startsWith(`${slot.slotId}/`)))
          .flatMap((s) => s.portIds);
        const allPortIds = new Set([...slot.portIds, ...descendantPortIds]);
        const connCount = edges.filter((e) => {
          if (e.source === nodeId && allPortIds.has(e.sourceHandle ?? "")) return true;
          if (e.target === nodeId && allPortIds.has(e.targetHandle ?? "")) return true;
          if (e.source === nodeId && allPortIds.has((e.sourceHandle ?? "").replace(/-(in|out|rear|front)$/, ""))) return true;
          if (e.target === nodeId && allPortIds.has((e.targetHandle ?? "").replace(/-(in|out|rear|front)$/, ""))) return true;
          return false;
        }).length;

        return (
          <div
            key={slot.slotId}
            className={`bg-[var(--color-surface)] rounded px-2 py-1.5 border border-[var(--color-border)] ${isNested ? "ml-3 border-dashed" : ""}`}
          >
            {isNested ? (
              <div className="text-[10px] text-[var(--color-text-muted)] mb-1">{slot.label}</div>
            ) : (
              <div className="flex items-center gap-1 mb-1">
                <input
                  value={slot.label}
                  onChange={(e) => updateSlot(nodeId, slot.slotId, { label: e.target.value })}
                  onKeyDown={(e) => e.stopPropagation()}
                  placeholder={t("Slot label")}
                  className="flex-1 min-w-0 bg-[var(--color-surface)] text-[var(--color-text-heading)] border border-[var(--color-border)] rounded px-1.5 py-0.5 text-[11px] outline-none focus:border-blue-500"
                />
                <input
                  value={slot.slotFamily ?? ""}
                  onChange={(e) => updateSlot(nodeId, slot.slotId, { slotFamily: e.target.value })}
                  onKeyDown={(e) => e.stopPropagation()}
                  list={`slot-families-${nodeId}`}
                  placeholder={t("family")}
                  className="w-24 bg-[var(--color-surface)] text-[var(--color-text-heading)] border border-[var(--color-border)] rounded px-1.5 py-0.5 text-[10px] outline-none focus:border-blue-500"
                />
                {/* Hide toggle — only meaningful for an empty slot (its "(empty)" bay row
                    on the canvas). Populated slots show via their ports instead. (#211) */}
                {!slot.cardTemplateId && (
                  <button
                    type="button"
                    onClick={() => updateSlot(nodeId, slot.slotId, { hidden: !slot.hidden })}
                    className="shrink-0 cursor-pointer px-0.5"
                    title={slot.hidden ? t("Show empty slot on the device") : t("Hide empty slot on the device")}
                  >
                    {slot.hidden ? (
                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 text-[var(--color-text-muted)]" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
                        <path d="M2 2l12 12" />
                        <path d="M6.5 6.5a2 2 0 0 0 2.8 2.8" />
                        <path d="M4.2 4.2C3 5.1 2 6.4 2 8c1.3 3 3.5 5 6 5 1.2 0 2.3-.4 3.3-1.2M13.4 11.4C14.6 10.4 15.3 9.2 16 8c-1.3-3-3.5-5-6-5-.7 0-1.4.1-2 .4" />
                      </svg>
                    ) : (
                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 text-[var(--color-text)]" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
                        <path d="M2 8c1.3-3 3.5-5 6-5s4.7 2 6 5c-1.3 3-3.5 5-6 5S3.3 11 2 8z" />
                        <circle cx="8" cy="8" r="2" />
                      </svg>
                    )}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const warnConn = connCount > 0 ? t("This slot has {n} connection(s) that will be disconnected.", { n: connCount }) + " " : "";
                    const warnCard = slot.cardTemplateId ? t("The installed card and its ports will be removed.") + " " : "";
                    if ((warnConn || warnCard) && !confirm(`${warnConn}${warnCard}${t('Remove slot "{name}"?', { name: slot.label })}`)) return;
                    onBeforeChange();
                    removeSlot(nodeId, slot.slotId);
                  }}
                  className="text-red-400 hover:text-red-500 text-xs cursor-pointer px-1 leading-none"
                  title={t("Remove slot")}
                >
                  &times;
                </button>
              </div>
            )}
            <select
              value={slot.cardTemplateId ?? ""}
              onChange={(e) => {
                const newCardId = e.target.value || null;
                if (newCardId === slot.cardTemplateId) return;
                if (connCount > 0) {
                  if (!confirm(t("Swapping this card will disconnect {n} connection(s). Continue?", { n: connCount }))) return;
                }
                onBeforeChange();
                swapCard(nodeId, slot.slotId, newCardId);
              }}
              disabled={!isNested && !slot.slotFamily}
              className="w-full bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border)] rounded px-1.5 py-1 text-xs outline-none focus:border-blue-500 disabled:opacity-50"
            >
              <option value="">{!isNested && !slot.slotFamily ? t("(set slot family to enable)") : t("(empty)")}</option>
              {familyCards.map((card) => (
                <option key={card.id} value={card.id!}>
                  {card.label}
                </option>
              ))}
            </select>
            {slot.cardLabel && (
              <div className="text-[9px] text-[var(--color-text-muted)] mt-0.5">
                {[slot.cardManufacturer, slot.cardModelNumber].filter(Boolean).join(" ")}
              </div>
            )}
            {!isNested && (
              <button
                type="button"
                onClick={() => setCreatingCardForSlot(slot.slotId)}
                className="text-[10px] text-blue-500 hover:text-blue-600 cursor-pointer mt-1"
              >
                + {t("Create custom card...")}
              </button>
            )}
          </div>
        );
      })}
      {creatingSlot && (
        <CardCreatorDialog
          open
          initialFamily={creatingSlot.slotFamily ?? ""}
          familySuggestions={knownFamilies}
          onClose={() => setCreatingCardForSlot(null)}
          onCreated={(cardId, finalFamily) => {
            onBeforeChange();
            // If the slot's family was empty or differs, update it so swapCard resolves the card correctly.
            if ((creatingSlot.slotFamily ?? "") !== finalFamily) {
              updateSlot(nodeId, creatingSlot.slotId, { slotFamily: finalFamily });
            }
            swapCard(nodeId, creatingSlot.slotId, cardId);
            setCreatingCardForSlot(null);
          }}
        />
      )}
    </div>
  );
}

function PortCapabilitiesSection({
  capabilities,
  onChange,
}: {
  capabilities?: PortCapabilities;
  onChange: (caps: PortCapabilities) => void;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const c = capabilities ?? {};
  const hasData = c.maxResolution || c.maxFrameRate || c.maxBitDepth;

  return (
    <div className="pl-6 mb-0.5">
      <button
        onClick={() => setOpen(!open)}
        className={`text-[9px] cursor-pointer transition-colors ${
          hasData ? "text-blue-600" : "text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
        }`}
      >
        {open ? "▾" : "▸"} {hasData ? t("Capabilities (set)") : t("Capabilities")}
      </button>
      {open && (
        <div className="grid grid-cols-2 gap-1 mt-1">
          <input
            className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-1 py-0.5 text-[10px] outline-none focus:border-blue-500"
            value={c.maxResolution ?? ""}
            onChange={(e) => onChange({ ...c, maxResolution: e.target.value || undefined })}
            placeholder={t("Max Resolution (e.g. 3840x2160)")}
            onKeyDown={(e) => e.stopPropagation()}
          />
          <input
            className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-1 py-0.5 text-[10px] outline-none focus:border-blue-500"
            type="number"
            value={c.maxFrameRate ?? ""}
            onChange={(e) => onChange({ ...c, maxFrameRate: e.target.value ? Number(e.target.value) : undefined })}
            placeholder={t("Max FPS")}
            onKeyDown={(e) => e.stopPropagation()}
          />
          <input
            className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-1 py-0.5 text-[10px] outline-none focus:border-blue-500"
            type="number"
            value={c.maxBitDepth ?? ""}
            onChange={(e) => onChange({ ...c, maxBitDepth: e.target.value ? Number(e.target.value) : undefined })}
            placeholder={t("Bit Depth")}
            onKeyDown={(e) => e.stopPropagation()}
          />
          <input
            className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-1 py-0.5 text-[10px] outline-none focus:border-blue-500"
            value={c.colorSpaces?.join(", ") ?? ""}
            onChange={(e) => onChange({ ...c, colorSpaces: e.target.value ? e.target.value.split(",").map((s) => s.trim()) : undefined })}
            placeholder={t("Color Spaces (comma sep)")}
            onKeyDown={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}


const LOAD_INPUT = "w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-2 py-1 text-xs outline-none focus:border-blue-500";

function NumField({ label, value, onChange, placeholder, title }: { label: string; value: number | undefined; onChange: (v: number | undefined) => void; placeholder?: string; title?: string }) {
  return (
    <div title={title}>
      <label className="block text-[10px] uppercase tracking-wider text-[var(--color-text-muted)] mb-0.5">{label}</label>
      <input
        type="number"
        step="any"
        className={LOAD_INPUT}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value === "" ? undefined : Number(e.target.value))}
        placeholder={placeholder}
        onKeyDown={(e) => e.stopPropagation()}
      />
    </div>
  );
}

function pruneSpec<T extends object>(spec: T): T | undefined {
  const entries = Object.entries(spec).filter(([, v]) => v !== undefined && !(Array.isArray(v) && v.length === 0) && !(typeof v === "object" && v !== null && !Array.isArray(v) && Object.values(v).every((x) => x === undefined)));
  return entries.length ? (Object.fromEntries(entries) as T) : undefined;
}

/** Loudspeaker / amplifier load data for the line load calculation on loudspeaker plans.
 *  Shown for speakers and amplifiers (both blocks for anything else, in case the type is off). */
function LoadSpecFields({ deviceType, speakerLoad, ampLoad, onSpeakerLoad, onAmpLoad }: {
  deviceType: string;
  speakerLoad: SpeakerLoadSpec | undefined;
  ampLoad: AmplifierLoadSpec | undefined;
  onSpeakerLoad: (v: SpeakerLoadSpec | undefined) => void;
  onAmpLoad: (v: AmplifierLoadSpec | undefined) => void;
}) {
  const t = useT();
  const dt = deviceType.toLowerCase();
  const showSpeaker = dt === "speaker" || dt !== "amplifier";
  const showAmp = dt === "amplifier" || dt !== "speaker";
  const [tapsDraft, setTapsDraft] = useState<string | null>(null);
  const patchSpeaker = (patch: Partial<SpeakerLoadSpec>) => onSpeakerLoad(pruneSpec({ ...(speakerLoad ?? {}), ...patch }));
  const patchAmp = (patch: Partial<AmplifierLoadSpec>) => onAmpLoad(pruneSpec({ ...(ampLoad ?? {}), ...patch }));
  const patchRated = (patch: Partial<NonNullable<AmplifierLoadSpec["ratedW"]>>) => {
    const ratedW = pruneSpec({ ...(ampLoad?.ratedW ?? {}), ...patch });
    patchAmp({ ratedW });
  };
  const hasAny = Boolean(speakerLoad || ampLoad);
  return (
    <details className="text-xs" open={hasAny}>
      <summary className="cursor-pointer text-[var(--color-text-secondary)] hover:text-[var(--color-text)] select-none py-1" title={t("Feeds the line load check on loudspeaker plans (modeled on the Bose PowerShareX Design Tool)")}>
        {hasAny ? t("Load") : t("Load (loudspeaker line calculation)")}
      </summary>
      <div className="flex flex-col gap-2 pt-1 pl-2">
        {showSpeaker && (
          <div>
            {showAmp && <div className="text-[10px] text-[var(--color-text-muted)] mb-1">{t("As a loudspeaker")}</div>}
            <div className="grid grid-cols-2 gap-2">
              <NumField label={t("Impedance (Ω)")} value={speakerLoad?.impedanceOhm} onChange={(v) => patchSpeaker({ impedanceOhm: v })} placeholder="8" title={t("Nominal impedance for low-impedance operation")} />
              <NumField label={t("Continuous power (W)")} value={speakerLoad?.rmsPowerW} onChange={(v) => patchSpeaker({ rmsPowerW: v })} placeholder="100" title={t("RMS / pink-noise power handling from the datasheet")} />
              <div title={t("Transformer tap settings in watts, highest first — empty when the model has no 70 V / 100 V transformer")}>
                <label className="block text-[10px] uppercase tracking-wider text-[var(--color-text-muted)] mb-0.5">{t("Taps 70/100 V (W)")}</label>
                <input
                  className={LOAD_INPUT}
                  value={tapsDraft ?? (speakerLoad?.tapsW ?? []).join(", ")}
                  onChange={(e) => setTapsDraft(e.target.value)}
                  onBlur={() => {
                    if (tapsDraft === null) return;
                    const taps = tapsDraft.split(/[,;\s]+/).map((x) => Number(x.replace(",", "."))).filter((x) => Number.isFinite(x) && x > 0).sort((a, b) => b - a);
                    patchSpeaker({ tapsW: taps.length ? taps : undefined });
                    setTapsDraft(null);
                  }}
                  placeholder="80, 40, 20, 10, 5"
                  onKeyDown={(e) => e.stopPropagation()}
                />
              </div>
              <div title={t("Spectral profile — sets the crest factor that turns burst into average power")}>
                <label className="block text-[10px] uppercase tracking-wider text-[var(--color-text-muted)] mb-0.5">{t("Profile")}</label>
                <select className={LOAD_INPUT} value={speakerLoad?.profile ?? ""} onChange={(e) => patchSpeaker({ profile: (e.target.value || undefined) as SpeakerLoadSpec["profile"] })}>
                  <option value="">{t("Full range (default)")}</option>
                  {SPEAKER_LOAD_PROFILES.map((p) => <option key={p} value={p}>{t(PROFILE_LABELS[p])} ({p})</option>)}
                </select>
              </div>
            </div>
          </div>
        )}
        {showAmp && (
          <div>
            {showSpeaker && <div className="text-[10px] text-[var(--color-text-muted)] mb-1">{t("As an amplifier")}</div>}
            <div className="grid grid-cols-3 gap-2">
              <NumField label={t("Channels")} value={ampLoad?.channels} onChange={(v) => patchAmp({ channels: v })} placeholder={t("ports")} title={t("Empty = number of speaker-level output ports")} />
              <NumField label={t("Total rated (W)")} value={ampLoad?.totalRatedW} onChange={(v) => patchAmp({ totalRatedW: v })} placeholder={t("sum")} title={t("Rated power across all channels (the shared pool)")} />
              <NumField label={t("Min load (Ω)")} value={ampLoad?.minImpedanceOhm} onChange={(v) => patchAmp({ minImpedanceOhm: v })} placeholder={t("auto")} />
              <NumField label={t("W @ 8 Ω")} value={ampLoad?.ratedW?.ohm8} onChange={(v) => patchRated({ ohm8: v })} />
              <NumField label={t("W @ 4 Ω")} value={ampLoad?.ratedW?.ohm4} onChange={(v) => patchRated({ ohm4: v })} />
              <NumField label={t("W @ 2 Ω")} value={ampLoad?.ratedW?.ohm2} onChange={(v) => patchRated({ ohm2: v })} />
              <NumField label={t("W @ 70 V")} value={ampLoad?.ratedW?.v70} onChange={(v) => patchRated({ v70: v })} title={t("Empty = no 70 V mode")} />
              <NumField label={t("W @ 100 V")} value={ampLoad?.ratedW?.v100} onChange={(v) => patchRated({ v100: v })} title={t("Empty = no 100 V mode")} />
              <NumField label={t("Burst / ch (W)")} value={ampLoad?.maxBurstPerChannelW} onChange={(v) => patchAmp({ maxBurstPerChannelW: v })} placeholder={t("auto")} title={t("Most one channel may take with the others idle")} />
              <NumField label={t("Burst total (W)")} value={ampLoad?.maxBurstTotalW} onChange={(v) => patchAmp({ maxBurstTotalW: v })} placeholder={t("auto")} />
              <NumField label={t("Average total (W)")} value={ampLoad?.maxAvgTotalW} onChange={(v) => patchAmp({ maxAvgTotalW: v })} placeholder={t("auto")} title={t("Long-term output the amplifier sustains; empty = 17.5 % of the rated total")} />
              <NumField label={t("Peak V / A")} value={ampLoad?.peakVoltageV} onChange={(v) => patchAmp({ peakVoltageV: v })} placeholder={t("V, auto")} title={t("Peak output voltage per channel")} />
              <NumField label={t("Peak current (A)")} value={ampLoad?.peakCurrentA} onChange={(v) => patchAmp({ peakCurrentA: v })} placeholder={t("auto")} />
            </div>
          </div>
        )}
      </div>
    </details>
  );
}
