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
  await eye(2).click();
  assert.equal(await eye(2).getAttribute("aria-label"), "Show Workpiece 2");
  await clickThrough(1);
  await eye(1).click();
  assert((await eye(2).isDisabled()) && (await eye(5).isDisabled()));
  assert.equal(await p.locator(".concealed").count(), 3);
  await p.waitForTimeout(200);
  await canvas.click({ position });
  assert.equal(await p.locator(".picked").count(), 0);
  await eye(1).click();
  assert.equal(await p.locator(".concealed").count(), 1);
  await p.getByTitle("Undo").click();
  assert.equal(await p.locator(".concealed").count(), 3);
  await p.getByTitle("Redo").click();
  await eye(2).click();
  await clickThrough(2);
  await eye(2).click();
  const doc = await save();
  assert.deepEqual(doc.hiddenParts, [2]);
  await eye(2).click();
  await load(doc);
  await p.locator('[data-part="2"] > .concealed').waitFor();
  await clickThrough(1);
  await button("Engineering").click();
  assert(!(await p.locator(".library").isVisible()));
  await button("Presentation").click();
  assert.equal(await p.locator(".concealed").count(), 1);
  await p.getByLabel("Playback speed").selectOption("1");
  await button("▶ Play").click();
  await p.waitForFunction(
    () =>
      document.querySelector("footer input[type=range]").valueAsNumber > 0.2,
  );
  const time = () =>
    p.locator("footer input[type=range]").evaluate((el) => el.valueAsNumber);
  const t = await time();
  await eye(1).click();
  assert((await time()) >= t);
  await button("▶ Play").waitFor();
  assert.equal(await p.locator(".good strong").textContent(), "1");
  await eye(1).click();
  assert.equal(await p.locator(".good strong").textContent(), "1");
  const { hiddenParts, ...legacy } = doc;
  await load(legacy);
  await p.waitForFunction(() => !document.querySelector(".concealed"));
  await p
    .locator("input[type=file]")
    .first()
    .setInputFiles(
      "node_modules/occt-import-js/test/testfiles/simple-basic-cube/cube.stp",
    );
  await p.locator(".row.active").filter({ hasText: "cube.stp" }).waitFor();
  await p.locator(".picked .visibility").click();
  assert.equal(await p.locator(".concealed").count(), 1);
  assert.equal((await save(true)).hiddenParts.length, 1);
  if (shots) {
    await mkdir("review", { recursive: true });
    await p.goto(url + "?demo=cell");
    await p.locator("#treeTab").click();
    if (await p.locator(".tracks").isVisible())
      await p.getByTitle("เพิ่มและจัดลำดับคำสั่ง").click();
    const h = await p.locator(".library .handle.e").boundingBox();
    await p.mouse.move(h.x + h.width / 2, h.y + 100);
    await p.mouse.down();
    await p.mouse.move(h.x + h.width / 2 + 84, h.y + 100, { steps: 5 });
    await p.mouse.up();
    await canvas.click({ position: { x: 64, y: 96 } });
    const snap = async (name) => {
      await settle();
      await p.screenshot({ scale: "css", path: "review/" + name + ".png" });
      const box = await p.locator(".library").boundingBox();
      const rect = await canvas.boundingBox();
      await p.screenshot({
        clip: {
          x: box.x,
          y: box.y,
          width: box.width + rect.width,
          height: box.height,
        },
        path: "review/" + name + "-detail.png",
      });
    };
    await snap("5a2-before");
    await eye(10).click();
    await snap("5a2-after");
    await eye(10).click();
    await eye(1).click();
    assert.equal(await p.locator(".concealed").count(), 7);
    await settle();
    await p.locator(".library").screenshot({ path: "review/5a2-group.png" });
  }
  assert.deepEqual(errors, []);
  console.log("5A.2 PASS");
} finally {
  await b.close();
}
