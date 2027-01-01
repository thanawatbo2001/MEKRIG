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
  const { compile, sample } = await dev.ssrLoadModule("/motion.ts");
  const { stationAngle } = await dev.ssrLoadModule("/indexTable.ts");
  const { projectBlob, readProject } = await dev.ssrLoadModule("/cad.ts");
  const near = (a, b) => assert(Math.abs(a - b) < 1e-6, a + " vs " + b);
  for (const clockwise of [undefined, false, true]) {
    const sign = clockwise ? -1 : 1;
    const table = make(4, 1);
    if (clockwise !== undefined)
      table.indexTable = { clockwise, numbers: false, arrow: true };
    table.motion = {
      actions: [{ op: "Index", id: 1, value: 2, start: 0, after: 0 }],
    };
    const item = make(6, 2, 0, 83, -108, 1);
    const snapshot = {
      parts: [table, item],
      hidden: new Set(),
      covers: new Set(),
      opacity: new Map(),
    };
    const { parts } = await readProject(projectBlob(snapshot, "Index"));
    assert.deepEqual(parts[0].indexTable, table.indexTable);
    const chart = compile(parts);
    const at = (t) => sample(parts, chart.blocks, t, chart.paths);
    near(chart.duration, 1);
    for (const t of [1, 0.25, 0.5, 0.75, 0]) {
      const [disk, payload] = at(t);
      near(disk.d.angle, 90 + sign * t * 180);
      const a = ((90 + sign * t * 180) * Math.PI) / 180;
      near(payload.pos[0], 108 * Math.cos(a));
      near(payload.pos[2], -108 * Math.sin(a));
    }
    near(stationAngle(table, 2), Math.PI / 2 + (sign * Math.PI) / 2);
    table.d.angle = 30;
    near(compile([table]).blocks[0].to, sign * 60);
    table.d.angle = 90;
    table.motion.actions[0].value = 1;
    for (const fixedStation of [true, false]) {
      const robot = make(10, 3);
      robot.motion = {
        actions: [
          {
            op: "Transfer",
            id: 2,
            item: 2,
            table: 1,
            station: 2,
            after: 1,
            value: 1,
            start: 0,
            fixedStation,
          },
        ],
      };
      const scene = [table, make(6, 2), robot];
      const plan = compile(scene);
      const result = sample(scene, plan.blocks, plan.duration, plan.paths)[1];
      const a = stationAngle(table, fixedStation ? 2 : 3);
      near(result.pos[0], 108 * Math.cos(a));
      near(result.pos[2], -108 * Math.sin(a));
    }
    table.indexTable = { clockwise: "false" };
    await assert.rejects(() => readProject(projectBlob(snapshot, "invalid")));
  }
  console.log(
    "PASS CW/CCW, legacy, multi-step, custom angle, attached part, fixed station, pocket, JSON",
  );
} finally {
  await dev.close();
}
