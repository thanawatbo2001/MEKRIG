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
  const { sortingProgress } = await dev.ssrLoadModule("/production.ts");
  const { make, cellDemo } = await dev.ssrLoadModule("/model.tsx");
  const { compile, sample, worldOf } = await dev.ssrLoadModule("/motion.ts");
  const { inverse } = await dev.ssrLoadModule("/robot.ts");
  const { stationAngle } = await dev.ssrLoadModule("/indexTable.ts");
  const { pocketRows } = await dev.ssrLoadModule("/pockets.ts");
  const { sequenceStatus } = await dev.ssrLoadModule("/sequenceStatus.ts");
  const { projectBlob, readProject } = await dev.ssrLoadModule("/cad.ts");
  const pick = (id, item, start, table = 1) => ({
    id,
    item,
    op: "Transfer",
    start,
    table,
    station: 1,
    fixedStation: true,
    after: 0,
    value: 1,
  });
  const turn = (id, start) => ({ id, start, after: 0, op: "Index", value: 1 });
  const cell = (clockwise) => {
    const table = make(4, 1),
      robot = make(11, 6, -240, 0, -235),
      tray = make(15, 7, 250, 0, 0),
      feed = make(15, 8, -250, 0, 0);
    robot.d.reach = 610;
    robot.setup = { gripper: 1, j: [-15, 40, 100, 0] };
    feed.d = { length: 106, width: 254, height: 16 };
    tray.d = { length: 125, width: 140, height: 16 };
    const parts = [2, 3, 4, 5].map((i) => {
      const p = make(6, i, -250, 16, (i - 3.5) * 59);
      p.d = { length: 40, width: 40, height: 30, shape: 1 };
      p.name = "Part " + String.fromCharCode(63 + i);
      p.color = ["#ed883b", "#3aa9e8", "#42cc8a", "#9c81eb"][i - 2];
      return p;
    });
    table.indexTable = { clockwise };
    table.motion = { actions: [turn(2, 1), turn(4, 2.5), turn(6, 4)] };
    robot.motion = {
      actions: [
        pick(1, 2, 0),
        pick(3, 3, 1.5),
        pick(5, 4, 3),
        pick(7, 5, 4.5),
        pick(8, 3, 5.5, 7),
      ],
    };
    return [table, ...parts, robot, tray, feed];
  };
  const { itemInspection, tally } = await dev.ssrLoadModule("/visionLogic.ts");
  for (const clockwise of [true, false]) {
    const scene = cell(clockwise);
    const camera = make(16, 9, clockwise ? 108 : -108, 352.5, 0);
    const bin = make(15, 10, 175, 0, 160);
    bin.d = { length: 106, width: 100, height: 16, wall: 35 };
    bin.name = "NG";
    scene[6].name = "OK";
    scene[2].d.height = 55; // B fails focus while A and C pass.
    camera.motion = {
      actions: [2, 4, 6].map((after, i) => ({
        id: 11 + i,
        op: "Inspect",
        after,
        start: 0,
        value: 1,
      })),
    };
    scene.push(camera, bin);
    const actions = scene[5].motion.actions;
    actions.pop();
    actions.push(
      { ...pick(8, 3, 1, 7), after: 6, when: "ok" },
      { ...pick(9, 3, 1, 10), after: 6, when: "ng" },
    );
    const file = projectBlob(
      {
        parts: scene,
        hidden: new Set(),
        covers: new Set(),
        opacity: new Map(),
      },
      "MEKRIG · Vision ST2 → Sort ST3",
    );
    if (clockwise && process.env.VISION_POCKET_FILE)
      await writeFile(process.env.VISION_POCKET_FILE, await file.text());
    const { parts } = await readProject(file);
    const chart = compile(parts);
    const { reports } = chart;
    assert.deepEqual(
      reports.map((r) => [r.shot?.item, r.ng]),
      [
        [2, false],
        [3, true],
        [4, false],
      ],
    );
    assert.deepEqual(tally(reports), { pass: 2, ng: 1 });
    assert.deepEqual(reports[1].next, [9]);
    assert.equal(itemInspection(reports, 3, 5.5).state, "ng");
    assert.equal(itemInspection(reports, 3, 3.2).state, "processing");
    assert.equal(itemInspection(reports, 3, 3).state, "unchecked");
    assert.equal(itemInspection(reports, 5, 5.5).state, "unchecked");
    assert.equal(
      itemInspection([...reports, { ...reports[2], source: 3 }], 3, 5.5).state,
      "ng",
    );
    const states = (chart) =>
      sequenceStatus(parts, chart, (s) => s.split("|")[1])
        .filter((r) => [8, 9].includes(r.block.id))
        .map((r) => r.state);
    assert.deepEqual(states(chart), ["skipped", "scheduled"]);
    const progress = sortingProgress(parts, chart);
    assert.equal(progress.checked(5.5), 3);
    assert.equal(progress.sorted(5.5), 0);
    assert.equal(progress.sorted(6.359), 0);
    assert.equal(progress.sorted(6.361), 1);
    assert.equal(progress.sorted(0), 0);
    assert.equal(progress.total, 1);
    actions.at(-1).item = 5;
    const missing = compile(scene);
    assert.equal(missing.duration, 5.5);
    assert.equal(sortingProgress(scene, missing).total, 0);
    const waiting = sequenceStatus(scene, missing, (s) => s.split("|")[0]);
    assert.match(waiting.find(r => r.block.id === 9).reason, /Part D \(#5\).*ยังไม่มีผลตรวจ/);
    actions.at(-1).item = 3;
    const destination = (chart) => {
      const frame = sample(
        parts,
        chart.blocks,
        chart.duration,
        chart.paths,
        false,
        chart.reports,
      );
      return Math.round(worldOf(frame, frame[2]).elements[12]);
    };
    assert.equal(destination(chart), 175);
    const pass = compile(parts, { 9: "ok" });
    assert.deepEqual(states(pass), ["scheduled", "skipped"]);
    assert.equal(destination(pass), 250);
    const other = make(4, 20, 800);
    other.motion = { actions: [turn(21, 4)] };
    actions.at(-1).after = 21;
    assert.match(
      compile([...scene, other]).blocks.find((b) => b.id === 9).pocketIssue,
      /not on selected table/,
    );
    actions.at(-1).after = 6;
    camera.motion.reject = 7;
    assert.equal(compile(scene).reports[1].tray, undefined);
    camera.motion.actions[1].processingMs = 3000;
    assert.deepEqual(states(compile(scene)), ["waiting", "waiting"]);
    assert.equal(sortingProgress(scene, compile(scene)).total, 0);
    camera.motion.actions.splice(1, 1);
    assert.deepEqual(states(compile(scene)), ["waiting", "waiting"]);
  }
  console.log(
    "PASS ST2 vision → ST3 sort, CW/CCW, rewind, missing/unfinished inspection, overrides and tray priority",
  );
  for (const clockwise of [true, false]) {
    const scene = cell(clockwise);
    const file = projectBlob(
      {
        parts: scene,
        hidden: new Set(),
        covers: new Set(),
        opacity: new Map(),
      },
      "MEKRIG · 4 stations",
    );
    if (clockwise && process.env.POCKET_FILE)
      await writeFile(process.env.POCKET_FILE, await file.text());
    const { parts } = await readProject(file);
    const chart = compile(parts),
      table = parts[0];
    assert.equal(chart.duration, 6.5);
    for (let tick = 0; tick <= 390; tick++) {
      const robot = sample(parts, chart.blocks, tick / 60, chart.paths)[5];
      if (robot.tool)
        assert.ok(inverse(robot, robot.tool), "tool out of reach at " + tick);
    }
    assert.equal(chart.blocks.filter((b) => b.waiting).length, 0);
    assert.deepEqual(
      chart.visits.map((v) => v.pocket),
      [1, 4, 3, 2],
    );
    const at = (t) => {
      const frame = sample(parts, chart.blocks, t, chart.paths);
      const rows = pocketRows(table, frame[0].d.angle, chart.visits, t);
      for (const row of rows)
        for (const id of row.items) {
          const item = frame.find((p) => p.id === id);
          const m = worldOf(frame, item).elements;
          const a = stationAngle(table, row.pocket, frame[0].d.angle);
          assert(
            Math.hypot(m[12] - 108 * Math.cos(a), m[14] + 108 * Math.sin(a)) <
              0.001,
            "world pose " + id + " t=" + t,
          );
        }
      return rows;
    };
    const ids = (t) => at(t).map((r) => r.items[0] ?? 0);
    assert.deepEqual(ids(5.6), [5, 4, 3, 2]); // next robot is approaching item #3
    assert.deepEqual(ids(5.65), [5, 4, 0, 2]);
    assert.deepEqual(ids(6.5), [5, 4, 0, 2]);
    assert.deepEqual(ids(0), [0, 0, 0, 0]);
    assert.deepEqual(ids(1.5), [0, 2, 0, 0]);
    assert(at(1.25).every((r) => r.station === undefined));
    assert.deepEqual(ids(4), [4, 3, 2, 0]);
    assert.deepEqual(ids(5.5), [5, 4, 3, 2]);
    assert.deepEqual(ids(0.8), [0, 0, 0, 0]);
    assert.deepEqual(ids(0.9), [2, 0, 0, 0]);
    assert.deepEqual(compile(parts).visits, chart.visits);
  }
  const collision = cell(true);
  collision[0].motion.actions = [];
  const blocked = compile(collision);
  const statuses = sequenceStatus(collision, blocked, (s) => s.split("|")[1]);
  assert.match(
    statuses.find((r) => r.block.id === 3).reason,
    /Pocket 1 occupied by #2/,
  );
  assert.equal(blocked.visits.length, 1);
  assert.equal(blocked.blocks.find((b) => b.id === 1).waiting, false);
  const custom = cell(false);
  custom[0].d.angle = 45;
  assert.match(
    compile(custom).blocks.find((b) => b.id === 3).pocketIssue,
    /aligned/,
  );
  const moving = cell(true);
  moving[0].motion.actions[0].start = 0.6;
  assert.match(
    compile(moving).blocks.find((b) => b.id === 1).pocketIssue,
    /during placement/,
  );
  const preloaded = cell(true);
  preloaded.push(make(6, 9, 0, 82.5, -108, 1));
  const preload = compile(preloaded);
  assert.equal(preload.visits[0].item, 9);
  assert.match(preload.blocks.find((b) => b.id === 1).pocketIssue, /#9/);
  // Two independent robots unload pocket 1 and load pocket 4 simultaneously.
  const parallel = cell(true);
  const second = make(11, 9);
  second.motion = { actions: [pick(9, 2, 1.5, 7)] };
  parallel.push(second);
  const twin = compile(parallel);
  assert.equal(twin.visits[0].until, 1.5 + 0.14);
  assert.equal(twin.visits[1].item, 3);
  assert.equal(twin.visits[1].pocket, 4);
  second.motion.actions[0].start = 1.2;
  assert.match(
    compile(parallel).blocks.find((b) => b.id === 9).pocketIssue,
    /during pickup/,
  );
  // A second table owns independent pocket IDs, and a released slot is reusable.
  const another = cell(false);
  another.push(make(4, 9, 500));
  another[5].motion.actions.push(pick(10, 3, 6.5, 9), pick(11, 3, 7.5));
  another[5].motion.actions.at(-1).station = 3;
  const reused = compile(another);
  assert.deepEqual(
    reused.visits.slice(-2).map((v) => [v.table, v.pocket, v.item]),
    [
      [9, 1, 3],
      [1, 4, 3],
    ],
  );
  const overlap = cell(true);
  const competing = make(11, 9);
  competing.motion = { actions: [pick(9, 2, 0.2, 7)] };
  overlap.push(competing);
  assert.match(
    compile(overlap).blocks.find((b) => b.id === 9).pocketIssue,
    /already in transfer/,
  );
  preloaded.at(-1).pos[1] = 190;
  assert(!compile(preloaded).visits.some((v) => v.item === 9));
  const auto = compile(cellDemo());
  assert.equal(auto.visits.length, 1);
  assert(Number.isFinite(auto.visits[0].until));
  console.log(
    "PASS four loads, CW/CCW, fixed-station re-pick, seek, release, collision, preloaded, custom, moving, auto and JSON",
  );
} finally {
  await dev.close();
}
