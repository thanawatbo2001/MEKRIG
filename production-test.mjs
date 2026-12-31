import assert from "node:assert/strict";
import { createServer } from "vite";
const dev = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, hmr: false },
  appType: "custom",
});
try {
  const { production } = await dev.ssrLoadModule("/production.ts");
  const { sequenceStatus } = await dev.ssrLoadModule("/sequenceStatus.ts");
  const { compile } = await dev.ssrLoadModule("/motion.ts");
  const { sorter } = await dev.ssrLoadModule("/sorter.ts");
  const { make } = await dev.ssrLoadModule("/model.tsx");
  const run = (parts, chart = compile(parts)) =>
    production(
      chart,
      sequenceStatus(parts, chart, (s) => s),
    );
  const parts = sorter(),
    chart = compile(parts);
  const baseline = run(parts, chart);
  assert.deepEqual(baseline.perCycle, { checked: 3, pass: 2, ng: 1 });
  assert.deepEqual(baseline.hourly, {
    cycles: 199,
    checked: 597,
    pass: 398,
    ng: 199,
  });
  assert.deepEqual(baseline.shift, {
    cycles: 1592,
    checked: 4778,
    pass: 3185,
    ng: 1592,
  });
  const forced = run(parts, compile(parts, { 4: "ng" }));
  assert(forced.forced);
  assert.equal(forced.hourly.pass, 0);
  assert.equal(forced.perCycle.ng, 3);
  const second = { ...chart.reports[0], camera: 42, ng: true };
  assert.deepEqual(
    run(parts, { ...chart, reports: [...chart.reports, second] }).perCycle,
    { checked: 3, pass: 1, ng: 2 },
  );
  assert.equal(
    run(parts, { ...chart, missed: [{ camera: 4, time: 0 }] }).hourly.pass,
    null,
  );
  const unknown = run(parts, {
    ...chart,
    reports: [{ ...second, source: undefined, shot: undefined }],
  });
  assert.equal(unknown.unidentified, 1);
  assert.equal(unknown.hourly.checked, null);
  assert.equal(unknown.perCycle.ng, 0);
  const belt = make(3, 1);
  belt.motion = {
    actions: [
      { id: 1, op: "Run", start: 0, after: 0, value: belt.d.speed * 2 },
    ],
  };
  assert.deepEqual(run([belt]).hourly, {
    cycles: 1800,
    checked: null,
    pass: null,
    ng: null,
  });
  assert.equal(run([]).hourly.cycles, null);
  const gate = make(1, 2);
  gate.motion = {
    actions: [{ id: 2, op: "Extend", start: 0, after: -3, value: 1 }],
  };
  assert.equal(run([belt, gate, make(5, 3)]).hourly.cycles, null);
  console.log(
    "PASS Delta, overrides, deduplication, unknown items, missed captures, no inspection, idle and pending",
  );
} finally {
  await dev.close();
}
