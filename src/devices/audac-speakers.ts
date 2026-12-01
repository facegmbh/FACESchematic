import type { ConnectorType, DeviceTemplate, PlanSymbolView, Port, SignalType, SpeakerLoadSpec } from "../types";
import draufsichten from "./audac-draufsichten.json";

/**
 * Audac loudspeakers — every model on audac.eu (passive and active, 01.12.2026), each with
 * its top view to scale for floorplans.
 *
 * Every figure is from the model's product page on audac.eu. What a page does not state is
 * left out rather than filled in: no weight for KYRA or NELO, no continuous rating for the
 * SP202 / SP22, and a connector of "other" where the page names none.
 *
 * One template per electrically different version, not per colour: the 16 Ω "D" versions
 * have no line transformer and so load an amplifier differently from the 100 V versions,
 * and CIRA506 / CIRA524 have different taps. Colours and grills (/B, /W, I/W, II, V) are
 * search terms of their template.
 *
 * Load data (src/speakerLoad.ts): `rmsPowerW` is Audac's continuous power (AES), `tapsW`
 * the 100 V taps — German installations run 100 V lines. Where the 70 V taps differ, they
 * are on the device as a data row. Two-impedance models (ARCHI210, VIRO-C801/1601) carry
 * the lower one, the harder load for the amplifier.
 *
 * Top view (planSymbol.trueSize): a ceiling loudspeaker lies in the ceiling, so the plan
 * shows width × height — its diameter, round (footprint "height"); its depth is the
 * built-in depth. A pendant hangs, so width × depth is its diameter. Everything on a wall,
 * floor or column shows width × depth, as a box.
 *
 * The drawing on top (planSymbol.view) is the view out of Audac's technical drawing, cut out by
 * tools/audacDraufsicht.ts into audac-draufsichten.json. Models whose drawing has no such view
 * — columns, the WX wall speakers, those without a 2D drawing — keep the plain circle or box.
 */

/** The CAD top view of a model, without where it came from. */
function viewOf(model: string): PlanSymbolView | undefined {
  const v = (draufsichten as Record<string, { w: number; h: number; linien: number[][] }>)[model];
  return v ? { w: v.w, h: v.h, linien: v.linien } : undefined;
}

type Mount = "ceiling" | "ceiling-box" | "pendant" | "box";
type Conn = "speakon" | "phoenix" | "terminal-block" | "awx5" | "cable" | "other";

interface Row {
  /** As Audac sells it. */
  model: string;
  /** Product page slug on audac.eu. */
  page: string;
  /** What it is, as it reads in the library list. */
  text: string;
  mount: Mount;
  /** ceiling / pendant: [Ø, depth or height]; box / ceiling-box: [W, H, D] — mm. */
  size: [number, number] | [number, number, number];
  kg?: number;
  /** Ceiling or wall cut-out, as it should read on the plan legend. */
  cutout?: string;
  ohm?: number;
  /** Continuous power (AES) in watts. */
  aes?: number;
  taps100?: number[];
  /** Only where the 70 V taps differ from the 100 V ones. */
  taps70?: number[];
  sub?: boolean;
  conn: Conn;
  /** Second terminal / Speakon to the next loudspeaker. */
  link?: boolean;
  /** Variant codes and other words to find it by. */
  terms: string[];
  /** Extra data row on the device. */
  note?: string;
}

