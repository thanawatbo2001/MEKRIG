import { presetFinish } from "./workpieceFinish";
import * as T from "three";
import { STLExporter } from "three/examples/jsm/exporters/STLExporter.js";
import type { Asset } from "./cad";
import { alignLights } from "./lightMount";
import { make, type Part } from "./model";
import {
  COAX_LIGHT,
  NO_BUILTIN_LIGHT,
  RING_LIGHT,
  VISION,
} from "./visionLogic";

// A standalone, editable test coupon for clean checkouts without local CAD.
export function demoCoupon(bevel = 0): Asset {
  const shape = new T.Shape();
  shape.moveTo(-20 + bevel, -6 + bevel);
  shape.lineTo(16 - bevel, -6 + bevel);
  shape.lineTo(20 - bevel, -2 + bevel);
  shape.lineTo(20 - bevel, 6 - bevel);
  shape.lineTo(-20 + bevel, 6 - bevel);
  shape.closePath();
  for (const x of [-13, 12]) {
    const hole = new T.Path();
    hole.absarc(x, 0, 2.5 + bevel, 0, 2 * Math.PI, true);
    shape.holes.push(hole);
  }
  const geo = new T.ExtrudeGeometry(shape, {
    depth: 5 - 2 * bevel,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 3,
    curveSegments: 32,
  });
  geo.rotateZ(Math.PI / 2);
  geo.rotateY(Math.PI / 2);
  geo.center();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  const obj = new T.Mesh(geo, new T.MeshBasicMaterial());
  const data = btoa(new STLExporter().parse(obj));
  obj.material.dispose();
  return { geo, kind: "stl", data };
}
export function stepInspection(
  asset: Asset = demoCoupon(),
  name = "Demo",
): Part[] {
  const bounds = asset.geo.boundingBox!;
  const poses = [
    new T.Euler(0, 0, Math.PI / 2),
    new T.Euler(0, 0, -Math.PI / 2),
    new T.Euler(Math.PI / 2, 0, Math.PI / 2),
  ];
  const belt: Part = make(3, 1),
    cam: Part = make(VISION, 3),
    sensor: Part = make(5, 4, 0, 45, -86, 1);
  belt.d = { length: 520, width: 112, speed: 60 };
  belt.motion = {
    actions: [{ id: 1, op: "Run", start: 0, value: 228, after: 0 }],
  };
  const advance = 6;
  const items = poses.map((pose, i) => {
    const box = bounds
      .clone()
      .applyMatrix4(new T.Matrix4().makeRotationFromEuler(pose));
    const p: Part = {
      ...make(7, [2, 5, 6][i], -advance - 78 * i, 60 - box.min.y, 0, 1),
      asset,
      unit: "mm",
      color: "#bdc9d6",
      name: name + " · 0" + (i + 1),
    };
    p.rot = [pose.x, pose.y, pose.z];
    return p;
  });
  const top = 60 + bounds.max.x - bounds.min.x;
  cam.d = {
    ...cam.d,
    wd: 132,
    fovW: 64,
    fovH: 26,
    delay: (advance * 1000) / belt.d.speed,
  };
  cam.pos[1] = top + cam.d.wd;
  cam.motion = {
    actions: [
      {
        id: 2,
        op: "Inspect",
        start: 0,
        value: 1,
        after: -4,
        trigger: { kind: "rise", belt: 1 },
      },
    ],
  };
  // Lead edge of the CAD part reaches the 20 mm wide beam just before center.
  sensor.rot[1] = -Math.PI / 2;
  sensor.pos[0] = 10 + bounds.max.y - advance;
  sensor.motion = { range: 132 };
  sensor.d.on = 1;
  return [belt, ...items, sensor, cam];
}

// Keep the two housings separate for inspection and editing. This demo
// always uses the generated coupon, even on machines with a local STEP file.
export function lightInspection(asset?: Asset): Part[] {
  const parts = stepInspection(asset);
  parts.find((p) => p.k === VISION)!.d.lighting = NO_BUILTIN_LIGHT;
  return [
    ...parts,
    make(RING_LIGHT, 7, -122, 140),
    make(COAX_LIGHT, 8, 150, 120),
  ];
}

