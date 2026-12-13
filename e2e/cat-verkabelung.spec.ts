/**
 * Data cabling from the floor plan (SPEC-cat-verkabelung.md): outlets laid on a patch panel
 * take its running numbers, the tag stands at the outlet, a run that will be too long is
 * marked at once, and the pulling list carries a row per connector.
 */
import { expect, test } from "@playwright/test";

test.slow();

const errors: string[] = [];

test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("cat-e2e")) {
      localStorage.clear();
      sessionStorage.setItem("cat-e2e", "1");
    }
    localStorage.setItem("easyschematic-skip-landing", "1");
  });
  await page.goto("/");
  await expect(page.locator(".react-flow")).toBeVisible({ timeout: 30_000 });
});

test.afterEach(() => {
  expect(errors).toEqual([]);
});

test("two double outlets on a panel: numbers at the outlets, a far one warned, rows in the pulling list", async ({ page }) => {
  await page.evaluate(async () => {
    const { useSchematicStore } = await import("/src/store.ts");
    const st = () => useSchematicStore.getState();
    const ports = Array.from({ length: 24 }, (_, i) => ({
      id: `p${i + 1}`, label: `Port ${i + 1}`, signalType: "custom", direction: "passthrough", inheritsSignal: true, rearConnectorType: "rj45", frontConnectorType: "rj45",
    }));
    useSchematicStore.setState({
      nodes: [...st().nodes, { id: "pp1", type: "device", position: { x: 0, y: 0 }, data: { label: "PP1", deviceType: "patch-panel", ports, offCanvas: true } }] as never,
    });
    const plan = st().addFloorplanPage("EG");
    const g = st().addFloorplanGroup(plan, { label: "Datendose 2-fach" });
    const rack = st().addFloorplanGroup(plan, { label: "Rack" });
    st().addFloorplanSymbol(plan, { groupId: g, positionMm: { x: 120, y: 80 } });
    st().addFloorplanSymbol(plan, { groupId: g, positionMm: { x: 160, y: 80 } });
    st().addFloorplanSymbol(plan, { groupId: rack, positionMm: { x: 60, y: 120 }, deviceNodeId: "pp1" });
    st().setActivePage(plan);
  });

  const symbols = page.locator("[data-floorplan-symbol]");
  await expect(symbols).toHaveCount(3);
  const feld = page.getByTestId("floorplan-daten");
  const schilder = page.getByTestId("floorplan-daten-schild");

  // The first outlet takes 1 and 2, the second goes on from there.
  await symbols.nth(0).click();
  await expect(feld).toBeVisible();
  await expect(page.getByTestId("floorplan-daten-ports")).toHaveAttribute("placeholder", "2");
  await page.getByTestId("floorplan-daten-legen").click();
  await expect(schilder).toHaveCount(1);
  await expect(schilder.first()).toHaveText("PP1.01–02");
  await expect(page.getByTestId("floorplan-daten-nummern")).toContainText("PP1.01–02");

  await symbols.nth(1).click();
  await page.getByTestId("floorplan-daten-legen").click();
  await expect(schilder).toHaveCount(2);
  await expect(schilder.nth(1)).toHaveText("PP1.03–04");
  // No cable drawn yet: the length is an estimate to the rack, and short enough.
  await expect(page.getByTestId("floorplan-daten-nummern")).toContainText("≈");
  await expect(page.getByTestId("floorplan-daten-zu-lang")).toHaveCount(0);

  // The rack has no data field of its own.
  await symbols.nth(2).click();
  await expect(feld).toHaveCount(0);

  // At 1:1000 the same way is over 90 m: the tag turns into a warning without a cable drawn.
  await page.evaluate(async () => {
    const { useSchematicStore } = await import("/src/store.ts");
    const st = useSchematicStore.getState();
    st.setFloorplanScale(st.activePage, 1000);
  });
  await expect(schilder.nth(1)).toHaveAttribute("data-zu-lang", "1");
  await expect(schilder.nth(1)).toContainText("⚠");

  // Taken off the panel the tag goes.
  await symbols.nth(1).click();
  await page.getByTestId("floorplan-daten-loesen").click();
  await expect(schilder).toHaveCount(1);

  // The pulling list: a row per connector of the outlet that is left.
  const liste = await page.evaluate(async () => {
    const { useSchematicStore } = await import("/src/store.ts");
    const { kabelKontextJetzt } = await import("/src/floorplanCableContext.ts");
    const { computePatchPanelSchedule } = await import("/src/patchPanelSchedule.ts");
    const { streckenAus } = await import("/src/catPanels.ts");
    const { kabelzugZeilen } = await import("/src/kabelzugliste.ts");
    const st = useSchematicStore.getState();
    const ctx = kabelKontextJetzt();
    return kabelzugZeilen(ctx, (s: string) => s, streckenAus(computePatchPanelSchedule(st.nodes, st.edges), ctx)).map((z: { nr: string; von: string }) => `${z.nr} ${z.von}`);
  });
  expect(liste).toEqual(["PP1.01 PP1", "PP1.02 PP1"]);
});