const ROWS: Row[] = [
  // ── Einbau Decke ─────────────────────────────────────────────────
  { model: "AWP06", page: "awp06---springfit-waterproof-ceiling-speaker-8-and-100v", text: "Deckenlautsprecher, wasserdicht IP65", mount: "ceiling", size: [140, 148.5], kg: 0.79, cutout: "Ø 125 mm", ohm: 8, aes: 6, taps100: [6, 3, 1.5], conn: "other", terms: ["awp06i/w", "feuchtraum", "ip65", "springfit"] },
  { model: "CALI424", page: "cali424---safelatch-2-way-4inch-ceiling-speaker-with-twistfix-grill", text: "Deckenlautsprecher 4″, 2-Wege", mount: "ceiling", size: [192, 110], kg: 2.26, cutout: "Ø 170 mm", aes: 30, taps100: [24, 12, 6], taps70: [24, 12, 6, 3], conn: "terminal-block", link: true, terms: ["cali424i", "cali424ii/w", "safelatch", "twistfix"] },
  { model: "CALI660", page: "cali660---safelatch-2-way-6-5inch-ceiling-speaker-with-twistfix-grill", text: "Deckenlautsprecher 6,5″, 2-Wege", mount: "ceiling", size: [242, 120], kg: 3.42, cutout: "Ø 220 mm", aes: 60, taps100: [60, 30, 15], taps70: [60, 30, 15, 7.5], conn: "terminal-block", link: true, terms: ["cali660i", "cali660ii/w", "safelatch", "twistfix"] },
  { model: "CELO2", page: "celo2---high-end-ceiling-speaker-2inch", text: "Deckenlautsprecher 2″, High-End", mount: "ceiling", size: [118, 98], kg: 0.35, cutout: "Ø 100 mm", ohm: 8, aes: 10, conn: "terminal-block", terms: ["celo2i/w", "senso"] },
  { model: "CELO2D", page: "celo2---high-end-ceiling-speaker-2inch", text: "Deckenlautsprecher 2″, High-End, 16 Ω", mount: "ceiling", size: [118, 98], kg: 0.35, cutout: "Ø 100 mm", ohm: 16, aes: 10, conn: "terminal-block", terms: ["celo2di/w", "celo2", "senso"] },
  { model: "CELO5", page: "celo5---high-end-2-way-5inch-ceiling-speaker", text: "Deckenlautsprecher 5″, 2-Wege, High-End", mount: "ceiling", size: [180, 86], kg: 1, cutout: "Ø 155 mm", ohm: 8, aes: 50, conn: "terminal-block", terms: ["celo5i/w"] },
  { model: "CELO6", page: "celo6---high-end-2-way-6inch-ceiling-speaker", text: "Deckenlautsprecher 6″, 2-Wege, High-End", mount: "ceiling", size: [230, 103], kg: 1.65, cutout: "Ø 205 mm", ohm: 8, aes: 60, conn: "terminal-block", terms: ["celo6i/w"] },
  { model: "CELO8", page: "celo8---high-end-2-way-8inch-ceiling-speaker", text: "Deckenlautsprecher 8″, 2-Wege, High-End", mount: "ceiling", size: [270, 118], kg: 2.25, cutout: "Ø 245 mm", ohm: 8, aes: 80, conn: "terminal-block", terms: ["celo8i/w"] },
  { model: "CENA306", page: "cena3---springfit-2-5inch-ceiling-speaker", text: "Deckenlautsprecher 2,5″, 100 V", mount: "ceiling", size: [95, 72], kg: 0.36, cutout: "Ø 80 mm", ohm: 8, aes: 10, taps100: [6, 3], conn: "terminal-block", terms: ["cena3", "cena306i/w", "cena306/b", "springfit"] },
  { model: "CENA506", page: "cena5---springfit-5inch-ceiling-speaker", text: "Deckenlautsprecher 5″, 100 V", mount: "ceiling", size: [180, 60], kg: 0.66, cutout: "Ø 150 mm", ohm: 8, aes: 10, taps100: [6, 3], conn: "terminal-block", terms: ["cena5", "cena506/w", "cena506/b", "cena506i/w", "springfit"] },
  { model: "CENA510D", page: "cena5---springfit-5inch-ceiling-speaker", text: "Deckenlautsprecher 5″, 16 Ω", mount: "ceiling", size: [180, 60], kg: 0.66, cutout: "Ø 150 mm", ohm: 16, aes: 10, conn: "terminal-block", terms: ["cena5", "cena510d/w", "springfit"] },
  { model: "CENA706", page: "cena7---springfit-6-5inch-ceiling-speaker", text: "Deckenlautsprecher 6,5″, 100 V", mount: "ceiling", size: [193, 70], kg: 0.71, cutout: "Ø 167 mm", ohm: 8, aes: 10, taps100: [6, 3], conn: "terminal-block", terms: ["cena7", "cena706i/w", "cena706/b", "springfit"] },
  { model: "CENA710D", page: "cena7---springfit-6-5inch-ceiling-speaker", text: "Deckenlautsprecher 6,5″, 16 Ω", mount: "ceiling", size: [193, 70], kg: 0.71, cutout: "Ø 167 mm", ohm: 16, aes: 10, conn: "terminal-block", terms: ["cena7", "cena710d/w", "springfit"] },
  { model: "CENA812", page: "cena8---springfit-8inch-ceiling-speaker", text: "Deckenlautsprecher 8″, 100 V", mount: "ceiling", size: [232, 81], kg: 1.06, cutout: "Ø 207 mm", ohm: 8, aes: 20, taps100: [12, 6], conn: "terminal-block", terms: ["cena8", "cena812i/w", "cena812/b", "springfit"] },
  { model: "CENA820D", page: "cena8---springfit-8inch-ceiling-speaker", text: "Deckenlautsprecher 8″, 16 Ω", mount: "ceiling", size: [232, 81], kg: 1.06, cutout: "Ø 207 mm", ohm: 16, aes: 20, conn: "terminal-block", terms: ["cena8", "cena820d/w", "springfit"] },
  { model: "CIRA506", page: "cira5---quickfit-2-way-5-1-4inch-ceiling-speaker-with-twistfix-grill", text: "Deckenlautsprecher 5¼″, 2-Wege, 100 V (6 W)", mount: "ceiling", size: [193, 83], kg: 1.1, cutout: "Ø 170 mm", ohm: 8, aes: 30, taps100: [6, 3, 1.5], conn: "terminal-block", terms: ["cira5", "cira506i/w", "quickfit", "twistfix"] },
  { model: "CIRA524", page: "cira5---quickfit-2-way-5-1-4inch-ceiling-speaker-with-twistfix-grill", text: "Deckenlautsprecher 5¼″, 2-Wege, 100 V (24 W)", mount: "ceiling", size: [193, 83], cutout: "Ø 170 mm", ohm: 8, aes: 30, taps100: [24, 12, 6], conn: "terminal-block", terms: ["cira5", "cira524i/w", "quickfit", "twistfix"] },
  { model: "CIRA530D", page: "cira5---quickfit-2-way-5-1-4inch-ceiling-speaker-with-twistfix-grill", text: "Deckenlautsprecher 5¼″, 2-Wege, 16 Ω", mount: "ceiling", size: [193, 83], cutout: "Ø 170 mm", ohm: 16, aes: 30, conn: "terminal-block", terms: ["cira5", "cira530d/w", "cira530di/w", "quickfit", "twistfix"] },
  { model: "CIRA724", page: "cira7---quickfit-2-way-6-5inch-ceiling-speaker-with-twistfix-grill", text: "Deckenlautsprecher 6,5″, 2-Wege, 100 V", mount: "ceiling", size: [224, 78], kg: 1.45, cutout: "Ø 200 mm", ohm: 8, aes: 30, taps100: [24, 12, 6], conn: "terminal-block", terms: ["cira7", "cira724i/w", "quickfit", "twistfix"] },
  { model: "CIRA730D", page: "cira7---quickfit-2-way-6-5inch-ceiling-speaker-with-twistfix-grill", text: "Deckenlautsprecher 6,5″, 2-Wege, 16 Ω", mount: "ceiling", size: [224, 78], cutout: "Ø 200 mm", ohm: 16, aes: 30, conn: "terminal-block", terms: ["cira7", "cira730di/w", "quickfit", "twistfix"] },
  { model: "CIRA824", page: "cira8---quickfit-2-way-8inch-ceiling-speaker-with-twistfix-grill", text: "Deckenlautsprecher 8″, 2-Wege, 100 V", mount: "ceiling", size: [270, 82], cutout: "Ø 243 mm", ohm: 8, aes: 40, taps100: [24, 12, 6], conn: "terminal-block", terms: ["cira8", "cira824i/w", "quickfit", "twistfix"] },
  { model: "CIRA840D", page: "cira8---quickfit-2-way-8inch-ceiling-speaker-with-twistfix-grill", text: "Deckenlautsprecher 8″, 2-Wege, 16 Ω", mount: "ceiling", size: [270, 82], kg: 1.65, cutout: "Ø 243 mm", ohm: 16, aes: 40, conn: "terminal-block", terms: ["cira8", "cira840di/w", "quickfit", "twistfix"] },
  { model: "CSF506", page: "csf506---ceiling-speaker-with-fire-dome-100v", text: "Deckenlautsprecher mit Brandschutzhaube, 100 V", mount: "ceiling", size: [180, 127], kg: 1.3, cutout: "Ø 160 mm", ohm: 8, aes: 6, taps100: [6, 3], conn: "other", terms: ["csf506/w", "brandschutz", "fire dome", "ela"] },
  { model: "NELO706", page: "nelo706---surface-mount-speaker", text: "Aufbaulautsprecher 6,5″, Decke oder Wand, 100 V", mount: "ceiling", size: [206.5, 95], aes: 10, taps100: [6, 3], taps70: [6, 3, 1.5], conn: "terminal-block", terms: ["nelo706/b", "nelo706i/w", "nelo706v/b", "nelo706vi/w", "lautstärkeregler", "aufbau"] },
  { model: "SSP500", page: "ssp500---flush-mount-2-way-sauna-speaker-20w", text: "Sauna-Einbaulautsprecher, 2-Wege", mount: "ceiling", size: [175, 74], kg: 0.62, cutout: "Ø 120 mm", ohm: 8, aes: 20, conn: "other", terms: ["ssp500/w", "sauna", "hitzebeständig"] },
  { model: "CELO8S", page: "celo8s---high-end-8inch-ceiling-subwoofer", text: "Decken-Subwoofer 8″, Stereo", mount: "ceiling", size: [275, 120], kg: 2.75, cutout: "Ø 250 mm", ohm: 8, aes: 50, sub: true, conn: "phoenix", terms: ["celo8si/w", "subwoofer", "senso"], note: "2 × 50 W (AES), Weiche eingebaut, Ausgang zu den Satelliten" },
  { model: "CS1000S", page: "cs1000s---ceiling---in-wall-subwoofers", text: "Subwoofer 10″ für Decke oder Wand", mount: "ceiling-box", size: [304, 304, 104], kg: 3.6, ohm: 8, aes: 100, sub: true, conn: "terminal-block", terms: ["cs1000s/w", "subwoofer", "einbau"] },

  // ── Abgehängt ────────────────────────────────────────────────────
  { model: "ALTI4", page: "alti4---2-way-4inch-pendant-speaker", text: "Pendellautsprecher 4″, 2-Wege", mount: "pendant", size: [170, 223], kg: 2.23, ohm: 16, aes: 30, taps100: [24, 12, 6], taps70: [24, 12, 6, 3], conn: "phoenix", terms: ["alti4/b", "alti4/w", "pendel", "abgehängt"] },
  { model: "ALTI6", page: "alti6---2-way-6-5inch-pendant-speaker", text: "Pendellautsprecher 6,5″, 2-Wege", mount: "pendant", size: [230, 302], kg: 3.39, ohm: 16, aes: 60, taps100: [60, 30, 15], taps70: [60, 30, 15, 7.5], conn: "phoenix", terms: ["alti6/b", "alti6/w", "pendel", "abgehängt"] },
  { model: "ASP20", page: "asp20---spherical-hanging-sound-projector", text: "Kugellautsprecher abgehängt, 100 V", mount: "pendant", size: [254, 254], kg: 2.95, aes: 20, taps100: [20, 10, 5], taps70: [20, 10, 5, 2.5], conn: "cable", terms: ["asp20/w", "asp20/b", "kugel", "pendel", "abgehängt"] },

  // ── Wand und Aufbau ──────────────────────────────────────────────
  { model: "ALTI4M", page: "alti4m---2-way-4inch-design-surface-mount-loudspeakers", text: "Aufbaulautsprecher 4″, 2-Wege, IP65", mount: "box", size: [205, 170, 258], kg: 2.31, ohm: 16, aes: 30, taps100: [24, 12, 6], conn: "awx5", terms: ["alti4m/b", "alti4m/w", "aufbau", "ip65"] },
  { model: "ALTI6M", page: "alti6m---2-way-6-5inch-design-surface-mount-loudspeakers", text: "Aufbaulautsprecher 6,5″, 2-Wege, IP65", mount: "box", size: [235, 230, 336], kg: 3.48, ohm: 16, aes: 60, taps100: [60, 30, 15], taps70: [60, 30, 15, 7.5], conn: "awx5", terms: ["alti6m/b", "alti6m/w", "aufbau", "ip65"] },
  { model: "ATEO2", page: "ateo2---compact-wall-speaker-with-clevermount-2inch", text: "Wandlautsprecher 2″, kompakt", mount: "box", size: [80, 136, 115], kg: 0.39, ohm: 8, aes: 10, conn: "phoenix", terms: ["ateo2/b", "ateo2/w", "clevermount"] },
  { model: "ATEO2D", page: "ateo2---compact-wall-speaker-with-clevermount-2inch", text: "Wandlautsprecher 2″, kompakt, 16 Ω", mount: "box", size: [80, 136, 115], kg: 0.39, ohm: 16, aes: 10, conn: "phoenix", terms: ["ateo2d/b", "ateo2d/w", "ateo2", "clevermount"] },
  { model: "ATEO2S", page: "ateo2s---ateo2-with-surface-ceiling-mount", text: "Lautsprecher 2″ mit Deckenhalter", mount: "box", size: [80, 136, 115], kg: 0.39, ohm: 8, aes: 10, conn: "phoenix", terms: ["ateo2s/b", "ateo2s/w", "decke", "aufbau"] },
  { model: "ATEO2SD", page: "ateo2s---ateo2-with-surface-ceiling-mount", text: "Lautsprecher 2″ mit Deckenhalter, 16 Ω", mount: "box", size: [80, 136, 115], kg: 0.39, ohm: 16, aes: 10, conn: "phoenix", terms: ["ateo2sd/b", "ateo2sd/w", "ateo2s", "decke", "aufbau"] },
  { model: "ATEO4M", page: "ateo4m---in--outdoor-surface-mount-loudspeaker-with-clevermountplus", text: "Aufbaulautsprecher 4″, innen und außen, IP66", mount: "box", size: [136, 244, 153], kg: 2.05, ohm: 8, aes: 35, taps100: [24, 12, 6], taps70: [24, 12, 6, 3], conn: "terminal-block", terms: ["ateo4m/b", "ateo4m/w", "outdoor", "ip66", "clevermount"] },
  { model: "ATEO4DM", page: "ateo4m---in--outdoor-surface-mount-loudspeaker-with-clevermountplus", text: "Aufbaulautsprecher 4″, innen und außen, IP66, 16 Ω", mount: "box", size: [136, 244, 153], kg: 2.05, ohm: 16, aes: 35, conn: "terminal-block", terms: ["ateo4dm/b", "ateo4dm/w", "ateo4m", "outdoor", "ip66"] },
  { model: "ATEO6M", page: "ateo6m---in--outdoor-surface-mount-loudspeaker-with-clevermountplus", text: "Aufbaulautsprecher 6″, innen und außen, IP66", mount: "box", size: [193.1, 347.5, 215.2], kg: 3.82, ohm: 8, aes: 60, taps100: [50, 25, 12.5], taps70: [50, 25, 12.5, 6.25], conn: "terminal-block", terms: ["ateo6m/b", "ateo6m/w", "outdoor", "ip66", "clevermount"] },
  { model: "ATEO6DM", page: "ateo6m---in--outdoor-surface-mount-loudspeaker-with-clevermountplus", text: "Aufbaulautsprecher 6″, innen und außen, IP66, 16 Ω", mount: "box", size: [193.1, 347.5, 215.2], kg: 3.82, ohm: 16, aes: 60, conn: "terminal-block", terms: ["ateo6dm/b", "ateo6dm/w", "ateo6m", "outdoor", "ip66"] },
  { model: "FX3.15", page: "fx3-15---high-output-cabinet-15inch", text: "Lautsprecherbox 15″, High-Output", mount: "box", size: [714, 456, 580], kg: 47.5, ohm: 8, aes: 750, conn: "speakon", link: true, terms: ["fx3-15", "fx315"] },
  { model: "MERO2", page: "mero2---high-end-in-wall-speaker-2inch", text: "Wandeinbaulautsprecher 2″, High-End", mount: "box", size: [146, 98, 70], kg: 0.35, cutout: "128 × 80 mm", ohm: 8, aes: 10, conn: "terminal-block", terms: ["mero2i/w", "wandeinbau", "senso"] },
  { model: "MERO2D", page: "mero2---high-end-in-wall-speaker-2inch", text: "Wandeinbaulautsprecher 2″, High-End, 16 Ω", mount: "box", size: [146, 98, 70], kg: 0.35, cutout: "128 × 80 mm", ohm: 16, aes: 10, conn: "terminal-block", terms: ["mero2d", "mero2", "wandeinbau"] },
  { model: "MERO5", page: "mero5---high-end-2-way-in-wall-speaker-5inch", text: "Wandeinbaulautsprecher 5″, 2-Wege, High-End", mount: "box", size: [161.5, 236.5, 74.1], kg: 1, cutout: "139 × 214 mm", ohm: 8, aes: 50, conn: "terminal-block", terms: ["mero5i/w", "wandeinbau"] },
  { model: "MERO6", page: "mero6---high-end-2-way-in-wall-speaker-6inch", text: "Wandeinbaulautsprecher 6″, 2-Wege, High-End", mount: "box", size: [196.5, 276.5, 82], kg: 1.66, cutout: "174 × 254 mm", ohm: 8, aes: 60, conn: "terminal-block", terms: ["mero6i/w", "wandeinbau"] },
  { model: "VEXO106", page: "vexo106---6-5inch-high-performance-2-way-loudspeaker", text: "Lautsprecherbox 6,5″, 2-Wege", mount: "box", size: [196, 355, 205], kg: 6.33, ohm: 8, aes: 125, conn: "speakon", link: true, terms: ["vexo106/b", "vexo106/w"] },
  { model: "VEXO108", page: "vexo108---8inch-high-performance-2-way-loudspeaker", text: "Lautsprecherbox 8″, 2-Wege", mount: "box", size: [244, 425, 256], kg: 9.4, ohm: 8, aes: 200, conn: "speakon", link: true, terms: ["vexo108/b", "vexo108/w"] },
  { model: "VEXO110", page: "vexo110---10inch-high-performance-2-way-loudspeaker", text: "Lautsprecherbox 10″, 2-Wege", mount: "box", size: [329, 540, 345], kg: 16.8, ohm: 8, aes: 300, conn: "speakon", link: true, terms: ["vexo110/b", "vexo110/w"] },
  { model: "VEXO112", page: "vexo112---12inch-high-performance-2-way-loudspeaker", text: "Lautsprecherbox 12″, 2-Wege", mount: "box", size: [369, 610, 390], kg: 22.4, ohm: 8, aes: 400, conn: "speakon", link: true, terms: ["vexo112/b", "vexo112/w"] },
  { model: "VEXO115", page: "vexo115---15inch-high-performance-2-way-loudspeaker", text: "Lautsprecherbox 15″, 2-Wege", mount: "box", size: [429, 690, 450], kg: 28.1, ohm: 8, aes: 500, conn: "speakon", link: true, terms: ["vexo115/b", "vexo115/w"] },
  { model: "VEXO206", page: "vexo206---compact-6-5inch-high-performance-2-5-way-loudspeaker", text: "Lautsprecherbox 2 × 6,5″, 2,5-Wege, kompakt", mount: "box", size: [560, 211, 220], kg: 14, ohm: 8, aes: 250, conn: "speakon", link: true, terms: ["vexo206/b", "vexo206/w"] },
  { model: "VEXO206/OB", page: "vexo206_o---outdoor-compact-6-5inch-high-performance-2-5-way-loudspeaker", text: "Lautsprecherbox 2 × 6,5″, 2,5-Wege, außen IP55", mount: "box", size: [560, 211, 220], kg: 14, ohm: 8, aes: 250, conn: "terminal-block", terms: ["vexo206", "outdoor", "ip55"] },
  { model: "VEXO208", page: "vexo208---compact-8inch-high-performance-3-way-loudspeaker", text: "Lautsprecherbox 8″, 3-Wege, 4 Ω", mount: "box", size: [715, 258.5, 285], kg: 17, ohm: 4, aes: 400, conn: "speakon", link: true, terms: ["vexo208/w"] },
  { model: "VEXO208I", page: "vexo208---compact-8inch-high-performance-3-way-loudspeaker", text: "Lautsprecherbox 8″, 3-Wege, 8 Ω", mount: "box", size: [715, 258.5, 285], kg: 17, ohm: 8, aes: 400, conn: "speakon", link: true, terms: ["vexo208i/b", "vexo208i/w", "vexo208"] },
  { model: "VEXO208I/OB", page: "vexo208_o---outdoor-compact-8inch-high-performance-3-way-loudspeaker", text: "Lautsprecherbox 8″, 3-Wege, außen IP55 (angekündigt)", mount: "box", size: [715, 258.5, 285], kg: 17, ohm: 8, aes: 400, conn: "speakon", link: true, terms: ["vexo208", "outdoor", "ip55"] },
  { model: "VEXO8", page: "vexo8---compact-high-power-speaker-8inch", text: "Lautsprecherbox 8″, kompakt", mount: "box", size: [250, 380, 262], kg: 9.7, ohm: 8, aes: 175, conn: "other", link: true, terms: ["vexo8/b", "vexo8/w"] },
  { model: "VIRO5", page: "viro5---compact-performance-loudspeaker", text: "Lautsprecherbox 5″, kompakt, IP55", mount: "box", size: [198, 235, 191], kg: 4.2, ohm: 8, aes: 60, conn: "phoenix", terms: ["viro5/b", "viro5/w", "ip55"] },
  { model: "VIRO5D", page: "viro5---compact-performance-loudspeaker", text: "Lautsprecherbox 5″, kompakt, IP55, 16 Ω", mount: "box", size: [198, 235, 191], kg: 4.2, ohm: 16, aes: 60, conn: "phoenix", terms: ["viro5d/b", "viro5d/w", "viro5", "ip55"] },
  { model: "WX302MK2", page: "wx302---universal-wall-speaker-3inch", text: "Wandlautsprecher 3″", mount: "box", size: [188.4, 129, 164.8], kg: 1.66, ohm: 8, aes: 30, taps100: [20, 10, 5], taps70: [20, 10, 5, 2.5], conn: "other", terms: ["wx302", "wx302mk2/b", "wx302mk2/w"] },
  { model: "WX302MK2/O", page: "wx302_o---outdoor-universal-wall-speaker-3inch", text: "Wandlautsprecher 3″, außen IP55", mount: "box", size: [199, 129, 120], kg: 1.66, ohm: 8, aes: 30, taps100: [20, 10, 5], conn: "awx5", terms: ["wx302", "wx302mk2/ob", "wx302mk2/ow", "outdoor", "ip55"] },
  { model: "WX502MK2", page: "wx502---universal-wall-speaker-5-1-4inch", text: "Wandlautsprecher 5¼″", mount: "box", size: [219, 146, 184.4], kg: 2.75, ohm: 8, aes: 50, taps100: [40, 20, 10], taps70: [40, 20, 10, 5], conn: "other", terms: ["wx502", "wx502mk2/b", "wx502mk2/w"] },
  { model: "WX502MK2/O", page: "wx502_o---outdoor-universal-wall-speaker-5-1-4inch", text: "Wandlautsprecher 5¼″, außen IP55", mount: "box", size: [212, 147, 136], kg: 2.54, ohm: 8, aes: 50, taps100: [40, 20, 10], conn: "awx5", terms: ["wx502", "wx502mk2/ob", "wx502mk2/ow", "outdoor", "ip55"] },
  { model: "WX802MK2", page: "wx802---universal-wall-speaker-8inch", text: "Wandlautsprecher 8″", mount: "box", size: [358, 276.1, 285.6], kg: 7.5, ohm: 16, aes: 70, taps100: [60, 30, 15], taps70: [60, 30, 15, 7.5], conn: "other", terms: ["wx802", "wx802mk2/b", "wx802mk2/w"] },
  { model: "WX802MK2/O", page: "wx802_o---outdoor-universal-wall-speaker-8inch", text: "Wandlautsprecher 8″, außen IP55", mount: "box", size: [270, 360, 215], kg: 7.5, ohm: 16, aes: 70, taps100: [60, 30, 15], conn: "awx5", terms: ["wx802", "wx802mk2/ob", "wx802mk2/ow", "outdoor", "ip55"] },
  { model: "XENO6", page: "xeno6---full-range-speaker-6inch", text: "Lautsprecherbox 6″, Fullrange", mount: "box", size: [210, 345, 220], kg: 5.6, ohm: 8, aes: 80, conn: "phoenix", terms: ["xeno6/b", "xeno6/w"] },
  { model: "XENO8", page: "xeno8---full-range-speaker-8inch", text: "Lautsprecherbox 8″, Fullrange", mount: "box", size: [250, 380, 262], kg: 7.8, ohm: 8, aes: 120, conn: "phoenix", terms: ["xeno8/b", "xeno8/w"] },

  // ── Säulen ───────────────────────────────────────────────────────
  { model: "AXIR/OB", page: "axir_o---outdoor-design-column-speaker-12-x-2inch", text: "Säulenlautsprecher 12 × 2″, außen", mount: "box", size: [70, 1005, 105], kg: 4.5, ohm: 6, aes: 120, taps100: [40, 20, 10], conn: "awx5", terms: ["axir", "säule", "column", "outdoor"] },
  { model: "KYRA6", page: "kyra6---design-column-speaker-6-x-2inch", text: "Säulenlautsprecher 6 × 2″", mount: "box", size: [70, 546, 101], ohm: 12, aes: 60, taps100: [20, 10, 5], taps70: [20, 10, 5, 2.5], conn: "phoenix", terms: ["kyra6/b", "kyra6/w", "säule", "column"] },
  { model: "KYRA12", page: "kyra12---design-column-speaker-12-x-2inch", text: "Säulenlautsprecher 12 × 2″", mount: "box", size: [70, 1006, 101], ohm: 12, aes: 120, taps100: [40, 20, 10], taps70: [40, 20, 10, 5], conn: "phoenix", terms: ["kyra12/b", "kyra12/w", "säule", "column"] },
  { model: "KYRA12/O", page: "kyra12_o---outdoor-design-column-speaker-12-x-2inch", text: "Säulenlautsprecher 12 × 2″, außen IP55", mount: "box", size: [70, 1006, 101], ohm: 12, aes: 120, taps100: [40, 20], taps70: [40, 20, 10], conn: "awx5", terms: ["kyra12", "kyra12/ob", "kyra12/ow", "säule", "outdoor", "ip55"] },
  { model: "KYRA24", page: "kyra24---design-column-speaker-24-x-2inch", text: "Säulenlautsprecher 24 × 2″", mount: "box", size: [70, 2006, 101], ohm: 4, aes: 240, conn: "phoenix", terms: ["kyra24/b", "kyra24/w", "säule", "column"] },
  { model: "LINO4", page: "lino4---column-speaker-4-x-2inch", text: "Säulenlautsprecher 4 × 2″", mount: "box", size: [72, 414, 68.3], kg: 1.81, ohm: 8, aes: 20, taps100: [20, 10, 5], taps70: [20, 10, 5, 2.5], conn: "phoenix", terms: ["lino4/b", "lino4/w", "säule", "column"] },
  { model: "LINO10", page: "lino10---column-speaker-10-x-2inch", text: "Säulenlautsprecher 10 × 2″", mount: "box", size: [72, 796, 68.3], kg: 3.7, ohm: 20, aes: 40, taps100: [40, 20, 10], taps70: [40, 20, 10, 5], conn: "phoenix", terms: ["lino10/b", "lino10/w", "säule", "column"] },
  { model: "VIRO-C201", page: "viro-c201---compact-2-x-1-3inch-performance-speaker", text: "Kompaktlautsprecher 2 × 1,3″", mount: "box", size: [42, 150, 34.5], kg: 0.29, ohm: 8, aes: 20, conn: "other", terms: ["viro-c201/b", "viro-c201/w", "viroc201"] },
  { model: "VIRO-C801", page: "viro-c801---compact-8-x-1-3inch-performance-line-array-speaker", text: "Säulenlautsprecher 8 × 1,3″", mount: "box", size: [42, 360, 34.5], kg: 0.8, ohm: 8, aes: 80, conn: "other", terms: ["viro-c801/b", "viro-c801/w", "viroc801", "säule", "line array"], note: "Impedanz 8 Ω / 32 Ω" },
  { model: "VIRO-C1601", page: "viro-c1601---compact-16-x-1-3inch-performance-line-array-speaker", text: "Säulenlautsprecher 16 × 1,3″", mount: "box", size: [42, 680, 34.5], kg: 1.5, ohm: 4, aes: 160, conn: "other", terms: ["viro-c1601/b", "viro-c1601/w", "viroc1601", "säule", "line array"], note: "Impedanz 4 Ω / 16 Ω" },

  // ── Druckkammer und Projektoren ──────────────────────────────────
  { model: "CHA530", page: "cha530---2-way-horn-loudspeaker-5inch", text: "Hornlautsprecher 5″, 2-Wege, IP66", mount: "box", size: [310, 215, 330], kg: 4.7, aes: 30, taps100: [30, 15, 7.5], taps70: [30, 15, 7.5, 3.75], conn: "awx5", terms: ["horn", "druckkammer", "ip66", "outdoor"] },
  { model: "CHA660", page: "cha660---2-way-horn-loudspeaker-6-5inch", text: "Hornlautsprecher 6,5″, 2-Wege, IP66", mount: "box", size: [420, 335, 400], kg: 6.7, aes: 60, taps100: [60, 30, 15], taps70: [60, 30, 15, 7.5], conn: "awx5", terms: ["horn", "druckkammer", "ip66", "outdoor"] },
  { model: "HS121", page: "hs121---outdoor-sound-projector-70-100v", text: "Schallprojektor außen, 100 V", mount: "box", size: [220, 160, 250], kg: 2, ohm: 8, aes: 20, taps100: [20, 10, 5], taps70: [10, 5, 2.5], conn: "awx5", terms: ["projektor", "outdoor"] },
  { model: "HS208MK2", page: "hs208---full-range-horn-speaker-8inch", text: "Hornlautsprecher 8″, Fullrange, IP54", mount: "box", size: [360, 360, 482], kg: 11.6, ohm: 8, aes: 150, conn: "speakon", link: true, terms: ["hs208", "horn", "ip54"] },
  { model: "HS208TMK2", page: "hs208t---full-range-horn-speaker-8inch-100v", text: "Hornlautsprecher 8″, Fullrange, 100 V, IP65", mount: "box", size: [360, 360, 482], kg: 15.6, ohm: 8, aes: 150, taps100: [120, 60, 30], conn: "terminal-block", terms: ["hs208t", "horn", "ip65"] },
  { model: "HS212MK2", page: "hs212---full-range-horn-speaker-12inch", text: "Hornlautsprecher 12″, Fullrange, IP54", mount: "box", size: [508, 508, 732], kg: 30.8, ohm: 8, aes: 350, conn: "speakon", link: true, terms: ["hs212", "horn", "ip54"] },
  { model: "HS212TMK2", page: "hs212t---full-range-horn-speaker-12inch-100v", text: "Hornlautsprecher 12″, Fullrange, 100 V, IP65", mount: "box", size: [508, 508, 732], kg: 34.5, ohm: 8, aes: 350, taps100: [240, 120, 60], conn: "terminal-block", terms: ["hs212t", "horn", "ip65"] },
  { model: "SP20", page: "sp20---sound-projector", text: "Schallprojektor, 100 V, IP56", mount: "box", size: [138, 138, 204], kg: 1.9, ohm: 8, aes: 20, taps100: [20, 10, 5, 2.5], conn: "cable", terms: ["projektor", "ip56"] },
  { model: "SP202", page: "sp202---heavy-duty-bidirectional-sound-projector", text: "Schallprojektor, zwei Richtungen, 100 V, IP56", mount: "box", size: [138, 138, 190], kg: 2.4, taps100: [20, 10, 5], conn: "other", terms: ["projektor", "bidirektional", "ip56"], note: "zwei Treiber, je 10 / 5 / 2,5 W" },
  { model: "SP22", page: "sp22---heavy-duty-sound-projector", text: "Schallprojektor, robust, 100 V", mount: "box", size: [138, 138, 205], kg: 2.2, taps100: [20, 10, 5], conn: "cable", terms: ["projektor"] },

  // ── Subwoofer ────────────────────────────────────────────────────
  { model: "ARCHI10", page: "archi10---compact-10inch-architectural-subwoofer", text: "Subwoofer 10″, kompakt", mount: "box", size: [405, 300, 334], kg: 11.2, ohm: 8, aes: 225, sub: true, conn: "terminal-block", link: true, terms: ["archi10/b", "archi10/w", "subwoofer"] },
  { model: "ARCHI10X", page: "archi10x---ultra-compact-10inch-architectural-infrasubwoofer", text: "Infra-Subwoofer 10″, flach", mount: "box", size: [540, 234, 558], kg: 25.5, ohm: 8, aes: 350, sub: true, conn: "terminal-block", link: true, terms: ["archi10x/ob", "archi10x/w", "subwoofer", "outdoor"] },
  { model: "ARCHI210", page: "archi210---compact-double-10inch-architectural-subwoofer", text: "Subwoofer 2 × 10″", mount: "box", size: [868, 290, 318], kg: 23.1, ohm: 4, aes: 450, sub: true, conn: "terminal-block", link: true, terms: ["archi210/b", "archi210/w", "subwoofer"], note: "Impedanz 4 Ω / 16 Ω" },
  { model: "ARCHI8X", page: "archi8x---ultra-compact-8inch-subwoofer", text: "Subwoofer 8″, flach (angekündigt)", mount: "box", size: [655, 170.5, 383], kg: 11.47, ohm: 8, aes: 250, sub: true, conn: "terminal-block", link: true, terms: ["archi8x/b", "archi8x/w", "subwoofer"] },
  { model: "BASO18", page: "baso18---compact-18inch-bass-reflex-cabinet", text: "Subwoofer 18″, Bassreflex", mount: "box", size: [520, 619, 615], kg: 41.1, ohm: 8, aes: 900, sub: true, conn: "speakon", link: true, terms: ["baso18/b", "baso18/w", "subwoofer"] },
  { model: "BASSO112", page: "basso112---12inch-ultra-high-power-infra-subwoofer", text: "Infra-Subwoofer 12″", mount: "box", size: [608, 366, 595], kg: 26, ohm: 8, aes: 1000, sub: true, conn: "terminal-block", link: true, terms: ["basso112/b", "subwoofer"] },
  { model: "BASSO112/OB", page: "basso112_o---outdoor-12inch-ultra-high-power-infra-subwoofer", text: "Infra-Subwoofer 12″, außen IP55", mount: "box", size: [608, 366, 595], kg: 26, ohm: 8, aes: 1000, sub: true, conn: "terminal-block", link: true, terms: ["basso112", "subwoofer", "outdoor", "ip55"] },
  { model: "BASSO115", page: "basso115---15inch-ultra-high-power-infra-subwoofer", text: "Infra-Subwoofer 15″", mount: "box", size: [688, 446, 703], kg: 35, ohm: 8, aes: 1500, sub: true, conn: "terminal-block", link: true, terms: ["basso115/b", "subwoofer"] },
  { model: "BASSO115/OB", page: "basso115_o---outdoor-15inch-ultra-high-power-infra-subwoofer", text: "Infra-Subwoofer 15″, außen IP55", mount: "box", size: [688, 446, 703], kg: 35, ohm: 8, aes: 1500, sub: true, conn: "terminal-block", link: true, terms: ["basso115", "subwoofer", "outdoor", "ip55"] },
  { model: "BASSO118", page: "basso118---18inch-ultra-high-power-infra-subwoofer", text: "Infra-Subwoofer 18″", mount: "box", size: [758, 550, 798], kg: 59.1, ohm: 8, aes: 1500, sub: true, conn: "terminal-block", link: true, terms: ["basso118/b", "subwoofer"] },
  { model: "BASSO118/OB", page: "basso118_o---outdoor-18inch-ultra-high-power-infra-subwoofer", text: "Infra-Subwoofer 18″, außen IP55", mount: "box", size: [758, 550, 798], kg: 59.1, ohm: 8, aes: 1500, sub: true, conn: "terminal-block", link: true, terms: ["basso118", "subwoofer", "outdoor", "ip55"] },
  { model: "FX1.18", page: "fx1-18---high-output-bass-cabinet-18inch", text: "Subwoofer 18″, High-Output", mount: "box", size: [714, 600, 800], kg: 63.3, ohm: 8, aes: 800, sub: true, conn: "speakon", link: true, terms: ["fx1-18", "fx118", "subwoofer"] },
  { model: "NOBA8", page: "noba8---compact-8inch-bass-cabinet", text: "Subwoofer 8″, flach", mount: "box", size: [558, 383, 149], kg: 8.75, ohm: 8, aes: 100, sub: true, conn: "phoenix", terms: ["noba8/b", "noba8/w", "subwoofer"] },
];

