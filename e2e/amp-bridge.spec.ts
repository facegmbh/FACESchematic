import { test, expect } from "@playwright/test";

/**
 * A bridge belongs to the amplifier's channel pair: ticked on the empty CH 4, the speaker on
 * CH 3 is checked as bridged, and both ports show the bridge (found 07.12.2026 on Arnolds Hof).
 */
test.slow();

test("schematic: a bridged pair shows on both ports, wherever it was ticked", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));

  await page.addInitScript(() => localStorage.setItem("easyschematic-skip-landing", "1"));
  await page.goto("/");
  await expect(page.locator(".react-flow")).toBeVisible({ timeout: 30_000 });

  await page.evaluate(async () => {
    const { useSchematicStore } = await import("/src/store.ts");
    const out = (id: string, label: string) => ({ id, label, direction: "output", signalType: "speaker-level" });
    const amp = {
      id: "amp", type: "device", position: { x: 600, y: 200 },
      data: {
        label: "Endstufe", deviceType: "amplifier",
        ports: [1, 2, 3, 4].map((n) => out(`amp-${n}`, `Speaker Out ${n}`)),
        ampLoad: { channels: 4, ratedW: { ohm4: 350, ohm8: 200 }, totalRatedW: 1400 },
      },
    };
    const speaker = {
      id: "ls", type: "device", position: { x: 1000, y: 240 },
      data: {
        label: "Sub", deviceType: "speaker",
        ports: [{ id: "ls-in", label: "In", direction: "input", signalType: "speaker-level" }],
        speakerLoad: { impedanceOhm: 8, rmsPowerW: 150, profile: "FR" },
      },
    };
    const edge = { id: "e1", source: "amp", sourceHandle: "amp-3", target: "ls", targetHandle: "ls-in", type: "smoothstep", data: { signalType: "speaker-level" } };
    useSchematicStore.setState({ nodes: [amp, speaker] as never, edges: [edge] as never });
  });

  await expect(page.getByTestId("amp-load-amp-3")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId("amp-bridge-amp-3")).toHaveCount(0);

  // Close enough to read the ports.
  await page.locator(".react-flow__controls-fitview").click();
  const rightClick = (label: string) => page.locator('[data-id="amp"]').getByText(label, { exact: true }).click({ button: "right" });

  // Tick the bridge on the empty CH 4, as it was done on Arnolds Hof.
  await rightClick("Speaker Out 4");
  const menu = page.getByTestId("port-menu-channel");
  await expect(menu).toBeVisible();
  await menu.getByText(/Bridged with CH 3|Gebrückt mit CH 3/).click();

  for (const port of ["amp-3", "amp-4"]) {
    await expect(page.getByTestId(`amp-bridge-mark-${port}`)).toBeVisible();
  }
  // The empty half names the pair; the loaded one shows its load.
  await expect(page.getByTestId("amp-bridge-amp-4")).toHaveText("3+4");
  await expect(page.getByTestId("amp-bridge-amp-3")).toHaveCount(0);
  // The speaker's channel is checked as the bridged output — not red.
  await expect(page.getByTestId("amp-load-amp-3")).not.toHaveAttribute("data-status", /unsupported|exceeds/);
  await page.locator('[data-id="amp"]').screenshot({ path: "test-results/amp-bridge.png" });

  // The menu on the other port shows the same bridge, and clearing it there clears the pair.
  await rightClick("Speaker Out 3");
  const item = page.getByTestId("port-menu-channel").getByText(/Bridged with CH 4|Gebrückt mit CH 4/);
  await expect(item).toHaveText(/^✓/);
  await item.click();
  await expect(page.locator('[data-testid^="amp-bridge"]')).toHaveCount(0);

  expect(errors).toEqual([]);
});
