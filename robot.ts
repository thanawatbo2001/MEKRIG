import * as T from "three";
import type { Part, Vec } from "./model";
const V = T.Vector3,
  D = Math.PI / 180;
export type Point = { j: number[]; pos: Vec };
export type Setup = {
  brand?: string;
  model?: string;
  j?: number[];
  points?: Point[];
  speed?: number;
  accel?: number;
  jSpeed?: number;
  tcp?: number;
  grip?: number;
  gripper?: number;
  limits?: number[][];
  show?: boolean;
  auto?: boolean;
};
export type Rig = { robot: number; joint: number; pivot: Vec; axis: number };
export type Feed = {
  count?: number;
  rate?: number;
  hz?: number;
  amp?: number;
  cw?: boolean;
  rail?: number;
  pitch?: number;
  gate?: boolean;
};
export const toolLength = (p: Part) => p.setup?.tcp ?? 45;
export function linearJoint(k: number, i: number) {
  return ((k === 10 || k === 14) && i < 3) || (k === 11 && i === 2);
}
export function limits(p: Part) {
  const r = p.d.reach,
    h = p.d.height;
  return (
    p.setup?.limits ??
    (p.k === 12
      ? [
          [-180, 180],
          [-140, 140],
          [-165, 165],
          [-180, 180],
          [-120, 120],
          [-360, 360],
        ]
      : p.k === 11
        ? [
            [-180, 180],
            [-170, 170],
            [0, h],
            [-360, 360],
          ]
        : p.k === 13
          ? [
              [-75, 95],
              [-75, 95],
              [-75, 95],
            ]
          : [
              [-r / 2, r / 2],
              [0, h],
              [-r / 2, r / 2],
              [-360, 360],
            ])
  );
}
export function home(p: Part) {
  return (
    p.setup?.j ??
    (p.k === 12
      ? [0, 65, -95, 0, 0, 0]
      : p.k === 11
        ? [0, 90, 130, 0]
        : p.k === 13
          ? [35, 35, 35]
          : [0, 145, 0, 0])
  );
}
function delta(p: Part, j: number[]) {
  const { reach: r, height: h } = p.d;
  const anchors = [0, 1, 2].map((i) => {
    const t = (i * 2 * Math.PI) / 3,
      a = j[i] * D;
    return new V(
      Math.cos(t) * (0.3 + 0.32 * Math.cos(a)) * r,
      h + 70 - 0.32 * r * Math.sin(a),
      Math.sin(t) * (0.3 + 0.32 * Math.cos(a)) * r,
    );
  });
  const [a, b, c] = anchors,
    u = b.clone().sub(a),
    v = c.clone().sub(a),
    n = u.clone().cross(v);
  if (n.lengthSq() < 0.001) throw Error("singular");
  const center = a.clone().add(
    v
      .clone()
      .cross(n)
      .multiplyScalar(u.lengthSq())
      .add(n.clone().cross(u).multiplyScalar(v.lengthSq()))
      .divideScalar(2 * n.lengthSq()),
  );
  const square = (0.88 * r) ** 2 - center.distanceToSquared(a);
  if (square < 0) throw Error("reach");
  const tip = center.addScaledVector(
    n.normalize(),
    Math.sqrt(square) * (n.y > 0 ? -1 : 1),
  );
  tip.y -= toolLength(p);
  return {
    pos: tip.toArray() as Vec,
    arms: anchors.map((v) => v.toArray() as Vec),
  };
}
export function forward(p: Part, j = home(p)) {
  const { reach: r, height: h } = p.d,
    L = r / 2,
    tcp = toolLength(p);
  const a = j[0] * D,
    b = j[1] * D,
    c = j[2] * D;
  let pos: Vec,
    elbow: Vec = [0, 0, 0],
    arms: Vec[] = [];
  if (p.k === 11) {
    elbow = [L * Math.cos(a), h, L * Math.sin(a)];
    pos = [
      elbow[0] + L * Math.cos(a + b),
      h - j[2] - tcp,
      elbow[2] + L * Math.sin(a + b),
    ];
  } else if (p.k === 12) {
    elbow = [
      L * Math.cos(b) * Math.cos(a),
      115 + L * Math.sin(b),
      L * Math.cos(b) * Math.sin(a),
    ];
    const wrist = new V(...elbow).add(
      new V(
        L * Math.cos(b + c) * Math.cos(a),
        L * Math.sin(b + c),
        L * Math.cos(b + c) * Math.sin(a),
      ),
    );
    pos = wrist
      .add(
        new V(0, -tcp, 0).applyEuler(
          new T.Euler(j[3] * D, j[5] * D, j[4] * D, "YXZ"),
        ),
      )
      .toArray();
  } else if (p.k === 13) {
    const d = delta(p, j);
    pos = d.pos;
    arms = d.arms;
  } else pos = [j[0], j[1], j[2]];
  return { pos, elbow, arms };
}
export function valid(p: Part, j: number[]) {
  const ranges = limits(p);
  return (
    j.length === ranges.length &&
    j.every(
      (n, i) =>
        Number.isFinite(n) &&
        n >= ranges[i][0] - 1e-5 &&
        n <= ranges[i][1] + 1e-5,
    )
  );
}
export function inverse(p: Part, target: Vec, seed = home(p)) {
  const { reach: r, height: h } = p.d,
    tcp = toolLength(p);
  const wrist = new V(...target);
  if (p.k === 12)
    wrist.add(
      new V(0, tcp, 0).applyEuler(
        new T.Euler(seed[3] * D, seed[5] * D, seed[4] * D, "YXZ"),
      ),
    );
  const { x, y, z } = wrist;
  let j: number[];
  if (p.k === 11 || p.k === 12) {
    const u = Math.hypot(x, z),
      v = p.k === 11 ? 0 : y - 115;
    const c = (2 * (u * u + v * v)) / (r * r) - 1;
    if (Math.abs(c) > 1.000001) return null;
    const bend = Math.acos(T.MathUtils.clamp(c, -1, 1)) * (p.k === 11 ? 1 : -1);
    j =
      p.k === 11
        ? [(Math.atan2(z, x) - bend / 2) / D, bend / D, h - y - tcp, seed[3]]
        : [
            Math.atan2(z, x) / D,
            (Math.atan2(v, u) - bend / 2) / D,
            bend / D,
            seed[3],
            seed[4],
            seed[5],
          ];
  } else if (p.k === 13) {
    j = [0, 1, 2].map((i) => {
      const t = (i * 2 * Math.PI) / 3,
        dx = x * Math.cos(t) + z * Math.sin(t) - 0.3 * r,
        dy = h + 70 - y - tcp,
        dz = z * Math.cos(t) - x * Math.sin(t);
      const k =
        (dx * dx + dy * dy + dz * dz + (0.32 * r) ** 2 - (0.88 * r) ** 2) /
        (2 * 0.32 * r * Math.hypot(dx, dy));
      return (Math.atan2(dy, dx) - Math.acos(k)) / D;
    });
  } else j = [x, y, z, seed[3]];
  if (!valid(p, j)) return null;
  try {
    return new V(...forward(p, j).pos).distanceTo(new V(...target)) < 0.01
      ? j
      : null;
  } catch {
    return null;
  }
}
export function teachPose(p: Part, j: number[]) {
  if (!valid(p, j)) throw Error();
  const pos = forward(p, j).pos;
  if (!pos.every(Number.isFinite)) throw Error();
  return { pos, j };
}
