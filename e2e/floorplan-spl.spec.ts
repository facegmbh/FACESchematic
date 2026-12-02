import { test, expect, type Page } from "@playwright/test";

/**
 * The Simulationsplan (SPEC-lautsprecher-pegel.md): a hall with two boxes facing each other
 * gets its level map, and the switches of the panel answer — cancellations, the room, a
 * listening area with its figures and a rising floor, a measuring point with its bands,
 * the air, and the side section.
 *
 * The hall is put together through the store: placing loudspeakers by hand is covered by
 * the floorplan specs, and this one is about what the map makes of them.
 */
test.slow();

declare global {
  interface Window { __sim: string }
}

async function hall(page: Page) {
  await page.addInitScript(() => localStorage.setItem("easyschematic-skip-landing", "1"));
  await page.goto("/");
  await expect(page.locator(".react-flow")).toBeVisible({ timeout: 60_000 });
  await page.evaluate(async () => {
    const { useSchematicStore } = await import("/src/store.ts" as string);
    const { templates } = await import("/src/devices/audac-speakers.ts" as string);
    const st = () => useSchematicStore.getState();
    const plan = st().addFloorplanPage("Saal", "generic");
    st().setFloorplanScale(plan, 100);
    const viro = templates.find((t: { modelNumber?: string }) => t.modelNumber === "VIRO5");
    const groupId = st().addFloorplanGroup(plan, { label: "Boxen", templateId: viro.id });
    for (const [x, y, rot] of [[150, 150, 0], [270, 150, 180]]) st().addFloorplanSymbol(plan, { groupId, positionMm: { x, y }, rotationDeg: rot });
    st().addFloorplanWall(plan, {
      material: "concrete",
      thicknessMm: 240,
      pointsMm: [{ x: 130, y: 100 }, { x: 290, y: 100 }, { x: 290, y: 200 }, { x: 130, y: 200 }, { x: 130, y: 100 }],
    });
    window.__sim = st().addSimulationPage(plan);
  });
  await expect(page.getByTestId("floorplan-spl-map")).toBeVisible({ timeout: 30_000 });
}

const stored = (page: Page) =>
  page.evaluate(async () => {
    const { useSchematicStore } = await import("/src/store.ts" as string);
    return useSchematicStore.getState().pages.find((p: { id: string }) => p.id === window.__sim);
  });

test("simulation: the map answers to phase, the room and the maximum level", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await hall(page);

  await expect(page.getByTestId("spl-status")).toContainText("2");
  await page.getByTestId("spl-quantity").selectOption("125");

  // A measuring point half-way between the boxes is where the switches can be read.
  await page.evaluate(async () => {
    const { useSchematicStore } = await import("/src/store.ts" as string);
    useSchematicStore.getState().addFloorplanSplProbe(window.__sim, { positionMm: { x: 210, y: 150 } });
  });
  const reading = async () => Number(/([\d.,]+) dB/.exec((await page.getByTestId("spl-probe-mp-1").textContent()) ?? "")?.[1].replace(",", "."));
  await expect.poll(reading).toBeGreaterThan(0);
  const energy = await reading();

  // Equally far from both, on the same signal: with phase they add to 3 dB more.
  await page.getByTestId("spl-coherent").check();
  await expect.poll(reading).toBeGreaterThan(energy + 2);
  await expect.poll(reading).toBeLessThan(energy + 4);
  const phased = await reading();

  // Both boxes reversed is the same sound.
  await page.getByTestId("spl-mount-invert").check();
  await expect.poll(reading).toBe(phased);
  await page.getByTestId("spl-mount-invert").uncheck();
  await page.getByTestId("spl-narrow").check();
  await page.getByTestId("spl-reflect").check();
  await expect(page.getByTestId("floorplan-spl-map")).toBeVisible();

  await page.getByTestId("spl-reflect").uncheck();
  const direct = await reading();
  await page.getByTestId("spl-room").check();
  await expect(page.getByTestId("spl-room-critical")).toBeVisible();
  await expect.poll(reading).toBeGreaterThan(direct);
  const inRoom = await reading();

  await page.getByTestId("spl-at-max").check();
  await expect.poll(reading).toBeGreaterThan(inRoom);
  await page.getByTestId("spl-reflect").check();

  expect((await stored(page)).splMap).toMatchObject({ quantity: 125, coherent: true, narrow: true, reflectWalls: true, atMax: true });
  expect(errors).toEqual([]);
});

