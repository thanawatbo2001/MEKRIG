import { downloadProject } from "./project-download-helper.mjs";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
const b = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const shots = process.argv.includes("--screenshots");
  const p = await b.newPage({
    viewport: { width: 1440, height: 956 },
    deviceScaleFactor: shots ? 2 : 1,
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  p.setDefaultTimeout(6000);
  const url = "http://127.0.0.1:5173/";
  const eye = (id) =>
    p.locator('[data-part="' + id + '"] > .partLine .visibility');
  const row = (id) => p.locator('[data-part="' + id + '"] > .partLine .row');
  const button = (name) => p.getByRole("button", { name, exact: true });
  const canvas = p.locator("canvas");
  const settle = async () => {
    await p.mouse.move(3, 4);
    await p.waitForTimeout(450);
  };
  const save = async (cad = false) => JSON.parse(await downloadProject(p, { cad }));
  const load = async (data) =>
    p
      .locator("input[type=file]")
      .last()
      .setInputFiles({
        name: "view.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(data)),
      });
  const xray = p.locator(".xraySwitch");
  const tag = p.locator(".coverTag");
  const switchX = async () => {
    await xray.click();
    await settle();
  };
  await p.goto(url + "?demo=xray");
  await settle();
  assert.equal(await xray.locator("small").innerText(), "2");
  assert.equal(await tag.getAttribute("aria-pressed"), "true");
  assert.equal(await p.locator(".row").count(), 14);
  if (shots) {
    await mkdir("review", { recursive: true });
    const h = await p.locator(".library .handle.e").boundingBox();
    await p.mouse.move(h.x + h.width / 2, h.y + 100);
    await p.mouse.down();
    await p.mouse.move(h.x + h.width / 2 + 95, h.y + 100, { steps: 4 });
    await p.mouse.up();
    await settle();
  }
  async function shot(name) {
    if (!shots) return;
    const rect = await canvas.boundingBox();
    await p.screenshot({
      clip: {
        x: rect.x,
        y: rect.y + 76,
        width: rect.width,
        height: rect.height - 150,
      },
      path: "review/5a6-" + name + ".png",
    });
  }
  await shot("before");
  await switchX();
  await shot("after");
  if (shots) {
    await p.screenshot({ scale: "css", path: "review/5a6-full.png" });
    const rect = await p.locator(".properties").boundingBox();
    await p.screenshot({
      clip: { x: rect.x, y: rect.y, width: rect.width, height: 340 },
      path: "review/5a6-control.png",
    });
  }
  await button("EN").click();
  assert.equal(await p.locator(".scannedCover").count(), 2);
  await button("Engineering").click();
  assert(await xray.isVisible());
  await switchX();
  await button("Presentation").click();
  await button("Front").click();
  await settle();
  const r = await canvas.boundingBox();
  const position = { x: r.width / 2 - 12, y: r.height / 2 - 30 };
  const pick = async (id) => {
    await canvas.click({ position });
    await p.locator('[data-part="' + id + '"] > .picked').waitFor();
  };
  await pick(13);
  await switchX();
  await pick(10);
  await switchX();
  await pick(13);
  await p.locator("#partOpacity").press("Home");
  await p.locator("#partOpacity").press("PageUp");
  assert.equal(await p.locator("#partOpacity").inputValue(), "10");
  await switchX();
  assert((await p.locator(".coverNote").innerText()).includes("10%"));
  const saved = await save();
  assert.deepEqual(saved.coverParts, [13, 14]);
  assert.deepEqual(saved.partOpacity, [[13, 10]]);
  await switchX();
  assert.equal(await p.locator("#partOpacity").inputValue(), "10");
  await eye(14).click();
  await switchX();
  assert.equal(await p.locator(".concealed").count(), 1);
  await switchX();
  await tag.click();
  assert.equal(await xray.locator("small").innerText(), "1");
  await p.getByTitle("Undo").click();
  assert.equal(await xray.locator("small").innerText(), "2");
  await load(saved);
  await p.locator('[data-part="14"] > .picked').waitFor();
  assert.equal(await tag.getAttribute("aria-pressed"), "true");
  await p.getByLabel("Playback speed").selectOption("2");
  await button("▶ Play").click();
  await p.waitForFunction(
    () =>
      document.querySelector("footer input[type=range]").valueAsNumber > 0.2,
  );
  await switchX();
  assert(await button("Ⅱ Pause").isVisible());
  await button("▶ Play").waitFor({ timeout: 11000 });
  assert.equal(await p.locator(".good strong").textContent(), "1");
  await switchX();
  assert.equal(await p.locator(".good strong").textContent(), "1");
  await p.goto(url);
  await button("EN").click();
  await p.locator("#treeTab").click();
  await switchX();
  await p.locator(".coverHint").waitFor();
  await p
    .locator("input[type=file]")
    .first()
    .setInputFiles(
      "node_modules/occt-import-js/test/testfiles/simple-basic-cube/cube.stp",
    );
  await p.locator(".row.active").filter({ hasText: "cube.stp" }).waitFor();
  await tag.click();
  assert.equal(await p.locator(".scannedCover").count(), 1);
  assert.equal((await save(true)).coverParts.length, 1);
  assert.deepEqual(errors, []);
  console.log("5A.6 PASS");
} finally {
  await b.close();
}
