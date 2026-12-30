import {
  Vector3 as V,
  Quaternion as Q,
  Matrix4 as M,
  Euler,
  MathUtils,
} from "three";
import type { Part, Vec } from "./model";
export const types = [
  "Coincident",
  "Concentric",
  "Parallel",
  "Perpendicular",
  "Distance",
  "Angle",
  "Tangent",
  "Lock",
  "Width",
  "Symmetric",
  "Limit Distance",
  "Limit Angle",
  "Path",
  "Linear Coupler",
  "Profile Center",
  "Hinge",
  "Slider",
  "Gear",
  "Rack & Pinion",
  "Screw",
  "Slot",
  "Cam Follower",
  "Universal Joint",
] as const;
export type Kind = (typeof types)[number];
export type Ref = { id: number; p: Vec; n: Vec; label: string; r?: number };
export type Mate = {
  kind: Kind;
  a: Ref;
  b: Ref;
  c?: Ref;
  d?: Ref;
  flip: boolean;
  lock: boolean;
  off?: boolean;
  value: number;
  max: number;
  path: string;
  base?: number[][];
  driver?: Vec;
};
export const blank = (): Mate => ({
  kind: "Coincident",
  a: { id: 0, p: [0, 0, 0], n: [0, 1, 0], label: "" },
  b: { id: 0, p: [0, 0, 0], n: [0, 1, 0], label: "" },
  flip: false,
  lock: false,
  value: 0,
  max: 100,
  path: "0,0,0; 100,0,0; 100,50,0",
});
export const keys = ["a", "b", "c", "d"] as const;
export const count = (k: Kind) =>
  k === "Width" ? 4 : k === "Symmetric" ? 3 : 2;
const v = (p: Vec) => new V(...p),
  rad = Math.PI / 180;
const quat = (m: M) =>
  new Q().setFromRotationMatrix(new M().extractRotation(m)).normalize();
const pos = (m: M) => new V().setFromMatrixPosition(m);
function frame(f: Ref, m: M) {
  return { p: v(f.p).applyMatrix4(m), n: v(f.n).transformDirection(m) };
}
const spin = (axis: V, t: number) => new Q().setFromAxisAngle(axis, t);
const clamp = MathUtils.clamp;
const normal = (a: V) =>
  new V()
    .crossVectors(a, Math.abs(a.x) < 0.8 ? new V(1, 0, 0) : new V(0, 1, 0))
    .normalize();
