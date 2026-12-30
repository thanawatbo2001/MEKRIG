import { preview } from "vite";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const server = await preview({
  build: { outDir: process.env.RENDER_DIST || "dist" },
  preview: { host: "127.0.0.1", port: 4187 },
});
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: "chrome" }),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  p.setDefaultTimeout(60000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const url = server.resolvedUrls.local[0];
  const baseline = process.argv.includes("--baseline");
  const canvas = p.locator("main > section canvas").first();
  await p.addInitScript(() => {
    const proto = WebGL2RenderingContext.prototype;
    const original = proto.drawElements;
    proto.drawElements = function (...args) {
      this.canvas.draws = (this.canvas.draws || 0) + 1;
      return original.apply(this, args);
    };
  });
  const count = () => canvas.evaluate((el) => el.draws || 0);
  async function quiet(label) {
    await p.waitForFunction(
      () => document.querySelector("main > section canvas")?.draws > 0,
    );
    await p.waitForTimeout(2200);
    const draws = await canvas.evaluate(
      (el) =>
        new Promise((resolve) => {
          const start = el.draws;
          setTimeout(() => resolve(el.draws - start), 2500);
        }),
    );
    console.log(label, "indexed draws during idle", draws);
    if (!baseline) assert.equal(draws, 0);
  }
  async function redrawn(action) {
    const n = await count();
    await action();
    await p.waitForFunction(
      (n) => document.querySelector("main > section canvas").draws > n,
      n,
    );
  }
  async function play(end) {
    await redrawn(() => p.locator(".playPrimary").click());
    await p.getByText(end, { exact: true }).waitFor();
  }
  async function interactions() {
    await redrawn(() => p.locator(".measureToggle").click());
    const svg = p.locator(".machineBounds svg");
    await svg.waitFor();
    const pose = () => svg.innerHTML();
    const before = await pose();
    const r = await canvas.boundingBox();
    const x = r.x + r.width * 0.2,
      y = r.y + r.height * 0.65;
    await redrawn(async () => {
      await p.mouse.move(x, y);
      await p.mouse.down();
      await p.mouse.move(x + 24, y - 12, { steps: 3 });
      await p.mouse.up();
    });
    await p.waitForFunction(
      (old) => document.querySelector(".machineBounds svg")?.innerHTML !== old,
      before,
    );
    await redrawn(() => p.mouse.wheel(0, 90));
    await redrawn(() =>
      p.locator(".cameraViews button[aria-keyshortcuts]").click(),
    );
    await p.locator(".measureToggle").click();
    await p.getByRole("button", { name: "EN", exact: true }).click();
    await redrawn(() => p.getByTitle("Front view", { exact: true }).click());
    console.log("PASS orbit, zoom, fit, view and dimensions");
    await play("2.34 / 2.34 s");
    await p.locator("#treeTab").click();
    const row = p.locator('[data-part="1"] > .partLine .row');
    await redrawn(() => row.click());
    await p.getByTitle("Stop and rewind", { exact: true }).click();
    const group = p
      .locator("details.propertyGroup")
      .filter({ hasText: "Position, rotation & scale" });
    await group.locator("summary").click();
    const input = group.locator("input").first();
    const original = await input.inputValue();
    await input.fill("25");
    await redrawn(() => input.press("Enter"));
    assert.equal(await input.inputValue(), "25");
    await redrawn(() => p.getByTitle("Undo", { exact: true }).click());
    assert.equal(await input.inputValue(), original);
    console.log("PASS playback, select, move and undo");
  }
  async function checkVision() {
    await p.goto(url + "?demo=vision-grid");
    const tiles = p.locator(".cameraTile");
    await tiles.nth(3).waitFor();
    await p.locator(".playPrimary").click();
    await p
      .getByRole("button", { name: "▶ เล่น", exact: true })
      .waitFor({ timeout: 90000 });
    await p.waitForFunction(() => {
      const imgs = Array.from(document.querySelectorAll(".tileImage img"));
      return (
        imgs.length === 4 &&
        imgs.every((im) => im.naturalWidth > 0) &&
        new Set(imgs.map((im) => im.src)).size === 4
      );
    });
    assert.deepEqual(
      await tiles.evaluateAll((nodes) => nodes.map((n) => n.dataset.status)),
      ["OK", "OK", "NG", "OK"],
    );
    console.log("PASS four distinct Vision captures, OK/OK/NG/OK");
  }
  await p.goto(url);
  await p.locator(".draftBadge").waitFor();
  await quiet("5 parts");
  await p.locator(".mode36").click();
  const parts = Array.from({ length: 100 }, (_, i) => ({
    id: i + 1,
    k: 1,
    name: "",
    parent: 0,
    pos: [((i % 10) - 4.5) * 350, 0, (Math.floor(i / 10) - 4.5) * 95],
    rot: [0, 0, 0],
    size: [1, 1, 1],
    d: { bore: 40, stroke: 120, bar: 6, travel: 0 },
    motion: {
      actions: [
        { id: 2 * i + 1, op: "Extend", after: 0, start: 0, value: 1 },
        { id: 2 * i + 2, op: "Retract", after: 2 * i + 1, start: 0, value: 1 },
      ],
    },
  }));
  await p
    .locator('input[accept=".json"]')
    .setInputFiles({
      name: "cylinders.json",
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify({ title: "Cyl100", parts, version: 3, assets: [] }),
      ),
    });
  await p.locator('header input[value="Cyl100"]').waitFor();
  await quiet("100 parts");
  if (!baseline) {
    await play("0.92 / 0.92 s");
    await quiet("100 parts after playback");
    await p.goto(url);
    await p.locator(".draftBadge").waitFor();
    await interactions();
    await checkVision();
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await server.close();
}
