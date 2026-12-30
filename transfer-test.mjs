import { downloadProject } from "./project-download-helper.mjs";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 940 } });
  p.setDefaultTimeout(6000);
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  await p.goto("http://127.0.0.1:5173/?demo=transfer");
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  await click("EN");
  const result = await p.evaluate(async () => {
    const { compile, sample } = await import("/motion.ts"),
      { transferDemo, make } = await import("/model.tsx");
    const parts = transferDemo(),
      c = compile(parts);
    function at(t) {
      const a = sample(parts, c.blocks, t)[1];
      return [a.pos[0] - 270, a.pos[1], a.pos[2]].map(
        (n) => +n.toFixed(3) || 0,
      );
    }
    const extra = [];
    for (let k = 8; k <= 14; k++) {
      const scene = transferDemo();
      scene[3] = { ...make(k, 4), motion: scene[3].motion };
      if (k < 10) {
        scene[3].motion = {
          actions: [{ op: "Feed", id: 2, start: 0, value: 150, after: 0 }],
        };
      }
      const plan = compile(scene);
      extra.push(
        k < 10
          ? sample(scene, plan.blocks, 1)[3].belt
          : !!sample(scene, plan.blocks, 4.6)[3].tool,
      );
    }
    return [at(3.6), at(4.6), at(5.5), at(c.duration), at(0), extra];
  });
  console.log(result);
  assert.deepEqual(result[0], [60, 60, 0]);
  assert(result[1][1] > 160);
  assert.deepEqual(result[2], [410, 82.5, -108]);
  assert.deepEqual(result[3], [302, 82.5, 0]);
  assert.deepEqual(result[4], [-480, 60, 0]);
  assert.deepEqual(result[5], [100, 100, true, true, true, true, true]);
  await click("▶ Play");
  await click("Ⅱ Pause");
  await p.locator(".block").filter({ hasText: "Pick" }).first().click();
  await p.getByLabel("Station", { exact: true }).selectOption("2");
  await click("Done");
  await click("■ Stop");
  const additions = [
    "Bowl Feeder",
    "Linear Feeder",
    "Pick and Place Unit",
    "SCARA Robot",
    "6-Axis Robot",
    "Delta Robot",
    "Cartesian Robot",
    "Tray",
  ];
  for (const label of additions) await click(label);
  const save = async (cad = false) => JSON.parse(await downloadProject(p, { cad }));
  const json = await save();
  assert.equal(json.parts.length, 4 + additions.length);
  assert.deepEqual(
    json.parts.slice(4).map((p) => p.k),
    [8, 9, 10, 11, 12, 13, 14, 15],
  );
  assert.equal(json.parts[3].motion.actions[0].station, 2);
  await p
    .locator("input[type=file]")
    .last()
    .setInputFiles({
      name: "demo.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(json)),
    });
  await p.locator(".veil").waitFor({ state: "hidden" });
  assert.equal(await p.locator(".error").count(), 0);
  assert.deepEqual(await save(), json);
  assert.deepEqual(errors, []);
  const mates = await p.evaluate(async () => {
    const { blank, solve } = await import("/mates.ts"),
      { compile, sample } = await import("/motion.ts"),
      { make } = await import("/model.tsx");
    return [3, 4].map((k) => {
      const host = make(k, 1),
        item = make(6, 2, 108, 80, 0);
      const m = blank();
      m.a.id = 2;
      m.b.id = 1;
      m.kind = "Lock";
      item.mates = [m];
      host.motion = {
        actions: [
          {
            id: 1,
            op: k === 3 ? "Run" : "Index",
            start: 0,
            value: k === 3 ? 150 : 1,
            after: 0,
          },
        ],
      };
      const parts = solve([host, item]).parts,
        c = compile(parts);
      return sample(parts, c.blocks, c.duration)[1].pos.map(Math.round);
    });
  });
  assert.deepEqual(mates, [
    [258, 80, 0],
    [0, 80, -108],
  ]);
  console.log("Mate and transfer PASS");
} finally {
  await browser.close();
}
