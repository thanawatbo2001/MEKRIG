import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const b = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 960 } });
  p.setDefaultTimeout(5000);
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  await p.goto("http://127.0.0.1:5173/?demo=feed");
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  await click("EN");
  const values = await p.evaluate(async () => {
    const { make, feederDemo } = await import("/model.tsx"),
      { compile, sample } = await import("/motion.ts"),
      { home, forward, inverse } = await import("/robot.ts");
    const robots = [];
    for (let k = 10; k <= 14; k++) {
      const robot = make(k, 1),
        q = home(robot),
        pos = forward(robot, q).pos,
        q2 = inverse(robot, pos);
      robots.push({ k, pos, q2 });
      if (!q2 || inverse(robot, [10000, 0, 0]))
        throw Error("IK " + k + JSON.stringify({ pos, q2 }));
      const shifted = q.slice();
      shifted[0] += 10;
      robot.setup = {
        points: [
          { j: shifted, pos: forward(robot, shifted).pos },
          { j: q, pos },
        ],
      };
      robot.motion = {
        actions: [
          { id: 1, op: "MoveJ", point: 0, start: 0, value: 1, after: 0 },
          { id: 2, op: "MoveL", point: 1, start: 0, value: 1, after: 1 },
        ],
      };
      const c = compile([robot]);
      if (
        !c.duration ||
        !sample([robot], c.blocks, c.blocks[0].end + c.blocks[1].end * 0.001)[0]
          .tool
      )
        throw Error("Move " + k);
    }
    const parts = feederDemo(),
      plan = compile(parts),
      items = sample(parts, plan.blocks, plan.duration).filter(
        (p) => p.batch !== undefined,
      );
    parts[1].motion.actions.push(
      { id: 3, op: "Release", start: 0, value: 1, after: 2 },
      { id: 4, op: "Feed", start: 0, value: 80, after: 3 },
    );
    const release = compile(parts);
    const end = sample(parts, release.blocks, release.duration).filter(
      (a) => a.batch !== undefined,
    );
    if (end[0].pos[0] <= 220 || end[1].pos[0] !== 202 || end[2].pos[0] !== 166)
      throw Error("gate");
    return { robots, x: items.map((a) => a.pos[0]), signals: plan.signals };
  });
  console.log(values);
  assert(values.x.every((x, i) => !i || values.x[i - 1] - x >= 35.9));
  assert(values.signals.length);
  await click("▶ Play");
  await click("Ⅱ Pause");
  await click("Flowchart");
  const nodes = p.locator(".graph button");
  await nodes.first().locator("strong").click();
  await nodes.last().click();
  assert.notEqual(await p.getByLabel("Start after").inputValue(), "0");
  await click("Timing Chart");
  await click("■ Stop");
  await click("Engineering");
  assert(!(await p.locator(".library").isVisible()));
  await click("Presentation");
  await p.locator(".library input[type=search]").fill("SCARA");
  await click("SCARA Robot");
  await click("＋ Teach P1");
  await p.locator(".jog button").nth(1).click();
  await click("＋ Teach P2");
  await p.locator(".addCommand").last().click();
  await p.getByLabel("Action", { exact: true }).selectOption("MoveJ");
  await p.getByLabel("Teach point").selectOption("1");
  await click("Done");
  const path =
    "node_modules/occt-import-js/test/testfiles/cax-if/as1-oc-214.stp";
  await p.locator("input[type=file]").first().setInputFiles(path);
  await p.getByText(/Split STEP/).click({ timeout: 20000 });
  await p.getByText("CAD joint", { exact: true }).click();
  await p
    .locator("details.spec")
    .filter({ hasText: "CAD joint" })
    .locator("select")
    .first()
    .selectOption("10");
  const save = async () => {
    const wait = p.waitForEvent("download");
    await click("Export Project");
    return JSON.parse(await readFile(await (await wait).path()));
  };
  const data = await save();
  assert.equal(data.parts.find((p) => p.piece === 0).rig.robot, 10);
  const angle = await p.evaluate(async () => {
    const { applyRig } = await import("/motion.ts"),
      { make } = await import("/model.tsx");
    const a = make(7, 1),
      b = make(11, 2);
    a.rig = { robot: 2, joint: 0, pivot: [0, 0, 0], axis: 1 };
    b.setup = { j: [45, 80, 100, 0] };
    return applyRig([a, b])[0].rot[1];
  });
  assert(Math.abs(angle - Math.PI / 4) < 0.0001);
  console.log("meshes", data.parts.filter((a) => a.piece !== undefined).length);
  assert(data.assets.length === 1 && data.parts.some((p) => p.piece === 1));
  await p
    .locator("input[type=file]")
    .last()
    .setInputFiles({
      name: "test.json",
      buffer: Buffer.from(JSON.stringify(data)),
      mimeType: "application/json",
    });
  await p.locator(".veil").waitFor({ state: "hidden", timeout: 20000 });
  assert.equal(await p.locator(".error").count(), 0);
  assert.deepEqual(await save(), data);
  assert.deepEqual(errors, []);
  console.log("Phase 3.6 PASS");
} finally {
  await b.close();
}
