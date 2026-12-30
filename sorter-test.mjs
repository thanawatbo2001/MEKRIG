import assert from "node:assert/strict";
import { createServer } from "vite";
const dev = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, hmr: false },
  appType: "custom",
});
try {
  const { sorter } = await dev.ssrLoadModule("/sorter.ts");
  const { compile, sample, worldOf } = await dev.ssrLoadModule("/motion.ts");
  const { inverse } = await dev.ssrLoadModule("/robot.ts");
  const { projectBlob, readProject } = await dev.ssrLoadModule("/cad.ts");
  const snapshot = {
    parts: sorter(),
    hidden: new Set(),
    covers: new Set(),
    opacity: new Map(),
  };
  const { parts } = await readProject(projectBlob(snapshot, "Delta Sorter"));
  const plan = compile(parts);
  const at = (t) =>
    sample(parts, plan.blocks, t, plan.paths, false, plan.reports);
  assert.deepEqual(
    plan.reports.map((r) => [r.shot.item, r.shot.bottomHole, r.ng]),
    [
      [7, true, false],
      [8, true, false],
      [9, false, true],
    ],
  );
  for (const shot of plan.reports) {
    const frame = at(shot.capture);
    assert.ok(frame[2].gripped);
    assert.ok(Math.abs(frame[2].tool[1] - 243) < 0.01);
  }
  for (let i = 0; i <= plan.duration * 60; i++) {
    const robot = at(i / 60)[2];
    if (robot.tool)
      assert.ok(inverse(robot, robot.tool), "Out of reach at " + i / 60);
  }
  for (const p of at(6).filter((p) => p.k === 0)) {
    assert.deepEqual(p.pos, parts.find((q) => q.id === p.id).pos);
  }
  for (const [time, x] of [
    [3.9, -178],
    [4.6, -142],
  ]) {
    const frame = at(time);
    assert.ok(Math.abs(worldOf(frame, frame[7]).elements[12] - x) < 0.01);
  }
  const end = at(plan.duration);
  assert.equal(end[4].d.angle, 180);
  for (const i of [6, 7]) {
    const [x, y, z] = worldOf(end, end[i]).elements.slice(12, 15);
    assert.ok(
      Math.abs(Math.hypot(x - 231, z + 46) - 108) < 0.01 &&
        Math.abs(y - 82.5) < 0.01,
    );
  }
  assert.deepEqual(worldOf(end, end[8]).elements.slice(12, 15), [26, 32, 151]);
  parts[6].d.shape = 1;
  const changed = compile(parts);
  assert.ok(changed.reports[0].ng);
  assert.ok(changed.blocks.some((b) => b.id === 13 && !b.waiting));
  // Every inspection may be changed independently in the editor.
  for (let mask = 0; mask < 8; mask++) {
    const scene = sorter();
    const ok = [0, 1, 2].map((i) => Boolean(mask & (1 << i)));
    ok.forEach((pass, i) => (scene[i + 6].d.shape = pass ? 2 : 1));
    const batch = compile(scene);
    assert.deepEqual(
      batch.reports.map((r) => !r.ng),
      ok,
    );
    const frameAt = (t) =>
      sample(scene, batch.blocks, t, batch.paths, false, batch.reports);
    for (let tick = 0; tick <= batch.duration * 30; tick++) {
      const robot = frameAt(tick / 30)[2];
      if (robot.tool)
        assert.ok(
          inverse(robot, robot.tool),
          "unreachable " + mask + " at " + tick,
        );
    }
    const final = frameAt(batch.duration);
    const occupied = new Set();
    let rejects = 0;
    ok.forEach((pass, i) => {
      const xyz = worldOf(final, final[i + 6]).elements.slice(12, 15);
      assert.ok(!occupied.has(xyz.map(Math.round).join()), "overlap " + mask);
      occupied.add(xyz.map(Math.round).join());
      if (!pass) assert.deepEqual(xyz, [26, 32 + 24 * rejects++, 151]);
      else {
        const placement = batch.blocks.find(
          (b) => b.item === 7 + i && b.table === 5 && !b.waiting,
        );
        const atRelease = frameAt(placement.end);
        const point = worldOf(atRelease, atRelease[i + 6]).elements.slice(
          12,
          15,
        );
        assert.ok(
          Math.hypot(point[0] - 123, point[1] - 82.5, point[2] + 46) < 0.01,
        );
      }
    });
    assert.equal(final[4].d.angle, 60 * (4 - rejects));
  }
  const scaled = sorter();
  scaled[6].size[1] = 0.75;
  assert.equal(compile(scaled).reports[0].shot.bottomHole, true);
  console.log(
    "Sorter OK: round trip, reach, all 8 routing combinations, scaled bore and bin levels",
  );
} finally {
  await dev.close();
}
