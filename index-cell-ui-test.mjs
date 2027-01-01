// Run after npm run build. Set INDEX_CELL_SHOT to save the cell at inspection.
import assert from "node:assert/strict";
import { preview } from "vite";
import { chromium } from "playwright-core";
const server = await preview({ preview: { host: "127.0.0.1", port: 4194 } });
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: "chrome" }),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const context = await browser.newContext({
    viewport: { width: 1680, height: 1000 },
  });
  context.setDefaultTimeout(30000);
  const errors = [];
  context.on("page", (p) => p.on("pageerror", (e) => errors.push(e.message)));
  const menu = await context.newPage();
  await menu.goto(server.resolvedUrls.local[0] + "?new");
  await menu.locator(".commandBar button").first().click();
  const popup = context.waitForEvent("page");
  await menu
    .getByRole("button", { name: "โต๊ะหมุน · ตรวจและคัดแยก OK / NG", exact: true })
    .click();
  const page = await popup;
  await page.waitForURL("**/?demo=index-vision");
  await menu.close();
  const l = (s) => page.locator(s);
  await l(".indexContents").waitFor();
  const seek = async (t) => {
    await l("footer input[type=range]").evaluate((e, t) => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      ).set.call(e, t);
      e.dispatchEvent(new Event("input", { bubbles: true }));
    }, String(t));
    await page
      .getByText(t.toFixed(2) + " / 16.37 s", { exact: true })
      .waitFor();
  };
  const results = () => l(".indexContents [data-verdict]").allTextContents();
  await seek(8.4);
  assert.deepEqual(await results(), ["…", "OK"]);
  await seek(9.12);
  assert.match(await l(".visionRoute").innerText(), /หลังโต๊ะหมุนเปลี่ยนสถานี.*NG · Reject/);
  assert.equal(await l(".visionHud").getAttribute("data-status"), "NG");
  if (process.env.INDEX_CELL_SHOT) {
    await page.waitForTimeout(1400);
    await page.screenshot({ path: process.env.INDEX_CELL_SHOT });
  }
  await seek(11.15);
  assert.deepEqual(await results(), ["…", "NG"]);
  await page.getByRole("button", { name: "■ หยุด", exact: true }).click();
  await page.getByLabel("Playback speed").selectOption("2");
  await l("footer .playPrimary").click();
  await page.getByText("16.37 / 16.37 s", { exact: true }).waitFor();
  await page.getByRole("button", { name: "▶ เล่น", exact: true }).waitFor();
  assert.deepEqual(await results(), []);
  assert.match(await l(".visionRoute").innerText(), /OK · Linear/);
  assert.deepEqual(await l(".visionTotals b").allTextContents(), [
    "OK 2",
    "NG 1",
  ]);
  if (process.env.INDEX_CELL_FINAL) {
    await page.waitForTimeout(900);
    await page.screenshot({ path: process.env.INDEX_CELL_FINAL });
  }
  await page.getByRole("button", { name: "EN", exact: true }).click();
  await seek(6.1);
  assert.deepEqual(await results(), ["OK"]);
  await page.getByRole("button", { name: "■ Stop", exact: true }).click();
  assert.deepEqual(await results(), []);
  assert.deepEqual(errors, []);
  console.log(
    "PASS file menu, ST2 and ST3, live routes, output totals, rewind, stop",
  );
} finally {
  await browser.close();
  await server.close();
}
