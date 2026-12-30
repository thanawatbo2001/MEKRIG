import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: "chrome" }),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({ viewport: { width: 1320, height: 924 } });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(50000);
  const button = (name) => p.getByRole("button", { name, exact: true });
  const toggle = p.locator(".measureToggle"),
    out = p.locator(".machineBounds output");
  await p.goto("http://127.0.0.1:4173/?demo=cell");
  await toggle.click();
  await out.waitFor();
  const dims = await out.innerText();
  console.log(dims);
  assert.match(dims, /m²/);
  await p.locator(".mode36").click();
  await p.locator(".cameraViews button[aria-keyshortcuts]").click();
  await p.mouse.move(0, 0);
  await p.waitForTimeout(1400);
  assert.equal(await p.locator(".machineBounds text").count(), 3);
  if (process.env.FOOTPRINT_SHOT) {
    const section = await p.locator("main > section").boundingBox();
    await p.screenshot({
      path: process.env.FOOTPRINT_SHOT,
      clip: {
        x: section.x + section.width / 2 - 330,
        y: section.y,
        width: 660,
        height: section.height - 68,
      },
    });
  }
  await toggle.click();
  assert.equal(await out.count(), 0);
  await toggle.click();
  await p.locator(".mode36").click();
  await button("EN").click();
  await p.getByLabel("Theme", { exact: true }).selectOption("light");
  await button("Top").click();
  await p.waitForFunction(
    () => document.querySelectorAll(".machineBounds text").length === 2,
  );
  assert.match(await out.innerText(), /Footprint/);
  const play = p.locator("footer .playPrimary");
  assert((await play.boundingBox()).y > 650);
  await p.getByLabel("Playback speed").selectOption("2");
  await play.click();
  await button("▶ Play").waitFor({ timeout: 90000 });
  await p.locator("#treeTab").click();
  await p.locator('[data-part="1"] > .partLine .row').click();
  await p.locator('[data-part="1"] > .picked .active').waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "PASS dimensions, views, presentation, themes, playback, selection",
  );
} finally {
  await browser.close();
}