const CONNECTOR: Record<Conn, { connector: ConnectorType; note?: string }> = {
  speakon: { connector: "speakon" },
  phoenix: { connector: "phoenix" },
  "terminal-block": { connector: "terminal-block" },
  awx5: { connector: "other", note: "AWX-5, wasserdicht" },
  cable: { connector: "none", note: "Anschlusskabel am Gerät" },
  other: { connector: "other" },
};

const slugOf = (model: string) => model.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const fmt = (w: number) => String(w).replace(".", ",");
const tapText = (taps: number[]) => taps.map(fmt).join(" / ") + " W";

/** Width, height and depth as the floorplan reads them; see the header. */
function dimensions(row: Row): { widthMm: number; heightMm: number; depthMm: number } {
  if (row.mount === "ceiling") {
    const [dia, depth] = row.size;
    return { widthMm: dia, heightMm: dia, depthMm: depth };
  }
  if (row.mount === "pendant") {
    const [dia, height] = row.size;
    return { widthMm: dia, heightMm: height, depthMm: dia };
  }
  const [w, h, d] = row.size as [number, number, number];
  return { widthMm: w, heightMm: h, depthMm: d };
}

type PortSpec = [label: string, signal: SignalType, dir: Port["direction"], connector: ConnectorType, section: string, notes?: string];

