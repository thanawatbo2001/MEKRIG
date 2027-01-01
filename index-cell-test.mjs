import assert from "node:assert/strict";
import { createServer } from "vite";
import { writeFile } from "node:fs/promises";
const dev = await createServer({
  configFile: false,
  server: { middlewareMode: true, watch: null, hmr: false, ws: false },
  optimizeDeps: { noDiscovery: true },
  appType: "custom",
});
try {
  const { indexCell, indexCellTitle } =
    await dev.ssrLoadModule("/indexCell.ts");
  const { compile, sample, worldOf } = await dev.ssrLoadModule("/motion.ts");
  const { hasFeederPayload } = await dev.ssrLoadModule("/feed.ts");
  const { inverse } = await dev.ssrLoadModule("/robot.ts");
  const { projectBlob, readProject } = await dev.ssrLoadModule("/cad.ts");
  const { sequenceStatus } = await dev.ssrLoadModule("/sequenceStatus.ts");
  const { production } = await dev.ssrLoadModule("/production.ts");
  const { pocketRows } = await dev.ssrLoadModule("/pockets.ts");
  const file = projectBlob(
    {
      parts: indexCell(),
      hidden: new Set(),
      covers: new Set(),
      opacity: new Map(),
    },
    indexCellTitle,
  );
  const { parts } = await readProject(file);
  const at = (plan, t) =>
    sample(parts, plan.blocks, t, plan.paths, false, plan.reports);
  const pos = (frame, id) =>
    worldOf(
      frame,
      frame.find((p) => p.id === id),
    )
      .elements.slice(12, 15)
      .map((n) => (Math.abs(n) < 0.0005 ? 0 : Math.round(n * 1000) / 1000));
  for (const feeder of [parts[0], parts[2], parts[6]]) {
    assert.ok(hasFeederPayload(parts, feeder));
    assert.equal(hasFeederPayload([feeder], feeder), false);
  }
  const plan = compile(parts);
  const rows = (plan, t) => {
    const table = at(plan, t)[1];
    return pocketRows(parts[1], table.d.angle, plan.visits, t).map(
      (r) => r.items,
    );
  };
  const run = (plan, expected) => {
    assert.deepEqual(
      plan.reports.map((r) => [r.shot?.item, !r.ng]),
      expected.map((ok, i) => [9 + i, ok]),
    );
    const status = sequenceStatus(parts, plan, (s) => s.split("|")[1]);
    const { pending, perCycle } = production(plan, status);
    assert.equal(pending, false);
    const good = expected.filter(Boolean).length;
    assert.deepEqual(perCycle, { checked: 3, pass: good, ng: 3 - good });
    assert.equal(plan.visits.length, 3);
    assert.deepEqual(rows(plan, plan.duration), [[], [], [], []]);
    const final = at(plan, plan.duration);
    let level = 16,
      remaining = good;
    for (let i = 0; i < 3; i++) {
      const id = 9 + i;
      const visit = plan.visits[i];
      assert.equal(visit.item, id);
      assert.deepEqual(rows(plan, visit.from)[0], [id]);
      assert.deepEqual(rows(plan, plan.reports[i].capture)[1], [id]);
      assert.deepEqual(rows(plan, visit.until - 0.001)[2], [id]);
      const routes = plan.blocks.filter(
        (b) => b.item === id && b.when && !b.waiting,
      );
      assert.equal(routes.length, 1);
      assert.deepEqual(plan.reports[i].next, [routes[0].id]);
      assert.deepEqual(pos(at(plan, routes[0].begin), id), [108, 82.5, 0]);
      if (expected[i]) {
        assert.deepEqual(pos(final, id), [245 + 94 * remaining--, 60, 0]);
      } else {
        assert.deepEqual(pos(final, id), [208, level, 166]);
        level += parts.find((p) => p.id === id).d.height;
      }
    }
    assert.ok(level <= parts[7].d.height + parts[7].d.wall);
    assert.equal(
      plan.blocks.filter((b) => b.part === 7 && !b.waiting).length,
      good,
    );
  };
  run(plan, [true, false, true]);
  // The next part advances to the stopper only after the preceding pick.
  for (const b of plan.blocks.filter((b) => b.part === 4)) {
    assert.deepEqual(pos(at(plan, b.begin), b.item), [-219, 153, 0]);
  }
  assert.equal(plan.duration, 16.37);
  assert.deepEqual(rows(plan, 8.4), [[], [10], [9], []]);
  assert.deepEqual(rows(plan, 11.1), [[], [11], [10], []]);
  run(compile(parts, { 5: "ok" }), [true, true, true]);
  run(compile(parts, { 5: "ng" }), [false, false, false]);
  for (let mask = 0; mask < 8; mask++) {
    const ok = [0, 1, 2].map((i) => !!(mask & (1 << i)));
    ok.forEach((pass, i) => {
      parts[8 + i].d.height = pass ? 24 : 40;
    });
    const batch = compile(parts);
    run(batch, ok);
    for (let tick = 0; tick <= batch.duration * 30; tick++) {
      const frame = at(batch, tick / 30);
      for (const p of frame.filter((p) => p.k === 11 && p.tool))
        assert.ok(
          inverse(p, p.tool),
          "out of reach " + p.id + " at " + tick / 30,
        );
    }
  }
  if (process.env.INDEX_CELL_FILE)
    await writeFile(process.env.INDEX_CELL_FILE, await file.text());
  console.log(
    "PASS index cell: JSON, gates, ST1–3, both robots, all 8 outcomes, overrides, KPIs, bin and feed",
  );
} finally {
  await dev.close();
}
