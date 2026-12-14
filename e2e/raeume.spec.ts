/**
 * Rooms out of the architect's plan (SPEC-raeume.md): import the real ground floor, press
 * Detect, and the stamped rooms stand on the sheet with number, name, area and height —
 * the walls along with them.
 */
import { test, expect } from "@playwright/test";
import { fileURLToPath } from "node:url";

const PLAN = fileURLToPath(new URL("./CBC-Osnabrück_CEI_5010A-EG_260814.pdf", import.meta.url));

test.slow();

test("floorplan: rooms are read off the plan and can be named, checked and removed", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));

  await page.addInitScript(() => localStorage.setItem("easyschematic-skip-landing", "1"));
  await page.goto("/");
  await expect(page.locator(".react-flow")).toBeVisible({ timeout: 30_000 });
  await page.getByTestId("add-page").click();
  await page.getByTitle("Add floorplan page — an architect's drawing with device symbols").click();
  await page.setInputFiles('input[type="file"][accept*="application/pdf"]', PLAN);
  await expect(page.locator('img[alt="CBC-Osnabrück_CEI_5010A-EG_260814.pdf"]')).toBeVisible({ timeout: 60_000 });

  // One button: four stamped rooms, none to check, and the walls of the plan.
  await page.getByTestId("floorplan-raeume-erkennen").click();
  const raeume = page.getByTestId("floorplan-raum");
  await expect(page.getByTestId("floorplan-raum-name").first()).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('[data-testid="floorplan-raum"][data-vorschlag="0"]')).toHaveCount(4);
  await expect(page.locator('[data-testid="floorplan-raum"][data-vorschlag="0"]:not([data-pruefen=""])')).toHaveCount(0);
  await expect(page.getByTestId("floorplan-raeume-summe")).toContainText(/^4/);
  const stand = await page.evaluate(async () => {
    const { useSchematicStore } = await import("/src/store.ts");
    const p = useSchematicStore.getState().pages.find((x) => (x as { rooms?: unknown[] }).rooms?.length) as unknown as { rooms: { name: string; hoeheM?: number }[]; walls: unknown[] };
    return { namen: p.rooms.filter((r) => r.name).map((r) => r.name).sort(), hoehe: p.rooms.find((r) => r.name === "Gastraum")?.hoeheM, waende: p.walls.length };
  });
  expect(stand.namen).toEqual(["Gastraum", "Küche", "Raum", "Vorraum"]);
  expect(stand.hoehe).toBe(3.33);
  expect(stand.waende).toBeGreaterThan(50);
  await page.screenshot({ path: "test-results/raeume.png" });

  // The list opens; a room's properties show its area next to the stated one.
  await page.getByTestId("floorplan-raeume-liste-toggle").click();
  await page.getByTestId("floorplan-raeume-liste").locator("tr", { hasText: "Küche" }).click();
  await expect(page.getByTestId("raum-properties")).toBeVisible();
  await expect(page.getByTestId("raum-nummer")).toHaveValue("0.03");
  await expect(page.getByTestId("raum-hoehe")).toHaveValue("2,79");
  await expect(page.getByTestId("raum-flaeche")).toHaveText(/^(28|29),\d\d m² · 30,49 m²$/);

  // A new name stays when the plan is read again.
  await page.getByTestId("raum-name").fill("Küche mit Spüle");
  await page.getByTestId("raum-name").blur();
  await page.getByTestId("floorplan-raeume-erkennen").click();
  await expect(page.getByTestId("floorplan-raeume-liste").locator("tr", { hasText: "Küche mit Spüle" })).toHaveCount(1);
  await expect(page.locator('[data-testid="floorplan-raum"][data-vorschlag="0"]')).toHaveCount(4);

  // An area offered without a label becomes a room once it is named.
  const vorschlaege = page.locator('[data-testid="floorplan-raum"][data-vorschlag="1"]');
  const n = await vorschlaege.count();
  expect(n).toBeGreaterThan(0);
  await page.getByTestId("floorplan-raeume-liste").locator("tr", { hasText: "?" }).first().click();
  await page.getByTestId("raum-name").fill("Treppe");
  await page.getByTestId("raum-name").blur();
  await expect(vorschlaege).toHaveCount(n - 1);

  // Off the sheet with the eye; removed with the button.
  await page.getByTestId("raum-entfernen").click();
  await expect(page.getByTestId("raum-properties")).toHaveCount(0);
  await page.getByTestId("floorplan-raeume-auge").click();
  await expect(raeume).toHaveCount(0);

  expect(errors).toEqual([]);
});