function passivePorts(row: Row): PortSpec[] {
  const { connector, note } = CONNECTOR[row.conn];
  if (row.model === "CELO8S") {
    // Stereo in from the amplifier, stereo out to the two satellites through its crossover.
    return [
      ["Speaker In L", "speaker-level", "input", connector, "Lautsprecher"],
      ["Speaker In R", "speaker-level", "input", connector, "Lautsprecher"],
      ["Satellit Out L", "speaker-level", "output", "phoenix", "Lautsprecher"],
      ["Satellit Out R", "speaker-level", "output", "phoenix", "Lautsprecher"],
    ];
  }
  const ports: PortSpec[] = [["Speaker In", "speaker-level", "input", connector, "Lautsprecher", note]];
  // Every passive speaker hangs on a line that goes on to the next one, so every one has a
  // way out (asked for 01.12.2026: "Die Audac haben keinen Out"). A model with its own link
  // connector names it; the others are looped through at the input terminal.
  if (row.link) ports.push(["Speaker Link", "speaker-level", "output", connector, "Lautsprecher", note]);
  else ports.push(["Speaker Out", "speaker-level", "output", connector, "Lautsprecher", "an der Eingangsklemme weitergeschleift"]);
  return ports;
}

function build(row: Row): DeviceTemplate {
  const slug = slugOf(row.model);
  const speakerLoad: SpeakerLoadSpec = {
    ...(row.ohm ? { impedanceOhm: row.ohm } : {}),
    ...(row.aes ? { rmsPowerW: row.aes } : {}),
    ...(row.taps100?.length ? { tapsW: row.taps100 } : {}),
    profile: row.sub ? "SW" : "FR",
  };
  const aux: string[] = [];
  if (row.ohm || row.aes) aux.push([row.ohm ? `${row.ohm} Ω` : null, row.aes ? `${fmt(row.aes)} W (AES)` : null].filter(Boolean).join(" · "));
  if (row.taps100?.length) aux.push(`100 V: ${tapText(row.taps100)}`);
  if (row.taps70?.length) aux.push(`70 V: ${tapText(row.taps70)}`);
  if (row.note) aux.push(row.note);
  const round = row.mount === "ceiling" || row.mount === "pendant";
  return {
    id: `face-audac-${slug}-0000-4000-8000-000000000002`,
    deviceType: row.sub ? "subwoofer" : "speaker",
    label: `Audac ${row.model} (${row.text})`,
    shortName: row.model,
    manufacturer: "Audac",
    modelNumber: row.model,
    referenceUrl: `https://audac.eu/eu/products/d/${row.page}`,
    searchTerms: ["audac", slug, row.model.toLowerCase(), "lautsprecher", "speaker", ...row.terms],
    ...dimensions(row),
    ...(row.kg ? { weightKg: row.kg } : {}),
    ...(row.cutout ? { installCable: `Ausschnitt: ${row.cutout}` } : {}),
    powerDrawW: 0,
    planSymbol: {
      shape: round ? "circle" : "square",
      trueSize: true,
      ...(row.mount === "ceiling" || row.mount === "ceiling-box" ? { footprint: "height" as const } : {}),
      ...(viewOf(row.model) ? { view: viewOf(row.model) } : {}),
    },
    speakerLoad,
    auxiliaryData: aux.map((text) => ({ text })),
    ports: passivePorts(row).map(([label, signalType, direction, connectorType, section, notes], i) => ({
      id: `port-audac-${slug}-${String(i + 1).padStart(3, "0")}`,
      label,
      signalType,
      direction,
      connectorType,
      section,
      ...(notes ? { notes } : {}),
    })),
  };
}

