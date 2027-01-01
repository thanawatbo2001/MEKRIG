import assert from "node:assert/strict";
import { createServer } from "vite";
const dev = await createServer({
  configFile: false,
  server: { middlewareMode: true, watch: null, hmr: false, ws: false },
  optimizeDeps: { noDiscovery: true },
  appType: "custom",
});
try {
  const { make } = await dev.ssrLoadModule("/model.tsx");
  const { withoutParts } = await dev.ssrLoadModule("/partEdits.ts");
  const { compile, worldOf } = await dev.ssrLoadModule("/motion.ts");
  const { blank, solve } = await dev.ssrLoadModule("/mates.ts");
  const { projectBlob, readProject } = await dev.ssrLoadModule("/cad.ts");
  const base = make(0, 1, 30, 0, 100);
  base.rot[1] = Math.PI / 2;
  const slide = make(2, 2, 10, 0, 50, 1);
  const item = make(6, 3, 15, 12, 0, 2);
  item.moving = true;
  const robot = make(11, 4);
  robot.motion = {
    actions: [
      {
        id: 1,
        op: "Transfer",
        item: 3,
        table: 5,
        station: 1,
        fixedStation: true,
        after: 0,
        start: 0,
        value: 2,
      },
    ],
  };
  const table = make(4, 5);
  const sensor = make(5, 6);
  const mate = blank();
  mate.a.id = 6;
  mate.b.id = 1;
  sensor.mates = [mate];
  robot.rules = [{ type: "home", source: 2, delay: 0, enabled: true }];
  const original = [base, slide, item, robot, table, sensor];
  const snapshot = structuredClone(original);
  const [kept, arm, eye] = withoutParts(original, new Set([1, 2, 5]));
  assert.deepEqual(original, snapshot);
  assert.equal(kept.parent, 0);
  const next = [kept, arm, eye];
  worldOf(original, item).elements.forEach((v, i) =>
    assert(Math.abs(v - worldOf(next, kept).elements[i]) < 1e-8),
  );
  assert.deepEqual(eye.mates, []);
  assert.equal(arm.motion.actions[0].table, undefined);
  assert.equal(arm.rules[0].enabled, true);
  assert.equal(arm.rules[0].source, 0);
  assert(compile(next).blocks[0].waiting);
  solve(next);
  const { parts } = await readProject(
    projectBlob(
      { parts: next, hidden: new Set(), covers: new Set(), opacity: new Map() },
      "Test",
    ),
  );
  assert.deepEqual(
    parts.map((p) => p.id),
    [3, 4, 6],
  );
  assert.deepEqual(withoutParts(next, new Set([3, 4, 6])), []);
  console.log(
    "PASS nested deletion, pose, mates, interlock, waiting transfer and JSON",
  );
} finally {
  await dev.close();
}
