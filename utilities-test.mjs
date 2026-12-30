import assert from "node:assert/strict";
import { createServer } from "vite";
const dev = await createServer({
  configFile: false,
  server: { middlewareMode: true, watch: null, hmr: false },
  optimizeDeps: { noDiscovery: true },
  appType: "custom",
});
try {
  const { compile } = await dev.ssrLoadModule("/motion.ts");
  const { make } = await dev.ssrLoadModule("/model.tsx");
  const { readProject, packParts } = await dev.ssrLoadModule("/cad.ts");
  const { emptyMachine, consumption } =
    await dev.ssrLoadModule("/utilities.ts");
  const near = (x, y) => assert(Math.abs(x - y) < 1e-7, x + " vs " + y);
  const cyl = make(1, 1);
  cyl.d.travel = 0;
  cyl.motion = {
    actions: [
      { id: 1, op: "Extend", after: 0, start: 0, value: 1 },
      { id: 2, op: "Retract", after: 1, start: 0, value: 1 },
    ],
  };
  const parts = [cyl, make(3, 2)];
  const c = compile(parts);
  const spec = emptyMachine();
  spec.rod = 16;
  const extras = emptyMachine();
  const u = { 1: spec, 0: extras };
  const totals = () => consumption(parts, u, c.blocks, c.duration);
  const liters =
    ((((((Math.PI / 4) * (40 ** 2 * 2 - 16 ** 2) * 120) / 1e6) * 7.01325) /
      1.01325) *
      273.15) /
    293.15;
  near(totals().cycle, liters);
  near(totals().air, (60 * liters) / c.duration);
  near(
    consumption(
      parts,
      u,
      [...c.blocks, { ...c.blocks[0], waiting: true }],
      2 * c.duration,
    ).air,
    totals().air / 2,
  );
  assert(consumption(parts, {}, c.blocks, c.duration).unknownRod);
  const motor = {
    name: "Drive",
    kind: "motor",
    value: 750,
    qty: 4,
    unit: "W",
    enabled: true,
    efficiency: 90,
  };
  spec.loads = [
    motor,
    { ...motor, unit: "HP", qty: 1, value: 3 },
    { ...motor, unit: "PS", qty: 1, value: 2 },
  ];
  extras.loads = [
    { ...motor, kind: "electric", qty: 2, value: 15 },
    { ...motor, kind: "air", qty: 1, value: 250 },
  ];
  const shaft = 3 + 3 * 0.74569987158227 + 2 * 0.73549875;
  near(totals().hp, shaft / 0.74569987158227);
  near(totals().kw, shaft / 0.9 + 0.03);
  near(totals().air, (60 * liters) / c.duration + 250);
  delete motor.efficiency;
  assert(totals().missingPower);
  motor.enabled = false;
  assert(!totals().missingPower);
  spec.mode = "summary";
  spec.summary = { kw: 5, hp: 3, air: 100 };
  near(totals().kw, 5.03);
  near(totals().hp, 3);
  near(totals().air, 350);
  spec.enabled = false;
  near(totals().air, 250);
  const load = async (version, utilities) =>
    readProject(
      new Blob([
        JSON.stringify({
          version,
          title: "Demo",
          ...packParts(parts),
          utilities,
        }),
      ]),
    );
  for (const v of [2, 3]) assert.deepEqual((await load(v)).utilities, {});
  assert.deepEqual((await load(3, u)).utilities, u);
  await assert.rejects(load(3, { 99: spec }));
  await assert.rejects(
    load(3, { 1: { ...spec, loads: [{ ...motor, qty: -1 }] } }),
  );
  console.log(
    "PASS air, rod, inactive motion, HP/PS, input, summary, exclusion, v2/v3 and validation",
  );
} finally {
  await dev.close();
}
