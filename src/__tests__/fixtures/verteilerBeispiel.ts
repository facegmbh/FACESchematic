/**
 * The Prüfstein of SPEC-verteilerplan.md: the structure of a real FACE Verteilerdokumentation
 * (drawing 1002, a sub-distribution of an event venue, 10 sheets A4 landscape), anonymised —
 * no customer, address or names of people; venue-specific room names replaced by neutral
 * ones. Groups, Kennzeichen, terminals, cables and the Shelly/contactor/switch chains are the
 * original's.
 */
import type { VerteilerAbgang, VerteilerElement, VerteilerPage } from "../../types";
import { createVerteilerPage, EINSPEISUNG, elementeHinzufuegen, type NeuesElement } from "../../verteiler/model";

type AbgangSpec = Omit<VerteilerAbgang, "id">;

const NYM = (adern: number): NonNullable<AbgangSpec["leitung"]> => ({ typ: "NYM-J", adern, querschnittMm2: 1.5 });

/** One cable with a phase terminal per given number (br, sw, gr), N and PE. */
function abgang(ziel: string, klemmleiste: string | undefined, nummern: string[], leiter: ("L1" | "L2" | "L3")[] = ["L1", "L1", "L1"]): AbgangSpec {
  const farben = ["br", "sw", "gr"];
  return {
    ziel,
    klemmleiste,
    klemmen: [
      ...nummern.map((nr, i) => ({ nr, leiter: leiter[i], farbe: farben[i] })),
      { nr: "", leiter: "N" as const },
      { nr: "", leiter: "PE" as const },
    ],
    leitung: NYM(nummern.length + 2),
  };
}

const ls = (bezeichnung: string, x: Partial<NeuesElement> = {}): NeuesElement => ({
  art: "ls", pole: "1P", bezeichnung, kennwerte: { charakteristik: "B", nennstromA: 16 }, ...x,
});
const fi = (bezeichnung: string, a = 63): NeuesElement => ({
  art: "fi", pole: "3P+N", bezeichnung, kennwerte: { nennstromA: a, differenzstromMa: 30, fiTyp: "A" },
});
const sicherung = (bezeichnung: string): NeuesElement => ({ art: "sicherung", pole: "3P", bezeichnung, kennwerte: { nennstromA: 40 } });
const shelly = (kennzeichen: string, bezeichnung: string, kanaele: AbgangSpec[][]): NeuesElement => ({
  art: "aktor", system: "shelly", pole: "1P", kennzeichen, bezeichnung, kennwerte: {},
  kanaele: kanaele.map((abgaenge, i) => ({ nr: String(i + 1), abgaenge: abgaenge as VerteilerAbgang[] })),
});
const schalter = (bezeichnung: string, kennzeichen?: string, pole: NeuesElement["pole"] = "1P"): NeuesElement => ({
  art: "schalter", pole, bezeichnung, kennzeichen, kennwerte: {},
});

/** Abgänge inside Aktor-Kanäle get their ids here; the model gives ids to element Abgänge. */
function kanalIds(page: VerteilerPage): VerteilerPage {
  let n = 1000;
  return {
    ...page,
    elemente: page.elemente.map((e: VerteilerElement) =>
      e.kanaele
        ? { ...e, kanaele: e.kanaele.map((k) => ({ ...k, abgaenge: k.abgaenge.map((a) => ({ ...a, id: `ab-${++n}` })) })) }
        : e,
    ),
  };
}

