// Run against a local shareable preview, with simulated parts only.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: "chrome" }),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1140 },
    deviceScaleFactor: 1.5,
  });
  page.setDefaultTimeout(60000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const button = (name) => page.getByRole("button", { name, exact: true });
  const phase = () => page.locator(".cameraSignal").getAttribute("data-phase");
  const route = page.locator(".visionRoute");
  const shoot = async (key) => {
    if (process.env.SORT_SHOTS)
      await page
        .locator(".visionHud")
        .screenshot({ path: process.env.SORT_SHOTS + "/sort-" + key + ".png" });
  };
  await page.goto("http://127.0.0.1:4173/?demo=vision-sort");
  await page.locator(".sensorImage canvas").waitFor();
  assert.equal(await phase(), "Ready");
  const theme = page.getByRole("combobox", { name: /^(ธีม|Theme)$/ });
  await theme.selectOption("light");
  const step = page.locator(".controls button").filter({ hasText: "ถัดไป" });
  await step.click();
  assert.equal(await phase(), "Busy");
  await step.click();
  assert.equal(await route.count(), 0);
  await step.click();
  assert.equal(await phase(), "Complete");
  assert.match(await route.innerText(), /Tray OK/);
  await shoot("ok");
  console.log("Auto", await route.innerText());
  const play = page.locator("footer .playPrimary");
  assert((await play.boundingBox()).y > 850);
  await button("■ หยุด").click();
  await button("Force NG").click();
  await play.click();
  await button("▶ เล่น").waitFor({ timeout: 90000 });
  assert.match(await route.innerText(), /Tray NG/);
  assert.equal(
    await page.locator('.block.waiting[data-result="ok"]').count(),
    1,
  );
  await shoot("ng");
  console.log("Forced", await route.innerText());
  await button("EN").click();
  await theme.selectOption("dark");
  await page.locator("#treeTab").click();
  await page.locator('[data-part="2"] > .partLine .row').click();
  await page.locator('[data-part="2"] > .picked .active').waitFor();
  await button("■ Stop").click();
  await page.locator('.block[data-action="4"]').click();
  const result = page.getByLabel("Inspection result", { exact: true });
  assert.equal(await result.inputValue(), "ng");
  await result.selectOption("ok");
  await button("Force NG").click();
  assert.equal(
    await page.locator('.block.waiting[data-result="ok"]').count(),
    2,
  );
  await result.selectOption("ng");
  await button("Flowchart").click();
  await page.locator('.graph button[title*="NG"]').waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "PASS 6A.8 status, auto, forced NG, selection, timing, graph and themes",
  );
} finally {
  await browser.close();
}
