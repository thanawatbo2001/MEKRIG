import assert from "node:assert/strict";
import * as T from "three";
import { createServer } from "vite";
const dev = await createServer({
  configFile: false,
  server: { middlewareMode: true, watch: null, hmr: false, ws: false },
  optimizeDeps: { noDiscovery: true },
  appType: "custom",
});
try {
  const { alternateCamera, workspaceFov } =
    await dev.ssrLoadModule("/projection.ts");
  const size = { width: 1000, height: 720 };
  const target = new T.Vector3(150, 72, -120);
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + " vs " + b);
  const span = (camera, depth) => {
    const center = target
      .clone()
      .addScaledVector(camera.getWorldDirection(new T.Vector3()), depth);
    const right = new T.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    const pixel = (offset) =>
      (center.clone().addScaledVector(right, offset).project(camera).x *
        size.width) /
      2;
    return pixel(50) - pixel(-50);
  };
  for (const eye of [
    [0, 0, 1450],
    [850, 720, 1050],
    [0, 1450, 0.001],
  ]) {
    const p = new T.PerspectiveCamera(
      workspaceFov,
      size.width / size.height,
      1,
      30000,
    );
    p.position.copy(target).add(new T.Vector3(...eye));
    p.lookAt(target);
    p.updateMatrixWorld();
    const ortho = alternateCamera(p, target, size);
    assert.ok(span(p, -300) > span(p, 300));
    near(span(p, 0), span(ortho, 0));
    near(span(ortho, -300), span(ortho, 300));
    const restored = alternateCamera(ortho, target, size);
    near(restored.position.distanceTo(p.position), 0);
    ortho.zoom *= 2;
    ortho.updateProjectionMatrix();
    const zoomed = alternateCamera(ortho, target, size);
    near(span(ortho, 0), span(zoomed, 0));
    near(span(zoomed, 0), 2 * span(p, 0));
  }
  console.log(
    "PASS constant scale at different depths, panned orbit target, round trip, zoom",
  );
} finally {
  await dev.close();
}
