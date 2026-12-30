import { preview } from "vite";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const server = await preview({ preview: { host: "127.0.0.1", port: 4187 } });
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: "chrome" }),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  p.setDefaultTimeout(35000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const url = server.resolvedUrls.local[0];
  const mode = p.locator(".mode36");
  const snap = async (name) => {
    if (!process.env.UX_SHOTS) return;
    await p.mouse.move(0, 0);
    await p.waitForTimeout(800);
    await p.screenshot({ path: process.env.UX_SHOTS + "-" + name + ".png" });
  };
  await p.goto(url);
  const kpi = p.locator(".kpi");
  const picker = p.locator(".presentationTools button").first();
  const full = p.locator(".presentationTools button").last();
  const done = p.locator(".metricPicker .active");
  await mode.click();
  await picker.waitFor();
  assert(await p.locator("nav.bottom").isHidden());
  assert(await p.locator(".properties").isHidden());
  await snap("dark");
  await full.click();
  await p.waitForFunction(() => !!document.fullscreenElement);
  await full.click();
  await p.waitForFunction(() => !document.fullscreenElement);
  await picker.click();
  for (const box of await p.locator(".metricPicker input").all())
    await box.uncheck();
  await done.click();
  assert(await kpi.isHidden());
  await picker.click();
  await p.locator(".metricPicker button").first().click();
  await p.locator(".metricPicker input").nth(5).uncheck();
  await done.click();
  assert(await kpi.isVisible());
  assert(await kpi.locator(".good").isHidden());
  await p.getByLabel("ธีม", { exact: true }).selectOption("light");
  await p.getByText("EN", { exact: true }).first().click();
  await p.getByTitle("Front view", { exact: true }).click();
  await snap("light");
  assert(
    await p
      .locator(".controls")
      .evaluate(
        (el) =>
          el.scrollWidth <= el.clientWidth &&
          el.getBoundingClientRect().bottom <= innerHeight + 1,
      ),
  );
  await p.locator(".playPrimary").click();
  await p.getByText("2.34 / 2.34 s", { exact: true }).waitFor();
  await mode.click();
  await kpi.locator(".good").waitFor();
  await p.locator("#treeTab").click();
  await p.locator('[data-part="1"] > .partLine .row').click();
  await p.getByRole("button", { name: "＋ Run", exact: true }).waitFor();
  await p.goto(url + "?demo=vision-grid");
  await p.locator(".gridHud").waitFor();
  await mode.click();
  await picker.waitFor();
  assert.equal(await p.locator(".cameraTile:visible").count(), 4);
  await snap("vision");
  assert.deepEqual(errors, []);
  console.log("PASS fullscreen, KPIs, views, playback, editing, four cameras");
} finally {
  await browser.close();
  await server.close();
}
