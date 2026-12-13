/**
 * Cables on the floor plan (SPEC-grundriss-kabel.md): drawn with the cable tool, tied to an
 * outgoing cable of a Verteiler, measured, and shown from both sides.
 */
import { expect, test } from "@playwright/test";

test.slow();

const errors: string[] = [];

test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("kabel-e2e")) {
      localStorage.clear();
      sessionStorage.setItem("kabel-e2e", "1");
    }
    localStorage.setItem("easyschematic-skip-landing", "1");
  });
  await page.goto("/");
  await expect(page.locator(".react-flow")).toBeVisible({ timeout: 30_000 });
});

test.afterEach(() => {
  expect(errors).toEqual([]);
});

test("draw a cable to an outlet, branch to the next, length at the Verteiler and back", async ({ page }) => {
  await page.evaluate(async () => {
    const { useSchematicStore } = await import("/src/store.ts");
    const st = () => useSchematicStore.getState();
    const v = st().addVerteilerPage("UV EG");
    const [ls] = st().addVerteilerElemente(v, "einspeisung", [{
      art: "ls", pole: "1P", kennwerte: { charakteristik: "B", nennstromA: 16 },
      abgaenge: [{ ziel: "Steckdosen Büro", klemmleiste: "-X1", klemmen: [{ nr: "1", leiter: "L1" }], leitung: { typ: "NYM-J", adern: 3, querschnittMm2: 2.5 } }],
    }]);
    const abgangId = (st().pages.find((p) => p.id === v) as { elemente: { id: string; abgaenge: { id: string }[] }[] }).elemente.find((e) => e.id === ls)!.abgaenge[0].id;
    const plan = st().addFloorplanPage("EG");
    const g = st().addFloorplanGroup(plan, { label: "Steckdose" });
    const a = st().addFloorplanSymbol(plan, { groupId: g, positionMm: { x: 120, y: 80 } });
    const b = st().addFloorplanSymbol(plan, { groupId: g, positionMm: { x: 160, y: 110 } });
    st().updateFloorplanSymbols(plan, [a, b], { montagehoeheM: 0.3, stromkreis: { pageId: v, abgangId } });
    st().updateFloorplanPage(plan, { deckenhoeheM: 3 });
    st().setActivePage(plan);
  });

  const symbols = page.locator("[data-floorplan-symbol]");
  await expect(symbols).toHaveCount(2);
  const mitte = async (i: number) => {
    const box = (await symbols.nth(i).boundingBox())!;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const a = await mitte(0);
  const b = await mitte(1);

  // From an open point to the first outlet; clicking the last point again finishes.
  await page.getByTestId("floorplan-tool-cable").click();
  await page.mouse.click(a.x - 60, a.y);
  await page.mouse.move(a.x, a.y);
  await expect(page.getByTestId("floorplan-cable-snap")).toBeVisible();
  await page.mouse.click(a.x, a.y);
  await page.mouse.click(a.x, a.y);
  const cables = page.locator("[data-cable-id]");
  await expect(cables).toHaveCount(1);

  // The outlet's circuit is the only suggestion, so the cable takes it: number and type come from the Abgang.
  const eigenschaften = page.getByTestId("cable-properties");
  await expect(eigenschaften).toBeVisible();
  await expect(page.getByTestId("cable-title")).toHaveText("-W1 · NYM-J 3×2,5");
  await expect(page.getByTestId("cable-nach")).toContainText("Steckdose");
  await expect(page.getByTestId("cable-ohne-hoehe")).toHaveCount(0);

  // The open end goes to the board: a pointer out of the plan with the metres still to run.
  const vorher = await page.getByTestId("cable-laenge-gesamt").textContent();
  await page.getByTestId("cable-von").fill("UV EG");
  await page.getByTestId("cable-von").blur();
  await page.getByTestId("cable-von-hoehe").fill("1,5");
  await page.getByTestId("cable-von-hoehe").blur();
  await expect(page.getByTestId("cable-laenge-gesamt")).not.toHaveText(vorher!);

  // A branch from the first outlet to the second keeps the reference.
  await page.mouse.click(a.x, a.y);
  await page.mouse.click(b.x, b.y);
  await page.mouse.click(b.x, b.y);
  await expect(cables).toHaveCount(2);
  await expect(page.getByTestId("cable-title")).toHaveText("-W1 · NYM-J 3×2,5");
  await expect(page.locator("[data-cable-caption]").first()).toContainText("-W1");

  // The layer row counts them; its list opens; the eye takes them off the sheet.
  const ebene = page.getByTestId("floorplan-layer-kabel");
  await expect(page.getByTestId("floorplan-kabel-summe")).toContainText("2 ·");
  await page.getByTestId("floorplan-kabel-liste-toggle").click();
  await expect(page.getByTestId("floorplan-kabel-liste").locator("tr")).toHaveCount(2);
  await page.getByTestId("floorplan-kabel-auge").click();
  await expect(cables).toHaveCount(0);
  await page.getByTestId("floorplan-kabel-auge").click();
  await expect(cables).toHaveCount(2);
  await expect(ebene).toBeVisible();

  // At the Verteiler the measured length stands at the cable and in the list.
  await page.getByText(/UV EG$/).first().click();
  await page.getByTestId("verteiler-sidebar").getByRole("treeitem").filter({ hasText: "-F1" }).first().click();
  const lang = page.getByTestId("abgang-grundriss-laenge");
  await expect(lang).toContainText(/(Floor plan|Grundriss): \d+,\d m/);
  await page.getByRole("button", { name: /^(Lists|Listen)$/ }).click();
  await expect(page.getByTestId("verteiler-listen")).toContainText(/\d+,\d m/);
  await page.getByRole("button", { name: /^(Circuit diagram|Stromlaufplan)$/ }).click();

  // "Show in the floor plan" opens the plan with the cable selected.
  await lang.click();
  await expect(page.getByTestId("cable-properties")).toBeVisible();
  await expect(cables).toHaveCount(2);

  // The pulling list has both cables under the board, with the total per type.
  await page.getByText(/^(Reports|Berichte)$/).first().click();
  await page.getByText(/^(Cable pulling list|Kabelzugliste)\.\.\.$/).click();
  const zugliste = page.getByTestId("kabelzugliste-tabelle");
  await expect(zugliste.locator("tbody tr").filter({ hasText: "-W1" })).toHaveCount(2);
  await expect(page.getByTestId("kabelzugliste-gesamt")).toContainText("NYM-J 3×2,5");
  await page.getByTestId("kabelzugliste-gruppierung").selectOption("raum");
  await expect(zugliste.locator("tbody tr").first()).toHaveText("EG");
  const download = page.waitForEvent("download");
  await page.getByTestId("kabelzugliste-pdf").click();
  expect((await download).suggestedFilename()).toMatch(/\.pdf$/);
  await page.getByRole("button", { name: /^(Close|Schließen)$/ }).click();
  await expect(page.getByTestId("kabelzugliste-dialog")).toHaveCount(0);

  // An electrical layer is drawn with its EN 60617-11 symbol, not a bare shape.
  const gruppe = await page.evaluate(async () => {
    const { useSchematicStore } = await import("/src/store.ts");
    const plan = useSchematicStore.getState().pages.find((p) => p.type === "floorplan") as { groups: { symbolLibraryId?: string }[] };
    return plan.groups[0].symbolLibraryId ?? "";
  });
  expect(gruppe).toMatch(/^qet:11-13/);

  // Delete removes the selected cable; undo brings it back.
  await page.locator("[data-cable-id]").first().locator("polyline").first().click({ force: true });
  await page.keyboard.press("Delete");
  await expect(cables).toHaveCount(1);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(cables).toHaveCount(2);
});

test("a duct drawn once: the cable along it takes its height and is counted in it", async ({ page }) => {
  await page.evaluate(async () => {
    const { useSchematicStore } = await import("/src/store.ts");
    const st = () => useSchematicStore.getState();
    const plan = st().addFloorplanPage("Halle");
    st().addFloorplanGroup(plan, { label: "Steckdose" });
    st().setActivePage(plan);
  });
  await page.getByTestId("floorplan-tool-cable").click();
  await page.getByTestId("floorplan-cable-art-kanal").click();
  const sheet = (await page.locator("div.bg-white.shadow-xl").first().boundingBox())!;
  const y = sheet.y + sheet.height / 2;
  const x0 = sheet.x + sheet.width * 0.3;
  const x1 = sheet.x + sheet.width * 0.6;
  await page.mouse.click(x0, y);
  await page.mouse.click(x1, y);
  await page.mouse.click(x1, y);
  await expect(page.locator("[data-trasse-id]")).toHaveCount(1);
  await expect(page.getByTestId("trasse-properties")).toBeVisible();
  await expect(page.getByTestId("trasse-kabel")).toHaveText("0");

  // A cable in the duct: both its points catch the duct.
  await page.getByTestId("floorplan-cable-art-kabel").click();
  await page.getByTestId("floorplan-cable-verlegung").selectOption("kanal");
  await page.mouse.click(x0 + 20, y + 3);
  await page.mouse.click(x1 - 20, y - 3);
  await page.mouse.click(x1 - 20, y - 3);
  await expect(page.locator("[data-cable-id]")).toHaveCount(1);
  await expect(page.locator("[data-cable-verlegung='kanal']")).toHaveCount(1);
  await expect(page.locator("[data-trasse-caption]")).toContainText(/1 (cables|Kabel)/);
  await expect(page.locator("[data-legend-kabel]")).toHaveCount(2);
});
