/**
 * Riser points (SPEC-geschoss-uebergaenge.md): a point set on one storey appears on the
 * next by itself, a cable runs to it on both plans, and the pulling list carries the climb.
 */
import { expect, test } from "@playwright/test";

test.slow();

const errors: string[] = [];

test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("steig-e2e")) {
      localStorage.clear();
      sessionStorage.setItem("steig-e2e", "1");
    }
    localStorage.setItem("easyschematic-skip-landing", "1");
  });
  await page.goto("/");
  await expect(page.locator(".react-flow")).toBeVisible({ timeout: 30_000 });
});

test.afterEach(() => {
  expect(errors).toEqual([]);
});

test("a point on the ground floor stands on the upper floor too; the cable climbs over it", async ({ page }) => {
  const ids = await page.evaluate(async () => {
    const { useSchematicStore } = await import("/src/store.ts");
    const st = () => useSchematicStore.getState();
    const v = st().addVerteilerPage("UV EG");
    const [ls] = st().addVerteilerElemente(v, "einspeisung", [{
      art: "ls", pole: "1P", kennwerte: { charakteristik: "B", nennstromA: 16 },
      abgaenge: [{ ziel: "Steckdosen OG", klemmleiste: "-X1", klemmen: [{ nr: "1", leiter: "L1" }], leitung: { typ: "NYM-J", adern: 3, querschnittMm2: 2.5 } }],
    }]);
    const abgangId = (st().pages.find((p) => p.id === v) as { elemente: { id: string; abgaenge: { id: string }[] }[] }).elemente.find((e) => e.id === ls)!.abgaenge[0].id;
    const eg = st().addFloorplanPage("EG");
    const og = st().addFloorplanPage("1. OG");
    for (const [plan, hoehe] of [[eg, 3], [og, 2.8]] as const) {
      const g = st().addFloorplanGroup(plan, { label: "Steckdose" });
      const s = st().addFloorplanSymbol(plan, { groupId: g, positionMm: { x: 120, y: 80 } });
      st().updateFloorplanSymbols(plan, [s], { montagehoeheM: 0.3, stromkreis: { pageId: v, abgangId } });
      st().updateFloorplanPage(plan, { deckenhoeheM: hoehe });
    }
    st().setActivePage(eg);
    return { eg, og, v, abgangId };
  });

  const symbol = page.locator("[data-floorplan-symbol]");
  await expect(symbol).toHaveCount(1);
  const mitte = async (l = symbol.first()) => {
    const box = (await l.boundingBox())!;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const punkte = page.getByTestId("floorplan-steigepunkt");

  // One click sets the point; it takes the next free name and reaches the storey above.
  let a = await mitte();
  await page.getByTestId("floorplan-tool-cable").click();
  await page.getByTestId("floorplan-cable-art-steigepunkt").click();
  await page.mouse.click(a.x + 120, a.y);
  await expect(punkte).toHaveCount(1);
  await expect(punkte.first()).toHaveAttribute("data-ausgerichtet", "1");
  await expect(page.getByTestId("steigepunkt-properties")).toBeVisible();
  await expect(page.getByTestId("steigepunkt-name")).toHaveValue("ST1");
  await expect(page.getByTestId("floorplan-geschoss")).toHaveValue("0");
  await expect(page.getByTestId("steigepunkt-plan")).toHaveText("1. OG");

  // A cable from the outlet to the point catches it.
  await page.getByTestId("floorplan-cable-art-kabel").click();
  let p = await mitte(punkte.first());
  await page.mouse.click(a.x, a.y);
  await page.mouse.move(p.x, p.y);
  await page.mouse.click(p.x, p.y);
  await page.mouse.click(p.x, p.y);
  const cables = page.locator("[data-cable-id]");
  await expect(cables).toHaveCount(1);
  await expect(page.getByTestId("cable-title")).toHaveText("-W1 · NYM-J 3×2,5");
  await expect(page.getByTestId("cable-nach")).toContainText("ST1");
  await page.screenshot({ path: "test-results/steigepunkt-eg.png" });

  // On the upper floor the point is there already, marked as not yet moved into place.
  await page.evaluate(async (og) => (await import("/src/store.ts")).useSchematicStore.getState().setActivePage(og), ids.og);
  await expect(punkte).toHaveCount(1);
  await expect(punkte.first()).toHaveAttribute("data-ausgerichtet", "0");

  // From the point on, the cable is offered what arrives there and takes it.
  a = await mitte();
  p = await mitte(punkte.first());
  await expect(page.getByTestId("floorplan-cable-art-kabel")).toHaveAttribute("aria-pressed", "true");
  await page.mouse.click(p.x, p.y);
  await page.mouse.move(a.x, a.y);
  await page.mouse.click(a.x, a.y);
  await page.mouse.click(a.x, a.y);
  await expect(cables).toHaveCount(1);
  await expect(page.getByTestId("cable-title")).toHaveText("-W1 · NYM-J 3×2,5");
  await expect(page.getByTestId("cable-von")).toContainText("ST1");
  await page.screenshot({ path: "test-results/steigepunkt-og.png" });

  // The pulling list: the climb stands once, with the point it runs over.
  const liste = await page.evaluate(async () => {
    const { kabelKontextJetzt } = await import("/src/floorplanCableContext.ts");
    const { kabelzugZeilen } = await import("/src/kabelzugliste.ts");
    return kabelzugZeilen(kabelKontextJetzt(), (s: string, v?: Record<string, unknown>) => (v ? s.replace("{namen}", String(v.namen)) : s))
      .map((z: { plan: string; bemerkung: string }) => `${z.plan}: ${z.bemerkung}`);
  });
  expect(liste).toEqual(["EG: via ST1", "1. OG: "]);

  // Selecting the point shows where else it stands; deleting it everywhere takes both.
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("floorplan-cable-art-kabel")).toHaveCount(0);
  await punkte.first().click();
  await expect(page.getByTestId("steigepunkt-ausrichten")).toBeVisible();
  await expect(page.getByTestId("steigepunkt-plan")).toHaveText("EG");

  // The export draws the point without tripping.
  const download = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Export PDF" }).click(),
  ]).then(([d]) => d);
  expect(download.suggestedFilename()).toMatch(/\.pdf$/);
  if (process.env.STEIG_PDF) await download.saveAs(process.env.STEIG_PDF);

  await page.getByTestId("steigepunkt-loeschen").click();
  await expect(punkte).toHaveCount(0);
  const rest = await page.evaluate(async () => {
    const { useSchematicStore } = await import("/src/store.ts");
    return useSchematicStore.getState().pages.flatMap((pg) => ((pg as { steigepunkte?: unknown[] }).steigepunkte ?? [])).length;
  });
  expect(rest).toBe(0);
});