// ── Aktive Lautsprecher ─────────────────────────────────────────────
// Their own amplifier, so no speakerLoad: they hang on an audio line, not on an amplifier
// channel. Inputs as the product page lists them.

function active(
  model: string,
  page: string,
  text: string,
  size: [number, number, number],
  kg: number,
  ports: PortSpec[],
  extra: Partial<DeviceTemplate> = {},
  terms: string[] = [],
): DeviceTemplate {
  const slug = slugOf(model);
  const [w, h, d] = size;
  return {
    id: `face-audac-${slug}-0000-4000-8000-000000000002`,
    deviceType: "speaker",
    label: `Audac ${model} (${text})`,
    shortName: model,
    manufacturer: "Audac",
    modelNumber: model,
    referenceUrl: `https://audac.eu/eu/products/d/${page}`,
    searchTerms: ["audac", slug, model.toLowerCase(), "lautsprecher", "speaker", "aktiv", "active", ...terms],
    widthMm: w,
    heightMm: h,
    depthMm: d,
    weightKg: kg,
    planSymbol: { shape: "square", trueSize: true, ...(viewOf(model) ? { view: viewOf(model) } : {}) },
    ...extra,
    ports: ports.map(([label, signalType, direction, connectorType, section, notes], i) => ({
      id: `port-audac-${slug}-${String(i + 1).padStart(3, "0")}`,
      label,
      signalType,
      direction,
      connectorType,
      section,
      ...(notes ? { notes } : {}),
    })),
  };
}

