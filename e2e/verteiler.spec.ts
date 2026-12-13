/**
 * The Verteiler page in the app (SPEC-verteilerplan.md): a tab of its own, the tree on the
 * left, the generated plan in the middle, the properties on the right.
 */
import { expect, test } from "@playwright/test";

test.slow();

const errors: string[] = [];

test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.addInitScript(() => {
    // A fresh project each time, past the landing page.
    if (!sessionStorage.getItem("verteiler-e2e")) {
      localStorage.clear();
      sessionStorage.setItem("verteiler-e2e", "1");
    }
    localStorage.setItem("easyschematic-skip-landing", "1");
  });
  await page.goto("/");
  await expect(page.locator(".react-flow")).toBeVisible({ timeout: 30_000 });
});

test.afterEach(() => {
  expect(errors).toEqual([]);
});

test("a new Verteiler: tab, an RCD with three circuits, a cable, selection both ways", async ({ page }) => {
  await page.getByTestId("add-page").click();
  await page.getByTitle("Add distribution board — the circuit diagram of a sub-distribution").click();
  const sidebar = page.getByTestId("verteiler-sidebar");
  await expect(sidebar).toBeVisible();

  // Behind the supply an RCD, behind it three circuits in one go.
  await sidebar.getByRole("button", { name: /^\+ (RCD|FI)$/ }).click();
  await sidebar.getByLabel(/How many|Wie viele/).fill("3");
  await sidebar.getByRole("button", { name: /× (MCB|LS) B16/ }).click();
  const items = sidebar.getByRole("treeitem");
  await expect(items).toHaveCount(1 + 1 + 3);
  await expect(items.nth(2)).toContainText("-F1.1");
  await expect(items.nth(4)).toContainText("-F1.3");

  // A cable on the first circuit, then the plan shows its terminal strip.
  await items.nth(2).click();
  const props = page.getByTestId("verteiler-properties");
  await props.getByRole("button", { name: /\+ (Cable|Abgang)/ }).click();
  const plan = page.getByTestId("verteiler-plan");
  await expect(plan.locator("[data-abgang]").first()).toBeVisible();

  // Clicking a symbol in the plan selects it in the tree.
  await plan.locator('[data-element]').filter({ hasText: "-F1.3" }).first().click();
  await expect(items.nth(4)).toHaveAttribute("aria-selected", "true");
});

test("the Prüfstein draws as one band and every element can be selected", async ({ page }) => {
  await page.evaluate(async () => {
    const { useSchematicStore } = await import("/src/store.ts");
    const { verteilerBeispiel } = await import("/src/__tests__/fixtures/verteilerBeispiel.ts");
    const id = useSchematicStore.getState().addVerteilerPage("UV Beispiel");
    const others = useSchematicStore.getState().pages.filter((p) => p.id !== id);
    useSchematicStore.setState({ pages: [...others, { ...verteilerBeispiel(), id, label: "UV Beispiel" }], activePage: id });
  });
  const sidebar = page.getByTestId("verteiler-sidebar");
  await expect(sidebar.getByRole("treeitem")).toHaveCount(1 + 50);
  const plan = page.getByTestId("verteiler-plan");
  await expect(plan.locator("text=-K1.1.1").first()).toBeVisible();
  // Sheets as they print: the cover, then the plan sheets numbered x / n.
  const sheets = plan.locator("svg[data-blatt]");
  expect(await sheets.count()).toBeGreaterThanOrEqual(9);
  await expect(sheets.nth(1)).toContainText(/2 \/ \d+/);
  if (process.env.VERTEILER_SHOT) await page.screenshot({ path: process.env.VERTEILER_SHOT, fullPage: false });
  // Single-line: one busbar line named by what it carries.
  await page.getByRole("button", { name: /^(Single-line|Einpolig)$/ }).click();
  await expect(plan.locator("text=L1–L3/N v. Q1").first()).toBeVisible();
  await page.getByRole("button", { name: /^(All-pole|Allpolig)$/ }).click();
  await sidebar.getByRole("treeitem").filter({ hasText: "-Q3" }).click();
  await expect(page.getByTestId("verteiler-properties")).toContainText("-Q3");

  // The PDF: downloaded under drawing number and board, Inter embedded, a page per sheet.
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "PDF", exact: true }).click()]);
  expect(download.suggestedFilename()).toBe("1002 - UV Beispiel - Verteilerdokumentation.pdf");
  const path = await download.path();
  const { readFileSync } = await import("node:fs");
  const pdf = readFileSync(path!).toString("latin1");
  expect(pdf).toContain("/FontName /");
  expect((pdf.match(/\/Type \/Page[^s]/g) ?? []).length).toBeGreaterThanOrEqual(9);
});

