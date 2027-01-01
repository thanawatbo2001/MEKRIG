import { planPockets, seatedPocket, transferLegs, type Seat, type Visit } from "./pockets";
import { indexSign, stationAngle } from "./indexTable";
import { validFinish } from "./workpieceFinish";
import { validOutput } from "./illumination";
import {
  modeOf,
  planHolds,
  pulses,
  runSeconds,
  runTime,
  settleTime,
  shotKey,
  validTrigger,
  type Trigger,
  type Hold,
  type Signal,
  type Miss,
  type ManualTimes,
} from "./triggers";
import {
  VISION,
  isVisionLight,
  isTarget,
  photograph,
  itemInspection,
  result,
  validCamera,
  type Report,
  type Override,
} from "./visionLogic";
import { validDrive } from "./cadDrive";
import { sensorZone } from "./sensor";
import { workpieceWidth } from "./parameters";
import { advance, rate, feedDistance } from "./feed";
import { linearJoint, home, forward, inverse, valid, limits } from "./robot";
import * as T from "three";
import type { Part, Vec } from "./model";
import { solve } from "./mates";
export type Action = {
  when?: "ok" | "ng";
  processingMs?: number;
  trigger?: Trigger;
  item?: number;
  point?: number;
  table?: number;
  station?: number;
  fixedStation?: boolean; // Load at the same world position after each index.
  id: number;
  op: string;
  start: number;
  value: number;
  after: number;
};
export type Spec = {
  flow?: number;
  extend?: number;
  retract?: number;
  index?: number;
  range?: number;
  target?: number;
  reject?: number;
  actions?: Action[];
};
export type Block = Action & {
  source?: number;
  edge?: number;
  occurrence?: number;
  resultKey?: string;
  holds?: Hold[];
  legs?: number[];
  part: number;
  from: number;
  to: number;
  begin: number;
  end: number;
  waiting: boolean;
  missedTrigger?: boolean;
  pocket?: number;
  pocketIssue?: string;
  indexSource?: number;
  indexVerdict?: ReturnType<typeof itemInspection>["state"];
};
export const ops = [
  "Wait",
  "Extend",
  "Move",
  "Run",
  "Index",
  "",
  "",
  "",
  "Feed",
  "Feed",
  "Transfer",
  "Transfer",
  "Transfer",
  "Transfer",
  "Transfer",
  "",
  "Inspect",
];
export const operation = (p: Part) =>
  p.drive ? (p.drive.mode === 2 ? "Move" : "Rotate") : ops[p.k];
