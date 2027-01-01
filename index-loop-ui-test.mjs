// Exercise actual playback and the per-cycle camera history after npm run build.
import assert from "node:assert/strict";
import { preview } from "vite";
import { chromium } from "playwright-core";
const server = await preview({ preview: { host: "127.0.0.1", port: 4197 } });
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: "chrome" }),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1480, height: 940 },
  });
  page.setDefaultTimeout(45000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const l = (s) => page.locator(s);
  const button = (name) => page.getByRole("button", { name, exact: true });
  const counts = () => l(".kpi :is(.good,.reject) strong").allTextContents();
  const checkReset = async () => {
    assert.deepEqual(await l(".visionTotals b").allTextContents(), [
      "OK 0",
      "NG 0",
    ]);
    assert.equal(await l(".indexContents strong").count(), 0);
    assert.equal(await l(".shotHistory").count(), 0);
  };
  const checkCycles = async (n, totals) => {
    // Pause in the first frame with the new totals, before the loader
    // can start placing A again on a slow software-rendered browser.
    await page.waitForFunction((n) => {
      const total = Array.from(
        document.querySelectorAll(".kpi :is(.good,.reject) strong"),
      ).reduce((a, e) => a + Number(e.textContent), 0);
      if (total < n * 3) return false;
      document.querySelector("footer .playPrimary").click();
      return true;
    }, n);
    await button("▶ Play").waitFor();
    const actual = await counts();
    console.log(
      "completed",
      n,
      "cycles",
      actual,
      "playhead",
      await l("footer input[type=range]").inputValue(),
    );
    assert.deepEqual(actual, totals);
    assert.equal(await l(".kpi .sorted strong").innerText(), String(n * 3));
    await checkReset();
  };
  await page.goto(server.resolvedUrls.local[0] + "?demo=index-vision");
  await l(".indexContents").waitFor();
  await button("EN").click();
  await page.getByLabel("Playback speed").selectOption("2");
  await page.getByTitle("Repeat playback at cycle end").click();
  // Scrub past A, then force NG. A's first result must only be held
  // until the end of this partial cycle, which must not count toward totals.
  await l("footer input[type=range]").evaluate((e) => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    ).set.call(e, "6.25");
    e.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await button("Force NG").click();
  assert.deepEqual(await l(".visionTotals b").allTextContents(), [
    "OK 1",
    "NG 0",
  ]);
  await l("footer .playPrimary").click();
  await checkCycles(1, ["0", "3"]);
  await button("■ Stop").click();
  await button("Auto").click();
  await page.getByTitle("Reset counters").click();
  assert.deepEqual(await counts(), ["0", "0"]);
  assert.equal(await l(".kpi .sorted strong").innerText(), "0");
  await l("footer .playPrimary").click();
  await checkCycles(3, ["6", "3"]);
  if (process.env.LOOP_SHOT) {
    await button("TH").click();
    await page.screenshot({ path: process.env.LOOP_SHOT });
    await button("EN").click();
  }
  await button("■ Stop").click();
  await checkReset();
  assert.deepEqual(await counts(), ["6", "3"]);
  assert.deepEqual(errors, []);
  console.log("PASS seek, overrides, repeat, per-cycle reset, totals and Stop");
} finally {
  await browser.close();
  await server.close();
}