/** Pages of the PDF the PDF button downloads (with Inter embedded, texts are glyph ids). */
async function pdfSeiten(page: import("@playwright/test").Page): Promise<number> {
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "PDF", exact: true }).click()]);
  const { readFileSync } = await import("node:fs");
  const pdf = readFileSync((await download.path())!).toString("latin1");
  return (pdf.match(/\/Type \/Page[^s]/g) ?? []).length;
}

test("enclosure and rails: set up, lengthen a rail, see what is taken and free", async ({ page }) => {
  await page.evaluate(async () => {
    const { useSchematicStore } = await import("/src/store.ts");
    const { verteilerBeispiel } = await import("/src/__tests__/fixtures/verteilerBeispiel.ts");
    const id = useSchematicStore.getState().addVerteilerPage("UV Beispiel");
    const others = useSchematicStore.getState().pages.filter((p) => p.id !== id);
    useSchematicStore.setState({ pages: [...others, { ...verteilerBeispiel(), id, label: "UV Beispiel" }], activePage: id });
  });
  const ohneAufbau = await pdfSeiten(page);
  const aufbau = page.getByTestId("verteiler-aufbau");
  await aufbau.getByRole("button", { name: /^(Set up enclosure|Gehäuse einrichten)$/ }).click();
  for (const n of [1, 2, 3, 4]) await expect(aufbau.getByTestId(`aufbau-reihe-${n}`)).toBeVisible();
  // The Prüfstein does not fit 3 × 12 TE: the check says so, with TE and mm.
  await expect(aufbau.getByTestId("aufbau-befunde")).toContainText(/(Kein Platz in den Gerätereihen|Kein Platz).*TE.*mm/);
  const laenge = aufbau.getByLabel(/^(Rail 1 length \(TE\)|Länge Reihe 1 \(TE\))$/);
  await laenge.fill("48");
  await laenge.press("Enter");
  await expect(aufbau.getByTestId("aufbau-reihe-1")).toContainText(/(of|von) 48 TE/);
  // A rail more, a rail less.
  await aufbau.getByRole("button", { name: /^\+ (Rail|Reihe)$/ }).click();
  await expect(aufbau.getByTestId("aufbau-reihe-5")).toBeVisible();
  await aufbau.getByRole("button", { name: /^(Remove rail 5|Reihe 5 entfernen)$/ }).click();
  await expect(aufbau.getByTestId("aufbau-reihe-5")).toHaveCount(0);
  // A device's width on the rail, in its properties.
  await page.getByTestId("verteiler-sidebar").getByRole("treeitem").filter({ hasText: "-F1" }).first().click();
  const breite = page.getByTestId("verteiler-properties").getByLabel(/^(Width on the rail \(TE\)|Breite auf der Schiene \(TE\))$/);
  await expect(breite).toHaveAttribute("placeholder", /(unknown|unbekannt)/);
  await breite.fill("3");
  await breite.press("Enter");
  await expect(breite).toHaveValue("3");

  // With the enclosure set up, the PDF goes on with the Aufbauplan and the Stückliste.
  expect(await pdfSeiten(page)).toBeGreaterThanOrEqual(ohneAufbau + 2);
});

