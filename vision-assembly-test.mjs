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
  const { cadInspection } = await dev.ssrLoadModule("/visionCadSample.ts");
  const { lightingInspection } = await dev.ssrLoadModule("/visionSample.ts");
  const { packParts, readProject, projectBlob, confirmCadExport } = await dev.ssrLoadModule("/cad.ts");
  const { compile, worldOf } = await dev.ssrLoadModule("/motion.ts");
  const { lensView, mounts, isTarget } =
    await dev.ssrLoadModule("/visionLogic.ts");
  const { housingPose } = await dev.ssrLoadModule("/housing.ts");
  const { lightsOn, alignLights, mountWarnings, bodyDepth } =
    await dev.ssrLoadModule("/lightMount.ts");
  const { saveAssembly, loadAssembly } =
    await dev.ssrLoadModule("/visionAssembly.ts");
  const scene = await cadInspection();
  const cam = scene.find((p) => p.id === 3);
  const [coax, ring] = lightsOn(scene, cam);
  const blob = (doc) => new Blob([JSON.stringify(doc)]);
  const near = (a, b) => assert(Math.abs(a - b) < 1e-4, a + " vs " + b);
  const base = lightingInspection();
  assert.deepEqual(compile(scene).reports, compile(base).reports);
  assert.equal(scene.filter(isTarget).length, 3);
  const encoded = { version: 3, title: "CAD demo", ...packParts(scene) };
  assert.equal(encoded.assets.length, 4);
  const restored = (await readProject(blob(encoded))).parts;
  assert.deepEqual(packParts(restored), packParts(scene));
  assert.equal(packParts([...scene, ...restored]).assets.length, 4);
  assert.deepEqual(
    lightsOn(restored, cam).map((p) => p.housing.name),
    ["Coax-demo.stl", "Ring-demo.stl"],
  );
  for (const p of [coax, ring]) {
    assert(!p.asset);
    near(bodyDepth(p), p.d.height);
    assert.deepEqual(mountWarnings(cam, p, [coax, ring]), []);
  }
  const tilted = {
    ...ring,
    housing: { ...ring.housing, rotation: [90, 0, 0], offset: [3, 2, -5] },
  };
  near(bodyDepth(tilted), 116);
  assert(
    mountWarnings(cam, tilted, [coax, tilted]).some((s) =>
      s.includes("overlap"),
    ),
  );
  const pose = housingPose(tilted.housing);
  near(pose.position.y, 60);
  near(housingPose({ ...tilted.housing, unit: "m" }).size.y, 116000);
  near(bodyDepth(ring), 18);

  // A kit has no conveyor, unrelated CAD or motion references. All emitter
  // settings, including an unlit lamp and local CAD adjustments, survive.
  const changed = {
    ...cam,
    d: { ...cam.d, lens: 1, mount: 3 },
    parent: 1,
    rot: [0.4, 0.2, -1],
    mates: [{}],
  };
  const disabled = {
    ...tilted,
    lightOutput: { ...tilted.lightOutput, enabled: false },
    lightDistance: 127.5,
  };
  const file = saveAssembly(
    [changed, coax, disabled, ...scene.filter(isTarget)],
    changed,
    "ชุดทดสอบ",
  );
  const echo = JSON.parse(await file.text());
  assert.equal(echo.assets.length, 3);
  // Hidden housings and duplicate assets must be counted exactly once.
  const snapshot = {
    parts: [cam, coax, ring, { ...cam, id: 99 }],
    hidden: new Set([cam.id, coax.id, ring.id, 99]),
    opacity: new Map(),
    covers: new Set(),
  };
  const messages = [];
  const en = (s) => s.split("|")[1];
  globalThis.window = { confirm: (text) => { messages.push(text); return false; } };
  try {
    assert(projectBlob(snapshot, "local draft"));
    assert.equal(messages.length, 0);
    assert.equal(projectBlob(snapshot, "project", en), undefined);
    assert.equal(confirmCadExport(echo.assets, en), false);
    assert.equal(messages.length, 2);
    for (const message of messages) {
      assert.match(message, /Files 3 · CAD/);
      assert.match(message, /original CAD files.*hidden parts.*authorized people/s);
    }
    assert(confirmCadExport([], en));
    assert.equal(messages.length, 2);
  } finally {
    delete globalThis.window;
  }
  assert.equal(echo.parts.length, 3);
  assert(!echo.parts.some((p) => p.mates || p.motion || p.fixed));
  assert.equal(echo.parts[0].parent, 0);
  const [newCam, a, b] = await loadAssembly(file, scene, 9);
  assert.deepEqual([newCam.id, a.id, b.id], [9, 10, 11]);
  assert.equal(newCam.name, "ชุดทดสอบ");
  assert.deepEqual(newCam.d, changed.d);
  assert.deepEqual(newCam.rot, changed.rot);
  assert.deepEqual([a.parent, b.parent], [9, 9]);
  assert.deepEqual(b.lightOutput, disabled.lightOutput);
  assert.deepEqual(b.housing.rotation, tilted.housing.rotation);
  assert.deepEqual(b.housing.offset, tilted.housing.offset);
  assert.equal(b.lightDistance, 127.5);
  assert.deepEqual(
    compile([...scene, newCam, a, b]).reports,
    compile(scene).reports,
  );
  for (const mount of mounts.keys()) {
    const test = alignLights([{ ...newCam, d: { ...newCam.d, mount } }, a, b]);
    for (const light of test.slice(1)) {
      const local = lensView(test, test[0], worldOf).multiply(
        worldOf(test, light),
      );
      near(local.elements[13], -light.lightDistance);
    }
  }
  const stock = await loadAssembly(
    saveAssembly(
      base,
      base.find((p) => p.id === 3),
      "standard",
    ),
    [],
    1,
  );
  assert(stock.every((p) => !p.housing));
  await assert.rejects(loadAssembly(file, scene, 1));
  await assert.rejects(loadAssembly(blob(encoded), [], 1));
  await assert.rejects(readProject(file));
  await assert.rejects(
    loadAssembly(blob({ ...echo, parts: echo.parts.slice(0, 1) }), [], 1),
  );
  for (const change of [
    { asset: 9 },
    { asset: -1 },
    { rotation: [0] },
    { unit: "ft" },
    { offset: [0, null, 0] },
    { color: "invalid" },
  ]) {
    const doc = structuredClone(echo);
    Object.assign(doc.parts[0].housing, change);
    await assert.rejects(loadAssembly(blob(doc), [], 1), /Invalid CAD housing/);
  }
  console.log(
    "PASS 6A.4.4 · STL housings, project assets, offsets, 6 axes, portable assemblies, validation and Auto",
  );
} finally {
  await dev.close();
}
