import assert from "node:assert/strict";
import { createServer } from "vite";
const dev = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true, include: [] },
  cacheDir: "node_modules/.vite-test",
  server: { middlewareMode: true, watch: null, hmr: false },
  appType: "custom",
});
try {
  const { triggerDemo } = await dev.ssrLoadModule("/Vision.tsx");
  const { compile, sample, worldOf } = await dev.ssrLoadModule("/motion.ts");
  const { tally, cameraPhase } = await dev.ssrLoadModule("/visionLogic.ts");
  const near = (a, b) => assert(Math.abs(a - b) < 1e-7, a + " vs " + b);
  const demo = () => {
    const parts = triggerDemo(),
      cam = parts.find((p) => p.k === 16),
      a = cam.motion.actions[0],
      belt = parts.find((p) => p.k === 3),
      run = belt.motion.actions[0];
    const show = (c, t, id) =>
      sample(parts, c.blocks, t, c.paths, false, c.reports).find(
        (p) => p.id === id,
      );
    return { parts, cam, a, belt, run, show };
  };
  const { sortingInspection } = await dev.ssrLoadModule("/visionSample.ts");
  {
    const parts = sortingInspection();
    const [, , cam, robot, good, bad] = parts;
    cam.motion.reject = good.id; // legacy reject must not move a programmed pick
    const [ok, ng] = robot.motion.actions;
    for (const mode of ["auto", "ng"]) {
      const c = compile(parts, { 3: mode });
      const [r] = c.reports;
      const dest = mode === "auto" ? good : bad;
      const route = mode === "auto" ? ok : ng;
      const itemAt = (t) =>
        sample(parts, c.blocks, t, c.paths, false, c.reports)[1];
      assert.equal(cameraPhase(r, 0), "Ready");
      assert.equal(cameraPhase(r, 1), "Busy");
      assert.equal(cameraPhase(r, r.capture), "Busy");
      assert.equal(cameraPhase(r, r.end), "Complete");
      near(r.end, 1.44);
      assert.deepEqual(r.next, [route.id]);
      near(c.duration, 3.24);
      const picks = c.blocks.filter((b) => b.op === "Transfer" && !b.waiting);
      assert.equal(picks.length, 1);
      near(picks[0].begin, r.end);
      assert.equal(itemAt(r.end).pos[2], 0);
      assert(itemAt(2.2).pos[1] > 100);
      const final = sample(
        parts,
        c.blocks,
        c.duration,
        c.paths,
        false,
        c.reports,
      );
      assert.deepEqual(worldOf(final, final[1]).elements.slice(12, 15), [
        dest.pos[0],
        dest.d.height,
        dest.pos[2],
      ]);
      assert.equal(itemAt(0).parent, 1);
      assert.deepEqual(
        compile(JSON.parse(JSON.stringify(parts)), { 3: mode }).reports,
        c.reports,
      );
    }
    cam.motion.actions[0].processingMs = 580;
    ng.start = 0.25;
    robot.motion.actions.push({
      id: 5,
      op: "Wait",
      value: 1,
      start: 0,
      after: ng.id,
    });
    near(compile(parts).duration, 3.5);
    near(compile(parts, { 3: "ng" }).duration, 4.75);
    ng.when = "bad";
    assert.throws(() => compile(parts));
  }
  {
    const { parts, cam } = demo();
    const robot = sortingInspection()[3];
    robot.id = 8;
    const [ok, ng] = robot.motion.actions;
    Object.assign(ok, { item: 7, table: 4 });
    Object.assign(ng, { item: 6, table: 4 });
    parts.push(robot);
    const c = compile(parts);
    assert.deepEqual(
      c.reports.map((r) => r.next),
      [[], [ng.id], [ok.id]],
    );
    const firstPick = c.blocks.find((b) => b.id === ng.id);
    near(firstPick.begin, c.reports[1].end);
    cam.d.processing = 1100;
    const busy = compile(parts);
    assert(busy.missed.some((m) => m.source === 6));
    assert(busy.blocks.find((b) => b.id === ng.id).waiting);
  }
  console.log(
    "PASS 6A.8 · result branches, SCARA, timing, sensor IDs, missed triggers, JSON",
  );
  const ids = (c) => c.reports.map((r) => r.source);
  const expected = [2, 6, 7];
  {
    const { parts, cam, a, show } = demo();
    const c = compile(parts);
    assert.deepEqual(ids(c), expected);
    assert.deepEqual(
      c.reports.map((r) => r.shot.item),
      expected,
    );
    assert.deepEqual(
      c.reports.map((r) => r.ng),
      [false, true, false],
    );
    assert.equal(new Set(c.reports.map((r) => r.key)).size, 3);
    assert.deepEqual(tally(c.reports, true), { pass: 2, ng: 1 });
    assert.deepEqual(tally(c.reports.concat(c.reports), true), {
      pass: 2,
      ng: 1,
    });
    assert.deepEqual(tally([], true), { pass: 0, ng: 0 });
    near(c.duration, 3);
    c.reports.forEach((r, i) => {
      near(r.begin, 0.38 + 0.9 * i);
      near(r.capture, 0.5 + 0.9 * i);
      near(r.end, 0.82 + 0.9 * i);
      assert(c.events.includes(r.capture));
    });
    const reject = c.reports[1].end;
    assert.equal(show(c, reject - 0.001, 6).parent, 1);
    assert.equal(show(c, reject, 6).parent, 0);
    assert.equal(show(c, c.duration, 6).pos[2], 275);
    for (const id of [2, 7]) assert.equal(show(c, c.duration, id).parent, 1);
    assert.equal(show(c, 0.5, 6).parent, 1);
    near(show(c, 0.5, 2).pos[0], 0);
    assert.deepEqual(
      compile(JSON.parse(JSON.stringify(parts))).reports,
      c.reports,
    );
    const forced = compile(
      parts,
      { 3: "ng" },
      {},
      { [c.reports[0].key]: "auto" },
    );
    assert.deepEqual(
      forced.reports.map((r) => r.ng),
      [false, true, true],
    );
    cam.motion.target = 6;
    assert.deepEqual(ids(compile(parts)), [6]);
    cam.motion.target = 0;
    delete a.trigger;
    assert.deepEqual(ids(compile(parts)), expected);
    a.after = -999;
    assert.equal(compile(parts).reports.length, 0);
    a.after = 0;
    a.trigger = { kind: "rise" };
    assert.equal(compile(parts).reports.length, 0);
  }
  {
    const { parts, belt, a, show, cam } = demo();
    a.trigger.stop = true;
    const c = compile(parts);
    assert.deepEqual(ids(c), expected);
    near(c.duration, 4.62);
    assert.equal(c.blocks.find((b) => b.op === "Run").holds.length, 3);
    assert.deepEqual(
      c.reports.map((r) => r.ng),
      [false, true, false],
    );
    for (const r of c.reports) {
      near(r.capture - r.begin, 0.22);
      near(show(c, r.begin, 1).belt, show(c, r.end, 1).belt);
      near(show(c, r.end + 0.05, 1).belt - show(c, r.begin, 1).belt, 10);
      near(show(c, r.capture, r.source).pos[0], -24);
    }
    near(show(c, c.duration, 1).belt, 600);
    cam.d.processing = 323;
    for (const speed of [180, 201, 300, 485, 800, 1500, 3000]) {
      belt.d.speed = speed;
      const changed = compile(parts);
      assert.deepEqual(ids(changed), expected);
      near(changed.duration, 600 / speed + 3 * 0.543);
      assert.equal(changed.missed.length, 0);
    }
  }
  {
    const { parts, belt, a, run, show } = demo();
    a.trigger = { kind: "encoder", belt: 1, distance: 24 };
    for (const speed of [100, 200, 280]) {
      belt.d.speed = speed;
      const c = compile(parts);
      assert.deepEqual(ids(c), expected);
      for (const r of c.reports)
        near(show(c, r.begin, 1).belt - show(c, r.edge, 1).belt, 24);
    }
    belt.d.speed = 200;
    run.value = 80;
    assert.equal(compile(parts).reports.length, 0);
    belt.motion.actions.push({ ...run, start: 1, value: 520, id: 3 });
    const across = compile(parts);
    near(across.reports[0].begin, 1.1);
    a.trigger.stop = true;
    assert.deepEqual(ids(compile(parts)), expected);
    a.trigger.belt = 999;
    assert.equal(compile(parts).reports.length, 0);
  }
  {
    const { parts, a, run } = demo();
    a.trigger.kind = "fall";
    const c = compile(parts);
    assert.deepEqual(ids(c), expected);
    c.reports.forEach((r, i) => near(r.begin, c.signals[i].end));
    run.value = 80;
    assert.equal(compile(parts).reports.length, 0);
    a.trigger.kind = "rise";
    run.after = a.id;
    assert(compile(parts).blocks.every((b) => b.waiting));
  }
  {
    const { parts, a, cam } = demo();
    cam.d.processing = 1050;
    const slow = compile(parts);
    assert.deepEqual(ids(slow), [2, 7]);
    assert.deepEqual(
      slow.missed.map((m) => m.source),
      [6],
    );
    cam.d.processing = 320;
    a.after = 0;
    a.trigger = { kind: "manual" };
    assert.equal(compile(parts).reports.length, 0);
    const manual = compile(parts, {}, { [a.id]: [0.38, 0.39, 1.28] });
    assert.deepEqual(
      manual.reports.map((r) => r.shot.item),
      [2, 6],
    );
    assert.equal(manual.missed.length, 1);
    a.trigger = { kind: "burst", fps: 10, frames: 5 };
    const burst = compile(parts);
    assert.equal(burst.reports.length, 1);
    assert.equal(burst.missed.length, 4);
    a.trigger.fps = 0;
    assert.throws(() => compile(parts));
    a.trigger = { kind: "manual", stop: true };
    assert.throws(() => compile(parts));
  }
  {
    const { parts, a, cam } = demo();
    // A late exposure can see a different piece. Keep the source ID.
    cam.d.delay = 1020;
    const c = compile(parts);
    assert.equal(c.reports[0].source, 2);
    assert.equal(c.reports[0].shot, undefined);
    assert(c.reports[0].ng);
    cam.d.delay = 120;
    a.trigger.stop = true;
    const other = structuredClone(cam);
    other.id = 8;
    other.motion.actions[0].id = 3;
    other.motion.actions[0].start = 0.05;
    const combined = compile([...parts, other]);
    assert.equal(combined.reports.length, 6);
    near(combined.duration, 4.77);
    assert.deepEqual(tally(combined.reports, true), { pass: 2, ng: 1 });
  }
  {
    const { parts } = demo();
    // Two touching workpieces generate a single rising edge.
    parts.find((p) => p.id === 6).pos[0] = -190;
    assert.deepEqual(ids(compile(parts)), [2, 7]);
  }
  console.log(
    "PASS 6A.1 · sensor edges, part IDs, stops, varying speeds, encoder, seek, sorting, KPI, manual, busy, JSON",
  );
} finally {
  await dev.close();
}