test("the Aufbauplan: devices and strips on the rails, a device dragged to the next rail, terminals by hand", async ({ page }) => {
  await page.evaluate(async () => {
    const { useSchematicStore } = await import("/src/store.ts");
    const { verteilerBeispiel } = await import("/src/__tests__/fixtures/verteilerBeispiel.ts");
    const { weidmuellerVorlagen } = await import("/tools/weidmuellerTeile.ts");
    const id = useSchematicStore.getState().addVerteilerPage("UV Beispiel");
    const others = useSchematicStore.getState().pages.filter((p) => p.id !== id);
    useSchematicStore.setState({ pages: [...others, { ...verteilerBeispiel(), id, label: "UV Beispiel" }], activePage: id, customTemplates: weidmuellerVorlagen() });
  });
  await page.getByRole("button", { name: /^Aufbauplan$/ }).click();
  const plan = page.getByTestId("verteiler-aufbauplan");
  await expect(plan.locator("svg")).toBeVisible();
  await expect(plan.locator("text", { hasText: /^-X1$/ }).first()).toBeAttached();
  // The proposed 1 × 12 TE terminal rail cannot take -X3: the plan says so.
  await expect(plan.locator("text", { hasText: /^Ohne Platz: .*-X3/ })).toBeAttached();
  await expect(plan.locator("text", { hasText: /^-F1\.3$/ }).first()).toBeAttached();
  if (process.env.AUFBAU_SHOT) await page.screenshot({ path: process.env.AUFBAU_SHOT, fullPage: false });

  // -F1.3 sits on rail 1; drop it onto -F1.9 on rail 2.
  const kz = async (k: string) => {
    const id = await plan.locator("text", { hasText: new RegExp(`^${k.replace(/\./g, "\\.")}$`) }).first().getAttribute("data-element");
    return plan.locator(`g[data-element="${id}"]`).first();
  };
  const von = await (await kz("-F1.3")).boundingBox();
  const nach = await (await kz("-F1.9")).boundingBox();
  await page.mouse.move(von!.x + von!.width / 2, von!.y + von!.height / 2);
  await page.mouse.down();
  await page.mouse.move(nach!.x + 3, nach!.y + nach!.height / 2, { steps: 8 });
  await expect(page.getByTestId("aufbau-ziel")).toBeVisible();
  await page.mouse.up();
  const props = page.getByTestId("verteiler-properties");
  await expect(props.getByTestId("hand-platz")).toContainText(/(Rail 2 by hand|Reihe 2 von Hand).*(-F1\.9)/);
  await props.getByRole("button", { name: /^(Back to the automatic place|Zurück auf den automatischen Platz)$/ }).click();
  await expect(props.getByTestId("hand-platz")).toHaveCount(0);

  // -F1.9 (Licht Büro) has a cable on -X3: the rule's NDT-L-PE, then by hand an N-L-PE.
  await (await kz("-F1.9")).click();
  await expect(props).toContainText("-F1.9");
  const wahl = props.getByTestId("klemmen-wahl").first();
  await expect(wahl).toContainText("AITB 2.5 BB NDT-L-PE");
  await wahl.getByRole("button", { name: /^(by hand|von Hand)$/ }).click();
  await wahl.getByLabel(/^(Terminal block 1|Klemme 1)$/).selectOption({ label: "AITB 2.5 BB N-L-PE" });
  await expect(wahl.getByLabel(/^(Terminal block 1|Klemme 1)$/)).toHaveValue("weidmueller-2668940000");
  await wahl.getByRole("button", { name: /^(Rule|Regel)$/ }).click();
  await expect(wahl).toContainText("AITB 2.5 BB NDT-L-PE");
});