test("simulation: a listening area, a rising floor, a measuring point and the air", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await hall(page);

  // A listening area reports its figures and how it is spread over the levels.
  await page.getByTestId("spl-area-add").click();
  const figures = page.locator('[data-testid^="spl-area-figures-"]').first();
  await expect(figures).toBeVisible();
  await expect(page.locator('[data-testid^="spl-area-distribution-"] > div').first()).toBeVisible();
  const flat = await figures.innerText();

  // On a rising floor the listeners come closer to the boxes: other figures.
  await page.getByTestId("spl-area-slope-la-1").check();
  await page.getByTestId("spl-area-slope-to-la-1").fill("1");
  await expect.poll(() => figures.innerText()).not.toBe(flat);
  await page.getByTestId("spl-area-slope-dir-la-1-180").click();

  // A measuring point shows nine bands and stands on the sheet with its level.
  await page.getByTestId("spl-probe-add").click();
  await expect(page.getByTestId("spl-probe-mp-1")).toContainText("dB(A)");
  await expect(page.locator('[data-testid="spl-probe-spectrum-mp-1"] > div')).toHaveCount(9);
  const before = await page.getByTestId("spl-probe-a-mp-1").innerText();
  const handle = (await page.getByTestId("spl-probe-handle-mp-1").boundingBox())!;
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(handle.x + handle.width / 2 + 40, handle.y + handle.height / 2 - 25, { steps: 5 });
  await page.mouse.up();
  await expect.poll(() => page.getByTestId("spl-probe-a-mp-1").innerText()).not.toBe(before);

  // Dry air takes highs away over the distance.
  await page.getByTestId("spl-quantity").selectOption("8000");
  const humid = await figures.innerText();
  await page.getByTestId("spl-air-humidity").fill("15");
  await expect.poll(() => figures.innerText()).not.toBe(humid);

  // The side section draws the level curve, and its listening plane follows the slope.
  await page.getByTestId("simulation-view-section").click();
  await expect(page.getByTestId("section-level-curve")).toBeVisible();
  expect(await page.getByTestId("section-ear").evaluate((el) => el.tagName.toLowerCase())).toBe("polyline");

  const sim = await stored(page);
  expect(sim.splMap.air).toEqual({ celsius: 20, humidityPercent: 15 });
  expect(sim.listeningAreas[0].slope).toEqual({ fromM: 0, toM: 1, directionDeg: 180 });
  expect(sim.splProbes).toHaveLength(1);
  expect(errors).toEqual([]);
});

test("simulation: the map waits while a loudspeaker is dragged, and floor and corner count", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await hall(page);
  await page.getByTestId("spl-quantity").selectOption("63");
  await page.evaluate(async () => {
    const { useSchematicStore } = await import("/src/store.ts" as string);
    useSchematicStore.getState().addFloorplanSplProbe(window.__sim, { positionMm: { x: 210, y: 150 } });
  });
  const reading = async () => Number(/([\d.,]+) dB/.exec((await page.getByTestId("spl-probe-mp-1").textContent()) ?? "")?.[1].replace(",", "."));
  await expect.poll(reading).toBeGreaterThan(0);

  // The floor under the boxes and the walls around them make the bass louder.
  await page.getByTestId("spl-coherent").check();
  const direct = await reading();
  await page.getByTestId("spl-reflect-floor").check();
  await expect.poll(reading).not.toBe(direct);
  await page.getByTestId("spl-reflect").check();
  await expect(page.getByTestId("floorplan-spl-map")).toBeVisible();
  const before = await reading();

  // Dragging a loudspeaker: the reading stays put until the mouse is released.
  // (The arrow that shows where a loudspeaker points starts at its symbol.)
  const box = (await page.locator('[data-testid^="simulation-aim-"]').first().locator("line").first().boundingBox())!;
  await page.mouse.move(box.x + 1, box.y + 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 31, box.y + 22, { steps: 6 });
  expect(await reading()).toBe(before);
  await page.mouse.up();
  await expect.poll(reading).not.toBe(before);

  // Hiding the loudspeakers' layer takes them out of the map; showing it brings them back.
  const toggle = page.locator('[data-testid^="spl-group-toggle-"]').first();
  await toggle.click();
  await expect(page.getByTestId("spl-muted")).toContainText("2");
  await expect(page.getByTestId("floorplan-spl-map")).toHaveCount(0);
  await expect(page.locator('[data-muted="true"]')).toHaveCount(2);
  await toggle.click();
  await expect(page.getByTestId("floorplan-spl-map")).toBeVisible();
  expect(errors).toEqual([]);
});

