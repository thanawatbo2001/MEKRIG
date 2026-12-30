import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 850 } });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(3500);
  await p.goto("http://127.0.0.1:5173/");
  const click = (name) =>
    p
      .locator("header")
      .getByRole("button", { name, exact: true })
      .first()
      .click();
  await click("ไฟล์");
  await p.keyboard.press("Escape");
  await click("EN");
  await click("File");
  const dl = p.waitForEvent("download");
  await click("Save / Export · JSON");
  console.log((await dl).suggestedFilename());
  await click("File");
  const tab = p.context().waitForEvent("page");
  await click("New");
  const empty = await tab;
  await empty.locator("header").waitFor({ timeout: 5000 });
  assert.equal(await empty.locator(".row").count(), 0);
  await empty.close();
  await click("Insert");
  await click("Workpiece");
  assert.equal(await p.locator(".row").count(), 6);
  await click("Edit");
  await click("Duplicate");
  assert.equal(await p.locator(".row").count(), 7);
  await click("View");
  await click("✓ Properties");
  assert(await p.locator(".properties.folded").isVisible());
  await click("Assembly");
  await click("Mate");
  assert(await p.locator(".properties:not(.folded)").isVisible());
  assert(await p.locator("footer .playPrimary").isVisible());
  assert.deepEqual(errors, []);
  console.log("menus PASS");
} finally {
  await b.close();
}
