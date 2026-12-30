import { downloadProject } from "./project-download-helper.mjs";
// Start vite preview first. Use CHROME_PATH if Chrome is not on the usual path.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: "chrome" }),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  p.setDefaultTimeout(50000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text().slice(0, 500));
  });
  const button = (name) => p.getByRole("button", { name, exact: true });
  const sensor = p.locator(".sensorImage canvas");
  const light = (type) => p.locator(".mountRow").filter({ hasText: type });
  const toggle = (type) => light(type).locator(".lampOutput button").click();
  const pick = (id) =>
    p.locator('[data-part="' + id + '"] > .partLine .row').click();
  const save = async (cad = false) => JSON.parse(await downloadProject(p, { cad }));
  // Sample the actual composited WebGL image, away from holes and bevels.
  const pixel = async (label) => {
    await p.evaluate(
      () =>
        new Promise((done) =>
          requestAnimationFrame(() => requestAnimationFrame(() => done())),
        ),
    );
    const png = await sensor.screenshot(
      process.env.VISION_SHOTS && label
        ? { path: "review/643-" + label + ".png" }
        : {},
    );
    const rgb = await p.evaluate(
      async (data) => {
        const bitmap = await createImageBitmap(
          await (await fetch(data)).blob(),
        );
        const c = document.createElement("canvas").getContext("2d");
        c.drawImage(
          bitmap,
          Math.floor(bitmap.width * 0.43),
          Math.floor(bitmap.height * 0.5),
          4,
          4,
          0,
          0,
          1,
          1,
        );
        bitmap.close();
        return Array.from(c.getImageData(0, 0, 1, 1).data.slice(0, 3));
      },
      "data:image/png;base64," + png.toString("base64"),
    );
    if (label) console.log(label, rgb);
    return rgb;
  };
  await p.goto("http://127.0.0.1:4173/?demo=vision-illumination");
  await sensor.waitFor();
  assert.equal(
    await p.locator(".lampOutput button[aria-pressed=true]").count(),
    2,
  );
  await button("EN").click();
  await p
    .getByRole("combobox", { name: "Theme", exact: true })
    .selectOption("light");
  const zoom = async (label) => {
    await button("Expand camera view").click();
    const rgb = await pixel(label);
    await button("Shrink camera view").click();
    return rgb;
  };
  const both = await zoom("mix");
  await toggle("Co-axial");
  const ring = await zoom("ring-only");
  await toggle("Ring");
  const off = await pixel("dark");
  await toggle("Co-axial");
  const coax = await zoom("coax-only");
  assert(ring[2] > ring[0] + 35 && coax[0] > coax[2] + 35);
  assert(both[0] > ring[0] + 35 && both[2] > coax[2] + 35);
  assert(Math.max(...off) < Math.min(coax[0], ring[2]) - 40);
  const control = light("Co-axial").getByRole("slider");
  const box = await control.boundingBox();
  await p.mouse.move(box.x + box.width * 0.64, box.y + box.height / 2);
  await p.mouse.down();
  await p.mouse.move(box.x + box.width * 0.12, box.y + box.height / 2, {
    steps: 3,
  });
  const low = await pixel("drag");
  assert(low[0] < coax[0] - 25);
  await p.mouse.up();
  await p.getByTitle("Undo", { exact: true }).click();
  assert.equal(await control.inputValue(), "65");
  await control.press("ArrowRight");
  await p.keyboard.press("ArrowRight");
  assert.equal(await control.inputValue(), "67");
  await light("Co-axial").locator("select").selectOption("#45ff85");
  const green = await pixel("green");
  assert(green[1] > green[0] + 40);
  const distance = light("Co-axial").getByRole("spinbutton");
  await distance.fill("15");
  await distance.press("Enter");
  const distant = await pixel("far");
  assert(distant[1] < green[1]);
  await p.getByTitle("Undo", { exact: true }).click();
  await p.getByRole("combobox", { name: "Lens type" }).selectOption("1");
  await button("High quality").click();
  const doc = await save();
  const levels = doc.parts.filter((x) => x.k >= 17).map((x) => x.lightOutput);
  assert.deepEqual(levels, [
    { enabled: false, power: 85, color: "#49ceff" },
    { enabled: true, power: 67, color: "#45ff85" },
  ]);
  await p
    .locator('input[accept=".json"]')
    .setInputFiles({
      name: "lights.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(doc)),
    });
  await pick(3);
  assert.equal(await control.inputValue(), "67");
  assert.equal(
    await light("Ring")
      .locator(".lampOutput button")
      .getAttribute("aria-pressed"),
    "false",
  );
  const play = p.locator("footer .playPrimary");
  assert((await play.boundingBox()).y > 700);
  await play.click();
  await button("▶ Play").waitFor({ timeout: 70000 });
  assert.equal(
    (await p.locator(".visionTotals").innerText()).replace(/\s+/g, " "),
    "OK 3 NG 0 Miss 0",
  );
  const held = await pixel("held");
  assert(held[1] > held[0] + 40);
  await pick(2);
  await p.locator('[data-part="2"] > .picked .active').waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "PASS Vision illumination: colors, blending, power preview and undo, distance, JSON, HD capture and selection",
  );
} finally {
  await browser.close();
}