export function verteilerBeispiel(): VerteilerPage {
  let page: VerteilerPage = {
    ...createVerteilerPage("verteiler-1", "UV Beispiel"),
    zeichnungsnummer: "1002",
    einspeisung: { netzform: "TN-S", leiter: "L1L2L3NPE", zuleitung: { typ: "NYM-J", adern: 5, querschnittMm2: 16 } },
  };
  const add = (parentId: string, ...neu: NeuesElement[]) => {
    const r = elementeHinzufuegen(page, parentId, neu);
    page = r.page;
    return r.ids;
  };

  // ── -F1 → -Q1 Beleuchtung, -Q2 Steckdosen ──
  const [f1] = add(EINSPEISUNG, sicherung("Vorsicherung Q1 + Q2"));
  const [q1, q2] = add(f1, fi("RCD Beleuchtung"), fi("RCD Steckdosen"));
  const q1ls = add(
    q1,
    ls("Zu Schalter S10-S12 (nicht belegt)"),
    ls("Zu Schalter S13-S19 (nicht belegt)"),
    ls("ZBV"),
    ls("Beleuchtung Toiletten"),
    ls("Beleuchtung Umfeld"),
    ls("Putzlicht Saal 1 Halogen", { pole: "3P" }),
    ls("ZBV"),
    ls("ZBV"),
    ls("Licht Büro", { abgaenge: [abgang("Licht Büro", "-X3", ["12"])] }),
    ls("Licht Personal WC Herren", { abgaenge: [abgang("Licht Personal WC Herren", "-X3", ["13"])] }),
    ls("Licht Personal WC Damen", { abgaenge: [abgang("Licht Personal WC Damen", "-X3", ["14"])] }),
    ls("Licht Wäscheraum/Werkstatt", { abgaenge: [abgang("Licht Wäscheraum/Werkstatt", "-X3", ["18"])] }),
    ls("Licht Lager/Kühlhaus", { abgaenge: [abgang("Licht Lager/Kühlhaus", "-X3", ["21"])] }),
    ls("Steuersicherung Putzlicht Saal 1"),
    ls("ZBV"),
    ls("ZBV"),
    ls("ZBV"),
    ls("Brandschutztüren", { abgaenge: [abgang("Brandschutztür 1", "-X4", ["40"]), abgang("Brandschutztür 2", "-X4", ["51"])] }),
    ls("Lager Vorbau", { abgaenge: [abgang("Lager Vorbau", "-X6", ["1"])] }),
    ls("ZBV"),
  );
  add(q1ls[3], shelly("-K3.2", "Shelly Toiletten", [[
    abgang("Herren WC", "-X3", ["6", "8", "11"]),
    abgang("Damen WC", "-X3", ["4", "9", "10"]),
  ]]));
  add(q1ls[4], shelly("-K3.1", "Shelly Umfeld", [
    [abgang("Wegweiser", "-X4", ["46", "47", "48"])],
    [abgang("WC Gang", "-X6", ["3", "4", "5"])],
    [abgang("Umfeld", "-X3", ["3"])],
  ]));
  add(q1ls[5], {
    art: "schuetz", pole: "3P", kennzeichen: "-K1.1.1", bezeichnung: "Schütz Putzlicht Halogen", kennwerte: { nennstromA: 40 },
    abgaenge: [
      abgang("Putzlicht Halogen 1", "-X3", ["24"], ["L1"]),
      abgang("Putzlicht Halogen 2", "-X3", ["25"], ["L2"]),
      abgang("Putzlicht Halogen 3", "-X3", ["26"], ["L3"]),
    ] as VerteilerAbgang[],
  });
  add(q1ls[13], shelly("-K2", "Shelly Putzlicht Saal 1", [[]]));

  const q2ls = add(
    q2,
    ls("ZVB"),
    ls("ZVB"),
    ls("Steckdosen Büro", { abgaenge: [abgang("Steckdosen Büro", "-X5", ["3"])] }),
    ls("Klimaanlage Büro", { abgaenge: [abgang("Klimaanlage Büro", "-X5", ["4"])] }),
    ls("Heizungsrechner", { abgaenge: [abgang("Heizungsrechner", "-X5", ["6"])] }),
    ls("Händetrockner Damen", { abgaenge: [abgang("Händetrockner Damen", "-X5", ["5"])] }),
    ls("Serverschrank", { abgaenge: [abgang("Serverschrank", "-X5", ["7"])] }),
  );
  add(q2ls[0], { ...schalter("ZVB", undefined, "1P+N"), abgaenge: [abgang("ZVB", "-X5", ["1"])] as VerteilerAbgang[] });
  add(q2ls[1], { ...schalter("ZVB", undefined, "1P+N"), abgaenge: [abgang("ZVB", "-X5", ["2"])] as VerteilerAbgang[] });

  // ── -F2 → -Q3 Notlicht, Putzlicht, Steuerung ──
  const [f2] = add(EINSPEISUNG, sicherung("Vorsicherung Q3"));
  const [q3] = add(f2, fi("RCD Notlicht, Putzlicht, Steuerung", 40));
  const q3ls = add(
    q3,
    ls("Türmagnete Saal 1", { abgaenge: [abgang("Türmagnete Saal 1", "-X1", ["37"])] }),
    ls("Putzlicht Saal 1 und Saal 2", { abgaenge: [abgang("Putzlicht Saal 1 und Saal 2", "-X2", ["62"])] }),
    ls("Notlicht Treppe Saal 1", { abgaenge: [abgang("Notlicht Treppe Saal 1", "-X4", ["52"])] }),
    ls("Batterie Notlicht", { pole: "3P", abgaenge: [abgang("Batterie Notlicht", "-X7", ["1", "2", "3"], ["L1", "L2", "L3"])] }),
    ls("Steuersicherung Theken"),
  );
  const theken: [string, string, string, string][] = [
    ["-S4", "Theke 1", "-X1", "61"],
    ["-S5", "Theke 2", "-X1", "3"],
    ["-S6", "Spiegelschrank Saal 1", "-X2", "29"],
    ["-S7", "Theke 3", "-X1", "2"],
    ["-S8", "Theke 4", "-X1", "1"],
  ];
  add(q3ls[4], ...theken.map(([kz, name, leiste, nr]) => ({
    ...schalter(name, kz),
    abgaenge: [abgang(`Steuerleitung ${name}`, leiste, [nr])] as VerteilerAbgang[],
  })));

  // ── -Q4 Kühlhaus, straight off the supply ──
  const [q4] = add(EINSPEISUNG, fi("RCD Kühlhaus"));
  add(q4, {
    ...sicherung("Sicherung Kühlhaus"),
    abgaenge: [{
      ziel: "Kühlhaus (direkt abgehend)",
      klemmen: [
        { nr: "", leiter: "L1", farbe: "br" }, { nr: "", leiter: "L2", farbe: "sw" }, { nr: "", leiter: "L3", farbe: "gr" },
        { nr: "", leiter: "N" }, { nr: "", leiter: "PE" },
      ],
      leitung: NYM(5),
    }] as VerteilerAbgang[],
  });

  return kanalIds(page);
}
