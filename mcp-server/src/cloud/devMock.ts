/**
 * The backend against the mock Odoo, for Ende-zu-Ende tests on a developer machine — never
 * against the real Odoo. Vite proxies /face to it (vite.config.ts), so a dev server started with
 * VITE_FACE_BACKEND=1 talks to this one:
 *
 *   node <dist>/cloud/devMock.js        (PORT, default 8787; FACE_PUBLIC_URL, default :5191)
 *
 * Sign in as the mock user: POST /face/api/login { login: "jl@face-gmbh.com", apiKey: "good-key" }.
 * The mock has face.schematic.drawing.store, project 101 with drawing 501.
 */
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createApp } from "./server.js";
import { loadConfig } from "./config.js";
import { startMockOdoo } from "./mockOdoo.js";

async function main() {
  const odoo = await startMockOdoo({}, {}, { drawingStore: true });
  const config = loadConfig({
    FACE_SECRET: "dev-mock-".repeat(5),
    FACE_PUBLIC_URL: process.env.FACE_PUBLIC_URL ?? "http://localhost:5191",
    ODOO_URL: odoo.url,
    DATA_DIR: mkdtempSync(path.join(tmpdir(), "face-devmock-")),
    PORT: process.env.PORT ?? "8787",
  });
  createApp(config).listen(config.port, () => {
    console.log(`[devMock] backend on :${config.port} against mock Odoo ${odoo.url}`);
  });
}

void main();
