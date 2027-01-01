import { chromium } from "playwright-core";
import { mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
const b = await chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" }),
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
  p.setDefaultTimeout(process.env.CHROME_PATH ? 30000 : 4500);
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
  await right(position, 2);
  await p.keyboard.press("ArrowDown");
  assert(await item("Hide part").evaluate((e) => document.activeElement === e));
  await p.keyboard.press("Escape");
  assert.equal(await menu.count(), 0);
  await right(position, 2);
  await item("Make transparent (30%)").click();
  assert.equal(await p.locator("#partOpacity").inputValue(), "30");
  await right(position, 2);
  await item("Make opaque (100%)").click();
  assert.equal(await p.locator("#partOpacity").inputValue(), "100");
  await right(position, 2);
  await item("Rotate").click();
  assert(await btn("Rotate").evaluate((e) => e.classList.contains("active")));
  await right(position, 2);
  await item("Move").click();
  assert(await btn("Move").evaluate((e) => e.classList.contains("active")));
  await right(position, 2);
  await item("Duplicate").click();
  assert.equal(await p.locator(".row").count(), 6);
  await right(position, 2);
  await item("Delete").click();
  assert.equal(await p.locator(".row").count(), 5);
  assert.equal(await row(2).count(), 0);
  await p.getByTitle("Undo").click();
  await right(position, 2);
  await item("Hide part").click();
  await settle();
  await right(position, 1);
  await item("Hide group").click();
  await settle();
  await canvas.click({ position, button: "right" });
  assert.equal(await menu.count(), 0);
  await p.getByTitle("Undo").click();
  await p.getByTitle("Undo").click();
  await settle();
  await right(position, 2);
  await canvas.click({ position: { x: 25, y: 36 } });
  assert.equal(await menu.count(), 0);
  const x = r.x + position.x,
    y = r.y + position.y;
  await p.mouse.move(x, y);
  await p.mouse.down({ button: "right" });
  await p.mouse.move(x + 90, y + 35, { steps: 8 });
  await p.mouse.up({ button: "right" });
  assert.equal(await menu.count(), 0);
  await btn("Reset").click();
  await btn("Top").click();
  await settle();
  await btn("Engineering").click();
  await settle();
  await canvas.click({ position, button: "right" });
  assert.equal(await menu.count(), 0);
  await btn("Presentation").click();
  // Presentation fits the whole cell. Restore the top camera before using
  // the design-view coordinates for the conveyor.
  await btn("Top").click();
  await settle();
  await p.getByLabel("Playback speed").selectOption("0.25");
  await btn("▶ Play").click();
  await settle();
  const running = await canvas.boundingBox();
  await right({ x: running.width / 2 - 60, y: running.height / 2 }, 1);
  assert(await item("Delete").isDisabled());
  await item("Make transparent (30%)").click();
  assert(await btn("Ⅱ Pause").isVisible());
  await btn("Ⅱ Pause").click();
  await right({ x: running.width / 2 - 60, y: running.height / 2 }, 1);
  await item("Delete").click();
  await row(2).click();
  assert.equal(
    await p.getByText("Position (mm)", { exact: true })
      .locator("..").locator("input[type=number]").first().inputValue(),
    "110",
  );
  assert.equal(await row(1).count(), 0);
  await p.getByTitle("Undo").click();
  assert.equal(await row(1).count(), 1);
  await btn("■ Stop").click();
  console.log("commands, pan and play PASS");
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
    await right(robot, 10);
    await settle();
    await p.screenshot({ scale: "css", path: "review/5a4-full.png" });
    await menu.screenshot({ path: "review/5a4-menu.png" });
    await item("ทำให้โปร่งใส (30%)").click();
    await right(robot, 10);
    await settle();
    await menu.screenshot({ path: "review/5a4-transparent.png" });
  }
  assert.deepEqual(errors, []);
  console.log("5A.4 PASS");
} finally {
  await b.close();
}