const AC_IN = (connector: ConnectorType = "other"): PortSpec => ["AC In", "power", "input", connector, "Netz"];

const VEXO_A = (size: [number, number, number], kg: number, inch: string, aes: number, model: string, page: string) =>
  active(model, page, `aktive Lautsprecherbox ${inch}, 2-Wege`, size, kg, [
    ["Input 1", "analog-audio", "input", "combo-xlr-trs", "Eingänge"],
    ["Input 2", "analog-audio", "input", "combo-xlr-trs", "Eingänge"],
    ["Input 3", "analog-audio", "input", "phoenix", "Eingänge"],
    ["Link Out", "analog-audio", "output", "xlr-3", "Link"],
    ["Link Out (Klemme)", "analog-audio", "output", "phoenix", "Link"],
    ["Remote", "gpio", "input", "rj45", "Steuerung", "Fernbedienung"],
    ["Ethernet", "ethernet", "bidirectional", "rj45", "Steuerung"],
    ["USB", "usb", "bidirectional", "other", "Steuerung"],
    AC_IN(),
  ], { auxiliaryData: [{ text: `${aes} W (AES)` }, { text: "Leerlauf 22,5 W, Standby 3,2 W" }], powerDrawW: 22.5 }, [`${model.toLowerCase()}/b`, `${model.toLowerCase()}/w`]);