test("floorplan: a room drawn by hand, a corner moved, a symbol in it knows its room", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.addInitScript(() => localStorage.setItem("easyschematic-skip-landing", "1"));
  await page.goto("/");
  await expect(page.locator(".react-flow")).toBeVisible({ timeout: 30_000 });
  await page.evaluate(async () => {
    const { useSchematicStore } = await import("/src/store.ts");
    const st = () => useSchematicStore.getState();
    const plan = st().addFloorplanPage("EG");
    const g = st().addFloorplanGroup(plan, { label: "Steckdose" });
    st().addFloorplanSymbol(plan, { groupId: g, positionMm: { x: 120, y: 80 } });
    st().setActivePage(plan);
  });
  const symbol = page.locator("[data-floorplan-symbol]");
  await expect(symbol).toHaveCount(1);
  const box = (await symbol.boundingBox())!;
  const m = { x: box.x + box.width / 2, y: box.y + box.height / 2 };

  // Four corners around the symbol; clicking the last one again closes the room.
  await page.getByTestId("floorplan-tool-room").click();
  for (const [dx, dy] of [[-80, -60], [80, -60], [80, 60], [-80, 60], [-80, 60]]) await page.mouse.click(m.x + dx, m.y + dy);
  await expect(page.getByTestId("floorplan-raum")).toHaveCount(1);
  await expect(page.getByTestId("raum-properties")).toBeVisible();
  await expect(page.getByTestId("raum-name")).toHaveValue(/^(Room|Raum) 1$/);
  const flaeche = await page.getByTestId("raum-flaeche").textContent();
  expect(flaeche).toMatch(/m²$/);

  // A corner dragged outwards makes it larger.
  const ecken = page.getByTestId("floorplan-raum-ecke");
  await expect(ecken).toHaveCount(4);
  const e = (await ecken.nth(1).boundingBox())!;
  await page.mouse.move(e.x + e.width / 2, e.y + e.height / 2);
  await page.mouse.down();
  await page.mouse.move(e.x + 45, e.y + e.height / 2, { steps: 4 });
  await page.mouse.up();
  await expect(page.getByTestId("raum-flaeche")).not.toHaveText(flaeche!);

  // The symbol inside names its room.
  await page.getByTestId("raum-name").fill("Büro");
  await page.getByTestId("raum-name").blur();
  await symbol.click();
  await expect(page.getByTestId("floorplan-symbol-raum")).toHaveText("Büro");
  expect(errors).toEqual([]);
});


test("simulation: the reverberant field takes its volume from the room the loudspeakers stand in", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.addInitScript(() => localStorage.setItem("easyschematic-skip-landing", "1"));
  await page.goto("/");
  await expect(page.locator(".react-flow")).toBeVisible({ timeout: 30_000 });
  await page.evaluate(async () => {
    const { useSchematicStore } = await import("/src/store.ts" as string);
    const { templates } = await import("/src/devices/audac-speakers.ts" as string);
    const st = () => useSchematicStore.getState();
    const plan = st().addFloorplanPage("Saal", "generic");
    st().setFloorplanScale(plan, 100);
    const viro = templates.find((t: { modelNumber?: string }) => t.modelNumber === "VIRO5");
    const groupId = st().addFloorplanGroup(plan, { label: "Boxen", templateId: viro.id });
    for (const [x, y, rot] of [[150, 150, 0], [270, 150, 180]]) st().addFloorplanSymbol(plan, { groupId, positionMm: { x, y }, rotationDeg: rot });
    // 160 × 100 mm at 1:100 is 16 × 10 m; 4 m high makes 640 m³.
    st().addFloorplanRoom(plan, {
      name: "Saal", quelle: "hand", hoeheM: 4, ortMm: { x: 210, y: 150 },
      umrissMm: [{ x: 130, y: 100 }, { x: 290, y: 100 }, { x: 290, y: 200 }, { x: 130, y: 200 }],
    });
    st().addSimulationPage(plan);
  });
  await expect(page.getByTestId("floorplan-spl-map")).toBeVisible({ timeout: 30_000 });
  await page.getByTestId("spl-room").check();
  const knopf = page.getByTestId("spl-room-from-plan");
  await expect(knopf).toHaveText("Saal");
  await knopf.click();
  await expect(page.getByTestId("spl-room-volume")).toHaveValue("640");
  await expect(knopf).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("floorplan: a double click between walls fills the room they close in", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.addInitScript(() => localStorage.setItem("easyschematic-skip-landing", "1"));
  await page.goto("/");
  await expect(page.locator(".react-flow")).toBeVisible({ timeout: 30_000 });
  await page.evaluate(async () => {
    const { useSchematicStore } = await import("/src/store.ts" as string);
    const st = () => useSchematicStore.getState();
    const plan = st().addFloorplanPage("EG");
    st().setFloorplanScale(plan, 100);
    // 8 × 5 m, axis to axis, in 20 cm walls; a symbol marks its middle on the screen.
    st().addFloorplanWall(plan, { material: "concrete", thicknessMm: 200, pointsMm: [{ x: 150, y: 100 }, { x: 230, y: 100 }, { x: 230, y: 150 }, { x: 150, y: 150 }, { x: 150, y: 100 }] });
    const g = st().addFloorplanGroup(plan, { label: "Steckdose" });
    st().addFloorplanSymbol(plan, { groupId: g, positionMm: { x: 190, y: 125 } });
    st().setActivePage(plan);
  });
  const symbol = page.locator("[data-floorplan-symbol]");
  await expect(symbol).toHaveCount(1);
  const box = (await symbol.boundingBox())!;
  const m = { x: box.x + box.width / 2 + 30, y: box.y + box.height / 2 + 15 };

  await page.getByTestId("floorplan-tool-room").click();
  await page.mouse.click(m.x, m.y);
  await page.mouse.click(m.x, m.y);
  await expect(page.getByTestId("floorplan-raum")).toHaveCount(1, { timeout: 15_000 });
  // 7.8 × 4.8 m between the wall faces.
  await expect(page.getByTestId("raum-flaeche")).toHaveText(/^3[67],\d+ m²$|^3[67]\.\d+ m²$/);
  expect(errors).toEqual([]);
});

