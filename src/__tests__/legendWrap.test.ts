/**
 * Long legend text breaks onto further lines instead of running out of the box.
 *
 * Reported 30.11.2026: a long mounting note in the legend was cut off. The legend is laid
 * out once (legendRowLayout, legendNoteLines) and both the sheet and the PDF draw those
 * lines, so the box height always matches what is printed in it.
 */
import { describe, it, expect } from "vitest";
import {
  createDefaultLegend,
  legendHeightMm,
  legendNoteLines,
  legendNotesHeightMm,
  legendRowLayout,
  LEGEND_NOTE_LINE_MM,
  LEGEND_ROW_MM,
  LEGEND_SMALL_FONT_MM,
  AVG_GLYPH_WIDTH_FACTOR,
  type LegendRow,
} from "../floorplan";
import type { FloorplanLegendBox } from "../types";

const legend: FloorplanLegendBox = { ...createDefaultLegend({ paperId: "A3", orientation: "landscape" }), widthMm: 80, showImages: false, notes: [] };
const row = (extra: Partial<LegendRow> = {}): LegendRow =>
  ({ groupId: "g1", label: "Kamera", color: "#000", shape: "circle", count: 1, ...extra });
const LONG = "Montagehöhe 2,5 m über Fußboden, Blickrichtung auf die Zufahrt, Kabel aus der Decke mit 5 m Reserve im Deckenhohlraum";

describe("legend rows", () => {
  it("keeps the standard height for a short description", () => {
    const l = legendRowLayout(row({ description: "Ajax TurretCam" }), legend);
    expect(l.descriptionLines).toEqual(["Ajax TurretCam"]);
    expect(l.noteLines).toEqual([]);
    expect(l.heightMm).toBe(LEGEND_ROW_MM);
  });

  it("wraps a long mounting note to the text column and grows the row", () => {
    const l = legendRowLayout(row({ description: "Ajax TurretCam", installNote: LONG }), legend);
    expect(l.noteLines.length).toBeGreaterThan(2);
    expect(l.noteLines.join(" ")).toBe(LONG);
    const maxChars = Math.floor(l.textWidthMm / (LEGEND_SMALL_FONT_MM * AVG_GLYPH_WIDTH_FACTOR));
    for (const line of l.noteLines) expect(line.length).toBeLessThanOrEqual(maxChars);
    expect(l.heightMm).toBeGreaterThan(LEGEND_ROW_MM);
  });

  it("leaves room for the product shot when pictures are on", () => {
    const withImage = row({ installNote: LONG, imageUrl: "https://img" });
    const plain = legendRowLayout(withImage, legend);
    const pictured = legendRowLayout(withImage, { ...legend, showImages: true });
    expect(pictured.textWidthMm).toBeLessThan(plain.textWidthMm);
    expect(pictured.noteLines.length).toBeGreaterThanOrEqual(plain.noteLines.length);
  });

  it("makes the box as tall as its rows", () => {
    const short = legendHeightMm([row()], legend);
    const long = legendHeightMm([row({ installNote: LONG })], legend);
    expect(long - short).toBeCloseTo(legendRowLayout(row({ installNote: LONG }), legend).heightMm - LEGEND_ROW_MM);
  });
});

describe("legend notes block", () => {
  it("wraps a long note and counts its extra lines", () => {
    const lines = legendNoteLines({ ...legend, notes: ["Kurz", LONG, "  "] });
    expect(lines).toHaveLength(2);
    expect(lines[0]).toEqual(["Kurz"]);
    expect(lines[1].length).toBeGreaterThan(1);
    expect(lines[1].join(" ")).toBe(LONG);
    expect(legendNotesHeightMm([["Kurz"]])).toBe(LEGEND_NOTE_LINE_MM);
    expect(legendNotesHeightMm(lines)).toBeGreaterThan(2 * LEGEND_NOTE_LINE_MM);
  });
});