export function mountedInspection(asset?: Asset): Part[] {
  return alignLights(
    lightInspection(asset).map((p) => {
      if (p.k === COAX_LIGHT) return { ...p, parent: 3, lightDistance: 86 };
      if (p.k === RING_LIGHT) return { ...p, parent: 3, lightDistance: 110 };
      return p;
    }),
  );
}

// Shallow bevels reveal the difference between grazing and axial incidence.
// The outer dimensions and inspection sequence are the same as in 6A.4.2.
export function lightingInspection(): Part[] {
  return mountedInspection(demoCoupon(0.7)).map((part) => {
    if (part.k !== RING_LIGHT && part.k !== COAX_LIGHT) return part;
    const ring = part.k === RING_LIGHT;
    return {
      ...part,
      lightOutput: {
        enabled: true,
        power: ring ? 85 : 65,
        color: ring ? "#49ceff" : "#ffbe70",
      },
    };
  });
}

// Same geometry, base colour, light rig and inspection times. Only the
// surface response varies across the three demonstration workpieces.
export function materialInspection(): Part[] {
  const surfaces = ["metal", "plastic", "matte"] as const;
  const parts = lightingInspection();
  parts
    .filter((p) => p.k === 7)
    .forEach((p, i) => {
      p.finish = presetFinish(surfaces[i]);
    });
  return parts;
}

// One coupon passes four independent stations. Station 03 deliberately
// fires late so the right edge of the field clips the workpiece.
export function multiInspection(): Part[] {
  const belt: Part = make(3, 1);
  belt.d = { length: 600, width: 104, speed: 110 };
  belt.motion = {
    actions: [{ id: 1, op: "Run", start: 0, value: 390, after: 0 }],
  };
  const asset = demoCoupon(0.65);
  const item: Part = {
    ...make(7, 2, -178.2, 62.5, 0, 1),
    asset,
    unit: "mm",
    rot: [0, 0, Math.PI / 2],
    name: "Demo · 01",
    color: "#ebba65",
    finish: presetFinish("metal"),
  };
  const cameras = [0, 1, 2, 3].map((i) => {
    const cam: Part = make(VISION, i + 3, -165 + 110 * i, 197, 0);
    cam.name = "CAM 0" + (i + 1);
    cam.showFov = false;
    cam.rot[1] = [0, Math.PI / 2, 0, -Math.PI / 8][i];
    cam.d = {
      ...cam.d,
      wd: 132,
      fovW: [68, 36, 56, 62][i],
      fovH: [44, 54, 36, 44][i],
      lens: i % 2,
    };
    cam.motion = {
      target: item.id,
      actions: [
        {
          id: i + 2,
          op: "Inspect",
          start: i === 2 ? 2.16 : i,
          value: 1,
          after: 0,
        },
      ],
    };
    return cam;
  });
  return [belt, item, ...cameras];
}

// Inspect the stationary part from the side, leaving the pick path clear.
export function sortingInspection(): Part[] {
  const belt: Part = make(3, 1, -245),
    item: Part = make(6, 2, 5, 60, 0, 1),
    cam: Part = make(VISION, 3, -90, 80, 261),
    robot: Part = make(11, 4, 0, 0, -200),
    good = make(15, 5, 200, 0, -95),
    bad = make(15, 6, 200, 0, 120);
  belt.d = { length: 510, width: 140, speed: 150 };
  belt.motion = {
    actions: [{ id: 1, op: "Run", after: 0, start: 0, value: 150 }],
  };
  item.d = { shape: 0, length: 58, width: 42, height: 40 };
  item.color = "#e2a454";
  Object.assign(cam.d, { mount: 5, fovW: 100, fovH: 68 });
  cam.motion = {
    target: 2,
    actions: [{ id: 2, op: "Inspect", after: 1, start: 0, value: 1 }],
  };
  good.name = "Tray OK";
  bad.name = "Tray NG";
  const pick = { op: "Transfer", item: 2, after: 2, start: 0, value: 1.8 };
  robot.motion = {
    actions: [
      { ...pick, id: 3, when: "ok", table: 5 },
      { ...pick, id: 4, when: "ng", table: 6 },
    ],
  };
  return [belt, item, cam, robot, good, bad];
}