test("hand changes in the plan: drag a circuit, drag its label, put and move a note", async ({ page }) => {
  await page.evaluate(async () => {
    const { useSchematicStore } = await import("/src/store.ts");
    const st = useSchematicStore.getState();
    const id = st.addVerteilerPage("Hand");
    const [q1] = useSchematicStore.getState().addVerteilerElemente(id, "einspeisung", [{ art: "fi", pole: "3P+N", kennwerte: { nennstromA: 40, differenzstromMa: 30 } }]);
    useSchematicStore.getState().addVerteilerElemente(id, q1, ["Eins", "Zwei", "Drei"].map((bezeichnung) => ({ art: "ls" as const, pole: "1P" as const, bezeichnung, kennwerte: { charakteristik: "B" as const, nennstromA: 16 } })));
    useSchematicStore.getState().updateVerteilerPage(id, { deckblatt: false });
  });
  const plan = page.getByTestId("verteiler-plan");
  const sidebar = page.getByTestId("verteiler-sidebar");
  const state = () => page.evaluate(async () => {
    const { useSchematicStore } = await import("/src/store.ts");
    const p = useSchematicStore.getState().pages.find((x) => x.type === "verteiler")!;
    return JSON.parse(JSON.stringify(p));
  });

  // Drag "Drei" (-F1.3) onto the left half of "Eins" (-F1.1): it becomes the first circuit.
  const sym = async (kz: string) => {
    const label = plan.locator("text", { hasText: kz }).first();
    const id = await label.getAttribute("data-element");
    return plan.locator(`g[data-element="${id}"]`).first();
  };
  const drei = await (await sym("-F1.3")).boundingBox();
  const eins = await (await sym("-F1.1")).boundingBox();
  await page.mouse.move(drei!.x + drei!.width / 2, drei!.y + drei!.height / 2);
  await page.mouse.down();
  await page.mouse.move(eins!.x - 10, eins!.y + eins!.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect(sidebar.getByRole("treeitem").nth(2)).toContainText("Drei");
  await expect(sidebar.getByRole("treeitem").nth(2)).toContainText("-F1.1");

  // Drag a label: the circuit stays, its text moves and that is stored.
  const text = plan.locator("text", { hasText: "-F1.2" }).first();
  await expect(text).toBeVisible();
  const tb = await text.boundingBox();
  await page.mouse.move(tb!.x + tb!.width / 2, tb!.y + tb!.height / 2);
  await page.mouse.down();
  await page.mouse.move(tb!.x + tb!.width / 2 - 30, tb!.y + tb!.height / 2 + 30, { steps: 6 });
  await page.mouse.up();
  const afterText = await state();
  const moved = Object.values(afterText.layout.textVersatzMm ?? {}) as { x: number; y: number }[];
  expect(moved.length).toBe(1);
  expect(moved[0].x).toBeLessThan(0);
  expect(moved[0].y).toBeGreaterThan(0);

  // Put a note on the sheet and drag it.
  await page.getByRole("button", { name: /^\+ (Note|Notiz)$/ }).click();
  const sheet = plan.locator("svg[data-blatt]").first();
  const sb = await sheet.boundingBox();
  await page.mouse.click(sb!.x + sb!.width * 0.6, sb!.y + sb!.height * 0.5);
  await expect(page.getByTestId("verteiler-properties").getByLabel(/Note text|Notiztext/)).toBeVisible();
  const n0 = (await state()).notizen[0];
  const note = plan.locator(`[data-notiz="${n0.id}"]`).first();
  await expect(note).toBeVisible();
  const nb = await note.boundingBox();
  await page.mouse.move(nb!.x + nb!.width / 2, nb!.y + nb!.height / 2);
  await page.mouse.down();
  await page.mouse.move(nb!.x + nb!.width / 2 + 60, nb!.y + nb!.height / 2, { steps: 6 });
  await page.mouse.up();
  const n1 = (await state()).notizen[0];
  expect(n1.xMm).toBeGreaterThan(n0.xMm + 10);
  expect(n1.yMm).toBeCloseTo(n0.yMm, 0);
});

test("space and a sheet break only for elements on a busbar", async ({ page }) => {
  await page.getByTestId("add-page").click();
  await page.getByTitle("Add distribution board — the circuit diagram of a sub-distribution").click();
  const sidebar = page.getByTestId("verteiler-sidebar");
  await sidebar.getByRole("button", { name: /^\+ (RCD|FI)$/ }).click();
  await sidebar.getByRole("button", { name: /^\+ (MCB|LS)$/ }).click();
  const props = page.getByTestId("verteiler-properties");
  await expect(props.getByLabel(/Space before|Abstand davor/)).toBeVisible();
  await sidebar.getByRole("button", { name: /^\+ (Contactor|Schütz)$/ }).click();
  await expect(sidebar.getByRole("treeitem")).toHaveCount(4);
  await expect(props.getByText(/In the plan|Im Plan/)).toBeVisible();
  await expect(props.getByLabel(/Space before|Abstand davor/)).toHaveCount(0);
});

test("the device editor takes a channel list typed key by key", async ({ page }) => {
  await expect(page.locator(".react-flow__node").first()).toBeVisible({ timeout: 30_000 });
  await page.locator(".react-flow__node").first().dblclick({ force: true });
  await page.locator("summary").filter({ hasText: /Distribution board \(DIN rail\)|Verteiler \(Hutschiene\)/ }).click();
  const geraet = page.getByTestId("verteiler-geraet");
  await geraet.getByRole("button", { name: /Standard actuator|Standard-Aktor/ }).click();
  const feld = geraet.getByLabel(/Channels, e\.g\.|Kanäle, z\. B\./);
  await feld.fill("");
  await feld.pressSequentially("A, B, C");
  await feld.press("Tab");
  await expect(feld).toHaveValue("A, B, C");
  await expect(geraet.getByLabel(/^(Channel|Kanal)$/).first().locator("option")).toHaveCount(4);
});

test("every kind can be added, and a revision shows on the cover sheet and in the title block", async ({ page }) => {
  await page.getByTestId("add-page").click();
  await page.getByTitle("Add distribution board — the circuit diagram of a sub-distribution").click();
  const sidebar = page.getByTestId("verteiler-sidebar");
  await sidebar.getByRole("button", { name: /^\+ (Main switch|Hauptschalter)$/ }).click();
  await sidebar.getByRole("button", { name: /^\+ (RCD|FI)$/ }).click();
  await sidebar.getByRole("button", { name: /^\+ (MCB 3P|LS 3P)$/ }).click();
  await sidebar.getByRole("button", { name: /^\+ (Power supply|Netzteil)$/ }).click();
  const items = sidebar.getByRole("treeitem");
  await expect(items).toHaveCount(5);
  await expect(items.nth(3)).toContainText("3P");

  await items.first().click();
  const props = page.getByTestId("verteiler-properties");
  await props.getByRole("button", { name: /^\+ Revision$/ }).click();
  const rev = props.getByTestId("verteiler-revisionen");
  await rev.getByLabel(/^(Change|Änderung)$/).fill("Erstausgabe");
  await rev.getByLabel(/^(Change|Änderung)$/).press("Enter");
  const plan = page.getByTestId("verteiler-plan");
  await expect(plan.getByText("Erstausgabe")).toBeVisible();
  await expect(plan.getByText("Geprüft")).toBeVisible();
  if (process.env.VERTEILER_SHOT) await page.screenshot({ path: process.env.VERTEILER_SHOT, fullPage: true });
});

test("the lists: circuits as a table, CSV, the PDF switch, back into the plan", async ({ page }) => {
  await page.getByTestId("add-page").click();
  await page.getByTitle("Add distribution board — the circuit diagram of a sub-distribution").click();
  const sidebar = page.getByTestId("verteiler-sidebar");
  await sidebar.getByRole("button", { name: /^\+ (RCD|FI)$/ }).click();
  await sidebar.getByLabel(/How many|Wie viele/).fill("3");
  await sidebar.getByRole("button", { name: /× (MCB|LS) B16/ }).click();
  await expect(sidebar.getByRole("treeitem")).toHaveCount(5);

  await page.getByRole("button", { name: /^(Lists|Listen)$/ }).click();
  const listen = page.getByTestId("verteiler-listen");
  await expect(listen).toBeVisible();
  await expect(listen.getByRole("tab")).toHaveCount(1);
  await expect(listen.getByRole("tab").first()).toHaveText("Stromkreisliste");
  const rows = listen.locator("tbody tr");
  // The RCD's heading and its three circuits; without a cable each stands as Reserve.
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(0)).toContainText("-Q1");
  await expect(rows.nth(1)).toContainText("-F1.1");
  await expect(rows.nth(1)).toContainText("B16 A");

  const download = page.waitForEvent("download");
  await listen.getByRole("button", { name: "CSV" }).click();
  expect((await download).suggestedFilename()).toMatch(/Stromkreisliste\.csv$/);

  // "In the PDF" is kept on the page.
  const imPdf = listen.getByRole("checkbox");
  await expect(imPdf).toBeChecked();
  await imPdf.uncheck();
  await expect(imPdf).not.toBeChecked();

  // A double-click shows the circuit in the plan, selected.
  await rows.nth(2).dblclick();
  await expect(page.getByTestId("verteiler-listen")).toHaveCount(0);
  await expect(sidebar.getByRole("treeitem", { selected: true })).toContainText("-F1.2");
});

