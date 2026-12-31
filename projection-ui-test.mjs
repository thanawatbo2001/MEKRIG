// Local Chromium check against npm run build.
import assert from "node:assert/strict";
import { preview } from "vite";
import { chromium } from "playwright-core";
const server = await preview({ preview: { host: "127.0.0.1", port: 4192 } });
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: "chrome" }),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 920 },
  });
  page.setDefaultTimeout(30000);
  const errors = [];
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  page.on("dialog", (d) => d.accept());
  const url = server.resolvedUrls.local[0];
  const l = (s) => page.locator(s);
  const button = (name) => page.getByRole("button", { name, exact: true });
  const toggle = l(".cameraViews .projectionToggle");
  const fit = l(".cameraViews [aria-keyshortcuts]");
  const capture = async (suffix) => {
    if (!process.env.PROJECTION_SHOTS) return;
    await page.mouse.move(0, 0);
    await page.waitForTimeout(750);
    await page.screenshot({
      path: process.env.PROJECTION_SHOTS + "-" + suffix + ".png",
    });
  };
  const project = {
    version: 3,
    title: "200 × 140 mm",
    assets: [],
    parts: [1, 2].map((id) => ({
      id,
      k: 6,
      parent: 0,
      name: id === 1 ? "Near" : "Far",
      size: [1, 1, 1],
      rot: [0, 0, 0],
      pos: id === 1 ? [-230, 0, 350] : [230, 0, -350],
      color: "#62b9f6",
      d: { shape: 0, length: 200, height: 140, width: 90 },
    })),
  };
  await page.goto(url + "?new");
  await l('input[accept=".json"]').setInputFiles({
    name: "pair.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(project)),
  });
  await page.waitForFunction(
    () =>
      document.querySelector("header input.mr-auto")?.value === "200 × 140 mm",
  );
  await button("หน้า").click();
  const rect = await l("main > section").boundingBox();
  await page.mouse.click(rect.x + rect.width / 2, rect.y + rect.height * 0.75);
  assert.equal(await toggle.getAttribute("aria-pressed"), "false");
  await capture("perspective");
  await toggle.click();
  await capture("ortho");
  await l(".measureToggle").click();
  await l(".machineBounds svg line").first().waitFor({ state: "attached" });
  const widths = () =>
    l(".machineBounds line").evaluateAll((lines) =>
      lines
        .slice(0, 4)
        .map((e) => Math.abs(e.x1.baseVal.value - e.x2.baseVal.value)),
    );
  const original = await widths();
  console.log("ortho", original);
  assert.ok(
    original[0] > 50 && Math.max(...original) - Math.min(...original) < 0.01,
  );
  const dims = await l(".machineBounds output").innerText();
  await toggle.click();
  await page.waitForFunction(() => {
    const lines = Array.from(
      document.querySelectorAll(".machineBounds line"),
    ).slice(0, 4);
    const w = lines.map((e) =>
      Math.abs(e.x1.baseVal.value - e.x2.baseVal.value),
    );
    return Math.max(...w) - Math.min(...w) > 50;
  });
  console.log("perspective", await widths());
  await toggle.click();
  await fit.click();
  await page.waitForFunction((w) => {
    const line = document.querySelector(".machineBounds line");
    return (
      !!line &&
      Math.abs(Math.abs(line.x1.baseVal.value - line.x2.baseVal.value) - w) > 2
    );
  }, original[0]);
  assert.equal(await l(".machineBounds output").innerText(), dims);
  await button("EN").click();
  for (const view of ["Side", "Top", "Iso"]) {
    await button(view).click();
    await page.keyboard.press("f");
    assert.equal(await toggle.getAttribute("aria-pressed"), "true");
  }
  await l(".mode36").click();
  await toggle.click();
  await toggle.click();
  assert.equal(await toggle.getAttribute("aria-pressed"), "true");
  await page.goto(url + "?demo=cell");
  await toggle.click();
  await fit.click();
  await capture("cell");
  assert.deepEqual(errors, []);
  console.log(
    "PASS Front, parallel projection, restore perspective, dimensions, fit, presets, presentation",
  );
} finally {
  await browser.close();
  await server.close();
}
