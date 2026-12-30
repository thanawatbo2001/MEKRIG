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
  const { inspectionDemo, flashing } = await dev.ssrLoadModule("/Vision.tsx");
  const { compile, sample, create, worldOf } =
    await dev.ssrLoadModule("/motion.ts");
  const { make } = await dev.ssrLoadModule("/model.tsx");
  const { fromPart, withPreset, validate } =
    await dev.ssrLoadModule("/catalog.ts");
  const { photograph, byWorkpiece, tally } =
    await dev.ssrLoadModule("/visionLogic.ts");
  const parts = inspectionDemo(),
    [belt, item, cam, tray] = parts;
  const first = compile(parts),
    r = first.reports[0];
  const show = (chart, t) =>
    sample(parts, chart.blocks, t, chart.paths, false, chart.reports).find(
      (x) => x.id === item.id,
    );
  assert.equal(r.capture, 0.12);
  assert.equal(r.end, 0.44);
  assert.equal(r.ng, false);
  assert.equal(r.shot?.distance, 240);
  assert.equal(first.blocks.find((b) => b.op === "Run").begin, r.end);
  assert(first.events.includes(r.capture));
  assert(flashing(r, 0.13));
  assert(!flashing(r, 0.2));
  assert.equal(first.duration, 2.44);
  assert.equal(show(first, 2.44).pos[0], 300);
  // Two shots on one item. The belt waits for the second result.
  const repeat = inspectionDemo();
  const actions = repeat[2].motion.actions;
  actions.push({ ...actions[0], id: 3, after: 1, processingMs: 80 });
  repeat[0].motion.actions[0].after = 3;
  const multi = compile(repeat);
  assert.equal(multi.reports.length, 2);
  const [one, two] = multi.reports;
  assert.notEqual(one.key, two.key);
  assert.equal(two.begin, one.end);
  assert(Math.abs(two.capture - 0.56) < 1e-8);
  assert(Math.abs(multi.duration - 2.64) < 1e-8);
  assert.deepEqual(tally(multi.reports, true), { pass: 1, ng: 0 });
  const mixed = compile(repeat, {}, {}, { [two.key]: "ng" });
  const group = byWorkpiece(mixed.reports).get(item.id);
  assert.deepEqual(
    group.shots.map((s) => s.ng),
    [false, true],
  );
  assert.equal(group.ng, true);
  assert.deepEqual(tally(mixed.reports, true), { pass: 0, ng: 1 });
  delete actions[1].processingMs;
  assert(Math.abs(compile(repeat).duration - 2.88) < 1e-8);
  const ng = compile(parts, { [cam.id]: "ng" });
  assert.equal(show(ng, 0.43).parent, belt.id);
  assert.deepEqual(show(ng, 2.44).pos, [
    tray.pos[0],
    tray.d.height,
    tray.pos[2],
  ]);
  assert.equal(show(ng, 0.05).parent, belt.id);
  cam.d.fovW = 70;
  assert(compile(parts).reports[0].ng);
  assert(!compile(parts, { [cam.id]: "ok" }).reports[0].ng);
  cam.d.fovW = 180;
  cam.d.wd = 290;
  assert(compile(parts).reports[0].ng);
  cam.d.wd = 240;
  cam.d.mount = 2;
  assert(!photograph(parts, cam, worldOf));
  cam.d.mount = 0;
  cam.d.processing = 1100;
  assert(Math.abs(compile(parts).duration - 3.22) < 1e-8);
  belt.motion.actions[0].after = 0;
  const moving = compile(parts);
  assert.equal(moving.reports[0].ng, false);
  assert.equal(moving.reports[0].shot.cx, 0.1);
  assert.equal(
    photograph(sample(parts, moving.blocks, 1.22), cam, worldOf),
    undefined,
  );
  cam.motion.actions[0].after = -999;
  assert.equal(compile(parts).reports.length, 0);
  cam.motion.actions = [create(cam, 1, 0)];
  assert.equal(cam.motion.actions[0].op, "Inspect");
  const v = validate({ ...fromPart(cam), brand: "Demo", model: "test" });
  assert.deepEqual(withPreset(make(16, 88), v).d, cam.d);
  assert.deepEqual(
    compile(JSON.parse(JSON.stringify(parts))).reports,
    compile(parts).reports,
  );
  const { readProject, packParts } = await dev.ssrLoadModule("/cad.ts");
  const { encodeCSV, decodeCatalog } = await dev.ssrLoadModule("/catalogIO.ts");
  const open = async (version, parts) => {
    const json = JSON.stringify({ version, title: "test", parts, assets: [] });
    return (await readProject(new Blob([json]))).parts;
  };
  const legacy = inspectionDemo();
  delete legacy[2].d.lens;
  for (const version of [2, 3]) {
    const restored = await open(version, legacy);
    assert.equal(restored[2].d.lens, 0);
    assert.deepEqual(compile(restored).reports, first.reports);
  }
  const old = structuredClone(v);
  delete old.specs.lens;
  assert.deepEqual(validate(old), v);
  cam.d.lens = 1;
  const tele = { ...v, specs: { ...v.specs, lens: 1 } };
  assert.deepEqual(withPreset(make(16, 88), tele).d, cam.d);
  assert.deepEqual(decodeCatalog(encodeCSV([tele]), true, String), [tele]);
  const reopened = await open(3, parts);
  assert.deepEqual(reopened[2].d, cam.d);
  assert.deepEqual(compile(reopened).reports, compile(parts).reports);
  for (const lens of [-1, 0.5, 2, null, "1"]) {
    cam.d.lens = lens;
    assert.throws(() => compile(parts));
    assert.throws(() => validate({ ...v, specs: { ...v.specs, lens } }));
  }
  cam.d.lens = 0;
  const {
    lightInspection,
    stepInspection,
    materialInspection,
    lightingInspection,
  } = await dev.ssrLoadModule("/visionSample.ts");
  const { isVisionLight, isTarget, NO_BUILTIN_LIGHT } =
    await dev.ssrLoadModule("/visionLogic.ts");
  const scene = lightInspection();
  const lights = scene.filter((p) => isVisionLight(p.k));
  const chart = compile(scene);
  assert.equal(lights.length, 2);
  assert.equal(scene.find((p) => p.id === 3).d.lighting, NO_BUILTIN_LIGHT);
  assert.deepEqual(chart.reports, compile(stepInspection()).reports);
  const end = sample(
    scene,
    chart.blocks,
    chart.duration,
    chart.paths,
    false,
    chart.reports,
  );
  const copy = await open(3, lights);
  for (const light of lights) {
    assert(!isTarget(light));
    assert.deepEqual(end.find((p) => p.id === light.id).pos, light.pos);
    assert.deepEqual(copy.find((p) => p.id === light.id).d, light.d);
    const preset = validate({
      ...fromPart(light),
      brand: "Demo",
      model: "L" + light.id,
    });
    const [decoded] = decodeCatalog(encodeCSV([preset]), true, String);
    assert.deepEqual(withPreset(make(light.k, 80), decoded).d, light.d);
    assert.throws(() => compile([{ ...light, d: { ...light.d, rim: 0 } }]));
  }
  assert.equal(make(16, 1).d.lighting, 1);
  assert.throws(() =>
    compile([{ ...cam, d: { ...cam.d, lighting: NO_BUILTIN_LIGHT + 1 } }]),
  );
  console.log(
    "PASS 6A.4.1 · independent housings, static poses, timing, JSON and individual presets",
  );
  // Finish is an optical property of an individual part, not of the
  // shared mesh, inspection results, trigger or transfer path.
  const { presetFinish, finishProps } = await dev.ssrLoadModule(
    "/workpieceFinish.ts",
  );
  const { WorkpieceMaterial } = await dev.ssrLoadModule("/model.tsx");
  const materials = materialInspection();
  const original = lightingInspection();
  const coupons = materials.filter((a) => a.k === 7);
  const legacyCAD = original.find((a) => a.k === 7);
  assert.equal(WorkpieceMaterial({ p: legacyCAD }).props.roughness, 0.65);
  assert.equal(
    WorkpieceMaterial({ p: legacyCAD, optical: true }).props.roughness,
    0.39,
  );
  assert.equal(WorkpieceMaterial({ p: make(6, 20) }).props.roughness, 0.44);
  assert.deepEqual(
    coupons.map((p) => p.finish.preset),
    ["metal", "plastic", "matte"],
  );
  assert(
    coupons.every(
      (p) => p.asset === coupons[0].asset && p.color === coupons[0].color,
    ),
  );
  for (const p of coupons) {
    assert.deepEqual(
      WorkpieceMaterial({ p }).props,
      WorkpieceMaterial({ p, optical: true }).props,
    );
  }
  const finish = { ...presetFinish("plastic"), gloss: 0, roughness: 100 };
  assert.equal(finishProps(finish).specularIntensity, 0);
  assert.equal(finishProps(finish).roughness, 1);
  const plain = { ...make(6, 20), finish, color: "#ce4270" };
  for (const version of [2, 3]) {
    assert.equal((await open(version, [make(6, 20)]))[0].finish, undefined);
  }
  assert.equal((await open(3, [plain]))[0].color, plain.color);
  await assert.rejects(
    open(3, [{ ...plain, color: ["#ff1234"] }]),
    /Invalid workpiece color/,
  );
  coupons[0].finish = finish;
  coupons[0].color = "#ce4270";
  const data = packParts(materials);
  assert.equal(data.assets.length, 1);
  const loaded = (
    await readProject(
      new Blob([JSON.stringify({ version: 3, title: "Surfaces", ...data })]),
    )
  ).parts;
  assert.deepEqual(packParts(loaded), data);
  for (const lens of [0, 1]) {
    for (const test of [loaded, original])
      test.find((p) => p.k === 16).d.lens = lens;
    const rendered = compile(loaded),
      baseline = compile(original);
    assert.equal(rendered.duration, baseline.duration);
    assert.deepEqual(rendered.reports, baseline.reports);
    for (const r of rendered.reports) {
      const frozen = sample(
        loaded,
        rendered.blocks,
        r.capture,
        rendered.paths,
        false,
        rendered.reports,
      );
      assert.deepEqual(
        frozen.find((p) => p.id === r.source).finish,
        coupons.find((p) => p.id === r.source).finish,
      );
    }
  }
  for (const invalid of [
    null,
    { ...finish, preset: "unknown" },
    { ...finish, roughness: 101 },
    { ...finish, gloss: "0" },
    { ...finish, gloss: -1 },
  ]) {
    const bad = { ...plain, finish: invalid };
    await assert.rejects(open(3, [bad]), /Invalid surface finish/);
    assert.throws(() => compile([bad]), /Invalid surface finish/);
  }
  await assert.rejects(
    open(3, [{ ...make(16, 20), finish }]),
    /Invalid surface finish/,
  );
  console.log(
    "PASS 6A.5 · individual finishes, legacy shading, JSON, frozen frames and unchanged Auto",
  );
  cam.d.mount = 6;
  assert.throws(() => compile(parts));
  console.log(
    "Vision timing, flash, capture pose, FOV, WD, overrides, rejection, seek, preset, JSON and validation PASS",
  );
} finally {
  await dev.close();
}
