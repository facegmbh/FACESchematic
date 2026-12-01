import { test, expect } from "@playwright/test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * Several trades on one plan. Asked for 30.11.2026 after a field test: "Innerhalb von Plan
 * muss man mehrere Arten nutzen können. Also nicht umschalten wie jetzt." Speakers, access
 * points and a camera are dropped from the library onto one plan; each numbers its own way,
 * the first access point switches the heatmap on, and there is no plan type to pick.
 */
const PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEklEQVR4nGP8//8/AzJgYkAFRPEBW1YDzUZ2eiIAAAAASUVORK5CYII=";
const SPEAKER = "face-bose-spkr-0001-0000-0000-000000000000";
const AP = "c0a80101-0ba3-4000-8000-000000000201";
const CAMERA = "c0a80101-0001-4000-8000-000000000001";
const SHOTS = process.env.FLOORPLAN_TURN_SHOTS;

test.slow();

test("floorplan: speakers, access points and a camera share one plan, each numbered its own way", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  const planPath = join(mkdtempSync(join(tmpdir(), "trades-")), "plan.png");
  writeFileSync(planPath, Buffer.from(PNG_BASE64, "base64"));

  await page.addInitScript(() => localStorage.setItem("easyschematic-skip-landing", "1"));
  await page.goto("/");
  await expect(page.locator(".react-flow")).toBeVisible({ timeout: 30_000 });
  await page.getByTestId("add-page").click();
  await page.getByTitle("Add floorplan page — an architect's drawing with device symbols").click();
  await page.setInputFiles('input[type="file"][accept*="application/pdf"]', planPath);
  await expect(page.locator('img[alt="plan.png"]')).toBeVisible({ timeout: 30_000 });

  // No plan type any more.
  await page.getByTestId("floorplan-toolbar-tab-sheet").click();
  await expect(page.getByText("Generic plan")).toHaveCount(0);

  const sheet = page.locator("div.bg-white.shadow-xl").first();
  const box = (await sheet.boundingBox())!;
  const drop = (id: string, fx: number) => sheet.evaluate((el, arg) => {
    const dt = new DataTransfer();
    dt.setData("application/x-floorplan-template-id", arg.id);
    const over = new DragEvent("dragover", { dataTransfer: dt, bubbles: true, cancelable: true, clientX: arg.x, clientY: arg.y });
    el.dispatchEvent(over);
    el.dispatchEvent(new DragEvent("drop", { dataTransfer: dt, bubbles: true, cancelable: true, clientX: arg.x, clientY: arg.y }));
    return over.defaultPrevented;
  }, { id, x: box.x + box.width * fx, y: box.y + box.height * 0.4 });

  const labels = () => page.evaluate(async () => {
    const { useSchematicStore } = await import("/src/store.ts");
    const st = useSchematicStore.getState();
    const p = st.pages.find((pp) => pp.id === st.activePage) as unknown as {
      symbols: { label: string }[]; groups: { numbering?: string; labelPrefix?: string }[]; heatmap?: { visible: boolean };
    };
    return { labels: p.symbols.map((s) => s.label), groups: p.groups.map((g) => [g.numbering ?? "sequence", g.labelPrefix ?? ""]), heatmap: p.heatmap?.visible ?? false };
  });

  expect(await drop(SPEAKER, 0.2)).toBe(true);
  await expect(page.getByText(/On the plan \(1\)/)).toBeVisible({ timeout: 15_000 });
  expect((await labels()).heatmap).toBe(false);
  await drop(AP, 0.35);
  await drop(SPEAKER, 0.5);
  await drop(CAMERA, 0.65);
  await drop(AP, 0.8);
  await expect(page.getByText(/On the plan \(5\)/)).toBeVisible({ timeout: 15_000 });

  const state = await labels();
  // Speakers per line (no line yet → 1, 2), access points AP1, AP2, the camera on its own.
  expect(state.groups).toEqual([["line", ""], ["sequence", "AP"], ["sequence", ""]]);
  expect(state.labels).toEqual(["1", "AP1", "2", "1", "AP2"]);
  // The first access point switched the heatmap on.
  expect(state.heatmap).toBe(true);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/trades.png` });

  expect(errors).toEqual([]);
});
