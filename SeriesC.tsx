import { useEffect, useMemo } from "react";
import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { Vec } from "./model";

export const pearl = "#e2eaf2",
  white = "#f6f9ff",
  alloy = "#9eafc2",
  chrome = "#c1d2e2",
  graphite = "#26394e",
  seal = "#101c2a",
  blue = "#209be9",
  glow = "#59dfff",
  green = "#35efb5";
export const sides = [-1, 1];
export const tau = 2 * Math.PI;
type Axis = "x" | "y" | "z";
type AxisRef = { center: Vec; normal: Vec; radius: number };
type Draw = (g: Kit, ...args: number[]) => void;

// One vertex-coloured mesh per rigid set. Preserve primitive boundaries for
// face picking, and the original centreline even when picking a shaft end.
export class Kit {
  private positions: number[] = [];
  private normals: number[] = [];
  private colors: number[] = [];
  private indices: number[] = [];
  private ranges: [number, number, AxisRef?][] = [];

  add(geo: T.BufferGeometry, color: string, axis?: AxisRef) {
    const c = new T.Color(color),
      start = this.positions.length / 3,
      first = this.indices.length / 3;
    const { position, normal } = geo.attributes;
    for (let i = 0; i < position.count; i++) {
      this.positions.push(position.getX(i), position.getY(i), position.getZ(i));
      this.normals.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      this.colors.push(c.r, c.g, c.b);
    }
    const index = geo.index;
    for (let i = 0; i < (index?.count ?? position.count); i++)
      this.indices.push(start + (index ? index.getX(i) : i));
    this.ranges.push([first, this.indices.length / 3 - 1, axis]);
  }
  box(at: Vec, size: Vec, color = pearl, r = 0, rotation?: Vec) {
    if (size.some((v) => v <= 0)) return;
    const geo =
      r > 0
        ? new RoundedBoxGeometry(...size, 1, r)
        : new T.BoxGeometry(...size);
    if (rotation)
      geo.applyMatrix4(
        new T.Matrix4().makeRotationFromEuler(new T.Euler(...rotation)),
      );
    this.add(geo.translate(...at), color);
  }
  drum(
    at: Vec,
    r: number,
    length: number,
    color = pearl,
    axis: Axis = "y",
    segments = 32,
    top = r,
  ) {
    if (r <= 0 || length <= 0) return;
    const geo = new T.CylinderGeometry(top, r, length, segments);
    if (axis === "x") geo.rotateZ(-Math.PI / 2);
    if (axis === "z") geo.rotateX(Math.PI / 2);
    this.add(
      geo.translate(...at),
      color,
      segments < 8
        ? undefined
        : {
            center: at,
            radius: r,
            normal:
              axis === "x" ? [1, 0, 0] : axis === "y" ? [0, 1, 0] : [0, 0, 1],
          },
    );
  }
  // Hollow section with flat annular end faces, open along the optical axis.
  ring(inner: number, outer: number, low: number, high: number, color: string) {
    if (outer <= inner || high <= low) return;
    for (const [r, inside] of [
      [outer, false],
      [inner, true],
    ] as const) {
      const side = new T.CylinderGeometry(r, r, high - low, 64, 1, true);
      if (inside) {
        const idx = side.index!;
        for (let i = 0; i < idx.count; i += 3)
          idx.setXYZ(i, idx.getX(i + 2), idx.getX(i + 1), idx.getX(i));
        const normals = side.attributes.normal;
        for (let i = 0; i < normals.count; i++)
          normals.setXYZ(i, -normals.getX(i), 0, -normals.getZ(i));
      }
      this.add(side.translate(0, (high + low) / 2, 0), color, {
        center: [0, (high + low) / 2, 0],
        normal: [0, 1, 0],
        radius: r,
      });
    }
    for (const sign of sides)
      this.add(
        new T.RingGeometry(inner, outer, 64)
          .rotateX((-sign * Math.PI) / 2)
          .translate(0, sign > 0 ? high : low, 0),
        color,
      );
  }
  bolt(at: Vec, r = 3, axis: Axis = "y") {
    this.drum(at, r, r * 0.1, alloy, axis, 12);
    this.drum(at, r * 0.67, r * 0.16, seal, axis, 6);
  }
  // Recessed service indicator on the front face.
  badge(x: number, y: number, z: number, w: number, h: number) {
    this.box([x, y, z], [w, h, h * 0.18], graphite, h * 0.09);
    this.box(
      [x - w * 0.18, y, z + h * 0.1],
      [w * 0.38, h * 0.2, h * 0.05],
      blue,
    );
    this.drum(
      [x + w * 0.34, y, z + h * 0.1],
      h * 0.14,
      h * 0.08,
      green,
      "z",
      10,
    );
  }
  finish() {
    const geo = new T.BufferGeometry();
    geo.setAttribute(
      "position",
      new T.Float32BufferAttribute(this.positions, 3),
    );
    geo.setAttribute("normal", new T.Float32BufferAttribute(this.normals, 3));
    geo.setAttribute("color", new T.Float32BufferAttribute(this.colors, 3));
    geo.setIndex(this.indices);
    geo.userData.ranges = this.ranges;
    geo.userData.seriesC = true;
    return geo;
  }
}
export function buildSolid(draw: Draw, ...args: number[]) {
  const kit = new Kit();
  draw(kit, ...args);
  return kit.finish();
}
export function Solid({
  draw,
  args = [],
  children,
}: {
  draw: Draw;
  args?: number[];
  children?: React.ReactNode;
}) {
  // Motion changes parent transforms, never the buffers inside a rigid set.
  const geo = useMemo(() => buildSolid(draw, ...args), [draw, args.join(",")]);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh geometry={geo} castShadow receiveShadow>
      {children ?? (
        <meshStandardMaterial vertexColors metalness={0.24} roughness={0.31} />
      )}
    </mesh>
  );
}