const ACTIVE: DeviceTemplate[] = [
  active("ARES5A", "ares5a---2-way-stereo-active-speaker-system---2-x-40w", "aktives Stereo-Lautsprecherpaar 5″, 2 × 20 W", [150, 240, 146], 3.5, [
    ["Line In (sym.)", "analog-audio", "input", "phoenix", "Eingänge", "Stereo, 2 × 3-polig"],
    ["Line In (unsym.)", "analog-audio", "input", "trs-eighth", "Eingänge", "Stereo, 3,5 mm"],
    ["Remote", "gpio", "input", "rj45", "Steuerung", "Fernbedienung"],
    ["Speaker Out (passiv)", "speaker-level", "output", "phoenix", "Lautsprecher", "zum zweiten Lautsprecher des Paars"],
    AC_IN("iec-c7"),
  ], { auxiliaryData: [{ text: "2 × 20 W (AES), als Paar geliefert" }], powerDrawW: 11.3 }, ["ares5a/b", "ares5a/w", "paar", "stereo"]),
  active("LX523", "lx523---active-speaker-system-with-remote-input", "aktives Lautsprechersystem 5¼″ mit Fernbedienungs-Eingang", [178, 240, 193], 5.4, [
    ["Line In", "analog-audio", "input", "other", "Eingänge", "weitere Eingänge über WP523 / RM523"],
    AC_IN(),
  ], { auxiliaryData: [{ text: "2 × 40 W (AES)" }] }, ["lx523/w", "lx523/b", "wp523", "rm523"]),
  VEXO_A([329, 540, 345], 18, "10″", 300, "VEXO110A", "vexo110a---10inch-high-performance-2-way-active-loudspeaker"),
  VEXO_A([369, 610, 390], 23.5, "12″", 400, "VEXO112A", "vexo112a---12inch-high-performance-2-way-active-loudspeaker"),
  VEXO_A([429, 690, 450], 28.3, "15″", 500, "VEXO115A", "vexo115a---15inch-high-performance-2-way-active-loudspeaker"),
  active("IMEO2", "imeo2---professional-3-way-soundbar", "Soundbar, 3-Wege", [1000, 60.8, 111.3], 4.24, [
    ["HDMI ARC", "hdmi", "input", "hdmi", "Eingänge"],
    ["Optisch", "spdif", "input", "toslink", "Eingänge"],
    ["Koaxial", "spdif", "input", "rca", "Eingänge"],
    ["Line In", "analog-audio", "input", "trs-eighth", "Eingänge", "3,5 mm, unsymmetrisch"],
    ["USB", "usb", "input", "usb-a", "Eingänge", "Wiedergabe MP3, FLAC, WAV"],
    AC_IN(),
  ], { auxiliaryData: [{ text: "2 × 15 W + 1 × 30 W" }], powerDrawW: 30 }, ["imeo2/b", "soundbar", "bluetooth"]),
];

export const templates: DeviceTemplate[] = [...ROWS.map(build), ...ACTIVE];
