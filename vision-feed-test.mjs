import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import * as T from "three";
import initOcct from "occt-import-js";
import { createServer } from "vite";

const dev = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true, include: [] },
  cacheDir: "node_modules/.vite-test",
  server: { middlewareMode: true, watch: null, hmr: false },
  appType: "custom",
});
try {
  const { compile, sample, worldOf } = await dev.ssrLoadModule("/motion.ts");
  const { stepInspection, multiInspection } =
    await dev.ssrLoadModule("/visionSample.ts");
  const {
    latestExposures,
    mounts,
    opticalCamera,
    opticalView,
    photograph,
    result,
  } = await dev.ssrLoadModule("/visionLogic.ts");
  const { make } = await dev.ssrLoadModule("/model.tsx");
  const near = (a, b) => assert(Math.abs(a - b) < 1e-5, a + " vs " + b);
  const grid = compile(multiInspection());
  assert.deepEqual(
    grid.reports.map((r) => [r.camera, r.shot?.item, r.ng]),
    [
      [3, 2, false],
      [4, 2, false],
      [5, 2, true],
      [6, 2, false],
    ],
  );
  const [first, second, third, fourth] = grid.reports;
  assert.equal(latestExposures(grid.reports, grid.duration).size, 4);
  assert.equal(latestExposures(grid.reports, third.begin).size, 2);
  assert.equal(latestExposures(grid.reports, -1).size, 0);
  const later = { ...fourth, camera: first.camera };
  const sequence = [first, second, later];
  assert.equal(latestExposures(sequence, later.begin).get(3), first);
  assert.equal(latestExposures(sequence, later.capture).get(3), later);
  assert.equal(latestExposures(sequence, later.end).get(4), second);
  // World transforms are applied before the lens transform. Image X is right
  // and positive image Y goes down, including when the camera rides a slide.
  const slide = make(2, 8, 30, 500, -220);
  slide.rot = [0.2, 0.7, 0.1];
  const sensor = make(16, 9, 80, 40, -20, 8);
  sensor.moving = true;
  sensor.rot = [0.6, -1.4, 0.5];
  const scene = [slide, sensor];
  for (const [mount, angles] of mounts.entries()) {
    sensor.d.mount = mount;
    for (const [w, h, wd, lens] of [
      [180, 130, 240, 0],
      [35, 70, 161, 0],
      [180, 130, 240, 1],
      [35, 70, 161, 1],
    ]) {
      Object.assign(sensor.d, { wd, fovW: w, fovH: h, lens });
      const view = opticalView(scene, sensor, worldOf);
      const camera = opticalCamera(sensor.d);
      for (const [x, y] of [
        [0, 0],
        [-1, -1],
        [1, 1],
        [-1, 1],
        [0.5, 0.25],
      ]) {
        const point = new T.Vector3((x * w) / 2, -wd, (y * h) / 2)
          .applyEuler(new T.Euler(...angles))
          .applyMatrix4(worldOf(scene, sensor))
          .applyMatrix4(view)
          .project(camera);
        near(point.x, x);
        near(point.y, -y);
        assert(point.z < 1 && point.z > -1);
      }
    }
  }
  // Match the normalized inspection overlay against the rendered front
  // corners at, before and beyond WD, including both tolerance limits.
  const cam = make(16, 1, 0, 300, 0);
  const part = make(6, 2, 20, 0, -10);
  const pair = [cam, part];
  const take = () => photograph(pair, cam, worldOf);
  for (const lens of [0, 1]) {
    cam.d.lens = lens;
    const camera = opticalCamera(cam.d);
    const view = opticalView(pair, cam, worldOf);
    for (const z of [180, 225, 240, 255, 300]) {
      part.pos[1] = 300 - z - part.d.height;
      const shot = take();
      const scale = lens === 1 ? 1 : 240 / z;
      near(shot.distance, z);
      near(shot.w, (90 / 180) * scale);
      near(shot.h, (70 / 130) * scale);
      assert(shot.inside);
      assert.equal(shot.focused, Math.abs(z - 240) <= 15);
      assert.equal(result(shot, "auto"), shot.focused);
      for (const sign of [-1, 1]) {
        const point = new T.Vector3(20 + sign * 45, 300 - z, -10 + sign * 35)
          .applyMatrix4(view)
          .project(camera);
        near(point.x, 2 * shot.cx + sign * shot.w);
        near(point.y, -(2 * shot.cy + sign * shot.h));
      }
    }
    // Right and lower edges exactly on the WD rectangle.
    part.pos = [45, 0, 30];
    assert(result(take(), "auto"));
    part.pos[1] = 10;
    assert.equal(result(take(), "auto"), lens === 1);
    part.pos = [46, -10, 30];
    assert.equal(result(take(), "auto"), lens === 0);
    part.pos = [0, 0, 31];
    assert.equal(take().inside, false);
    part.pos = [140, 0, 0];
    assert.equal(take(), undefined);
    part.pos = [20, 0, -10];
  }
  const local = new URL("./samples/example.STEP", import.meta.url);
  const demo = stepInspection(),
    tele = stepInspection();
  tele.find((p) => p.k === 16).d.lens = 1;
  const cases = [demo, tele];
  if (existsSync(local)) {
    const raw = await readFile(local);
    const model = (await initOcct()).ReadStepFile(raw, null);
    assert(model.success);
    assert.equal(model.meshes.length, 1);
    const mesh = model.meshes[0],
      geo = new T.BufferGeometry();
    geo.setAttribute(
      "position",
      new T.Float32BufferAttribute(mesh.attributes.position.array, 3),
    );
    geo.setIndex(mesh.index.array);
    geo.center();
    geo.computeBoundingBox();
    cases.push(
      stepInspection(
        {
          data: raw.toString("base64"),
          kind: "step",
          geo,
        },
        "example",
      ),
    );
  }
  for (const parts of cases) {
    const geo = parts.find((p) => p.asset).asset.geo;
    const c = compile(parts),
      frame = (t) => sample(parts, c.blocks, t, c.paths, false, c.reports);
    assert.deepEqual(
      c.reports.map((r) => r.source),
      [2, 5, 6],
    );
    assert(c.reports.every((r) => !r.ng));
    near(c.duration, 3.8);
    near(c.reports[0].capture, 0.1);
    const check = (r, index) => {
      const image = frame(r.capture);
      const cam = image.find((p) => p.k === 16),
        item = image.find((p) => p.id === r.source);
      const view = opticalView(image, cam, worldOf);
      assert.deepEqual(photograph(image, cam, worldOf), r.shot);
      const relative = view.multiply(worldOf(image, item));
      const origin = new T.Vector3().setFromMatrixPosition(relative);
      near(origin.x, 0);
      near(r.capture, 0.1 + 1.3 * index);
      const physical = new T.Mesh(
        geo,
        new T.MeshBasicMaterial({ side: T.DoubleSide }),
      );
      physical.matrixAutoUpdate = false;
      physical.matrixWorld.copy(relative);
      const camera = opticalCamera(cam.d);
      const hits = (x) => {
        const ray = new T.Raycaster();
        ray.setFromCamera(new T.Vector2((2 * x) / cam.d.fovW, 0), camera);
        return ray.intersectObject(physical).length;
      };
      assert(
        [-12, -6, 0, 6, 12].some((x) => hits(x) > 0),
        "the lens sees the actual mesh",
      );
      assert.equal(hits(30), 0);
      physical.material.dispose();
    };
    c.reports.forEach(check);
    const live = frame(c.duration);
    assert.equal(
      photograph(
        live,
        live.find((p) => p.k === 16),
        worldOf,
      ),
      undefined,
    );
    check(c.reports[0], 0);
    const sensor = parts.find((p) => p.k === 16);
    const lens = sensor.d.lens;
    if (parts === demo || parts === tele) {
      for (const offset of [-30, 30]) {
        const moved = parts.map((p) =>
          p === sensor ? { ...p, pos: [0, p.pos[1] + offset, 0] } : p,
        );
        const r = compile(moved).reports[0];
        near(r.capture, 0.1);
        near(r.shot.distance, 132 + offset);
        near(r.shot.w, (40 / 64) * (lens === 1 ? 1 : 132 / (132 + offset)));
        assert(r.shot.inside && !r.shot.focused && r.ng);
      }
    }
    console.log(
      "PASS camera sample",
      lens === 1 ? "Telecentric" : "CCTV",
      parts.find((p) => p.asset).name,
      c.reports.map((r) => [r.source, r.capture, r.ng]),
    );
    geo.dispose();
  }
  console.log(
    "PASS 6A.3 · CCTV and Telecentric, focus, edges, all 6 mounts, moving parent, FOV, mesh projection, live vs frozen frame, rewind",
  );
} finally {
  await dev.close();
}
