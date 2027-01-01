import { preview } from "vite";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const server = await preview({ preview: { host: "127.0.0.1", port: 4196 } });
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: "chrome" }),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1366, height: 768 },
  });
  page.setDefaultTimeout(60000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const l = (s) => page.locator(s);
  const metrics = l(".productionKpi");
  const detail = l("#productionDetails");
  const counts = () => l(".kpi :is(.good,.reject) strong").allTextContents();
  await page.goto(server.resolvedUrls.local[0] + "?demo=sorter");
  await metrics.waitFor();
  assert.deepEqual(await metrics.locator("strong").allTextContents(), [
    "199",
    "597",
    "398",
    "3,185",
  ]);
  await page.getByLabel("Playback speed").selectOption("2");
  await l("footer .playPrimary").click();
  await page.getByText("18.08 / 18.08 s", { exact: true }).waitFor();
  assert.deepEqual(await counts(), ["2", "1"]);
  assert.equal(await l(".kpi .sorted strong").innerText(), "3");
  await metrics.click();
  await detail.waitFor();
  assert.match(await detail.innerText(), /ชิ้นที่ตรวจ\s+3\s+597\s+4,778/);
  if (process.env.KPI_SHOTS) {
    await detail.screenshot({ path: process.env.KPI_SHOTS + "-detail.png" });
    await page.keyboard.press("Escape");
    await l(".kpi").screenshot({ path: process.env.KPI_SHOTS + "-bar.png" });
  } else await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "EN", exact: true }).click();
  await page.setViewportSize({ width: 930, height: 768 });
  await page.getByTitle("Reset counters").click();
  assert.deepEqual(await counts(), ["0", "0"]);
  assert.equal(
    await l(".kpi").evaluate((e) => e.scrollWidth - e.clientWidth),
    0,
  );
  await metrics.click();
  await detail.getByText("Good parts (OK)").waitFor();
  await page.keyboard.press("Escape");
  await l(".mode36").click();
  await l(".presentationTools button").first().click();
  await l(".metricPicker input").nth(1).uncheck();
  await l(".metricPicker .active").click();
  assert.deepEqual(await metrics.locator("strong").allTextContents(), [
    "3,185",
  ]);
  await metrics.click();
  assert(!(await detail.getByText("Per hour").isVisible()));
  assert.deepEqual(errors, []);
  console.log(
    "PASS Delta 2 OK / 1 NG over 18.080 s, totals, reset, Thai/English, compact layout, hidden rate",
  );
} finally {
  await browser.close();
  await server.close();
}
