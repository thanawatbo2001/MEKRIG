import { headers } from "./pages-headers-test-helper.mjs";
import { readFile } from "node:fs/promises";
import { preview } from "vite";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { downloadProject } from "./project-download-helper.mjs";
const server = await preview({ preview: { headers, host: "127.0.0.1", port: 4187 } });
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: "chrome" }),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1366, height: 768 },
  });
  page.setDefaultTimeout(75000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 180));
  });
  await page.goto(server.resolvedUrls.local[0] + "?new");
  await page.locator(".draftBadge").waitFor();
  const cube = await readFile(
    "node_modules/occt-import-js/test/testfiles/simple-basic-cube/cube.stp",
  );
  const cad = page.locator('input[accept^=".stl"]');
  const upload = async (name, buffer) =>
    cad.setInputFiles({ name, buffer, mimeType: "application/octet-stream" });
  const idle = async () => {
    await page.locator(".importProgress").waitFor({ state: "detached" });
    const err = page.locator(".error");
    if (await err.isVisible()) throw Error(await err.innerText());
  };
  // Cancel a large file before any parser is started.
  const warning = page.waitForEvent("dialog");
  const large = cad.evaluate((input) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([new Uint8Array(32 * 1024 ** 2)], "large.stl"));
    input.files = transfer.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  const question = await warning;
  await question.dismiss();
  await large;
  assert.match(question.message(), /32.0 MiB/);
  assert.equal(await page.locator(".importProgress").count(), 0);
  // Simulate a worker that never responds so cancellation tests don't race fast machines.
  await page.evaluate(() => {
    window.originalWorker = window.Worker;
    window.Worker = class extends Worker {
      postMessage() {}
      terminate() {
        window.terminated = true;
        super.terminate();
      }
    };
  });
  await upload("Cancelled.step", cube);
  await page.getByRole("button", { name: "ยกเลิกนำเข้า" }).click();
  await idle();
  assert(await page.evaluate(() => window.terminated));
  await page.evaluate(() => {
    window.originalTimeout = window.setTimeout;
    window.setTimeout = (fn, ms, ...args) =>
      window.originalTimeout(fn, ms === 120000 ? 100 : ms, ...args);
    window.terminated = false;
  });
  await upload("TimedOut.step", cube);
  await page.locator(".error").filter({ hasText: "2 นาที" }).click();
  assert(await page.evaluate(() => window.terminated));
  await page.evaluate(() => {
    window.setTimeout = window.originalTimeout;
    window.Worker = window.originalWorker;
  });
  await upload("cube.step", cube);
  await idle();
  await page.locator(".draftBadge").filter({ hasText: "พักบันทึกอัตโนมัติ" }).waitFor();
  console.log("PASS size warning, cancel, timeout, terminate and retry STEP");
  await upload("bad.stl", Buffer.from("not a model"));
  await page.locator(".error").click();
  const mesh = Buffer.alloc(84 + 50 * 100000);
  mesh.writeUInt32LE(100000, 80);
  for (let i = 0; i < 100000; i++) {
    // Adjacent triangle pairs form one continuous sheet.
    const cell = Math.floor(i / 2),
      x = cell % 250,
      y = Math.floor(cell / 250);
    const vertices =
      i % 2
        ? [x + 1, y, 0, x + 1, y + 1, 0, x, y + 1, 0]
        : [x, y, 0, x + 1, y, 0, x, y + 1, 0];
    [0, 0, 1, ...vertices].forEach((v, j) =>
      mesh.writeFloatLE(v, 84 + i * 50 + 4 * j),
    );
  }
  await upload("grid.stl", mesh);
  await idle();
  console.log("PASS loaded STL");
  const file = await downloadProject(page, { cad: true });
  const doc = JSON.parse(file);
  assert.deepEqual(
    doc.parts.map((a) => a.name),
    ["cube.step", "grid.stl"],
  );
  assert.equal(doc.assets[0].data, cube.toString("base64"));
  assert.equal(doc.assets[1].data === mesh.toString("base64"), true);
  await page.getByTitle("ย้อนกลับ", { exact: true }).click();
  await page.getByTitle("ทำซ้ำ", { exact: true }).click();
  assert.equal((await downloadProject(page, { cad: true })).equals(file), true);
  console.log("PASS Undo/Redo");
  await page.locator('input[accept=".json"]').setInputFiles({
    name: "assembly.json",
    buffer: file,
    mimeType: "application/json",
  });
  await idle();
  assert(await page.getByTitle("ย้อนกลับ", { exact: true }).isDisabled());
  const loaded = JSON.parse(await downloadProject(page, { cad: true }));
  assert.deepEqual(loaded.parts, doc.parts);
  assert.equal(
    JSON.stringify(loaded.assets) === JSON.stringify(doc.assets),
    true,
  );
  assert.deepEqual(errors, []);
  console.log(
    "PASS malformed STL keeps prior part, 100k triangles, Undo/Redo and JSON round trip",
  );
} finally {
  await browser.close();
  await server.close();
}