test("circuits on the floor plan: assign two outlets, tags on the sheet, consumers at the cable, back to the plan", async ({ page }) => {
  // A Verteiler with one circuit and a plan with two outlets, set up through the store.
  await page.evaluate(async () => {
    const { useSchematicStore } = await import("/src/store.ts");
    const st = () => useSchematicStore.getState();
    const v = st().addVerteilerPage("UV EG");
    const [fi] = st().addVerteilerElemente(v, "einspeisung", [{ art: "fi", pole: "3P+N", kennwerte: { nennstromA: 40, differenzstromMa: 30 } }]);
    st().addVerteilerElemente(v, fi, [{
      art: "ls", pole: "1P", kennwerte: { charakteristik: "B", nennstromA: 16 },
      abgaenge: [{ ziel: "Steckdosen Küche", klemmleiste: "-X1", klemmen: [{ nr: "1", leiter: "L1" }] }],
    }]);
    const plan = st().addFloorplanPage("EG");
    const g = st().addFloorplanGroup(plan, { label: "Steckdose" });
    st().addFloorplanSymbol(plan, { groupId: g, positionMm: { x: 60, y: 60 } });
    st().addFloorplanSymbol(plan, { groupId: g, positionMm: { x: 90, y: 60 } });
    st().setActivePage(plan);
  });

  const symbols = page.locator("[data-floorplan-symbol]");
  await expect(symbols).toHaveCount(2);
  await symbols.nth(0).click();
  await symbols.nth(1).click({ modifiers: ["Shift"] });
  const feld = page.getByTestId("floorplan-stromkreis");
  await expect(feld).toBeVisible();
  const wahl = page.getByTestId("floorplan-stromkreis-select");
  await wahl.selectOption({ label: "-F1.1 · Steckdosen Küche" });
  await expect(page.getByTestId("floorplan-stromkreis-schild")).toHaveCount(2);
  await expect(page.getByTestId("floorplan-stromkreis-schild").first()).toHaveText("-F1.1");

  // One undo step for the whole selection.
  await page.keyboard.press("ControlOrMeta+z");
  await expect(page.getByTestId("floorplan-stromkreis-schild")).toHaveCount(0);
  await page.keyboard.press("ControlOrMeta+Shift+z");
  await expect(page.getByTestId("floorplan-stromkreis-schild")).toHaveCount(2);

  // The layer row counts them; its eye takes the tags off the sheet.
  const ebene = page.getByTestId("floorplan-layer-stromkreise");
  await expect(ebene).toContainText("2/2");
  await ebene.getByRole("button").last().click();
  await expect(page.getByTestId("floorplan-stromkreis-schild")).toHaveCount(0);
  await ebene.getByRole("button").last().click();
  await page.getByTestId("floorplan-stromkreis-farben").click();
  await expect(page.locator("[data-stromkreis-ring]")).toHaveCount(2);

  // In the Verteiler both stand at the cable and in the list.
  await page.getByText(/UV EG$/).first().click();
  const sidebar = page.getByTestId("verteiler-sidebar");
  await sidebar.getByRole("treeitem").filter({ hasText: "-F1.1" }).click();
  const verbraucher = page.getByTestId("abgang-verbraucher");
  await expect(verbraucher).toHaveText("2 × Steckdose · EG");
  await page.getByRole("button", { name: /^(Lists|Listen)$/ }).click();
  await expect(page.getByTestId("verteiler-listen").locator("tbody tr").nth(1)).toContainText("2 × Steckdose · EG");
  await page.getByRole("button", { name: /^(Circuit diagram|Stromlaufplan)$/ }).click();

  // "Show in the floor plan" opens the plan with both selected.
  await verbraucher.click();
  await expect(page.locator("[data-floorplan-symbol]")).toHaveCount(2);
  await expect(page.getByText(/2 (symbols selected|Symbole ausgewählt)/)).toBeVisible();

  // A new circuit from the selection: a B10 for light behind the RCD.
  await page.getByTestId("floorplan-stromkreis-neu").click();
  await page.getByTestId("floorplan-stromkreis-vorlage").selectOption("leuchte");
  await page.getByTestId("floorplan-stromkreis-ziel").fill("Licht Küche");
  await page.getByTestId("floorplan-stromkreis-anlegen").click();
  await expect(page.getByTestId("floorplan-stromkreis-schild").first()).toHaveText("-F1.2");
  await expect(wahl.locator("option:checked")).toHaveText("-F1.2 · Licht Küche");
});

