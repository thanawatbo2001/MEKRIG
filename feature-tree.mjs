import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({
    deviceScaleFactor: process.argv.includes("--screenshots") ? 2 : 1,
    viewport: { width: 1440, height: 956 },
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(5500);
  const url = "http://127.0.0.1:5173/";
  const tree = p.locator("#treeTab"),
    lib = p.locator("#libTab"),
    canvas = p.locator("canvas");
  const pick = (id) =>
    p.locator('[data-part="' + id + '"] > .partLine .row').click();
  const button = (name) => p.getByRole("button", { name, exact: true });
  const selected = async (id) =>
    p.locator('[data-part="' + id + '"] > .picked .active').waitFor();
  const frames = async () => {
    await p.mouse.move(6, 4);
    await p.waitForTimeout(550);
  };
  const snap = process.argv.includes("--screenshots");
  if (snap) await mkdir("review", { recursive: true });
  await p.goto(url);
  await tree.click();
  await selected(2);
  assert.equal(await p.locator('[data-part="1"] ul .row').count(), 2);
  await pick(3);
  await p.getByTitle("ยุบทั้งหมด").click();
  assert.equal(await p.locator(".row").count(), 2);
  await button("บน").click();
  await frames();
  const r = await canvas.boundingBox();
  await canvas.click({
    position: {
      x:
        r.width / 2 +
        (110 * r.height) / (2 * (1450 - 120) * Math.tan((21 * Math.PI) / 180)),
      y: r.height / 2,
    },
  });
  await selected(2);
  assert.equal(await p.locator(".row").count(), 4);
  await button("EN").click();
  await p.locator(".treeSearch input").fill("servo");
  assert.equal(await p.locator(".row").count(), 2);
  await p.locator(".treeSearch input").fill("");
  await p.getByTitle("Collapse all").click();
  await p.getByTitle("Expand all").click();
  await pick(5);
  await p
    .locator(".properties label")
    .filter({ hasText: "Attach to" })
    .locator("select")
    .selectOption("4");
  await p.locator('[data-part="3"] [data-part="4"] [data-part="5"]').waitFor();
  await p.getByTitle("Undo").click();
  await p.locator('[data-part="1"] [data-part="5"]').waitFor();
  await p
    .locator("input[type=file]")
    .first()
    .setInputFiles({
      name: "Fixture.stl",
      mimeType: "application/octet-stream",
      buffer: Buffer.from(
        "solid t\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 100 0 0\nvertex 0 100 0\nendloop\nendfacet\nendsolid t",
      ),
    });
  await p.locator(".row.active").filter({ hasText: "Fixture.stl" }).waitFor();
  await lib.click();
  await p.locator("#catalog .part").first().click();
  await tree.click();
  assert.equal(await p.locator(".row").count(), 7);
  await p.locator(".library .foldPanel").click();
  await p.locator(".library.folded button").click();
  assert.equal(await tree.getAttribute("aria-selected"), "true");
  await p.getByLabel("Theme", { exact: true }).selectOption("light");
  await p.goto(url + "?new");
  await tree.click();
  await p.locator(".treeScroll p").waitFor();
  await p.getByLabel("ธีม", { exact: true }).selectOption("dark");
  await p.goto(url + "?demo=cell");
  await tree.click();
  await pick(4);
  assert.equal(await p.locator(".row").count(), 12);
  if (snap) {
    const h = await p.locator(".library .handle.e").boundingBox();
    await p.mouse.move(h.x + h.width / 2, h.y + 100);
    await p.mouse.down();
    await p.mouse.move(h.x + h.width / 2 + 76, h.y + 100, { steps: 5 });
    await p.mouse.up();
    await frames();
    await p.screenshot({ scale: "css", path: "review/cell.png" });
    await p.locator(".library").screenshot({ path: "review/tree.png" });
    await p.goto(url);
    await tree.click();
    await frames();
    await p.screenshot({ scale: "css", path: "review/line.png" });
  }
  assert.deepEqual(errors, []);
  console.log("5A.1 PASS");
} finally {
  await browser.close();
}
