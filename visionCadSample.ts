import * as T from "three";
import { STLExporter } from "three/examples/jsm/exporters/STLExporter.js";
import { parse } from "./cad";
import { housing } from "./housing";
import { lightingInspection } from "./visionSample";
import { COAX_LIGHT, RING_LIGHT, VISION } from "./visionLogic";

// Generated fixtures go through the same STL reader and project asset table
// as imported housings. No file from the local machine is used.
async function fixture(kind: number) {
  const group = new T.Group();
  const add = (geo: T.BufferGeometry, x: number, y: number, z: number) => {
    const mesh = new T.Mesh(geo);
    mesh.position.set(x, y, z);
    group.add(mesh);
  };
  const box = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) => add(new T.BoxGeometry(w, h, d), x, y, z);
  const cylinder = (r: number, y: number, h: number, x = 0, z = 0) =>
    add(new T.CylinderGeometry(r, r, h, 48), x, y, z);
  if (kind === VISION) {
    // Stepped barrel, knurled collars, cooling fins and cable socket.
    cylinder(21, 21, 42);
    for (const y of [6, 11, 16, 30, 35]) cylinder(24, y, 3);
    box(0, 78, 0, 62, 72, 58);
    for (const y of [44, 111]) box(0, y, 0, 72, 6, 66);
    for (const x of [-1, 1]) {
      for (let i = 0; i < 7; i++) box(x * 33, 54 + i * 8, 0, 6, 3, 56);
      for (const z of [-25, 25]) cylinder(3, 115, 2, 28 * x, z);
    }
    box(0, 85, 30, 40, 13, 2);
    box(0, 85, -30, 40, 13, 2);
    cylinder(12, 120, 12);
    cylinder(8, 132, 12);
  } else if (kind === RING_LIGHT) {
    const shape = new T.Shape();
    shape.absarc(0, 0, 58, 0, Math.PI * 2, false);
    for (let i = 0; i <= 8; i++) {
      const angle = (i * Math.PI) / 4,
        hole = new T.Path();
      const r = i === 8 ? 0 : 49;
      hole.absarc(
        r * Math.cos(angle),
        r * Math.sin(angle),
        r ? 3 : 38,
        0,
        Math.PI * 2,
        true,
      );
      shape.holes.push(hole);
    }
    const ring = new T.ExtrudeGeometry(shape, {
      depth: 18,
      curveSegments: 18,
      bevelEnabled: false,
    });
    add(ring.rotateX(-Math.PI / 2), 0, 0, 0);
  } else {
    for (const side of [-1, 1]) {
      box(40 * side, 40, 0, 8, 80, 72);
      box(0, 40, 40 * side, 88, 80, 8);
      for (const y of [5, 75]) {
        box(45 * side, y, 0, 2, 6, 92);
        box(0, y, 45 * side, 88, 6, 2);
      }
      box(50 * side, 40, 0, 12, 50, 65);
      for (let i = 0; i < 5; i++) box(58 * side, 24 + i * 8, 0, 4, 3, 64);
      for (const x of [-39, 39]) cylinder(2, 79, 2, x, 39 * side);
    }
  }
  group.updateMatrixWorld();
  const data = new STLExporter().parse(group, { binary: true });
  const bytes = new Uint8Array(data.buffer);
  let text = "";
  for (let i = 0; i < bytes.length; i += 8192)
    text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return parse(btoa(text), "stl");
}

export async function cadInspection() {
  const parts = lightingInspection();
  for (const [kind, name, color] of [
    [VISION, "Camera", "#197f99"],
    [COAX_LIGHT, "Coax", "#687e99"],
    [RING_LIGHT, "Ring", "#e49d43"],
  ] as const) {
    const p = parts.find((a) => a.k === kind)!;
    p.housing = housing(await fixture(kind), name + "-demo.stl", color);
  }
  return parts;
}