function signed(q: Q, n: V) {
  return 2 * Math.atan2(new V(q.x, q.y, q.z).dot(n), q.w);
}
function pathPoints(s: string) {
  const points = s.split(";").map((x) => x.trim().split(",").map(Number));
  if (
    points.length < 2 ||
    points.some((p) => p.length !== 3 || !p.every(Number.isFinite))
  )
    throw Error("path");
  return points.map((p) => new V(...p));
}
function nearest(p: V, points: V[]) {
  let best = points[0],
    min = Infinity;
  for (let i = 1; i < points.length; i++) {
    const start = points[i - 1],
      u = points[i].clone().sub(start);
    const pt = start
      .clone()
      .addScaledVector(
        u,
        clamp(p.clone().sub(start).dot(u) / (u.lengthSq() || 1), 0, 1),
      );
    if (pt.distanceToSquared(p) < min) {
      min = pt.distanceToSquared(p);
      best = pt;
    }
  }
  return best;
}
export function validate(parts: Part[]) {
  const ids = new Set(parts.map((p) => p.id));
  for (const p of parts) {
    if (p.mates !== undefined && !Array.isArray(p.mates)) throw Error();
    for (const m of p.mates ?? []) {
      if (
        !types.includes(m.kind) ||
        (m.driver !== undefined &&
          (!Array.isArray(m.driver) ||
            m.driver.length !== 3 ||
            !m.driver.every(Number.isFinite))) ||
        (["Angle", "Limit Angle"].includes(m.kind) &&
          (m.value < 0 ||
            m.value > 180 ||
            (m.kind === "Limit Angle" && m.max > 180))) ||
        m.a.id !== p.id ||
        !Number.isFinite(m.value) ||
        !Number.isFinite(m.max) ||
        typeof m.path !== "string"
      )
        throw Error();
      if (
        m.base &&
        (!Array.isArray(m.base) ||
          m.base.length !== 2 ||
          !m.base.every(
            (row) =>
              Array.isArray(row) &&
              row.length === 16 &&
              row.every(Number.isFinite),
          ))
      )
        throw Error();
      for (const key of keys.slice(0, count(m.kind))) {
        const f = m[key];
        if (
          !f ||
          !ids.has(f.id) ||
          typeof f.label !== "string" ||
          ![f.p, f.n].every(
            (a) =>
              Array.isArray(a) && a.length === 3 && a.every(Number.isFinite),
          ) ||
          Math.abs(v(f.n).length() - 1) > 0.001
        )
          throw Error();
      }
      if (
        m.a.id === m.b.id ||
        (m.kind === "Width" && (m.c?.id !== p.id || m.d?.id !== m.b.id))
      )
        throw Error();
      if ((m.kind.startsWith("Limit") || m.kind === "Slot") && m.max < m.value)
        throw Error();
      if (m.kind === "Path") pathPoints(m.path);
    }
  }
}
export function solve(parts: Part[], measure = true) {
  validate(parts);
  const all = new Map(parts.map((a) => [a.id, a])),
    world = new Map<number, M>(),
    stack = new Set<number>(),
    dof = new Map<number, number>(),
    out = new Map<number, Part>();
  function visit(id: number): M {
    if (!id) return new M();
    if (world.has(id)) return world.get(id)!;
    if (stack.has(id) || !all.has(id)) throw Error("cycle");
    stack.add(id);
    const part = all.get(id)!,
      host = all.get(part.parent),
      parent = visit(part.parent);
    const travel =
      part.moving && host && [1, 2].includes(host.k)
        ? host.d.stroke * (host.d.travel / 100 - (host.k === 2 ? 0.5 : 0))
        : 0;
    const t = v(part.pos);
    t.x += travel;
    const original = parent
      .clone()
      .multiply(
        new M().compose(
          t,
          new Q().setFromEuler(new Euler(...part.rot)),
          v(part.size),
        ),
      );
    const active = (part.mates ?? []).filter((m) => !m.off);
    let current = original.clone();
    if (active.length) {
      const records = active.map((m) => {
        const target = visit(m.b.id),
          b = frame(m.b, target);
        const extra =
          m.kind === "Symmetric" ? frame(m.c!, visit(m.c!.id)) : undefined;
        const base = m.base ?? [original.toArray(), target.toArray()];
        const first = new M().fromArray(base[0]),
          second = new M().fromArray(base[1]);
        const a0 = frame(m.a, first),
          b0 = frame(m.b, second);
        const k = m.kind,
          x = m.value,
          sign = m.flip ? -1 : 1;
        const delta = quat(target).multiply(quat(second).invert());
        const driver = out.get(m.b.id)!.rot;
        const start = m.base && m.driver ? m.driver : driver;
        let theta = signed(delta, b0.n);
        const axis = m.b.n.findIndex((n) => Math.abs(n) > 0.999999);
        if (axis >= 0 && driver.every((r, i) => i === axis || r === start[i])) {
          const turns = (driver[axis] - start[axis]) * m.b.n[axis];
          theta += Math.round((turns - theta) / (2 * Math.PI)) * 2 * Math.PI;
        }
        const line = b.p.clone().sub(b0.p).dot(b0.n);
        const path =
          k === "Path"
            ? pathPoints(m.path).map((p) => p.applyMatrix4(target))
            : null;
        function project(mat: M) {
          const a = frame(m.a, mat),
            n = b.n.clone(),
            dir = n.clone().multiplyScalar(sign);
          const moved = (d: V) => new M().makeTranslation(d).multiply(mat);
          const rotate = (q: Q) =>
            new M()
              .makeTranslation(a.p)
              .multiply(new M().makeRotationFromQuaternion(q))
              .multiply(new M().makeTranslation(a.p.clone().negate()))
              .multiply(mat);
          const aim = (u: V) => rotate(new Q().setFromUnitVectors(a.n, u));
          const gap = a.p.clone().sub(b.p).dot(n);
          const rel = target
            .clone()
            .multiply(second.clone().invert())
            .multiply(first);
          if (k === "Lock") return rel;
          if (k === "Path") return moved(nearest(a.p, path!).sub(a.p));
          if (k === "Symmetric") {
            const mirror = extra!.p
              .clone()
              .addScaledVector(
                extra!.n,
                -2 * b.p.clone().sub(extra!.p).dot(extra!.n),
              );
            return moved(mirror.add(b.p).sub(extra!.p).sub(a.p));
          }
          if (k === "Width") {
            const c = frame(m.c!, mat),
              d = frame(m.d!, target);
            if (Math.abs(c.n.dot(a.n)) < 0.999 || Math.abs(d.n.dot(n)) < 0.999)
              throw Error("width");
            const result = aim(a0.n.dot(b0.n) < 0 ? dir.negate() : dir),
              mid = frame(m.c!, result).p.add(a.p).multiplyScalar(0.5);
            return new M()
              .makeTranslation(
                n
                  .clone()
                  .multiplyScalar(
                    b.p.clone().add(d.p).multiplyScalar(0.5).sub(mid).dot(n),
                  ),
              )
              .multiply(result);
          }
          if (k === "Limit Distance")
            return moved(n.multiplyScalar(clamp(gap, x, m.max) - gap));
          if (k === "Tangent") {
            if (Math.abs(a.n.dot(n)) > 1e-9) {
              const axis = a.n.clone().cross(n).normalize();
              return rotate(
                spin(
                  axis.lengthSq() ? axis : normal(a.n),
                  a.n.angleTo(n) - Math.PI / 2,
                ),
              );
            }
            return moved(n.multiplyScalar(sign * (x || m.a.r || 0) - gap));
          }
          if (k === "Perpendicular" || k === "Angle" || k === "Limit Angle") {
            const ang = a.n.angleTo(n),
              to =
                k === "Perpendicular"
                  ? Math.PI / 2
                  : k === "Angle"
                    ? (m.flip ? 180 - x : x) * rad
                    : clamp(ang, x * rad, m.max * rad);
            const axis = a.n.clone().cross(n).normalize();
            return rotate(spin(axis.lengthSq() ? axis : normal(a.n), ang - to));
          }
          if (k === "Parallel") return aim(dir);
          if (k === "Concentric" && a0.n.dot(b0.n) < 0) dir.negate();
          if (
            k === "Linear Coupler" ||
            k === "Rack & Pinion" ||
            k === "Cam Follower"
          ) {
            const dist =
              k === "Linear Coupler"
                ? line * x
                : k === "Rack & Pinion"
                  ? theta * x
                  : (x * (1 - Math.cos(theta))) / 2;
            return first
              .clone()
              .setPosition(pos(first).addScaledVector(a0.n, sign * dist));
          }
          if (k === "Gear" || k === "Universal Joint" || k === "Screw") {
            const angle =
              k === "Gear"
                ? -theta * x * sign
                : k === "Universal Joint"
                  ? Math.atan2(
                      Math.cos(x * rad) * Math.sin(theta),
                      Math.cos(theta),
                    ) * sign
                  : theta * sign;
            const q = spin(a0.n, angle);
            const dest = new M()
              .makeTranslation(a0.p)
              .multiply(new M().makeRotationFromQuaternion(q))
              .multiply(new M().makeTranslation(a0.p.clone().negate()))
              .multiply(first);
            if (k === "Screw")
              dest.setPosition(
                pos(dest).addScaledVector(a0.n, (angle * x) / (2 * Math.PI)),
              );
            return dest;
          }
          let result = aim(
            k === "Coincident" || k === "Distance" || k === "Profile Center"
              ? dir.negate()
              : dir,
          );
          if (k === "Slider" || (m.lock && k === "Concentric")) {
            const initial = frame(m.a, rel);
            const q = new Q()
              .setFromUnitVectors(initial.n, dir)
              .multiply(quat(rel))
              .multiply(quat(mat).invert());
            result = rotate(q);
          }
          const dest = b.p.clone();
          if (k === "Concentric" || k === "Slider")
            dest.addScaledVector(n, gap);
          if (k === "Slot") {
            // A slot limits the pin center along B, independently of the pin axis.
            result = mat;
            dest.addScaledVector(n, clamp(gap, x, m.max));
          }
          if (k === "Coincident" || k === "Distance")
            dest
              .copy(a.p)
              .addScaledVector(n, (k === "Distance" ? x * sign : 0) - gap);
          return new M().makeTranslation(dest.sub(a.p)).multiply(result);
        }
        return { m, base, project, driver };
      });
      const diff = (a: M, b: M) =>
        Math.max(...a.elements.map((x, i) => Math.abs(x - b.elements[i])));
      if (!part.fixed)
        for (let i = 0; i < 100; i++) {
          let err = 0;
          for (const r of records) {
            const after = r.project(current);
            err = Math.max(err, diff(current, after));
            current = after;
          }
          if (err < 1e-7) break;
        }
      if (records.some((r) => !(diff(current, r.project(current)) < 1e-5)))
        throw Error("conflict");
      // Rank of the stacked linearized constraints in rigid-body coordinates.
      const basis: number[][] = [];
      if (measure)
        for (const r of records) {
          const residual = (mat: M) => {
            const result = r.project(mat);
            return result.elements.map((x, i) => x - mat.elements[i]);
          };
          const ref = residual(current),
            cols = Array.from({ length: 6 }, (_, i) => {
              const axis = new V().setComponent(i % 3, 1),
                h = 0.000001;
              const mat =
                i < 3
                  ? current
                      .clone()
                      .setPosition(pos(current).addScaledVector(axis, h))
                  : new M()
                      .makeRotationAxis(axis, h)
                      .multiply(current)
                      .setPosition(pos(current));
              return residual(mat).map((x, j) => (x - ref[j]) / h);
            });
          for (let j = 0; j < 16; j++) {
            const row = cols.map((c) => c[j]);
            for (const u of basis) {
              const dot = u.reduce((s, x, i) => s + x * row[i], 0);
              u.forEach((x, i) => (row[i] -= dot * x));
            }
            const len = Math.hypot(...row);
            if (len > 0.001 && basis.length < 6)
              basis.push(row.map((x) => x / len));
          }
        }
      dof.set(id, part.fixed ? 0 : 6 - basis.length);
      const local = parent.clone().invert().multiply(current);
      const xyz = pos(local);
      xyz.x -= travel;
      const changed = diff(current, original) > 1e-8;
      const solved = {
        ...part,
        pos: changed ? xyz.toArray() : part.pos,
        rot: changed
          ? (new Euler()
              .setFromQuaternion(quat(local))
              .toArray()
              .slice(0, 3) as Vec)
          : part.rot,
        mates: part.mates!.map((m) => {
          const r = records.find((r) => r.m === m);
          return r && !m.base ? { ...m, base: r.base, driver: r.driver } : m;
        }),
      };
      out.set(id, solved);
    } else {
      out.set(id, part);
      dof.set(id, part.fixed || part.lightDistance !== undefined ? 0 : 6);
    }
    world.set(id, current);
    stack.delete(id);
    return current;
  }
  parts.forEach((a) => visit(a.id));
  return { parts: parts.map((a) => out.get(a.id)!), dof };
}
