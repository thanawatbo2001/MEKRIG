import { boreDiameter, boreDepth } from "./parameters";
import { DoubleSide, FrontSide } from "three";
import { finishProps, type Finish } from "./workpieceFinish";
import { VisionLight } from "./VisionLight";
import { optics, isVisionLight } from "./visionLogic";
import { Equipment } from "./Equipment";
import { Mechanics } from "./Mechanics";
import { Kit, Solid, white } from "./SeriesC";
export const library = [
  ["โครงอะลูมิเนียม|Aluminum frame", { length: 500, profile: 40 }],
  ["กระบอกลม|Air cylinder", { bore: 40, stroke: 120, bar: 6, travel: 30 }],
  [
    "แกนเซอร์โว|Servo slide",
    { stroke: 350, speed: 500, acc: 2500, dec: 2500, travel: 50 },
  ],
  ["สายพาน|Conveyor", { length: 800, width: 260, speed: 150 }],
  ["โต๊ะหมุน|Index table", { angle: 90, stations: 4 }],
  ["เซนเซอร์|Sensor", { type: 0, on: 1 }],
  ["ชิ้นงาน|Workpiece", { shape: 0, length: 90, width: 70, height: 60 }],
  ["CAD", {}],
  ["ถาดป้อน • Bowl Feeder|Bowl Feeder", { radius: 140, speed: 100 }],
  [
    "รางป้อน • Linear Feeder|Linear Feeder",
    { length: 440, width: 60, speed: 100 },
  ],
  ["ชุดหยิบวาง|Pick and Place Unit", { reach: 600, height: 350, lift: 100 }],
  ["SCARA|SCARA Robot", { reach: 450, height: 340, lift: 100 }],
  ["หุ่นยนต์ 6 แกน|6-Axis Robot", { reach: 600, height: 380, lift: 120 }],
  ["หุ่นยนต์ Delta|Delta Robot", { reach: 520, height: 430, lift: 100 }],
  ["หุ่นยนต์ Cartesian|Cartesian Robot", { reach: 720, height: 390, lift: 100 }],
  ["ถาดรอง|Tray", { length: 240, width: 160, height: 12 }],
  ["กล้องตรวจสอบ|Vision Camera", optics],
  ["ไฟวงแหวน Ring|Ring light", { clearDiameter: 76, rim: 20, height: 18 }],
  ["ไฟ Co-axial|Co-axial light", { clearWidth: 72, rim: 8, height: 80 }],
] as const;
export type Vec = [number, number, number];
export function make(k: number, id: number, x = 0, y = 0, z = 0, parent = 0) {
  return {
    id,
    k,
    parent,
    name: "",
    pos: [x, y, z] as Vec,
    rot: [0, 0, 0] as Vec,
    size: [1, 1, 1] as Vec,
    d: { ...library[k]?.[1] } as Record<string, number>,
  };
}
export type Part = ReturnType<typeof make> & {
  catalog?: import("./catalog").Identity;
  toolCatalog?: import("./catalog").Identity;
  drive?: import("./cadDrive").Drive;
  showFov?: boolean;
  housing?: import("./housing").Housing;
  lightOutput?: { enabled: boolean; power: number; color: string };
  lightDistance?: number; // Lens face to light exit in the parent camera's frame (mm).
  piece?: number;
  asset?: import("./cad").Asset;
  unit?: "mm" | "m";
  color?: string;
  finish?: Finish;
  moving?: boolean;
  motion?: import("./motion").Spec;
  belt?: number;
  sensed?: number; // Runtime ID of the object occupying a sensor beam
  tool?: Vec;
  setup?: import("./robot").Setup;
  rig?: import("./robot").Rig;
  feed?: import("./robot").Feed;
  indexTable?: { clockwise?: boolean; numbers?: boolean; arrow?: boolean };
  batch?: number;
  gripped?: boolean;
  loaded?: boolean;
  rules?: import("./Safety").Rule[];
  fixed?: boolean;
  mates?: import("./mates").Mate[];
};
const gold = "#ff991a";
// One material for both views. Preserve the original, view-specific CAD
// shading until the user opts into a surface preset.
export function WorkpieceMaterial({
  p,
  optical = false,
}: {
  p: Part;
  optical?: boolean;
}) {
  const cad = !!p.asset;
  const color = p.color ?? (cad ? "#b7c1cb" : gold);
  const side = cad ? DoubleSide : FrontSide;
  if (p.finish)
    return (
      <meshPhysicalMaterial
        color={color}
        side={side}
        vertexColors={!cad && p.d.shape === 2}
        {...finishProps(p.finish)}
      />
    );
  return (
    <meshStandardMaterial
      color={color}
      side={side}
      vertexColors={!cad && p.d.shape === 2}
      metalness={cad ? (optical ? 0.37 : 0.25) : 0.32}
      roughness={cad ? (optical ? 0.39 : 0.65) : 0.44}
    />
  );
}

