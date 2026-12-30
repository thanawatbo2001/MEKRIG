import assert from "node:assert/strict";
import { solve, blank, types } from "./mates.ts";
import { hit } from "./pick.ts";
import * as T from "three";
const part = (id, pos = [0, 0, 0]) => ({
  id,
  k: 6,
  parent: 0,
  pos,
  rot: [0, 0, 0],
  size: [1, 1, 1],
  d: {},
});
const ref = (id, n = [0, 1, 0], p = [0, 0, 0]) => ({ id, p, n, label: "ref" });
const near = (a, b) => assert(Math.abs(a - b) < 0.0001, a + " != " + b);
const make = (kind, o = {}) => ({
  ...blank(),
  kind,
  a: ref(1),
  b: ref(2),
  ...o,
});
function run(ms, A = part(1, [10, 20, 30]), B = part(2), C = part(3)) {
  return solve([{ ...A, mates: ms }, B, C]);
}
const X = [1, 0, 0],
  Y = [0, 1, 0],
  Z = [0, 0, 1],
  down = [0, -1, 0];
for (const kind of types) {
  const m = make(kind, { a: ref(1, down), value: 4, max: 12 });
  if (kind === "Width") {
    m.c = ref(1, Y, [0, 10, 0]);
    m.d = ref(2, down, [0, 30, 0]);
  }
  if (kind === "Symmetric") m.c = ref(3);
  const r = run([m]),
    a = r.parts[0];
  const dof = r.dof.get(1);
  console.log(
    kind,
    a.pos.map((x) => +x.toFixed(3)),
    dof,
  );
  assert(a.pos.every(Number.isFinite));
  assert.equal(
    JSON.stringify(solve(JSON.parse(JSON.stringify(r.parts))).parts),
    JSON.stringify(r.parts),
  );
  if (kind === "Coincident") {
    near(a.pos[1], 0);
    near(dof, 3);
  }
  if (kind === "Distance") near(a.pos[1], 4);
  if (kind === "Width") near(a.pos[1], 10);
  if (kind === "Hinge") near(dof, 1);
  if (kind === "Concentric") near(dof, 2);
  if (kind === "Slider") near(dof, 1);
  if (kind === "Limit Distance" || kind === "Slot") near(a.pos[1], 12);
  if (kind === "Path") near(a.pos[0], 10);
  if (kind === "Tangent") near(a.pos[1], 4);
  if (
    [
      "Gear",
      "Screw",
      "Rack & Pinion",
      "Cam Follower",
      "Universal Joint",
      "Linear Coupler",
      "Lock",
    ].includes(kind)
  ) {
    const b = { ...r.parts[1], rot: [0, Math.PI / 2, 0], pos: [0, 5, 0] };
    const next = solve([a, b]).parts[0];
    if (kind === "Screw") near(next.pos[1], 19);
    if (kind === "Linear Coupler") near(next.pos[1], 0);
    if (kind === "Rack & Pinion") near(next.pos[1], 20 - 2 * Math.PI);
    if (kind === "Cam Follower") near(next.pos[1], 18);
    if (kind === "Lock") near(next.pos[1], 25);
  }
}
const coinc = make("Coincident", { a: ref(1, down) });
near(run([coinc, make("Concentric")]).dof.get(1), 1);
assert.throws(() =>
  run([coinc, make("Distance", { value: 5, a: ref(1, down) })]),
);
assert.throws(() => run([coinc], part(1), { ...part(2), parent: 1 }));
const g = new T.Group(),
  mesh = new T.Mesh(new T.BoxGeometry(20, 10, 30));
g.add(mesh);
near(hit(1, g, mesh, 0, new T.Vector3(10, 0, 0), "Face").p[0], 10);
mesh.geometry = new T.CylinderGeometry(25, 25, 60, 32).toNonIndexed();
const geo = new T.BufferGeometry();
geo.setAttribute("position", mesh.geometry.attributes.position);
mesh.geometry = geo;
near(hit(1, g, mesh, 0, new T.Vector3(0, 0, 25), "Axis").r, 25);
console.log("solver PASS");
const screw = run([make("Screw", { value: 10 })]).parts;
near(
  solve([screw[0], { ...screw[1], rot: [0, Math.PI * 4, 0] }]).parts[0].pos[1],
  40,
);
