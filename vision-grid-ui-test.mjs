// Run against the shareable Vite preview. Use generated geometry only.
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
    viewport: { width: 1460, height: 1040 },
    deviceScaleFactor: 1.5,
  });
  page.setDefaultTimeout(45000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const button = (name) => page.getByRole("button", { name, exact: true });
  const hud = page.locator(".gridHud");
  const cards = page.locator(".cameraTile");
  const states = () =>
    cards.evaluateAll((nodes) => nodes.map((n) => n.dataset.status));
  const waitImages = () =>
    page.waitForFunction(() => {
      const imgs = document.querySelectorAll(".tileImage img");
      return (
        imgs.length === 4 && [...imgs].every((img) => img.naturalWidth > 0)
      );
    });
  await page.goto("http://127.0.0.1:4173/?demo=vision-grid");
  await hud.waitFor();
  assert.deepEqual(await states(), Array(4).fill("รอถ่าย"));
  const theme = page.getByRole("combobox", { name: /^(Theme|ธีม)$/ });
  await theme.selectOption("light");
  const play = page.locator("footer .playPrimary");
  assert((await play.boundingBox()).y > 800);
  await play.click();
  await button("▶ เล่น").waitFor({ timeout: 90000 });
  console.log("Grid", await states(), await hud.boundingBox());
  await waitImages();
  if (process.env.GRID_SHOT)
    await hud.screenshot({ path: process.env.GRID_SHOT });
  assert.deepEqual(await states(), ["OK", "OK", "NG", "OK"]);
  assert.equal(await hud.locator("canvas").count(), 1);
  assert.equal(
    await cards.evaluateAll(
      (nodes) => new Set(nodes.map((n) => n.querySelector("img").src)).size,
    ),
    4,
  );
  // CAM 03 marked the part NG. CAM 04 should see brass, not the editor's red tint.
  const [red, green, blue] = await cards
    .last()
    .locator("img")
    .evaluate((img) => {
      const ctx = document.createElement("canvas").getContext("2d");
      ctx.drawImage(img, 0, 0, 100, 100);
      return Array.from(ctx.getImageData(50, 50, 1, 1).data);
    });
  assert(red > green && green > blue);
  await page.setViewportSize({ width: 1280, height: 900 });
  await button("EN").click();
  await theme.selectOption("dark");
  assert(await hud.evaluate((el) => el.scrollHeight <= el.clientHeight + 1));
  await cards.nth(2).click();
  const detail = page.locator(".opticalPanel:modal");
  await detail.locator("canvas").waitFor();
  assert.match(await detail.innerText(), /CAM 03/);
  assert.match(await detail.innerText(), /Outside FOV/);
  await button("Always live").click();
  assert.equal(
    await button("Always live").getAttribute("aria-pressed"),
    "true",
  );
  await button("Hold capture").click();
  await button("Back to grid").click();
  await waitImages();
  await button("Single view").click();
  assert.equal(
    await page.getByLabel("Camera", { exact: true }).inputValue(),
    "5",
  );
  await page.getByLabel("Camera", { exact: true }).selectOption("4");
  await button("Camera grid").click();
  await waitImages();
  await page.locator("#treeTab").click();
  await page.locator('[data-part="2"] > .partLine .row').click();
  await page.locator('[data-part="2"] > .picked .active').waitFor();
  await button("■ Stop").click();
  assert.deepEqual(await states(), Array(4).fill("Waiting"));
  assert.equal(await cards.locator("img").count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    "PASS 6A.7 grid, isolated live view, single camera, themes, selection and reset",
  );
} finally {
  await browser.close();
}
