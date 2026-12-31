import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" }),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({
    deviceScaleFactor: process.argv.includes("--screenshots") ? 2 : 1,
    viewport: { width: 1440, height: 956 },
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(process.env.CHROME_PATH ? 30000 : 5500);
  const url = "http://127.0.0.1:5173/";
  const tree = p.locator("#treeTab"),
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
  const row = (id) => p.locator('[data-part="' + id + '"] > .partLine .row');
  const multi = (name) =>
    p.locator(".multiPanel").getByRole("button", { name, exact: true });
  const key = (k) => p.keyboard.press(k);
  const ctrl = { modifiers: ["Control"] };
  const assertCount = async (sel, n) =>
    assert.equal(await p.locator(sel).count(), n, sel);
  await p.goto(url);
  await tree.click();
  await button("EN").click();
  await button("Top").click();
  await frames();
  const r = await canvas.boundingBox();
  const position = {
    x:
      r.width / 2 +
      (110 * r.height) / (2 * (1450 - 120) * Math.tan((21 * Math.PI) / 180)),
    y: r.height / 2,
  };
  await canvas.hover({ position });
  await key("Tab");
  await assertCount(".concealed", 1);
  await key("Shift+Tab");
  await assertCount(".concealed", 0);
  await canvas.hover({ position: { x: r.width / 2 - 73, y: r.height / 2 } });
  await key("Tab");
  await assertCount(".concealed", 3);
  await key("Shift+Tab");
  await assertCount(".concealed", 0);
  await row(3).click();
  await canvas.click({ position, ...ctrl });
  await selected(2);
  await selected(3);
  await assertCount(".picked", 2);
  await canvas.click({ position, ...ctrl });
  await assertCount(".picked", 1);
  await row(2).click(ctrl);
  await row(5).click(ctrl);
  await assertCount(".picked", 3);
  await canvas.click({ position, button: "right" });
  await p.getByRole("menuitem", { name: "Make transparent (30%)" }).click();
  await assertCount(".ghostToggle[aria-pressed=true]", 3);
  await p.getByTitle("Undo").click();
  await assertCount(".ghostToggle[aria-pressed=true]", 0);
  await multi("Hide selected").click();
  await assertCount(".concealed", 4);
  await multi("Show selected").click();
  await assertCount(".concealed", 0);
  await multi("Isolate selected").click();
  await canvas.hover({ position });
  await key("Tab");
  await assertCount(".concealed", 2);
  const search = p.locator(".treeSearch input");
  await search.focus();
  await key("Escape");
  await p.locator(".soloBar").waitFor();
  await search.blur();
  await assertCount(".concealed", 2);
  await key("Escape");
  await assertCount(".concealed", 0);
  await p.getByTitle("Clear selection").click();
  await assertCount(".picked", 0);
  await search.focus();
  await canvas.hover({ position });
  await key("f");
  assert.equal(await search.inputValue(), "f");
  await key("Tab");
  await assertCount(".concealed", 0);
  await search.fill("");
  await row(2).click();
  await button("Isolate part").click();
  await frames();
  await key("f");
  await frames();
  // Fit visible only: a single offset workpiece should now fill most of the viewport.
  await canvas.click({
    position: { x: r.width / 2 - 140, y: r.height / 2 - 100 },
  });
  await selected(2);
  await key("Escape");
  await canvas.click({ position: { x: 45, y: 80 } });
  await key("f");
  await frames();
  await button("Reset").click();
  console.log("Tab, Shift+Tab, F, Ctrl, Esc, batch actions PASS");
  if (snap) {
    await p.goto(url + "?demo=cell");
    await tree.click();
    const h = await p.locator(".library .handle.e").boundingBox();
    await p.mouse.move(h.x + h.width / 2, h.y + 130);
    await p.mouse.down();
    await p.mouse.move(h.x + h.width / 2 + 90, h.y + 130, { steps: 5 });
    await p.mouse.up();
    await pick(10);
    await row(11).click(ctrl);
    await row(12).click(ctrl);
    await frames();
    await p.screenshot({ scale: "css", path: "review/5a7-full.png" });
    const panel = await p.locator(".multiPanel").boundingBox();
    await p.screenshot({
      clip: {
        x: panel.x - 12,
        y: panel.y - 11,
        width: panel.width + 24,
        height: panel.height + 26,
      },
      path: "review/5a7-group.png",
    });
    const box = await canvas.boundingBox();
    const shot = async (name) => {
      await frames();
      await p.screenshot({ clip: box, path: "review/5a7-" + name + ".png" });
    };
    await shot("selected");
    await multi("แยกดูที่เลือก").click();
    await key("f");
    await shot("fit");
  }
  assert.deepEqual(errors, []);
  console.log("5A.7 PASS");
} finally {
  await browser.close();
}