export const labels: Record<string, string> = {
  Inspect: "ตรวจภาพ|Vision Inspect",
  Rotate: "หมุนแกน|Rotate axis",
  MoveJ: "MoveJ",
  MoveL: "MoveL",
  Release: "ปล่อย|Release",
  Feed: "ป้อน|Feed",
  Transfer: "หยิบ → วาง|Pick → Place",
  Wait: "รอ|Wait",
  Extend: "ยืด|Extend",
  Retract: "หด|Retract",
  Move: "เลื่อน|Move",
  Run: "เดินสายพาน|Run",
  Index: "หมุน|Index",
};
export const create = (p: Part, id: number, start: number): Action => ({
  id,
  op: operation(p),
  start,
  value: p.drive
    ? p.drive.mode === 2
      ? p.drive.stroke
      : p.drive.angle
    : p.k >= 10 && p.k <= 14
      ? 1.8
      : p.k === 8 || p.k === 9
        ? feedDistance(p.k, p.d)
        : p.k === 2
          ? p.d.stroke
          : p.k === 3
            ? p.d.length
            : 1,
  after: 0,
});
const clip = (x: number, max: number) => Math.min(max, Math.max(0, x));
export function servo(s: number, v: number, a: number, d: number) {
  const peak = Math.min(v, Math.sqrt((2 * s) / (1 / a + 1 / d))),
    up = peak / a,
    down = peak / d,
    cruise = peak ? Math.max(0, s / peak - (up + down) / 2) : 0;
  const duration = up + down + cruise;
  return {
    duration,
    at: (t: number) =>
      t <= 0
        ? 0
        : t >= duration
          ? s
          : t < up
            ? (a * t * t) / 2
            : t < up + cruise
              ? peak * (t - up / 2)
              : s - (d * (duration - t) ** 2) / 2,
  };
}
export function air(p: Part, back = false) {
  const { bore, bar, stroke } = p.d;
  const speed =
    300 *
    ((p.motion?.flow ?? 80) / 100) *
    Math.sqrt(bar / 6) *
    (40 / bore) ** 2;
  return (
    (back ? p.motion?.retract : p.motion?.extend) ||
    (stroke * (back ? 0.84 : 1)) / speed
  );
}
export function processingMs(p: Part, a?: Action) {
  const ms = a?.processingMs;
  return typeof ms === "number" && ms >= 1 && ms <= 100000
    ? ms
    : p.d.processing;
}
export function timing(p: Part, a: Action, from: number) {
  if (a.op === "Inspect")
    return {
      to: from,
      duration: settleTime(a) + (p.d.delay + processingMs(p, a)) / 1000,
    };
  if (a.op === "Release")
    return {
      to: from,
      duration:
        ((p.feed?.pitch ?? 36) / 2 + 11) / rate(p) +
        Math.sqrt((2 * Math.max(0, 60 + p.pos[1])) / 9810),
    };
  if (a.op === "Feed")
    return { to: from + a.value, duration: a.value / rate(p) };
  if (a.op === "MoveJ" || a.op === "MoveL") {
    const start = p.setup?.points?.[from - 1]?.j ?? home(p),
      to = (a.point ?? 0) + 1,
      end = p.setup?.points?.[to - 1]?.j;
    if (!end) return { to: from, duration: 0 };
    const length = new T.Vector3(...forward(p, start).pos).distanceTo(
      new T.Vector3(...forward(p, end).pos),
    );
    const acc = p.setup?.accel ?? 1800;
    const seconds =
      a.op === "MoveL"
        ? servo(length, p.setup?.speed ?? 450, acc, acc).duration
        : Math.max(
            ...end.map(
              (n, i) =>
                Math.abs(n - start[i]) /
                (linearJoint(p.k, i)
                  ? (p.setup?.speed ?? 450)
                  : (p.setup?.jSpeed ?? 120)),
            ),
          );
    return { to, duration: Math.max(0.02, seconds) };
  }

  const d = p.d;
  if (a.op === "Transfer")
    return { to: from, duration: a.value + 2 * (p.setup?.grip ?? 0) };
  if (a.op === "Wait") return { to: from, duration: a.value };
  if (p.drive) {
    const d = p.drive;
    const to = clip(a.value, d.mode === 2 ? d.stroke : d.angle);
    const travel = Math.abs(to - from);
    const duration =
      d.mode === 2
        ? servo(travel, d.speed, d.acc, d.dec).duration
        : travel / d.jSpeed;
    return { to, duration };
  }
  const to =
    p.k === 1
      ? a.op === "Extend"
        ? d.stroke
        : 0
      : p.k === 2
        ? clip(a.value, d.stroke)
        : from + (p.k === 4 ? indexSign(p) * d.angle * a.value : a.value);
  const s = Math.abs(to - from);
  const duration =
    p.k === 1
      ? (air(p, to < from) * s) / d.stroke
      : p.k === 2
        ? servo(s, d.speed, d.acc, d.dec).duration
        : [3, 8, 9].includes(p.k)
          ? s / d.speed
          : (p.motion?.index ?? 0.5) * a.value;
  return { to, duration };
}
function position(p: Part, b: Block, t: number) {
  if (b.op === "Run")
    return Math.min(b.to, b.from + runSeconds(b, t) * p.d.speed);
  const total = b.end - b.begin,
    u = total ? clip((t - b.begin) / total, 1) : 1;
  if (b.op === "Release") return b.from;
  if (b.op === "Wait") return b.from;
  if (u >= 1) return b.to;
  const diff = b.to - b.from,
    d = p.drive ?? p.d;
  if (p.k === 2 || p.drive?.mode === 2)
    return (
      b.from +
      Math.sign(diff) *
        servo(Math.abs(diff), d.speed, d.acc, d.dec).at(t - b.begin)
    );
  if (p.drive) return b.from + diff * u;
  if (p.k === 4) {
    const n = u * b.value,
      f = n % 1;
    return (
      b.from +
      (diff / b.value) * (Math.floor(n) + (1 - Math.cos(Math.PI * f)) / 2)
    );
  }
  return (
    b.from +
    diff *
      (p.k === 1 ? u - (0.65 * Math.sin(2 * Math.PI * u)) / (2 * Math.PI) : u)
  );
}
// Reconstruct release from cumulative belt travel so seeking and looping are deterministic.
function flights(parts: Part[], blocks: Block[]) {
  const paths = new Map<
    number,
    {
      intervals?: number[][];
      start: number;
      end: number;
      at: (t: number) => Vec;
    }
  >();
  const world = new Map<number, T.Matrix4>();
  function matrix(p: Part): T.Matrix4 {
    if (world.has(p.id)) return world.get(p.id)!;
    const m = new T.Matrix4().compose(
      new T.Vector3(...p.pos),
      new T.Quaternion().setFromEuler(new T.Euler(...p.rot)),
      new T.Vector3(...p.size),
    );
    const parent = parts.find((a) => a.id === p.parent);
    if (parent) m.premultiply(matrix(parent));
    world.set(p.id, m);
    return m;
  }
  const g = 9810;
  const surfaces = parts
    .filter((h) => [0, 3, 4, 9, 15].includes(h.k))
    .map((h) => {
      const m = matrix(h),
        height =
          h.k === 4
            ? 82.5
            : h.k === 0
              ? h.d.profile
              : h.k === 15
                ? h.d.height
                : 60;
      return {
        h,
        m,
        inv: m.clone().invert(),
        height,
        top: new T.Vector3(0, height, 0).applyMatrix4(m).y,
      };
    })
    .sort((a, b) => b.top - a.top);
  for (const p of parts) {
    if (
      p.fixed ||
      p.k === VISION ||
      isVisionLight(p.k) ||
      p.drive ||
      p.rig?.robot ||
      p.batch !== undefined ||
      p.mates?.some((a) => !a.off)
    )
      continue;
    const cargo = p.k === 6 || p.k === 7;
    const child = !!p.parent;
    if (
      child &&
      (!cargo || !surfaces.some(({ h }) => h.k === 3 && h.id === p.parent))
    )
      continue;
    const unit = p.unit === "m" ? 1000 : 1;
    const l = (p.d.length ?? 0) / 2,
      w = (workpieceWidth(p.d) ?? 0) / 2;
    const local = p.asset
      ? p.asset.geo
          .boundingBox!.clone()
          .applyMatrix4(new T.Matrix4().makeScale(unit, unit, unit))
      : cargo
        ? new T.Box3(
            new T.Vector3(-l, 0, -w),
            new T.Vector3(l, p.d.height ?? 0, w),
          )
        : new T.Box3(new T.Vector3(), new T.Vector3());
    const bounds = local.clone().applyMatrix4(matrix(p)),
      bottom = bounds.min.y;
    const center = bounds.getCenter(new T.Vector3());
    const surface = surfaces.find(({ h, m, inv, top }) => {
      if (
        h.id === p.id ||
        h.parent === p.id ||
        top > bottom + 0.001 ||
        top < 0 ||
        Math.abs(m.elements[1]) + Math.abs(m.elements[9]) > 1e-6
      )
        return false;
      const { x, z } = center.clone().applyMatrix4(inv);
      return h.k === 4
        ? Math.hypot(x, z) <= 135
        : Math.abs(x) <= h.d.length / 2 &&
            Math.abs(z) <= (h.d.width ?? h.d.profile) / 2;
    });
    const drop = Math.max(0, bottom - (surface?.top ?? 0)),
      hit = Math.sqrt((2 * drop) / g);
    // A conveyor parent defines coordinates, not a physical constraint.
    const parentInv = child
      ? matrix(parts.find((a) => a.id === p.parent)!)
          .clone()
          .invert()
      : undefined;
    const localPoint = (point: T.Vector3): Vec =>
      (parentInv ? point.applyMatrix4(parentInv) : point).toArray() as Vec;
    const initial = new T.Vector3().setFromMatrixPosition(matrix(p));
    const fall = (t: number): Vec => {
      const point = initial.clone();
      point.y -= Math.min(drop, (g * t * t) / 2);
      return localPoint(point);
    };
    if (drop > 0) paths.set(p.id, { start: 0, end: hit, at: fall });
    else if (child)
      paths.set(p.id, { start: 0, end: 0, at: () => p.pos, intervals: [] });
    if (!cargo || surface?.h.k !== 3) continue;
    const { h: host, m, inv } = surface;
    const runs = blocks.filter(
      (b) =>
        b.part === host.id && b.op === "Run" && !b.waiting && b.to > b.from,
    );
    if (!runs.length) continue;
    const distance = (t: number) =>
      runs.reduce((sum, b) => sum + runSeconds(b, t) * host.d.speed, 0);
    const offset = distance(hit);
    const origin = initial.clone();
    origin.y -= drop;
    origin.applyMatrix4(inv);
    const travel = Math.max(
      0,
      host.d.length / 2 -
        local.applyMatrix4(inv.clone().multiply(matrix(p))).min.x,
    );
    const run = runs.find((b) => b.end >= hit && b.to >= travel + offset);
    const start = run
      ? runTime(run, (travel + offset - run.from) / host.d.speed)
      : Infinity;
    const velocity = new T.Vector3(host.d.speed, 0, 0)
      .applyMatrix4(m)
      .sub(new T.Vector3().setFromMatrixPosition(m));
    const height = Math.max(
      0,
      bottom - drop + (velocity.y * travel) / host.d.speed,
    );
    const dt = (velocity.y + Math.sqrt(velocity.y ** 2 + 2 * g * height)) / g;

    const ride = (t: number): Vec => {
      if (t < hit) return fall(t);
      const point = origin.clone();
      point.x += t >= start ? travel : distance(t) - offset;
      point.applyMatrix4(m);
      const elapsed = clip(t - start, dt);
      point.addScaledVector(velocity, elapsed);
      point.y -= (g * elapsed ** 2) / 2;
      return localPoint(point);
    };
    if (run || drop)
      paths.set(p.id, {
        start: drop ? 0 : start,
        end: run ? start + dt : hit,
        at: ride,
        intervals: [
          ...(drop ? [[0, hit]] : []),
          ...(run ? [[start, start + dt]] : []),
        ],
      });
    else paths.set(p.id, { start: 0, end: 0, at: ride, intervals: [] });
  }
  return paths;
}

