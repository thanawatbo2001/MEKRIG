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
  p.setDefaultTimeout(17000);
  p.on("pageerror", (e) => console.log(e.message));
  await p.goto(server.resolvedUrls.local[0]);
  const btn = (name) => p.getByRole("button", { name, exact: true });
  const search = p.getByRole("searchbox"),
    scene = p.locator("main > section");
  const width = async () => (await scene.boundingBox()).width;
  const snap = async (theme) => {
    if (process.env.UX_SHOTS) {
      await p.mouse.move(0, 0);
      await p.waitForTimeout(500);
      await p.screenshot({ path: process.env.UX_SHOTS + "-" + theme + ".png" });
    }
  };
  await search.fill("pneumatic");
  assert.equal(await p.locator(".category .part").count(), 1);
  await btn("กระบอกลม").click();
  await btn("＋ ยืด").waitFor();
  const before = await width();
  await btn("ขยาย 3D").click();
  assert((await width()) > before + 400);
  await btn("คืนแผง").click();
  assert.equal(await width(), before);
  assert.equal(await search.inputValue(), "pneumatic");
  await snap("dark");
  await search.fill("xyz123");
  await btn("ล้างคำค้น").click();
  assert.equal(await p.locator(".category .part").count(), 18);
  await p.getByLabel("ธีม", { exact: true }).selectOption("light");
  await btn("EN").click();
  await search.fill("BELT");
  await btn("Conveyor").waitFor();
  await p.locator(".playPrimary").click();
  await p
    .getByText("2.34 / 2.34 s", { exact: true })
    .waitFor({ timeout: 30000 });
  await p.getByTitle("Feature Manager", { exact: true }).first().click();
  await p.locator('[data-part="1"] > .partLine .row').click();
  await btn("＋ Run").waitFor();
  await p.getByTitle("Zoom in timeline").click();
  assert(
    await p
      .locator(".controls")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  );
  await snap("light");
  console.log(
    "PASS search, expand/restore, playback, select, zoom in both themes",
  );
} finally {
  await browser.close();
  await server.close();
}