// Moulded seam and softened shoulders, with the same contact surfaces,
// dimensions and user-selected finish on every section.
export function workpiece(
  g: Kit,
  l: number,
  h: number,
  w: number,
  shape: number,
) {
  const r = Math.min(l, h, shape ? l : w) * 0.045;
  if (shape === 2) {
    g.ring(boreDiameter(l) / 2, l / 2, 0, boreDepth(h), white);
    g.drum(
      [0, boreDepth(h) - 0.05, 0],
      boreDiameter(l) / 2,
      0.1,
      "#253343",
      "y",
      64,
    );
    g.drum([0, h * 0.8, 0], l / 2, h * 0.4, white, "y", 64);
    return;
  }
  if (shape) {
    g.drum([0, r / 2, 0], l / 2 - r, r, white, "y", 48, l / 2);
    g.drum([0, (r + h * 0.16) / 2, 0], l / 2, h * 0.16 - r, white, "y", 48);
    g.drum([0, h * 0.17, 0], (l - r) / 2, h * 0.02, white, "y", 48);
    g.drum([0, (h * 1.18 - r) / 2, 0], l / 2, h * 0.82 - r, white, "y", 48);
    g.drum([0, h - r / 2, 0], l / 2, r, white, "y", 48, l / 2 - r);
    return;
  }
  g.box([0, h * 0.59, 0], [l, h * 0.82, w], white, r);
  g.box([0, h * 0.079, 0], [l, h * 0.158, w], white, r * 0.75);
  g.box([0, h * 0.17, 0], [l - r, h * 0.07, w - r], white);
}
export function Model({ p, optical = false }: { p: Part; optical?: boolean }) {
  if (isVisionLight(p.k)) return <VisionLight p={p} optical={optical} />;
  if (p.k === 6)
    return (
      <Solid
        draw={workpiece}
        args={[p.d.length, p.d.height, p.d.width, p.d.shape]}
      >
        <WorkpieceMaterial p={p} optical={optical} />
      </Solid>
    );
  if (p.k >= 8 && p.k <= 14) return <Equipment p={p} />;
  return <Mechanics p={p} optical={optical} />;
}

export function transferDemo() {
  const belt: Part = make(3, 1, -270, 0, 0),
    item: Part = make(6, 2, -210, 60, 0, 1),
    table: Part = make(4, 3, 410),
    unit: Part = make(10, 4, 235, 0, -120);
  item.d = { ...item.d, length: 58, width: 48, height: 40 };
  table.d.angle = 90;
  belt.motion = {
    actions: [{ id: 1, op: "Run", start: 0, value: 540, after: 0 }],
  };
  unit.motion = {
    actions: [
      {
        id: 2,
        op: "Transfer",
        item: 2,
        table: 3,
        station: 1,
        start: 0.1,
        value: 1.8,
        after: 1,
      },
    ],
  };
  table.motion = {
    index: 1,
    actions: [{ id: 3, op: "Index", start: 0.35, value: 1, after: 2 }],
  };
  return [belt, item, table, unit];
}

export function feederDemo(): Part[] {
  const bowl: Part = make(8, 1, -300),
    rail: Part = make(9, 2, 41, 93),
    sensor: Part = make(5, 3, 245, 138, -60);
  rail.fixed = sensor.fixed = true;
  sensor.rot[1] = -Math.PI / 2;
  bowl.feed = { rail: 2, count: 6, rate: 180 };
  bowl.motion = {
    actions: [{ id: 1, op: "Feed", start: 0, value: 760, after: 0 }],
  };
  rail.motion = {
    actions: [{ id: 2, op: "Feed", start: 0, value: 820, after: 0 }],
  };
  return [bowl, rail, sensor, ...batchParts(bowl, 4, 6)];
}
export function batchParts(p: Part, id: number, count: number) {
  const pitch = p.feed?.pitch ?? 36,
    r = p.d.radius - 19;
  return Array.from({ length: count }, (_, i) => {
    const a = ((-i * pitch) / r) * (p.feed?.cw ? -1 : 1);
    const item: Part =
      p.k === 8
        ? make(
            6,
            id + i,
            r * Math.cos(a),
            153 - ((i * pitch) / (2 * Math.PI * r)) * 82,
            -r * Math.sin(a),
            p.id,
          )
        : make(6, id + i, -p.d.length / 2 + 12 + i * pitch, 60, 0, p.id);
    item.d = { length: 22, width: 16, height: 14, shape: 0 };
    item.batch = i;
    return item;
  });
}

export function cellDemo() {
  const scene = feederDemo();
  const robot: Part = make(11, 10, 0, 0, 160),
    table: Part = make(4, 11, 395, 0, -135),
    tray: Part = make(15, 12, 330, 0, 185);
  robot.setup = {
    j: [-80, 105, 95, 0],
    auto: true,
    speed: 500,
    accel: 1600,
    grip: 0.12,
    gripper: 1,
  };
  robot.d.reach = 750;
  robot.d.lift = 65;
  table.d.angle = 90;
  robot.motion = {
    actions: [
      {
        id: 3,
        op: "Transfer",
        value: 2,
        after: 2,
        start: 0.1,
        item: 4,
        table: 11,
        station: 3,
      },
      {
        id: 5,
        op: "Transfer",
        value: 2,
        after: 4,
        start: 0.2,
        item: 4,
        table: 12,
      },
    ],
  };
  table.motion = {
    index: 1,
    actions: [{ id: 4, op: "Index", after: 3, start: 0.1, value: 1 }],
  };
  scene[0].motion!.actions![0].value = 470;
  scene[1].motion!.actions![0].value = 430;
  return [...scene, robot, table, tray];
}