export function worldOf(scene: Part[], p: Part): T.Matrix4 {
  const host = scene.find((a) => a.id === p.parent);
  const v = new T.Vector3(...p.pos);
  if (host && p.moving && [1, 2].includes(host.k))
    v.x += host.d.stroke * (host.d.travel / 100 - (host.k === 2 ? 0.5 : 0));
  const local = new T.Matrix4().compose(
    v,
    new T.Quaternion().setFromEuler(new T.Euler(...p.rot)),
    new T.Vector3(...p.size),
  );
  return host ? worldOf(scene, host).multiply(local) : local;
}
function transform(p: Part, m: T.Matrix4): Part {
  const v = new T.Vector3(),
    q = new T.Quaternion(),
    scale = new T.Vector3();
  m.decompose(v, q, scale);
  return {
    ...p,
    moving: false,
    pos: v.toArray(),
    rot: new T.Euler().setFromQuaternion(q).toArray().slice(0, 3) as Vec,
    size: scale.toArray(),
    mates: undefined,
  };
}
// Deleting a parent keeps the child's design pose even in a paused preview.
export function detachChild(parts: Part[], part: Part): Part {
  return {
    ...transform(part, worldOf(parts, part)),
    lightDistance: undefined,
    parent: 0,
    mates: part.mates,
  };
}
// Keep the design tree intact. Only the simulation pose changes.
function put(scene: Part[], p: Part, m: T.Matrix4) {
  const parent = scene.find((a) => a.id === p.parent);
  return transform(p, parent ? worldOf(scene, parent).invert().multiply(m) : m);
}
function carrier(a: Part, parts: Part[]) {
  if (a.fixed || ![6, 7].includes(a.k)) return;
  const refs = a.mates?.filter((m) => !m.off);
  if (!refs?.length || !refs.every((m) => m.b.id === refs[0].b.id)) return;
  return parts.find((p) => p.id === refs[0].b.id && [3, 4, 8, 9].includes(p.k));
}
const poses = new WeakMap<Block, T.Matrix4>();
// Compute five stop-to-stop legs in world millimetres. The pickup pose is
// sampled at the scheduled start, not taken from the unplayed design.
function transferTimes(
  parts: Part[],
  prev: Block[],
  p: Part,
  a: Action,
  t: number,
) {
  const scene = sample(parts, prev, t);
  const robot = scene.find((b) => b.id === p.id)!,
    item = scene.find((b) => b.id === a.item)!,
    dest = scene.find((b) => b.id === a.table)!;
  const rest = new T.Vector3(...forward(robot).pos).applyMatrix4(
    worldOf(scene, robot),
  );
  const height = item.asset
    ? item.asset.geo.boundingBox!.getSize(new T.Vector3()).y *
      (item.unit === "m" ? 1000 : 1) *
      item.size[1]
    : item.d.height * item.size[1];
  const pick = new T.Vector3(
    0,
    item.asset ? height / 2 : height,
    0,
  ).applyMatrix4(worldOf(scene, item));
  const angle =
    dest.k === 4
      ? stationAngle(
          dest,
          a.station ?? 1,
          a.fixedStation
            ? parts.find((p) => p.id === dest.id)!.d.angle
            : dest.d.angle,
        )
      : 0;
  const place = (
    dest.k === VISION
      ? new T.Vector3(0, dest.d.wd + height, 0)
      : dest.k === 4
        ? new T.Vector3(
            108 * Math.cos(angle),
            82.5 + height,
            -108 * Math.sin(angle),
          )
        : new T.Vector3(
            dest.k === 15 ? 0 : -dest.d.length / 2 + 45,
            (dest.k === 15 ? dest.d.height : 60) + height,
            0,
          )
  ).applyMatrix4(worldOf(scene, dest));
  if (dest.k === 15 && dest.d.wall > 0) place.y += dest.d.wall + 12;
  const high = Math.max(pick.y, place.y) + p.d.lift;
  const speed = p.setup?.speed ?? 450,
    acc = p.setup?.accel ?? 1800;
  return [
    rest.distanceTo(pick),
    high - pick.y,
    Math.hypot(pick.x - place.x, pick.z - place.z),
    high - place.y,
    place.distanceTo(rest),
  ].map((length) => Math.max(0.001, servo(length, speed, acc, acc).duration));
}

