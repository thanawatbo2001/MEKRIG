import { chromium } from "playwright-core";
import { mkdir, readFile } from "node:fs/promises";
import assert from "node:assert/strict";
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
  p.setDefaultTimeout(4500);
  const url = "http://127.0.0.1:5173/";
  const canvas = p.locator("canvas"),
    menu = p.getByRole("menu");
  const btn = (name) => p.getByRole("button", { name, exact: true });
  const item = (name) => menu.getByRole("menuitem", { name, exact: true });
  const settle = async () => {
    await p.mouse.move(6, 6);
    await p.waitForTimeout(400);
  };
  const tree = p.locator("#treeTab");
  const row = (id) => p.locator('[data-part="' + id + '"] > .partLine .row');
  const right = async (position, id) => {
    await canvas.click({ position, button: "right" });
    await menu.waitFor();
    assert.equal(await menu.locator("small").innerText(), "#" + id);
    assert.equal(await row(id).getAttribute("aria-pressed"), "true");
  };
  await p.goto(url);
  await tree.click();
  await btn("EN").click();
  await btn("Top").click();
  await row(3).click();
  await settle();
  const r = await canvas.boundingBox();
  const position = {
    x:
      r.width / 2 +
      (110 * r.height) / (2 * (1450 - 120) * Math.tan((21 * Math.PI) / 180)),
    y: r.height / 2,
  };
  const eye = (id) =>
    p.locator('[data-part="' + id + '"] > .partLine .visibility');
  const ghost = (id) =>
    p.locator('[data-part="' + id + '"] > .partLine .ghostToggle');
  const count = async (n) =>
    assert.equal(await p.locator(".concealed").count(), n);
  const soloBar = p.locator(".soloBar");
  const controls = p.locator(".treeActions");
  const showAll = controls.getByRole("button", {
    name: "Show all",
    exact: true,
  });
  const takeSnapshot = async () => {
    const pending = p.waitForEvent("download");
    await btn("Export Project").click();
    return JSON.parse(await readFile(await (await pending).path(), "utf8"));
  };
  await ghost(2).click();
  await eye(5).click();
  await row(4).click();
  await p.locator("#partOpacity").press("Home");
  await row(3).click();
  const original = await takeSnapshot();
  await right(position, 2);
  await item("Isolate part").click();
  await count(4);
  assert.equal(await p.locator(".treeRoot small").innerText(), "1 / 5");
  assert.equal(await p.locator("#partOpacity").inputValue(), "30");
  assert.deepEqual(await takeSnapshot(), original);
  await canvas.click({
    position: { x: r.width / 2 - 65, y: r.height / 2 },
    button: "right",
  });
  assert(!(await menu.count()));
  await right(position, 2);
  await p.keyboard.press("Escape");
  await soloBar.waitFor();
  await p.keyboard.press("Escape");
  await soloBar.waitFor({ state: "hidden" });
  await count(1);
  assert.deepEqual(await takeSnapshot(), original);
  await controls.getByRole("button", { name: "Isolate part" }).click();
  await row(5).click();
  await count(4);
  assert((await soloBar.innerText()).includes("Sensor 5"));
  await row(4).click();
  assert.equal(await p.locator("#partOpacity").inputValue(), "100");
  await soloBar.locator("button").click();
  assert.equal(await p.locator("#partOpacity").inputValue(), "0");
  await showAll.click();
  await count(0);
  assert.equal(await p.locator("#partOpacity").inputValue(), "100");
  assert.equal(await ghost(2).innerText(), "30%");
  await p.getByTitle("Undo").click();
  assert.deepEqual(await takeSnapshot(), original);
  await eye(1).click();
  await eye(3).click();
  await count(5);
  await btn("View").click();
  await p
    .locator(".commands")
    .getByRole("button", { name: "Show all" })
    .click();
  await count(0);
  await row(2).click();
  await btn("Isolate part").click();
  await right(position, 2);
  await item("Show all").click();
  await count(0);
  await btn("▶ Play").click();
  await btn("Isolate part").click();
  await btn("▶ Play").waitFor();
  await count(4);
  assert.equal(await p.locator(".good strong").textContent(), "1");
  await btn("Engineering").click();
  assert(!(await soloBar.isVisible()));
  await btn("Presentation").click();
  await btn("Exit isolate").click();
  assert.equal(await p.locator(".good strong").textContent(), "1");
  console.log(
    "restore, zero opacity, click-through, playback, undo and export PASS",
  );
  if (shots) {
    await mkdir("review", { recursive: true });
    await p.goto(url + "?demo=cell");
    await tree.click();
    if (await p.locator(".tracks").isVisible())
      await p.getByTitle("เพิ่มและจัดลำดับคำสั่ง").click();
    const h = await p.locator(".library .handle.e").boundingBox();
    await p.mouse.move(h.x + h.width / 2, h.y + 100);
    await p.mouse.down();
    await p.mouse.move(h.x + h.width / 2 + 96, h.y + 100, { steps: 4 });
    await p.mouse.up();
    await settle();
    const rect = await canvas.boundingBox();
    const robot = { x: rect.width * 0.41, y: rect.height * 0.37 };
    const view = async (name) => {
      await settle();
      await p.screenshot({ clip: rect, path: "review/5a5-" + name + ".png" });
    };
    await right(robot, 10);
    await settle();
    await menu.screenshot({ path: "review/5a5-menu.png" });
    await item("แยกดูชิ้นนี้").click();
    await count(11);
    await view("solo");
    await p.screenshot({ scale: "css", path: "review/5a5-full.png" });
    await p.locator(".library").screenshot({ path: "review/5a5-tree.png" });
    await controls.getByRole("button", { name: "แสดงทั้งหมด" }).click();
    await count(0);
    await view("all");
  }
  assert.deepEqual(errors, []);
  console.log("5A.5 PASS");
} finally {
  await b.close();
}
