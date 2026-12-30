import assert from "node:assert/strict";
import { createServer } from "vite";
const dev = await createServer({
  configFile: false,
  server: { middlewareMode: true, watch: null, hmr: false, ws: false },
  optimizeDeps: { noDiscovery: true },
  appType: "custom",
});
try {
  const { appendSnapshot } = await dev.ssrLoadModule("/history.ts");
  const state = (...parts) => ({ parts });
  const empty = state();
  let history = [empty];
  for (let id = 1; id <= 100; id++)
    history = appendSnapshot(history, history.length - 1, state({ id }));
  assert.equal(history.length, 51);
  assert.equal(history[0].parts[0].id, 50);
  const branched = appendSnapshot(history, 2, empty);
  assert.deepEqual(branched, [...history.slice(0, 3), empty]);
  const asset = (data) => ({
    data,
    geo: {
      attributes: { position: { array: new Float32Array(6) } },
      userData: {},
    },
  });
  const a = asset("aaaa"),
    b = asset("bbbb");
  const old = state({ asset: b });
  const shared = state({ asset: a }, { housing: { asset: a } });
  const again = state({ asset: a });
  assert.deepEqual(appendSnapshot([old, shared, again], 2, empty, 50, 28), [
    shared,
    again,
    empty,
  ]);
  assert.deepEqual(appendSnapshot([old, shared], 1, again, 50, 0), [
    shared,
    again,
  ]);
  assert.deepEqual(appendSnapshot([old], 0, empty, 50, 27), [empty]);
  const split = state({ asset: a }, { asset: asset("aaaa") });
  assert.equal(appendSnapshot([split], 0, empty, 50, 52).length, 2);
  assert.equal(appendSnapshot([split], 0, empty, 50, 51).length, 1);
  console.log(
    "PASS undo limits, branching, shared CAD, housing and split geometries",
  );
} finally {
  await dev.close();
}
