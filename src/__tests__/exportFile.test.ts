import { describe, it, expect } from "vitest";
import { exportFileName, safeFilePart } from "../exportFile";

const DAY = new Date(2026, 11, 10);

describe("exportFileName", () => {
  it("names project, document and day", () => {
    expect(exportFileName("Grundrisse", "pdf", "Müller Büro", DAY)).toBe("Müller Büro - Grundrisse - 2026-12-10.pdf");
  });

  it("keeps umlauts and drops only what a file system refuses", () => {
    expect(safeFilePart('Straße 5: "Saal" <EG>/OG?')).toBe("Straße 5 Saal EG OG");
    expect(safeFilePart("  Plan v1.  ")).toBe("Plan v1");
  });

  it("does not say the same thing twice", () => {
    expect(exportFileName("Aula", "pdf", "aula", DAY)).toBe("aula - 2026-12-10.pdf");
  });

  it("still has a name when the project has none", () => {
    expect(exportFileName("", "png", "///", DAY)).toMatch(/^.+ - 2026-12-10\.png$/);
  });
});
