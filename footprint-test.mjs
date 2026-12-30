import assert from "node:assert/strict";
import * as T from "three";
import { createServer } from "vite";
const dev = await createServer({
  configFile: false,
  server: { middlewareMode: true, watch: null, hmr: false },
  optimizeDeps: { noDiscovery: true },
  appType: "custom",
});
try {
  const { measureMachine } = await dev.ssrLoadModule("/Footprint.tsx");
  const cache = new WeakMap(),
    groups = new Map(),
    measure = () => measureMachine(groups, cache);
  assert(measure().isEmpty());
  const root = new T.Group(),
    surface = new T.Group(),
    child = new T.Group(),
    inner = new T.Group();
  groups.set(1, root);
  groups.set(2, child);
  root.add(
    surface,
    child,
    new T.Mesh(new T.BoxGeometry(900, 900, 900), new T.MeshStandardMaterial()),
  );
  surface.add(new T.Mesh(new T.SphereGeometry(500)));
  child.add(inner);
  const work = new T.Mesh(
    new T.BoxGeometry(100, 40, 60),
    new T.MeshStandardMaterial(),
  );
  inner.add(work);
  inner.visible = false;
  assert.deepEqual(measure().getSize(new T.Vector3()).toArray(), [100, 40, 60]);
  child.position.x = 120;
  assert.equal(measure().max.x, 170);
  root.rotation.y = Math.PI / 2;
  child.scale.x = 2;
  assert.deepEqual(
    measure().getSize(new T.Vector3()).toArray().map(Math.round),
    [60, 40, 200],
  );
  work.geometry = new T.BoxGeometry(30, 20, 10);
  assert.deepEqual(
    measure().getSize(new T.Vector3()).toArray().map(Math.round),
    [10, 20, 60],
  );
  console.log(
    "PASS machine dimensions, nested transforms, cache, helpers, hidden parts",
  );
} finally {
  await dev.close();
}