export function isPickable(p: Part) {
  return [6, 7].includes(p.k) && !p.fixed && !p.drive;
}
export function transferIssue(parts: Part[], a: Action) {
  const missingItem = !parts.some((p) => p.id === a.item && isPickable(p));
  const destination = parts.find((p) => p.id === a.table && isDestination(p));
  if (missingItem && !destination)
    return "เลือกชิ้นงานและจุดวาง|Select item and destination";
  if (missingItem) return "เลือกชิ้นงานที่จะหยิบ|Select a workpiece";
  if (!destination) return "เลือกจุดวางชิ้นงาน|Select a destination";
  const station = a.station ?? 1;
  if (
    destination.k === 4 &&
    (!Number.isInteger(station) || station < 1 || station > destination.d.stations)
  )
    return "เลือกสถานีที่มีบนโต๊ะ|Select a valid table station";
  if (a.value <= 0) return "ตั้งเวลามากกว่า 0 วินาที|Set duration above 0 s";
}
export function isDestination(p: Part) {
  return [3, 4, 9, 15].includes(p.k) || (p.k === VISION && p.d.mount === 1);
}
function handoff(
  parts: Part[],
  scene: Part[],
  blocks: Block[],
  time: number,
  paths: ReturnType<typeof flights>,
) {
  const transfers = blocks
    .filter((b) => b.op === "Transfer" && !b.waiting && b.begin <= time)
    .sort((a, b) => a.begin - b.begin);
  const heldAtLens = new Map<number, number>();
  const stacks = new Map<number, number>();
  for (const b of transfers) {
    const robot = scene.find((a) => a.id === b.part),
      item = scene.find((a) => a.id === b.item),
      table = scene.find((a) => a.id === b.table);
    if (
      !robot ||
      !item ||
      !table ||
      item.fixed ||
      !isDestination(table) ||
      ![6, 7].includes(item.k)
    )
      continue;
    let start = poses.get(b);
    if (!start) {
      const prior = sample(parts, blocks, b.begin, paths, true);
      const previous = transfers
        .filter(
          (other) =>
            other.item === b.item && other.end <= b.begin && other !== b,
        )
        .at(-1);
      if (previous) handoff(parts, prior, [previous], b.begin, paths);
      start = worldOf(
        prior,
        prior.find((a) => a.id === item.id)!,
      );
      poses.set(b, start);
    }
    const grip = robot.setup?.grip ?? 0;
    const [approach, up, travel, down, back] =
      transferLegs(b);
    const elapsed = time - b.begin;
    const held = elapsed - approach - grip,
      release = up + travel + down;
    const reach = clip(Math.min(elapsed / approach, (b.end - time) / back), 1);
    const fraction =
      held < up
        ? 0.2 * clip(held / up, 1)
        : held < up + travel
          ? 0.2 + 0.6 * clip((held - up) / travel, 1)
          : 0.8 + 0.2 * clip((held - up - travel) / down, 1);
    // A placement is bound to one physical pocket. This also works when the
    // previous handoff is sampled alone to reconstruct the next pickup.
    const a = table.k === 4
      ? stationAngle(table, b.pocket ?? b.station ?? 1)
      : 0;
    const bottom = item.asset
      ? -item.asset.geo.boundingBox!.min.y *
        (item.unit === "m" ? 1000 : 1) *
        item.size[1]
      : 0;
    const top = item.asset
      ? item.asset.geo.boundingBox!.max.y *
        (item.unit === "m" ? 1000 : 1) *
        item.size[1]
      : item.d.height * item.size[1];
    const offset =
      (table.belt ?? 0) -
      blocks
        .filter(
          (x) =>
            !x.waiting && x.part === table.id && ["Run", "Feed"].includes(x.op),
        )
        .reduce(
          (v, x) =>
            v +
            (x.op === "Run"
              ? runSeconds(x, b.end) * table.d.speed
              : x.value * clip((b.end - x.begin) / (x.end - x.begin || 1), 1)),
          0,
        );
    // An upward lens is a holding waypoint, not a physical placement surface.
    const inspecting = table.k === VISION;
    const fromCamera = heldAtLens.get(item.id) === robot.id;
    if (inspecting) heldAtLens.set(item.id, robot.id);
    else heldAtLens.delete(item.id);
    const dest = inspecting
      ? worldOf(scene, table).multiply(
          new T.Matrix4().makeTranslation(0, table.d.wd + bottom, 0),
        )
      : table.k !== 4
        ? worldOf(scene, table).multiply(
            new T.Matrix4().makeTranslation(
              table.k === 15
                ? 0
                : -table.d.length / 2 + 45 + Math.max(0, offset),
              (table.k === 15 ? table.d.height : 60) + bottom,
              0,
            ),
          )
        : worldOf(scene, table)
            .multiply(new T.Matrix4().makeRotationY(a))
            .multiply(new T.Matrix4().makeTranslation(108, 82.5 + bottom, 0));
    const bin = table.k === 15 && table.d.wall > 0;
    const level = stacks.get(table.id) ?? 0;
    if (bin) stacks.set(table.id, level + top + bottom);
    const drop = bin ? Math.max(table.d.wall - level, 0) + 12 : 0;
    const q = new T.Quaternion(),
      s = new T.Vector3(),
      v = new T.Vector3();
    start.decompose(v, q, s);
    const goal = new T.Vector3().setFromMatrixPosition(dest);
    goal.y += level;
    const clear = Math.max(v.y, goal.y + drop) + robot.d.lift;
    const ease = (u: number) => (1 - Math.cos(Math.PI * clip(u, 1))) / 2;
    const cross = ease((fraction - 0.2) / 0.6);
    const target = v.clone().lerp(goal, cross);
    target.y =
      fraction < 0.2
        ? T.MathUtils.lerp(v.y, clear, ease(fraction / 0.2))
        : T.MathUtils.lerp(clear, goal.y, ease((fraction - 0.8) / 0.2));
    q.slerp(
      new T.Quaternion().setFromRotationMatrix(
        new T.Matrix4().extractRotation(dest),
      ),
      cross,
    );
    const objectPos = target.clone();
    if (drop) {
      target.y += drop * ease((fraction - 0.8) / 0.2);
      objectPos.y =
        target.y -
        Math.min(drop, 4905 * Math.max(0, held - release - grip) ** 2);
    }
    const next = put(scene, item, new T.Matrix4().compose(objectPos, q, s));
    scene[scene.indexOf(item)] = next;
    if (
      time <= b.end ||
      (inspecting &&
        !transfers.some((n) => n.part === b.part && n.begin > b.begin))
    ) {
      const tool = target
        .clone()
        .add(new T.Vector3(0, top, 0))
        .applyMatrix4(worldOf(scene, robot).invert());
      const rest = new T.Vector3(...forward(robot).pos);

      scene[scene.indexOf(robot)] = {
        ...robot,
        tool: rest
          .lerp(
            tool,
            (inspecting && elapsed >= approach) ||
              (fromCamera && elapsed <= approach)
              ? 1
              : ease(reach),
          )
          .toArray(),
        gripped:
          (fromCamera || held >= 0) && (inspecting || held <= release + grip),
      };
    }
  }
  return scene;
}

