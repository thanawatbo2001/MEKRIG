import { chromium } from "playwright-core";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 940 } });
  const errors = [];
  p.on("pageerror", (e) => {
    console.log(e);
    errors.push(e.message);
  });
  p.setDefaultTimeout(5000);
  await p.goto("http://127.0.0.1:5173/");
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  await click("EN");
  const result = await p.evaluate(async () => {
    const { servo, air, sample, compile } = await import("/motion.ts"),
      { make } = await import("/model.tsx");
    const belt = make(3, 1),
      item = make(6, 2, 0, 60, 0, 1),
      sensor = make(5, 3, 200, 60, 0),
      cylinder = make(1, 4),
      rotary = make(4, 5);
    belt.motion = {
      actions: [{ id: 1, start: 0, value: 600, op: "Run", after: 0 }],
    };
    cylinder.d.travel = 0;
    cylinder.motion = {
      actions: [
        { id: 2, start: 0, value: 1, op: "Extend", after: -3 },
        { id: 3, start: 0, value: 1, op: "Retract", after: 2 },
      ],
    };
    rotary.motion = {
      actions: [{ id: 4, start: 0, value: 1, op: "Index", after: 3 }],
    };
    const parts = [belt, item, sensor, cylinder, rotary],
      chart = compile(parts);
    return [
      servo(100, 100, 200, 200).duration,
      servo(25, 100, 200, 200).duration,
      air(cylinder),
      chart.blocks[1].begin,
      chart.blocks[2].end,
      sample(parts, chart.blocks, 1.5)[2].d.on,
      sample(parts, chart.blocks, 4)[4].d.angle,
    ];
  });
  console.log(result);
  assert.deepEqual(result, [1.5, 0.7071067811865476, 0.5, 1.16, 2.08, 1, 180]);
  await click("▶ Play");
  await p.waitForTimeout(350);
  await click("Ⅱ Pause");
  assert(+(await p.locator("footer input[type=range]").inputValue()) > 0);
  await click("■ Stop");
  await click("▸| Step");
  await click("■ Stop");
  await click("Air cylinder");
  await p
    .locator(".lane")
    .last()
    .click({ position: { x: 100, y: 10 } });
  await p.getByLabel("Action", { exact: true }).selectOption("Retract");
  await p.getByLabel("Start after").selectOption("1");
  const save = async () => {
    const w = p.waitForEvent("download");
    await click("Export Project");
    return JSON.parse(await readFile(await (await w).path()));
  };
  const load = async (data) => {
    await p
      .locator("input[type=file]")
      .last()
      .setInputFiles({
        name: "cycle.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(data)),
      });
    await p.locator(".veil").waitFor({ state: "hidden" });
    assert.equal(await p.locator(".error").count(), 0);
  };
  const data = await save();
  assert.equal(data.parts.at(-1).motion.actions[0].after, 1);
  await click("Remove block");
  await load(data);
  assert.deepEqual(await save(), data);
  data.version = 2;
  for (const a of data.parts) {
    delete a.motion;
    if (a.k === 2) a.d.acc = a.d.dec = 200;
  }
  await load(data);
  assert.equal((await save()).parts[3].d.acc, 2500);
  assert.deepEqual(errors, []);
  console.log("Phase 3 PASS");
} finally {
  await browser.close();
}
