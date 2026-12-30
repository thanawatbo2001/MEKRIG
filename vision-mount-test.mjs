import assert from "node:assert/strict";
import { Color, Matrix4, ShaderLib, Vector4 } from "three";
import { createServer } from "vite";

const dev = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true, include: [] },
  cacheDir: "node_modules/.vite-test",
  server: { middlewareMode: true, watch: null, hmr: false },
  appType: "custom",
});
try {
  const { make } = await dev.ssrLoadModule("/model.tsx");
  const { compile, detachChild, sample, worldOf } =
    await dev.ssrLoadModule("/motion.ts");
  const { lensView, mounts } = await dev.ssrLoadModule("/visionLogic.ts");
  const { lightInspection, mountedInspection, lightingInspection } =
    await dev.ssrLoadModule("/visionSample.ts");
  const { readProject } = await dev.ssrLoadModule("/cad.ts");
  const { alignLights, canMount, lightsOn, mountWarnings, suggestedDistance } =
    await dev.ssrLoadModule("/lightMount.ts");
  const sameMatrix = (a, b) =>
    a.elements.forEach((v, i) => assert(Math.abs(v - b.elements[i]) < 1e-7));
  const sensor = (parts) => parts.find((p) => p.id === 3);
  const demo = mountedInspection();
  const cam = sensor(demo);
  const group = lightsOn(demo, cam);
  const [coax, ring] = group;
  assert.deepEqual(
    group.map((p) => [p.id, p.lightDistance]),
    [
      [8, 86],
      [7, 110],
    ],
  );
  assert.deepEqual(compile(demo).reports, compile(lightInspection()).reports);
  for (const light of group)
    assert.deepEqual(mountWarnings(cam, light, group), []);
  assert.equal(suggestedDistance(demo, ring, cam), 112);
  assert.equal(suggestedDistance(demo, coax, cam), 85);
  const warned = (light, d, text) =>
    mountWarnings(cam, { ...light, lightDistance: d }, group).some((s) =>
      s.includes(text),
    );
  assert(warned(ring, 90, "overlap"));
  assert(warned(coax, 75, "behind lens"));
  assert(warned(ring, 132, "beyond WD"));
  const tele = { ...cam, d: { ...cam.d, lens: 1, fovW: 75 } };
  assert(mountWarnings(tele, ring, group).some((s) => s.includes("FOV")));
  assert.deepEqual(
    mountWarnings({ ...tele, d: { ...tele.d, lens: 0 } }, ring, group),
    [],
  );
  const adjusted = alignLights([cam, coax, { ...ring, lightDistance: 114.25 }]);
  assert.deepEqual(adjusted[1], coax);
  assert.deepEqual(adjusted[2].pos, [0, -114.25, 0]);

  // The lens frame follows both the camera rotation and its moving stage.
  const slide = {
    ...make(2, 10, 30, 200, -20),
    rot: [0.2, 0.4, 0.1],
    fixed: true,
    motion: {
      actions: [{ id: 1, start: 0, after: 0, op: "Move", value: 320 }],
    },
  };
  const camera = {
    ...make(16, 3, 31, 9, 18, 10),
    rot: [0.4, 0.3, -0.7],
    moving: true,
  };
  for (const mount of mounts.keys()) {
    camera.d.mount = mount;
    const parts = alignLights([slide, camera, ring, coax]);
    const c = compile(parts);
    assert(c.duration > 0);
    const positions = new Set();
    for (const t of [0, c.duration / 2, c.duration]) {
      const scene = sample(parts, c.blocks, t, c.paths, false, c.reports);
      const view = lensView(scene, sensor(scene), worldOf);
      positions.add(worldOf(scene, sensor(scene)).elements[12]);
      for (const light of lightsOn(scene, sensor(scene))) {
        const world = worldOf(scene, light);
        sameMatrix(
          view.clone().multiply(world),
          new Matrix4().makeTranslation(0, -light.lightDistance, 0),
        );
        const detached = detachChild(scene, light);
        assert.equal(detached.parent, 0);
        assert.equal(detached.lightDistance, undefined);
        sameMatrix(worldOf([detached], detached), world);
      }
    }
    assert.equal(positions.size, 3);
  }

  const open = async (parts) =>
    (
      await readProject(
        new Blob([
          JSON.stringify({ version: 3, title: "test", parts, assets: [] }),
        ]),
      )
    ).parts;
  const other = make(16, 9);
  other.d.mount = 2;
  const loose = make(17, 11, 8, 9, 12, camera.id);
  loose.rot = [0.1, 0.2, 0.3];
  const saved = await open([
    slide,
    camera,
    other,
    loose,
    coax,
    { ...ring, parent: 9 },
  ]);
  assert.deepEqual(saved[3].pos, loose.pos);
  assert.deepEqual(saved[3].rot, loose.rot);
  assert.deepEqual(
    lightsOn(saved, camera).map((a) => a.id),
    [8],
  );
  sameMatrix(
    lensView(saved, other, worldOf).multiply(worldOf(saved, saved[5])),
    new Matrix4().makeTranslation(0, -110, 0),
  );
  assert(!canMount([ring, camera], ring, { ...camera, parent: ring.id }));
  assert(!canMount([ring, other], { ...ring, mates: [{ off: false }] }, other));
  assert(canMount([ring, other], { ...ring, mates: [{ off: true }] }, other));
  for (const change of [
    { lightDistance: -1 },
    { lightDistance: null },
    { lightDistance: "86" },
    { fixed: true },
    { moving: true },
    { parent: 10 },
    { k: 6, d: make(6, 7).d },
  ]) {
    await assert.rejects(
      open([slide, camera, { ...ring, ...change }]),
      /Invalid light mount/,
    );
  }
  console.log(
    "PASS camera mounts: 6 directions, motion, detach, distances, warnings, reports and project import",
  );

  const { lampField, writeLamp } = await dev.ssrLoadModule("/illumination.ts");
  const lit = lightingInspection();
  const emitters = lightsOn(lit, sensor(lit));
  const [axial, annulus] = emitters;
  const dark = lit.map((p) =>
    p.lightOutput
      ? { ...p, lightOutput: { ...p.lightOutput, enabled: false } }
      : p,
  );
  assert.deepEqual(compile(dark).reports, compile(lit).reports);
  assert.deepEqual(
    compile(lit).reports.map((r) => [r.source, r.ng]),
    [
      [2, false],
      [5, false],
      [6, false],
    ],
  );
  assert.deepEqual(lightsOn(lit, { ...cam, id: 999 }), []);
  const cameraOnly = { ...sensor(lit), motion: undefined };
  const copy = await open([cameraOnly, ...emitters]);
  assert.deepEqual(
    copy.slice(1).map((p) => p.lightOutput),
    emitters.map((p) => p.lightOutput),
  );
  assert.deepEqual(detachChild(lit, annulus).lightOutput, annulus.lightOutput);
  for (const value of [
    null,
    { color: "red" },
    { power: 101 },
    { enabled: 1 },
    { power: -1 },
    { power: "75" },
  ]) {
    const invalid = {
      ...annulus,
      lightOutput: value && { ...annulus.lightOutput, ...value },
    };
    await assert.rejects(open([cameraOnly, invalid]), /Invalid light output/);
    assert.throws(() => compile([cameraOnly, invalid]), /Invalid light output/);
  }
  const shape = new Vector4(),
    gain = new Color();
  writeLamp(coax, shape, gain);
  assert.deepEqual(shape.toArray(), [36, 36, 86, 0]);
  assert(gain.r > 0 && gain.r === gain.b); // 6A.4.2 default
  writeLamp({ ...annulus, size: [2, 1, 0.5] }, shape, gain);
  assert.deepEqual(shape.toArray(), [96, 24, 110, 20 / 48]);
  assert(gain.b > gain.r);
  const original = gain.b;
  writeLamp(
    { ...annulus, lightOutput: { ...annulus.lightOutput, power: 42.5 } },
    shape,
    gain,
  );
  assert.equal(gain.b, original / 2);
  for (const hd of [false, true]) {
    const field = lampField(2, hd);
    field.update(emitters);
    const shader = {
      uniforms: {},
      fragmentShader: ShaderLib.standard.fragmentShader,
    };
    field.onBeforeCompile(shader);
    assert.match(shader.fragmentShader, /RE_Direct\(directLight/);
    const { lampFlux, lampShape } = shader.uniforms;
    assert(lampFlux.value[0].r > lampFlux.value[0].b);
    assert.equal(lampFlux.value[1].b, original);
    field.update([
      axial,
      {
        ...annulus,
        lightDistance: 105,
        lightOutput: { ...annulus.lightOutput, enabled: false },
      },
    ]);
    assert.equal(lampShape.value[1].z, 105);
    assert.deepEqual(lampFlux.value[1].toArray(), [0, 0, 0]);
    assert(lampFlux.value[0].r > 0);
  }
  console.log(
    "PASS 6A.4.3 · mounted emitters, independent output, optics, JSON and unchanged Auto",
  );
} finally {
  await dev.close();
}