test("hints: voltage drop at the cable, in the list, ticked off as checked", async ({ page }) => {
  await page.getByTestId("add-page").click();
  await page.getByTitle("Add distribution board — the circuit diagram of a sub-distribution").click();
  const sidebar = page.getByTestId("verteiler-sidebar");
  await sidebar.getByRole("button", { name: /^\+ (RCD|FI)$/ }).click();
  await sidebar.getByRole("button", { name: /× (MCB|LS) B16/ }).click();
  await sidebar.getByRole("treeitem").filter({ hasText: "-F1.1" }).click();

  // 1,5 mm² on B16 over 30 m: 2 · 30 · 16 / (56 · 1,5) = 11,4 V = 4,97 %.
  const props = page.getByTestId("verteiler-properties");
  await props.getByRole("button", { name: /^\+ (Cable|Abgang)$/ }).click();
  const quer = props.getByLabel(/^(Cross-section \(mm²\)|Querschnitt \(mm²\))$/);
  await quer.fill("1,5");
  await quer.press("Enter");
  const laenge = props.getByLabel(/^(Cable length in metres|Leitungslänge in Metern)/);
  await laenge.fill("30");
  await laenge.press("Enter");
  await expect(props.getByTestId("abgang-spannungsfall")).toHaveText("ΔU 4,97 %");

  // Nothing selected: the board's hints, the voltage drop among them.
  await sidebar.getByRole("treeitem").first().click();
  const hinweise = page.getByTestId("verteiler-hinweise");
  const fall = hinweise.locator('[data-testid="verteiler-hinweis"][data-regel="spannungsfall"]');
  await expect(fall).toHaveCount(1);
  await expect(fall).toContainText("ΔU 4,97 %");
  await expect(fall).toHaveAttribute("data-abgehakt", "0");
  const offen = await hinweise.locator('[data-abgehakt="0"]').count();

  // Ticked off it stays listed, struck through, and no longer counts.
  await fall.getByRole("checkbox").check();
  await expect(fall).toHaveAttribute("data-abgehakt", "1");
  await expect(hinweise.locator('[data-abgehakt="0"]')).toHaveCount(offen - 1);

  // A click on a hint selects its element.
  await fall.getByRole("button").click();
  await expect(sidebar.getByRole("treeitem", { selected: true })).toContainText("-F1.1");

  // The Stromkreisliste carries the column.
  await page.getByRole("button", { name: /^(Lists|Listen)$/ }).click();
  const listen = page.getByTestId("verteiler-listen");
  await expect(listen.locator("thead")).toContainText("ΔU %");
  await expect(listen.locator("tbody tr").nth(1)).toContainText("4,97");
});