export function sample(
  parts: Part[],
  blocks: Block[],
  time: number,
  paths = flights(parts, blocks),
  baseOnly = false,
  reports: Report[] = [],
) {
  const belt = new Map<number, number>(),
    turn = new Map<number, number>();
  let scene = parts
    .map((p) => {
      const b = blocks
        .filter((b) => b.part === p.id && !b.waiting && b.begin <= time)
        .at(-1);
      if (!b || p.k === VISION) return p;
      if (p.k >= 10) {
        const move = blocks
          .filter(
            (x) =>
              x.part === p.id &&
              !x.waiting &&
              x.begin <= time &&
              ["MoveJ", "MoveL"].includes(x.op),
          )
          .at(-1);
        if (!move) return p;
        const end = p.setup?.points?.[move.to - 1]?.j,
          start = p.setup?.points?.[move.from - 1]?.j ?? home(p);
        if (!end) return p;
        const u = clip((time - move.begin) / (move.end - move.begin), 1);
        const j = start.map((n, i) => n + (end[i] - n) * u);
        if (move.op === "MoveJ" || u >= 1)
          return { ...p, setup: { ...p.setup, j } };
        const a = new T.Vector3(...forward(p, start).pos),
          z = new T.Vector3(...forward(p, end).pos),
          distance = a.distanceTo(z),
          acc = p.setup?.accel ?? 1800;
        const fraction = distance
          ? servo(distance, p.setup?.speed ?? 450, acc, acc).at(
              time - move.begin,
            ) / distance
          : 1;
        const tool = a.lerp(z, fraction).toArray() as Vec;
        return {
          ...p,
          tool,
          setup: { ...p.setup, j: inverse(p, tool, j) ?? j },
        };
      }
      const x = position(p, b, time);
      if (p.drive) {
        // Every seek starts at the imported design pose. Distances are in mm,
        // independent of file units and display scale.
        const axis = new T.Vector3().setComponent(p.drive.axis, 1);
        const q = new T.Quaternion().setFromEuler(new T.Euler(...p.rot));
        if (p.drive.mode === 2)
          return {
            ...p,
            pos: new T.Vector3(...p.pos)
              .addScaledVector(axis.applyQuaternion(q), x)
              .toArray() as Vec,
          };
        q.multiply(
          new T.Quaternion().setFromAxisAngle(axis, (x * Math.PI) / 180),
        );
        return {
          ...p,
          rot: new T.Euler().setFromQuaternion(q).toArray().slice(0, 3) as Vec,
        };
      }
      if ([3, 8, 9].includes(p.k)) {
        belt.set(p.id, x);
        return { ...p, belt: x };
      }
      if (p.k === 4) {
        turn.set(p.id, (x * Math.PI) / 180);
        return { ...p, d: { ...p.d, angle: p.d.angle + x } };
      }
      return { ...p, d: { ...p.d, travel: (x * 100) / p.d.stroke } };
    })
    .map((p) => {
      if (p.fixed || p.drive) return p;
      const driven = carrier(p, parts);
      if (driven) {
        const mat = worldOf(parts, driven);
        const relative = mat.clone().invert().multiply(worldOf(parts, p));
        const move =
          driven.k === 4
            ? new T.Matrix4().makeRotationY(turn.get(driven.id) ?? 0)
            : driven.k === 8
              ? new T.Matrix4().makeRotationY(
                  (belt.get(driven.id) ?? 0) / (driven.d.radius - 19),
                )
              : new T.Matrix4().makeTranslation(belt.get(driven.id) ?? 0, 0, 0);
        return put(parts, p, mat.multiply(move).multiply(relative));
      }
      const path = paths.get(p.id);
      if (path && (path.intervals || time >= path.start))
        return { ...p, pos: path.at(time) };
      const bowl = parts.find((a) => a.id === p.parent && a.k === 8);
      if (bowl && belt.has(bowl.id) && (p.k === 6 || p.k === 7)) {
        const angle = belt.get(bowl.id)! / (bowl.d.radius - 19);
        return transform(
          p,
          new T.Matrix4()
            .makeRotationY(angle)
            .multiply(
              new T.Matrix4().compose(
                new T.Vector3(...p.pos),
                new T.Quaternion().setFromEuler(new T.Euler(...p.rot)),
                new T.Vector3(...p.size),
              ),
            ),
        );
      }
      if (belt.has(p.parent) && (p.k === 6 || p.k === 7 || p.moving)) {
        const pos = [...p.pos] as Vec;
        pos[0] += belt.get(p.parent)!;
        return { ...p, pos };
      }
      if (turn.has(p.parent)) {
        const q = new T.Quaternion().setFromAxisAngle(
          new T.Vector3(0, 1, 0),
          turn.get(p.parent)!,
        );
        return {
          ...p,
          pos: new T.Vector3(...p.pos).applyQuaternion(q).toArray() as Vec,
          rot: new T.Euler()
            .setFromQuaternion(
              q.multiply(
                new T.Quaternion().setFromEuler(new T.Euler(...p.rot)),
              ),
            )
            .toArray()
            .slice(0, 3) as Vec,
        };
      }
      return p;
    });
  if (scene.some((p) => p.mates?.length)) scene = solve(scene, false).parts;
  scene = advance(scene, blocks, time);
  if (baseOnly) return scene;
  scene = handoff(parts, scene, blocks, time, paths);
  scene = applyRig(scene);
  // A completed rejection supersedes the ordinary material path for this cycle.
  // The tray is a logical destination, not a simulated ejector mechanism.
  const rejected = new Set<number>();
  const levels = new Map<number, number>();
  for (const r of reports) {
    const target = r.source ?? r.shot?.item;
    if (!r.ng || !target || time < r.end || rejected.has(target)) continue;
    const i = scene.findIndex((p) => p.id === target);
    if (i < 0) continue;
    const item = scene[i];
    rejected.add(item.id);
    const tray = scene.find((p) => p.id === r.tray && p.k === 15);
    if (tray && !item.fixed) {
      const box = item.asset?.geo.boundingBox,
        unit = item.unit === "m" ? 1000 : 1;
      const level = levels.get(tray.id) ?? 0;
      const bottom = (box?.min.y ?? 0) * unit * item.size[1];
      const m = worldOf(scene, tray)
        .multiply(
          new T.Matrix4().makeTranslation(0, tray.d.height + level - bottom, 0),
        )
        .scale(new T.Vector3(...item.size));
      levels.set(
        tray.id,
        level +
          (box ? (box.max.y - box.min.y) * unit : item.d.height) * item.size[1],
      );
      scene[i] = { ...transform(item, m), parent: 0, color: "#ff3957" };
    } else scene[i] = { ...item, color: "#ff3957" };
  }
  const world = new Map<number, T.Matrix4>();
  function matrix(p: Part): T.Matrix4 {
    if (world.has(p.id)) return world.get(p.id)!;
    const host = scene.find((a) => a.id === p.parent),
      v = new T.Vector3(...p.pos);
    if (host && p.moving && [1, 2].includes(host.k))
      v.x += host.d.stroke * (host.d.travel / 100 - (host.k === 2 ? 0.5 : 0));
    const m = new T.Matrix4().compose(
      v,
      new T.Quaternion().setFromEuler(new T.Euler(...p.rot)),
      new T.Vector3(...p.size),
    );
    if (host) m.premultiply(matrix(host));
    world.set(p.id, m);
    return m;
  }
  return scene.map((s) => {
    if (s.k !== 5) return s;
    const inv = matrix(s).clone().invert(),
      zone = sensorZone(s).expandByScalar(1e-6);
    const on = scene.find((p) => {
      if (
        p === s ||
        !(s.motion?.target ? p.id === s.motion.target : p.k === 6 || p.k === 7)
      )
        return false;
      const d = p.d,
        halfWidth = (workpieceWidth(d) ?? 20) / 2,
        scale = p.unit === "m" ? 1000 : 1;
      const box = p.asset
        ? p.asset.geo.boundingBox!.clone()
        : new T.Box3(
            new T.Vector3(-(d.length ?? 20) / 2, 0, -halfWidth),
            new T.Vector3((d.length ?? 20) / 2, d.height ?? 20, halfWidth),
          );
      return zone.intersectsBox(
        box.applyMatrix4(
          inv
            .clone()
            .multiply(matrix(p))
            .scale(new T.Vector3(scale, scale, scale)),
        ),
      );
    });
    return {
      ...s,
      sensed: on && isTarget(on) ? on.id : undefined,
      d: { ...s.d, on: Number(!!on) },
    };
  });
}
export function compile(
  parts: Part[],
  overrides: Record<number, Override> = {},
  manual: ManualTimes = {},
  latched: Record<string, Override> = {},
) {
  let missed: Miss[] = [];

  let reports: Report[] = [];
  const sensors = parts.filter((p) => p.k === 5),
    list = parts.flatMap((p) =>
      (p.motion?.actions ?? []).map((a) => ({ ...a, part: p.id })),
    );
  const indexes = new Map(list.filter(a => a.op === "Index").map(a => [a.id, a.part]));
  const sortRoutes = new Set(list
    .filter(a => a.op === "Transfer" && a.when && indexes.has(a.after))
    .map(a => indexes.get(a.after) + "/" + a.item));
  const ids = new Set(list.map((a) => a.id));
  if (ids.size !== list.length || list.length > 5000) throw Error();
  for (const p of parts) {
    if (p.k === 4 && (!Number.isInteger(p.d.stations) || p.d.stations < 1 || p.d.stations > 64))
      throw Error("Invalid station count");
    if (!validFinish(p)) throw Error("Invalid surface finish");
    if (!validOutput(p)) throw Error("Invalid light output");
    if (
      isVisionLight(p.k) &&
      (p.motion?.actions?.length ||
        Object.values(p.d).some(
          (n) => !Number.isFinite(n) || n < 1 || n > 100000,
        ))
    )
      throw Error("Invalid vision light settings");
    if (p.k === VISION && !validCamera(p))
      throw Error("Invalid vision settings");
    if (
      [1, 2, 3, 4, 8, 9].includes(p.k) &&
      Object.entries(p.d).some(([k, v]) => k !== "travel" && v <= 0)
    )
      throw Error();
    if (p.k === 8 && p.d.radius <= 19) throw Error();
    if (p.k >= 10 && p.k <= 14) {
      const count = p.k === 13 ? 3 : p.k === 12 ? 6 : 4;
      if (
        home(p).length !== count ||
        limits(p).length !== count ||
        !valid(p, home(p)) ||
        !forward(p).pos.every(Number.isFinite)
      )
        throw Error();
      for (const point of p.setup?.points ?? [])
        if (
          !valid(p, point.j) ||
          !forward(p, point.j).pos.every(Number.isFinite)
        )
          throw Error();
    }
    if (
      p.rig &&
      (![0, 1, 2].includes(p.rig.axis) ||
        p.rig.pivot.length !== 3 ||
        !p.rig.pivot.every(Number.isFinite))
    )
      throw Error();
    if (
      p.rules !== undefined &&
      (!Array.isArray(p.rules) ||
        p.rules.some(
          (r) =>
            !["blocked", "home"].includes(r.type) ||
            !Number.isInteger(r.source) ||
            !Number.isFinite(r.delay) ||
            r.delay < 0 ||
            typeof r.enabled !== "boolean",
        ))
    )
      throw Error();
    if (
      p.drive !== undefined &&
      (p.k !== 7 ||
        !p.asset ||
        p.fixed ||
        p.moving ||
        p.rig?.robot ||
        !validDrive(p.drive))
    )
      throw Error();
    const spec = p.motion ?? {};
    if (spec.actions !== undefined && !Array.isArray(spec.actions))
      throw Error();
    if (
      (spec.flow ?? 80) < 10 ||
      (spec.flow ?? 80) > 100 ||
      Object.entries(spec).some(
        ([k, v]) => k !== "actions" && (!Number.isFinite(v) || Number(v) < 0),
      )
    )
      throw Error();
    for (const a of spec.actions ?? []) {
      if (
        !validTrigger(a) ||
        (a.fixedStation !== undefined && typeof a.fixedStation !== "boolean") ||
        (a.when !== undefined &&
          ((a.when !== "ok" && a.when !== "ng") ||
            a.after < 0 ||
            modeOf(a) === "manual")) ||
        !Number.isSafeInteger(a.id) ||
        a.id <= 0 ||
        !Number.isFinite(a.start) ||
        a.start < 0 ||
        !Number.isFinite(a.value) ||
        a.value < 0 ||
        !Number.isInteger(a.after) ||
        ![
          operation(p),
          "Wait",
          p.k === 1 ? "Retract" : "",
          ...(p.k === 9 ? ["Release"] : []),
          ...(p.k >= 10 && p.k <= 14 ? ["MoveJ", "MoveL"] : []),
        ].includes(a.op) ||
        !labels[a.op] ||
        (a.op === "Index" && (!Number.isInteger(a.value) || !a.value))
      )
        throw Error();
    }
  }
  const initialSeats: Seat[] = [];
  const tables = new Map(parts.filter(p => p.k === 4).map(p => [p.id, p]));
  for (const item of parts) {
    if (!tables.size) break;
    if (!isPickable(item)) continue;
    const table = carrier(item, parts) ?? tables.get(item.parent);
    if (table?.k !== 4) continue;
    const local = new T.Vector3().setFromMatrixPosition(
      worldOf(parts, table).invert().multiply(worldOf(parts, item)),
    );
    // Only count payloads resting on the platen, not overhead fixtures.
    const bottom = (item.asset?.geo.boundingBox?.min.y ?? 0) *
      (item.unit === "m" ? 1000 : 1) * item.size[1];
    if (Math.abs(local.y + bottom - 82.5) > 1) continue;
    const pocket = seatedPocket(table, local.x, local.z);
    if (pocket) initialSeats.push({table:table.id, pocket, item:item.id});
  }
  let visits: Visit[] = [];
  let edges = new Map<number, number>(),
    blocks: Block[] = [],
    signals: Signal[] = [],
    duration = 0;
  const eventDriven = list.some((a) => a.op === "Inspect" && a.after < 0);
  const maxPasses = list.length + (eventDriven ? 16 : 2);
  const ordered = [
    ...parts.filter((p) => p.k === VISION),
    ...parts.filter((p) => p.k !== VISION),
  ];
  for (let pass = 0; pass <= maxPasses; pass++) {
    const prev = blocks;
    missed = [];
    blocks = [];
    // Cameras use the preceding pass's sensor readings. Apply their stops to
    // the belt immediately, before sampling the next set of sensor readings.
    let holdPlans: Map<number, Hold[]> | undefined;
    for (const p of ordered) {
      if (p.k !== VISION && !holdPlans) holdPlans = planHolds(prev, blocks);
      let from = [1, 2].includes(p.k) ? (p.d.stroke * p.d.travel) / 100 : 0,
        last = 0;
      const starts = list
        .filter((a) => a.part === p.id)
        .flatMap((a) => {
          const invalid =
            (["MoveJ", "MoveL"].includes(a.op) &&
              !p.setup?.points?.[a.point ?? 0]) ||
            (a.op === "Transfer" && !!transferIssue(parts, a));
          // One block runs once, after the first matching completed shot.
          // A transfer can only consume a result for its configured workpiece.
          const indexSource = a.op === "Transfer" && a.when ? indexes.get(a.after) : undefined;
          const resultReport =
            a.when && !indexSource ?
            reports.find(
              (r) =>
                r.action === a.after &&
                r.ng === (a.when === "ng") &&
                (a.op !== "Transfer" || a.item === (r.source ?? r.shot?.item)),
            ) : undefined;
          const after = invalid
            ? undefined
            : a.when && !indexSource
              ? resultReport?.end
              : a.after < 0
                ? edges.get(-a.after)
                : a.after
                  ? prev.find((b) => b.id === a.after && !b.waiting)?.end
                  : 0;
          // Transfer after Index samples the selected item's history when
          // the index + delay fires. Both branches see the same snapshot.
          const requested = (after ?? Infinity) + a.start;
          const inspection = indexSource && Number.isFinite(requested)
            ? itemInspection(reports, a.item!, requested)
            : undefined;
          const base = inspection && inspection.state !== a.when ? Infinity : requested;
          const times =
            a.op === "Inspect"
              ? pulses(a, p, parts, prev, signals, manual, base)
              : [];
          // Keep one selectable placeholder even when no edge was received.
          return (
            times.length
              ? times
              : [
                  {
                    time: a.op === "Inspect" ? Infinity : base,
                    occurrence: 0,
                    source: undefined,
                    edge: undefined,
                  },
                ]
          ).map((x) => ({
            ...a, ...x, indexSource, indexVerdict: inspection?.state,
            resultKey: inspection?.report?.key ?? resultReport?.key,
          }));
        })
        .sort((a, b) => a.time - b.time || a.id - b.id);
      const skipped = new Map<number, Block>();
      const accepted = new Set<number>();
      for (const a of starts) {
        const { duration: dt, to } = timing(p, a, from),
          waiting = !Number.isFinite(a.time),
          begin = waiting ? 0 : Math.max(last, a.time);
        if (!Number.isFinite(dt) || dt < 0) throw Error();
        if (
          a.op === "Inspect" &&
          modeOf(a) !== "timeline" &&
          a.time < last - 1e-7
        ) {
          missed.push({ camera: p.id, time: a.time, source: a.source });
          if (!skipped.has(a.id))
            skipped.set(a.id, {
              ...a,
              from,
              to,
              begin: 0,
              end: 0,
              waiting: true,
              missedTrigger: true,
              source: undefined,
            });
          continue;
        }
        if (a.op === "Inspect") accepted.add(a.id);
        const holds = holdPlans?.get(a.id);
        const paused = holds?.reduce((total, h) => total + h.duration, 0) ?? 0;
        const legs =
          !waiting && p.setup?.auto && a.op === "Transfer"
            ? transferTimes(parts, prev, p, a, begin)
            : undefined;
        const end =
          begin +
          paused +
          (legs
            ? legs.reduce((s, n) => s + n, 0) + 2 * (p.setup?.grip ?? 0)
            : dt);
        blocks.push({ ...a, from, to, begin, end, waiting, legs, holds });
        if (!waiting) {
          last = end;
          from = to;
        }
      }
      // An action missed on every pulse still needs an editable lane entry.
      for (const [id, block] of skipped)
        if (!accepted.has(id)) blocks.push(block);
    }

    visits = planPockets(parts, blocks, initialSeats, reports);
    const falls = flights(parts, blocks);
    reports = [];
    const routes = new Map<string, Block[]>();
    for (const b of blocks) {
      if (!b.resultKey || b.waiting) continue;
      const next = routes.get(b.resultKey) ?? [];
      next.push(b);
      routes.set(b.resultKey, next);
    }
    const shots = blocks.filter((b) => b.op === "Inspect" && !b.waiting);
    const exposureTime = (b: Block) =>
      b.begin +
      settleTime(b) +
      parts.find((p) => p.id === b.part)!.d.delay / 1000;
    for (const b of shots.sort((a, b) => exposureTime(a) - exposureTime(b))) {
      const capture = exposureTime(b);
      const image = sample(parts, blocks, capture, falls, false, reports);
      const c = image.find((p) => p.id === b.part)!;
      // Lock to the part seen at the trigger even when another part is closer to the lens at exposure.
      const shot = photograph(
        image,
        b.source ? { ...c, motion: { ...c.motion, target: b.source } } : c,
        worldOf,
      );
      const key = shotKey(c.id, b.id, b.occurrence);
      const mode = latched[key] ?? overrides[c.id] ?? "auto";
      const next = routes.get(key) ?? [];
      const target = b.source ?? shot?.item;
      const sortOnTable = sortRoutes.size > 0 && target !== undefined && visits.some(v =>
        v.item === target && v.from <= capture && capture < v.until &&
        sortRoutes.has(v.table + "/" + target)
      );
      reports.push({
        key,
        action: b.id,
        next: next.map((n) => n.id),
        mode,
        source: b.source,
        edge: b.edge,
        camera: c.id,
        begin: b.begin,
        capture,
        end: b.end,
        shot,
        ng: !result(shot, mode),
        // A programmed pick owns the move. Do not also teleport to the NG tray.
        tray: sortOnTable || next.some((n) => n.op === "Transfer")
          ? undefined
          : c.motion?.reject,
      });
    }
    duration = Math.max(
      ...Array.from(falls.values(), (f) => f.end),
      0,
      ...blocks.filter((b) => !b.waiting).map((b) => b.end),
    );
    if (!Number.isFinite(duration)) throw Error();
    if (
      pass &&
      blocks.length === prev.length &&
      blocks.every(
        (b, i) =>
          b.id === prev[i].id &&
          b.source === prev[i].source &&
          b.pocket === prev[i].pocket &&
          b.resultKey === prev[i].resultKey &&
          b.occurrence === prev[i].occurrence &&
          JSON.stringify(b.holds) === JSON.stringify(prev[i].holds) &&
          b.begin === prev[i].begin &&
          b.end === prev[i].end &&
          b.waiting === prev[i].waiting,
      )
    )
      break;
    if (pass === maxPasses) throw Error("Unstable sequence");
    if (
      sensors.length &&
      (list.some((a) => a.after < 0) ||
        pass === 0 ||
        blocks.some((b, i) => b.end !== prev[i]?.end))
    ) {
      signals = [];
      edges = new Map();
      const open = new Map<number, Signal>();
      const speed = eventDriven
        ? Math.max(1, ...parts.filter((p) => p.k === 3).map((p) => p.d.speed))
        : 1;
      const step = eventDriven
        ? Math.max(Math.min(0.005, 5 / speed), Math.ceil(duration / 10) / 1000)
        : Math.max(0.01, duration / 1500);
      const steps = Math.max(1, Math.ceil(duration / step));
      for (let i = 0; i <= steps; i++) {
        const t = i === steps ? duration : i * step;
        for (const s of sample(parts, blocks, t, falls, false, reports).filter(
          (a) => a.k === 5,
        )) {
          if (s.d.on && !open.has(s.id)) {
            open.set(s.id, { id: s.id, start: t, end: t, item: s.sensed });
            if (!edges.has(s.id)) edges.set(s.id, t);
          }
          const signal = open.get(s.id);
          if (signal && s.d.on) signal.lastItem = s.sensed;
          if (signal && (!s.d.on || i === steps)) {
            signals.push({ ...signal, end: t, fell: !s.d.on });
            open.delete(s.id);
          }
        }
      }
    }
  }
  const paths = flights(parts, blocks);
  return {
    paths,
    visits,
    blocks,
    reports,
    missed,
    signals,
    duration,
    events: [
      ...new Set([
        0,
        ...reports.map((r) => r.capture),
        ...visits.flatMap(v => [v.from, v.until]).filter(t => t <= duration),
        ...missed.map((m) => m.time),
        ...blocks.filter((b) => !b.waiting).flatMap((b) => [b.begin, b.end]),
        ...Array.from(paths.values()).flatMap(
          (f) => f.intervals?.flat() ?? [f.start, f.end],
        ),
        ...signals.flatMap((s) => [s.start, s.end]),
      ]),
    ].sort((a, b) => a - b),
  };
}

export function applyRig(scene: Part[]) {
  return scene.map((a) => {
    if (!a.rig) return a;
    const r = scene.find(
      (p) => p.id === a.rig!.robot && p.k >= 10 && p.k <= 14,
    );
    if (!r) return a;
    const joint = a.rig.joint,
      axis = new T.Vector3().setComponent(a.rig.axis, 1),
      v = new T.Vector3(...a.rig.pivot);
    const amount =
      (r.tool ? inverse(r, r.tool) : null)?.[joint] ?? home(r)[joint] ?? 0;
    const m = linearJoint(r.k, joint)
      ? new T.Matrix4().makeTranslation(axis.multiplyScalar(amount))
      : new T.Matrix4()
          .makeTranslation(v)
          .multiply(
            new T.Matrix4().makeRotationAxis(axis, (amount * Math.PI) / 180),
          )
          .multiply(new T.Matrix4().makeTranslation(v.negate()));
    return transform(
      a,
      new T.Matrix4()
        .compose(
          new T.Vector3(...a.pos),
          new T.Quaternion().setFromEuler(new T.Euler(...a.rot)),
          new T.Vector3(...a.size),
        )
        .multiply(m),
    );
  });
}
