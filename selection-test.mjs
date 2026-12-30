import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 1100 } });
  p.setDefaultTimeout(6000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto("http://127.0.0.1:5173/");
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  async function pixels() {
    await p.mouse.move(8, 8);
    await p.waitForTimeout(450);
    const canvas = p.locator("canvas");
    const pic = await canvas.screenshot();
    return p.evaluate(
      async (url) => {
        const img = new Image();
        img.src = url;
        await img.decode();
        const c = document.createElement("canvas");
        c.width = img.width;
        c.height = img.height;
        const ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0);
        const data = ctx.getImageData(0, 0, c.width, c.height).data;
        const xs = [],
          ys = [];
        for (let i = 0; i < data.length; i += 4)
          if (
            data[i] > 210 &&
            data[i + 1] < 80 &&
            data[i + 2] < 80 &&
            Math.floor(i / 4 / c.width) > c.height * 0.65
          ) {
            xs.push((i / 4) % c.width);
            ys.push(Math.floor(i / 4 / c.width));
          }
        return {
          count: xs.length,
          x: Math.max(-1, ...xs),
          y: ys.length ? ys.reduce((a, b) => a + b, 0) / ys.length : 0,
        };
      },
      "data:image/png;base64," + pic.toString("base64"),
    );
  }
  for (const name of ["SCARA Robot", "Workpiece"]) {
    await p.evaluate(() =>
      localStorage.setItem("machinesim.timeline.open", "true"),
    );
    await p.reload();
    await click("EN");
    await click("Top");
    await click(name);
    const canvas = p.locator("canvas"),
      r = await canvas.boundingBox();
    const center = {
      x: r.width / 2,
      y:
        r.height / 2 +
        (320 * r.height) /
          (2 *
            (name === "Workpiece" ? 1270 : 1450) *
            Math.tan((21 * Math.PI) / 180)),
    };
    const added = await pixels();
    await canvas.click({ position: { x: center.x - 9, y: center.y + 10 } });
    if (name === "SCARA Robot") {
      await p.getByLabel("Playback speed").selectOption("2");
      await p.locator("footer .playPrimary").click();
      await p
        .getByRole("button", { name: "▶ Play", exact: true })
        .waitFor({ timeout: 9000 });
      await canvas.click({ position: { x: center.x - 9, y: center.y + 10 } });
    }
    const picked = await pixels();
    await click("Rotate");
    const rotate = await pixels();
    console.log(name, { added, picked, rotate });
    if (!added.count || !picked.count) {
      await p.locator("#treeTab").click();
      await p.locator(".row").first().click();
      await p.locator(".row").last().click();
      console.log("after selecting conveyor", await pixels());
    }
    assert(added.count > 10 && picked.count > 10 && rotate.count > 10);
    async function drag(x, y, dx, dy) {
      await p.mouse.move(r.x + x, r.y + y);
      await p.mouse.down();
      await p.mouse.move(r.x + x + dx, r.y + y + dy, { steps: 12 });
      await p.mouse.up();
      await p.waitForTimeout(350);
    }
    const nums = p.locator(".properties aside input[type=number]");
    await drag(center.x + 31, center.y - 31, 12, 42);
    const angle = Number(await nums.nth(4).inputValue());
    console.log("rotated Y", angle);
    await click("Move");
    await drag(picked.x - 8, picked.y, 54, 0);
    const x = Number(await nums.first().inputValue());
    console.log("translated X", x);
    assert(Math.abs(angle) > 1 && x > 10);
    await p.getByTitle("Undo").click();
    assert.equal(Number(await nums.first().inputValue()), 0);
    await p.getByTitle("Redo").click();
    assert.equal(Number(await nums.first().inputValue()), x);
  }
  assert.deepEqual(errors, []);
} finally {
  await b.close();
}
