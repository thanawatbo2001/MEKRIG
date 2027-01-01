import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: "chrome" }),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 956 } });
  p.setDefaultTimeout(process.env.CHROME_PATH ? 30000 : 10000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto("http://127.0.0.1:5173/");
  const button = (name) => p.getByRole("button", { name, exact: true });
  const item = (name) => p.getByRole("menuitem", { name, exact: true });
  const row = (id) => p.locator('[data-part="' + id + '"] > .partLine .row');
  const right = async (id) => {
    await row(id).click({ button: "right" });
    await p.locator(".partMenu").waitFor();
  };
  const key = (k) => p.keyboard.press(k);
  const ctrl = { modifiers: ["Control"] };
  const count = async (n) => assert.equal(await p.locator(".row").count(), n);
  await button("ไฟล์").click();
  await button("ใหม่ (เปิดแท็บใหม่)").waitFor();
  await key("Escape");
  assert.equal(await p.locator("#treeTab").innerText(), "โครงสร้าง");
  await button("EN").click();
  await p.locator("#treeTab").click();
  await p.getByText("Structure", { exact: true }).first().waitFor();
  await right(3);
  await item("Mate").click();
  await p.locator(".mates").waitFor();
  assert.match(await p.locator(".mates .target").first().innerText(), /-Y/);
  assert.equal(await p.getByLabel("Part reference").inputValue(), "0");
  await key("Delete");
  await count(5);
  await p.locator(".treeSearch input").focus();
  await key("Escape");
  assert.ok(await p.locator(".mates").isVisible());
  await button("Cancel").focus();
  await key("Escape");
  await p.locator(".mates").waitFor({ state: "hidden" });
  await count(5);
  await row(3).click();
  await row(2).click(ctrl);
  await right(3);
  assert.equal(await p.locator(".picked").count(), 2);
  await item("Mate").click();
  const targets = p.locator(".mates .target");
  assert.match(await targets.first().innerText(), /-Y/);
  assert.match(await targets.last().innerText(), /\+Y/);
  assert.equal(await p.getByLabel("Part reference").inputValue(), "3");
  await button("Apply").click();
  await p
    .locator(".relation strong")
    .filter({ hasText: "Coincident" })
    .first()
    .waitFor({ state: "attached" });
  await row(1).click();
  await row(2).click(ctrl);
  await right(2);
  p.once("dialog", async (d) => d.dismiss());
  await item("Delete selected").click();
  await count(5);
  p.once("dialog", async (d) => d.accept());
  await key("Delete");
  await count(3);
  assert.equal(await row(5).count(), 1);
  await key("Control+z");
  await count(5);
  await row(3).click();
  await p
    .locator(".relation strong")
    .filter({ hasText: "Coincident" })
    .first()
    .waitFor({ state: "attached" });
  await key("Control+y");
  await count(3);
  await key("Control+z");
  await count(5);
  await key("Control+Shift+z");
  await count(3);
  await key("Control+z");
  await row(4).click();
  await key("Control+d");
  await count(6);
  await key("Delete");
  await count(5);
  await key("Meta+z");
  await count(6);
  const search = p.locator(".treeSearch input");
  await search.fill("Workpiece");
  await key("Control+a");
  await key("Delete");
  assert.equal(await search.inputValue(), "");
  await count(6);
  await row(3).click();
  await key("Control+a");
  assert.equal(await p.locator(".picked").count(), 6);
  await right(3);
  assert.equal(await item("Mate").count(), 0);
  await key("Escape");
  await right(3);
  await item("Hide selected").click();
  await key("Control+a");
  assert.equal(await p.locator(".picked").count(), 0);
  await key("Control+z");
  await row(3).click();
  await row(2).click(ctrl);
  await right(4);
  assert.equal(await p.locator(".picked").count(), 1);
  await item("Delete").click();
  await count(5);
  assert.equal(await row(4).count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    "PASS tree menu, preselected mates, grouped deletion, history, input guards and visible selection",
  );
} finally {
  await browser.close();
}
