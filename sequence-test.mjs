import assert from "node:assert/strict";
import { createServer } from "vite";
const dev = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, hmr: false },
  appType: "custom",
});
try {
  const { sequenceStatus } = await dev.ssrLoadModule("/sequenceStatus.ts");
  const { compile } = await dev.ssrLoadModule("/motion.ts");
  const { sorter } = await dev.ssrLoadModule("/sorter.ts");
  const { make } = await dev.ssrLoadModule("/model.tsx");
  const en = (s) => s.split("|")[1] ?? s;
  const rows = (parts) => sequenceStatus(parts, compile(parts), en);
  const batch = rows(sorter());
  assert.deepEqual(
    batch.filter((r) => r.state === "skipped").map((r) => r.block.id),
    [13, 18, 22, 24],
  );
  assert(!batch.some((r) => r.state === "waiting"));
  const cylinder = make(1, 9),
    sensor = make(5, 10);
  cylinder.motion = {
    actions: [
      { op: "Extend", id: 2, start: 0, after: -10, value: 1 },
      { op: "Retract", id: 3, start: 1.8, after: 0, value: 1 },
    ],
  };
  const pending = rows([cylinder, sensor]);
  assert.deepEqual(
    pending.map((r) => r.state),
    ["waiting", "scheduled"],
  );
  assert.match(pending[0].reason, /Sensor #10 ON/);
  const camera = make(16, 13);
  const inspect = {
    op: "Inspect",
    start: 0,
    id: 1,
    after: 0,
    value: 1,
    trigger: { kind: "burst", frames: 3, fps: 1 },
  };
  camera.motion = { actions: [inspect] };
  assert.equal(rows([camera])[0].count, 3);
  inspect.trigger = { kind: "manual" };
  assert.match(rows([camera])[0].reason, /manual/);
  inspect.trigger = { kind: "fall" };
  inspect.after = -10;
  assert.match(rows([camera, sensor])[0].reason, /Sensor #10 OFF/);
  console.log(
    "PASS sensor edges, independent actions, manual & burst, unused routes and dependent index",
  );
} finally {
  await dev.close();
}
