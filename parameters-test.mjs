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
  const { buildBom } = await dev.ssrLoadModule("/bom.ts");
  const { editSpec, visibleField, followsStations } =
    await dev.ssrLoadModule("/parameters.ts");
  const { rate } = await dev.ssrLoadModule("/feed.ts");
  const { create, timing, sample, transferIssue } =
    await dev.ssrLoadModule("/motion.ts");
  const { home, linearJoint } = await dev.ssrLoadModule("/robot.ts");
  const { readProject, projectBlob } = await dev.ssrLoadModule("/cad.ts");
  for (const k of [8, 9]) {
    const p = make(k, 1);
    p.d.speed = 300;
    assert.equal(rate(p), 100);
    const a = create(p, 1, 0);
    assert.equal(
      timing(p, a, 0).duration,
      k === 9 ? 4.4 : (2 * Math.PI * 121) / 100,
    );
    p.feed = { amp: 2 };
    assert.equal(rate(p), 108);
    p.d.speed = 70;
    assert.equal(rate(p), 70);
  }
  for (const [i, pattern] of [
    "LLLR",
    "RRLR",
    "RRRRRR",
    "RRR",
    "LLLR",
  ].entries()) {
    const robot = make(10 + i, 1);
    assert.equal(
      home(robot)
        .map((_, j) => (linearJoint(robot.k, j) ? "L" : "R"))
        .join(""),
      pattern,
    );
  }
  const table = make(4, 1);
  const auto = editSpec(table.d, "stations", 8);
  assert.equal(auto.angle, 45);
  assert(followsStations(auto));
  table.d = editSpec(editSpec(table.d, "angle", 60), "stations", 8);
  assert.deepEqual(table.d, editSpec(auto, "angle", 60));
  assert(!followsStations(table.d));
  const item = make(6, 2, 65, 0, 85);
  item.d.width = 260;
  item.d.length = 100;
  const transfer = { item: item.id, table: table.id, value: 1 };
  assert.equal(transferIssue([table, item], transfer), undefined);
  assert.match(
    transferIssue([table, item], { ...transfer, station: 9 }),
    /สถานี/,
  );
  assert.match(transferIssue([table], transfer), /หยิบ/);
  assert.match(transferIssue([item], transfer), /จุดวาง/);
  assert.match(transferIssue([table, item], { ...transfer, value: 0 }), /เวลา/);
  const sensor = make(5, 3);
  assert.equal(sample([sensor, item], [], 0)[0].sensed, 2);
  for (const shape of [1, 2]) {
    item.d.shape = shape;
    assert(!visibleField(6, item.d, "width"));
    assert.equal(sample([sensor, item], [], 0)[0].sensed, undefined);
    const wide = { ...item, d: { ...item.d, width: 10, length: 180 } };
    assert.equal(sample([sensor, wide], [], 0)[0].sensed, 2);
    const bom = buildBom(
      [item, { ...item, id: 4, d: { ...item.d, width: 10 } }],
      (s) => s.split("|")[1] ?? s,
      true,
    );
    assert.equal(bom.rows.length, 1);
    assert.match(bom.rows[0][3], /Diameter Ø 100 mm/);
    assert.doesNotMatch(bom.rows[0][3], /Width/);
  }
  const snapshot = {
    parts: [table, item],
    hidden: new Set(),
    covers: new Set(),
    opacity: new Map(),
  };
  const { parts } = await readProject(projectBlob(snapshot, "9J.1"));
  assert.deepEqual(
    parts.map((p) => p.d),
    snapshot.parts.map((p) => p.d),
  );
  console.log(
    "PASS feeder timing, robot units, index overrides, cylinder sensor/BOM and project round trip",
  );
} finally {
  await dev.close();
}
