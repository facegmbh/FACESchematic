import { describe, it, expect } from "vitest";
import { lineInputOf } from "../speakerPlacement";
import { loadSpeakerAcoustics, speakerAcousticsFor } from "../speakerAcousticsData";
import { getBundledTemplates } from "../templateApi";

describe("library data stated at the 100 V terminals", () => {
  it("is exactly these models — a new one here wants a look at its datasheet", async () => {
    await loadSpeakerAcoustics(["audac", "bose", "voice-acoustic"]);
    const found: string[] = [];
    for (const template of getBundledTemplates()) {
      const acoustics = speakerAcousticsFor(undefined, template);
      const line = acoustics ? lineInputOf(acoustics, template.speakerLoad) : undefined;
      if (line) found.push(`${template.modelNumber} ${line.volts} V ${line.powerW} W`);
    }
    expect(found.sort()).toEqual([
      "ASP20 100 V 20 W",
      "CENA306 100 V 6 W",
      "CENA506 100 V 6 W",
      "CENA510D 100 V 10 W",
      "CENA706 100 V 6 W",
      "CENA710D 100 V 10 W",
      "CENA812 100 V 12 W",
      "CENA820D 100 V 20 W",
      "NELO706 100 V 6 W",
    ]);
  });
});
