import * as T from "three";
import type { Ref } from "./mates";
import type { Vec } from "./model";
const V = T.Vector3;
export function box(root: T.Group) {
  const bounds = new T.Box3();
  root.updateWorldMatrix(true, true);
  const inv = root.matrixWorld.clone().invert();
  root.children[0].traverse((o) => {
    if (o instanceof T.Mesh) {
      o.geometry.computeBoundingBox();
      bounds.union(
        o.geometry.boundingBox
          .clone()
          .applyMatrix4(inv.clone().multiply(o.matrixWorld)),
      );
    }
  });
  return bounds;
}
export function preset(id: number, root: T.Group, label: string): Ref {
  const bounds = box(root),
    i = "XYZ".indexOf(label.at(-1)!),
    n = new V().setComponent(i, label[0] === "-" ? -1 : 1),
    p = bounds.getCenter(new V());
  if (label.length === 2)
    p.setComponent(
      i,
      (label[0] === "-" ? bounds.min : bounds.max).getComponent(i),
    );
  return { id, label, p: p.toArray(), n: n.toArray() };
}
export function hit(
  id: number,
  root: T.Group,
  mesh: T.Mesh,
  idx: number,
  point: T.Vector3,
  mode: string,
): Ref & { highlight?: number[] } {
  const geo = mesh.geometry,
    attr = geo.getAttribute("position"),
    size = (geo.index?.count ?? attr.count) / 3;
  const local = root.matrixWorld.clone().invert(),
    matrix = local.clone().multiply(mesh.matrixWorld);
  const click = point.clone().applyMatrix4(local);
  const vertex = (i: number) =>
    new V()
      .fromBufferAttribute(attr, geo.index ? geo.index.getX(i) : i)
      .applyMatrix4(matrix);
  const tri = (i: number) =>
    new T.Triangle(vertex(i * 3), vertex(i * 3 + 1), vertex(i * 3 + 2));
  const range = geo.userData.ranges?.find(
    ([a, b]: number[]) => idx >= a && idx <= b,
  );
  const first = range?.[0] ?? 0,
    last = range?.[1] ?? size - 1;
  const face = tri(idx),
    n = face.getNormal(new V()),
    label = mode + " #" + (idx + 1);
  const ref = (p: T.Vector3, u: T.Vector3, r?: number) => ({
    id,
    label,
    p: p.toArray() as Vec,
    n: u.normalize().toArray() as Vec,
    r,
  });
  if (mode === "Axis" && geo.userData.seriesC && range?.[2]) {
    const { center, normal, radius } = range[2];
    const axis = new V(...normal);
    const radial =
      Math.abs(axis.x) === 1 ? new V(0, 0, radius) : new V(radius, 0, 0);
    const c = new V(...center).applyMatrix4(matrix);
    return ref(
      c,
      axis.transformDirection(matrix),
      radial
        .add(new V(...center))
        .applyMatrix4(matrix)
        .distanceTo(c),
    );
  }
  if (mode === "Axis" && geo instanceof T.CylinderGeometry) {
    const c = new V().applyMatrix4(matrix);
    return ref(
      c,
      new V(0, 1, 0).transformDirection(matrix),
      new V(geo.parameters.radiusTop, 0, 0).applyMatrix4(matrix).distanceTo(c),
    );
  }
  const key = (p: T.Vector3) =>
    p
      .toArray()
      .map((x) => Math.round(x * 1e5))
      .join(",");
  const edges = (t: T.Triangle) => [
    [t.a, t.b],
    [t.b, t.c],
    [t.c, t.a],
  ];
  const edgeKey = ([p, q]: T.Vector3[]) => [key(p), key(q)].sort().join(":");
  const edgeMap = new Map<string, number[]>(),
    triangles = new Map<number, T.Triangle>();
  for (let i = first; i <= last; i++) {
    const t = tri(i);
    if (
      Math.abs(n.dot(t.a.clone().sub(face.a))) > 0.0001 ||
      n.dot(t.getNormal(new V())) < 0.999999
    )
      continue;
    triangles.set(i, t);
    for (const e of edges(t)) {
      const k = edgeKey(e);
      if (!edgeMap.has(k)) edgeMap.set(k, []);
      edgeMap.get(k)!.push(i);
    }
  }
  const linked = new Set([idx]),
    bounds = new T.Box3(),
    boundary: T.Vector3[][] = [],
    highlight: number[] = [];
  for (const i of linked) {
    const t = triangles.get(i)!;
    for (const e of edges(t)) {
      bounds.expandByPoint(e[0]);
      highlight.push(...e[0].toArray());
      const hits = edgeMap.get(edgeKey(e))!;
      if (hits.length === 1) boundary.push(e);
      hits.forEach((j) => linked.add(j));
    }
  }
  const center = bounds.getCenter(new V());
  center.addScaledVector(n, face.a.clone().sub(center).dot(n));
  if (mode === "Face") return { ...ref(center, n), highlight };
  const dist = ([a, b]: T.Vector3[]) =>
    new T.Line3(a, b)
      .closestPointToPoint(click, true, new V())
      .distanceToSquared(click);
  boundary.sort((a, b) => dist(a) - dist(b));
  const [a, b] = boundary[0];
  if (mode === "Edge") return ref(a.clone().lerp(b, 0.5), b.clone().sub(a));
  // Fit a cylinder to adjacent facets using the common axial edge.
  const rim = new Map(boundary.map((e) => [edgeKey(e), e]));
  for (let i = first; i <= last; i++) {
    if (linked.has(i)) continue;
    const t = tri(i),
      u = t.getNormal(new V());
    if (u.dot(n) < 0.8 || u.dot(n) > 0.999999) continue;
    for (const e of edges(t)) {
      const pair = rim.get(edgeKey(e));
      if (!pair) continue;
      const axis = e[1].clone().sub(e[0]).normalize(),
        mid = e[0].clone().lerp(e[1], 0.5);
      const other = [t.a, t.b, t.c].find((p) => !e.includes(p))!;
      const far = boundary
        .flat()
        .sort((x, y) => y.distanceToSquared(mid) - x.distanceToSquared(mid))[0];
      const flat = (p: T.Vector3) => p.clone().sub(mid).projectOnPlane(axis);
      const x = flat(other),
        y = flat(far),
        cross = x.clone().cross(y);
      if (cross.lengthSq() < 1e-10) continue;
      const delta = y
        .clone()
        .cross(cross)
        .multiplyScalar(x.lengthSq())
        .add(cross.clone().cross(x).multiplyScalar(y.lengthSq()))
        .divideScalar(2 * cross.lengthSq());
      return ref(mid.add(delta), axis, delta.length());
    }
  }
  // Circular end face or hole, using the nearest connected rim.
  const ring = new Set([key(a), key(b)]);
  for (const k of ring)
    for (const [x, y] of boundary) {
      if (key(x) === k) ring.add(key(y));
      if (key(y) === k) ring.add(key(x));
    }
  const pts = boundary.flat().filter((p) => ring.has(key(p))),
    c = new T.Box3().setFromPoints(pts).getCenter(new V()),
    r = c.distanceTo(a);
  if (
    ring.size >= 8 &&
    pts.every((p) => Math.abs(c.distanceTo(p) - r) < r * 0.02)
  )
    return ref(c, n, r);
  throw Error("axis");
}