test("simulation: ceiling loudspeakers spread over an area, STI, room modes and the report", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.addInitScript(() => localStorage.setItem("easyschematic-skip-landing", "1"));
  await page.goto("/");
  await expect(page.locator(".react-flow")).toBeVisible({ timeout: 60_000 });
  // A hall of 16 m × 10 m with one ceiling loudspeaker and a listening area over the floor.
  await page.evaluate(async () => {
    const { useSchematicStore } = await import("/src/store.ts" as string);
    const { templates } = await import("/src/devices/audac-speakers.ts" as string);
    const st = () => useSchematicStore.getState();
    const plan = st().addFloorplanPage("Saal", "generic");
    st().setFloorplanScale(plan, 100);
    const cena = templates.find((t: { modelNumber?: string }) => t.modelNumber === "CENA506");
    const groupId = st().addFloorplanGroup(plan, { label: "Decke", templateId: cena.id });
    st().addFloorplanSymbol(plan, { groupId, positionMm: { x: 200, y: 150 } });
    st().addFloorplanWall(plan, {
      material: "concrete",
      thicknessMm: 240,
      pointsMm: [{ x: 130, y: 100 }, { x: 290, y: 100 }, { x: 290, y: 200 }, { x: 130, y: 200 }, { x: 130, y: 100 }],
    });
    window.__sim = st().addSimulationPage(plan);
    st().addFloorplanListeningArea(window.__sim, { name: "Saal", pointsMm: [{ x: 135, y: 105 }, { x: 285, y: 105 }, { x: 285, y: 195 }, { x: 135, y: 195 }] });
  });
  await expect(page.getByTestId("floorplan-spl-map")).toBeVisible({ timeout: 30_000 });

  // Without a pattern there is nothing to spread; with the loudspeaker selected there is.
  const distribute = page.locator('[data-testid^="spl-area-distribute-"]');
  await expect(distribute).toBeDisabled();
  const box = (await page.locator('[data-testid^="simulation-aim-"]').first().boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(distribute).toBeEnabled();
  await distribute.click();
  await expect(page.getByTestId("spl-status")).toContainText("15");
  // The copies are the floorplan's: a Simulationsplan has no symbols of its own.
  const onFloorplan = await page.evaluate(async () => {
    const { useSchematicStore } = await import("/src/store.ts" as string);
    const pages = useSchematicStore.getState().pages as { id: string; simulationOf?: string; symbols?: unknown[] }[];
    const sim = pages.find((p) => p.id === window.__sim)!;
    return pages.find((p) => p.id === sim.simulationOf)!.symbols!.length;
  });
  expect(onFloorplan).toBe(15);

  // A target level, and the STI once the room's noise is known.
  await page.locator('[data-testid^="spl-area-target-"]').first().fill("80");
  await page.keyboard.press("Enter");
  await expect(page.locator('[data-testid^="spl-area-target-gap-"]')).toContainText("dB");
  await expect(page.locator('[data-testid^="spl-area-sti-"]')).toHaveCount(0);
  await page.getByTestId("spl-noise").fill("45");
  await page.keyboard.press("Enter");
  await expect(page.locator('[data-testid^="spl-area-sti-"]')).toContainText(/STI\s+[01][.,]\d\d/);

  // The modes find the hall the walls draw.
  await page.getByTestId("spl-quantity").selectOption("63");
  await page.getByTestId("spl-coherent").check();
  await page.getByTestId("spl-modes").check();
  await page.getByTestId("spl-reflect-ceiling").check();
  await expect(page.getByTestId("spl-modes-room-0")).toContainText(/16[.,]0 × 10[.,]0/);
  await expect(page.getByTestId("floorplan-spl-map")).toBeVisible();

  // The report: this plan alone, as a PDF.
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByTestId("simulation-report").click()]);
  expect(download.suggestedFilename()).toMatch(/Saal.*\.pdf$/);
  expect(errors).toEqual([]);
});