test("floorplan: the rooms of a plan become boxes on the schematic, with their devices in them", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.addInitScript(() => localStorage.setItem("easyschematic-skip-landing", "1"));
  await page.goto("/");
  await expect(page.locator(".react-flow")).toBeVisible({ timeout: 30_000 });
  await page.evaluate(async () => {
    const { useSchematicStore } = await import("/src/store.ts" as string);
    const st = () => useSchematicStore.getState();
    const dev = (id: string) => ({ id, type: "device", position: { x: 0, y: 0 }, data: { label: `Gerät ${id}`, deviceType: "other", ports: [] } });
    useSchematicStore.setState({ nodes: [...st().nodes, dev("r1"), dev("r2"), dev("r3")] });
    const plan = st().addFloorplanPage("EG");
    const eck = (x: number, y: number, w: number, h: number) => [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }];
    st().addFloorplanRoom(plan, { name: "Büro", nummer: "0.01", quelle: "hand", ortMm: { x: 140, y: 130 }, umrissMm: eck(100, 100, 80, 60) });
    st().addFloorplanRoom(plan, { name: "Lager", quelle: "hand", ortMm: { x: 230, y: 130 }, umrissMm: eck(200, 100, 60, 60) });
    const g = st().addFloorplanGroup(plan, { label: "Geräte" });
    st().addFloorplanSymbol(plan, { groupId: g, positionMm: { x: 120, y: 120 }, deviceNodeId: "r1" });
    st().addFloorplanSymbol(plan, { groupId: g, positionMm: { x: 150, y: 140 }, deviceNodeId: "r2" });
    st().addFloorplanSymbol(plan, { groupId: g, positionMm: { x: 230, y: 130 }, deviceNodeId: "r3" });
    st().setActivePage(plan);
  });
  await page.getByTestId("floorplan-raeume-schema").click();
  const stand = await page.evaluate(async () => {
    const { useSchematicStore } = await import("/src/store.ts" as string);
    const st = useSchematicStore.getState();
    const label = (id?: string) => (st.nodes.find((n) => n.id === id)?.data as { label?: string } | undefined)?.label;
    return ["r1", "r2", "r3"].map((id) => label(st.nodes.find((n) => n.id === id)?.parentId));
  });
  expect(stand).toEqual(["0.01 Büro", "0.01 Büro", "Lager"]);
  // On the schematic the boxes are there to be seen.
  await page.getByText("Schematic", { exact: true }).click();
  await expect(page.locator(".react-flow__node-room").filter({ hasText: /Büro|Lager/ })).toHaveCount(2);
  await page.screenshot({ path: "test-results/raumkaesten.png" });
  expect(errors).toEqual([]);
});
