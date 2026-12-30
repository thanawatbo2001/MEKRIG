import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 940 } });
  p.setDefaultTimeout(5000);
  await p.goto("http://127.0.0.1:5173/");
  await p.getByRole("button", { name: "EN", exact: true }).click();
  await p.getByRole("button", { name: "Top", exact: true }).click();
  await p.waitForTimeout(650);
  const screenshot = await p.locator("canvas").screenshot();
  const beam = await p.evaluate(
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
      let count = 0;
      for (let i = 0; i < data.length; i += 4)
        if (
          data[i] < 30 &&
          data[i + 1] > 165 &&
          data[i + 1] < 210 &&
          data[i + 2] > 230
        )
          count++;
      return count;
    },
    "data:image/png;base64," + screenshot.toString("base64"),
  );
  console.log("sensor beam pixels", beam);
  assert(beam > 10);
  await p.locator("footer .playPrimary").click();
  await p.locator("footer .playPrimary").click();
  const block = p.locator(".lane .block").first();
  async function drag(edge, dx) {
    const box = await (
      edge ? block.locator("[data-edge=" + edge + "]") : block
    ).boundingBox();
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    await p.mouse.move(x, y);
    await p.mouse.down();
    await p.mouse.move(x + dx, y, { steps: 4 });
    console.log(await p.locator(".dragHint").innerText());
    await p.mouse.up();
    await p.waitForFunction(() => !document.querySelector(".dragHint"));
  }
  await drag("right", 50);
  assert.match(await block.getAttribute("title"), /2\.83/);
  await drag("left", 50);
  assert.match(await block.getAttribute("title"), /2\.33/);
  assert.equal(await block.evaluate((e) => e.style.left), "50px");
  await drag("", 30);
  assert.equal(await block.evaluate((e) => e.style.left), "80px");
  assert.match(await block.getAttribute("title"), /2\.33/);
  await p.evaluate(async () => {
    const { compile, sample } = await import("/motion.ts"),
      { make } = await import("/model.tsx");
    function test(parts, t, want, x) {
      const c = compile(parts);
      const pos = sample(parts, c.blocks, t ?? c.duration, c.paths)[0].pos;
      if (
        Math.abs(pos[1] - want) > 0.001 ||
        (x !== undefined && Math.abs(pos[0] - x) > 0.001)
      )
        throw Error(JSON.stringify({ pos, want, x }));
    }
    for (let k = 0; k <= 15; k++) test([make(k, 1, 0, 200)], null, 0);
    const w = make(6, 1, 0, 200),
      b = make(3, 2);
    test([w], 0.1, 150.95);
    test([{ ...w, fixed: true }], 1, 200);
    test([{ ...w, parent: 2 }, make(0, 2)], 1, 200);
    test([w, make(15, 2)], 1, 12);
    test([w, b], 1, 60);
    b.motion = {
      actions: [{ id: 1, op: "Run", value: 700, start: 0, after: 0 }],
    };
    test([w, b], 1, 60, 150 * (1 - Math.sqrt(280 / 9810)));
    const raised = { ...w, parent: 2 };
    test([raised, b], 0.1, 150.95, 0);
    test([raised, b], 1, 60, 150 * (1 - Math.sqrt(280 / 9810)));
    test([{ ...raised, pos: [0, 200, 240] }, b], 1, 0, 0);
    test([{ ...raised, pos: [450, 200, 0] }, b], 1, 0, 450);
    test([{ ...raised, pos: [0, 0, 240] }, b], 1, 0, 0);
    const sensor = make(5, 3);
    sensor.motion = { range: 50 };
    const state = (x) => sample([sensor, make(6, 4, x)], [], 0)[0].d.on;
    if (!state(112) || state(114)) throw Error("sensor range");
    test([w, b], 5, 0);
  });
  console.log("drag + gravity PASS");
} finally {
  await browser.close();
}
