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
  await p.goto(url);
  await p.locator("#treeTab").click();
  await button("EN").click();
  await button("Top").click();
  await settle();
  const r = await canvas.boundingBox();
  const position = {
    x:
      r.width / 2 +
      (110 * r.height) / (2 * (1450 - 120) * Math.tan((21 * Math.PI) / 180)),
    y: r.height / 2,
  };
  const clickThrough = async (id) => {
    await p.waitForTimeout(200);
    await canvas.click({ position });
    await p.locator('[data-part="' + id + '"] > .picked').waitFor();
  };
  await row(3).click();
  await clickThrough(2);
  const ghost = (id) =>
    p.locator('[data-part="' + id + '"] > .partLine .ghostToggle');
  const slider = p.locator("#partOpacity");
  const value = async () => Number(await slider.inputValue());
  assert.equal(await value(), 100);
  await ghost(2).click();
  assert.equal(await value(), 30);
  await ghost(2).click();
  assert.equal(await value(), 100);
  const rect = await slider.boundingBox();
  const y = rect.y + rect.height / 2;
  await p.mouse.move(rect.x + rect.width - 8, y);
  await p.mouse.down();
  await p.mouse.move(rect.x + rect.width / 2, y, { steps: 9 });
  assert.equal(await value(), 50);
  await p.mouse.up();
  assert.equal(await value(), 50);
  await p.getByTitle("Undo").click();
  assert.equal(await value(), 100);
  await p.getByTitle("Redo").click();
  assert.equal(await value(), 50);
  await slider.press("Home");
  assert.equal(await value(), 0);
  await clickThrough(1);
  assert.equal(await value(), 100);
  await slider.press("Home");
  await ghost(2).click();
  assert.equal(await ghost(2).getAttribute("aria-pressed"), "false");
  await row(3).click();
  await clickThrough(2);
  await ghost(1).click();
  await ghost(2).click();
  await slider.press("ArrowRight");
  assert.equal(await value(), 31);
  await eye(1).click();
  assert(await slider.isDisabled());
  await eye(1).click();
  assert.equal(await value(), 31);
  const snapshot = await save();
  assert.deepEqual(snapshot.partOpacity, [[2, 31]]);
  await ghost(2).click();
  await load(snapshot);
  await p.locator('.ghostToggle[aria-pressed="true"]').waitFor();
  await row(2).click();
  assert.equal(await value(), 31);
  await button("Engineering").click();
  await button("Presentation").click();
  assert.equal(await value(), 31);
  await button("▶ Play").click();
  await p.waitForFunction(
    () =>
      document.querySelector("footer input[type=range]").valueAsNumber > 0.2,
  );
  await ghost(1).click();
  await button("▶ Play").waitFor();
  assert.equal(await p.locator(".good strong").textContent(), "1");
  await slider.press("End");
  assert.equal(await p.locator(".good strong").textContent(), "1");
  await p
    .locator("input[type=file]")
    .first()
    .setInputFiles(
      "node_modules/occt-import-js/test/testfiles/simple-basic-cube/cube.stp",
    );
  await p.locator(".row.active").filter({ hasText: "cube.stp" }).waitFor();
  await p.locator(".picked .ghostToggle").click();
  assert.equal(await value(), 30);
  await p.getByLabel("Theme", { exact: true }).selectOption("light");
  await settle();
  assert.equal(await value(), 30);
  const { partOpacity, ...old } = snapshot;
  await load(old);
  await p.waitForFunction(
    () => !document.querySelector('.ghostToggle[aria-pressed="true"]'),
  );
  assert.equal(await value(), 100);
  await p.getByLabel("Theme", { exact: true }).selectOption("dark");
  if (shots) {
    await mkdir("review", { recursive: true });
    await p.goto(url + "?demo=cell");
    await p.locator("#treeTab").click();
    if (await p.locator(".tracks").isVisible())
      await p.getByTitle("เพิ่มและจัดลำดับคำสั่ง").click();
    const h = await p.locator(".library .handle.e").boundingBox();
    await p.mouse.move(h.x + h.width / 2, h.y + 100);
    await p.mouse.down();
    await p.mouse.move(h.x + h.width / 2 + 96, h.y + 100, { steps: 5 });
    await p.mouse.up();
    await canvas.click({ position: { x: 65, y: 100 } });
    const snap = async (name) => {
      await settle();
      const box = await canvas.boundingBox();
      await p.screenshot({
        clip: {
          x: box.x,
          y: box.y + 76,
          width: box.width,
          height: box.height - 150,
        },
        path: "review/5a3-" + name + ".png",
      });
    };
    await snap("solid");
    await ghost(10).click();
    await snap("ghost");
    await row(10).click();
    await settle();
    await p.screenshot({ scale: "css", path: "review/5a3-full.png" });
    const control = await p.locator(".opacityControl").boundingBox();
    await p.screenshot({
      clip: {
        x: control.x - 10,
        y: control.y - 60,
        width: control.width + 20,
        height: control.height + 75,
      },
      path: "review/5a3-control.png",
    });
    await p.locator(".library").screenshot({ path: "review/5a3-tree.png" });
  }
  assert.deepEqual(errors, []);
  console.log("5A.3 PASS");
} finally {
  await b.close();
}
