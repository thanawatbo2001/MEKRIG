import type { Action, Block } from "./motion";
import type { Part } from "./model";

export const kinds = {
  timeline: "ตามเวลา|Timeline",
  rise: "Sensor ON|Sensor ON",
  fall: "Sensor OFF|Sensor OFF",
  encoder: "Encoder|Encoder",
  burst: "ต่อเนื่อง (FPS)|Burst (FPS)",
  manual: "กดถ่ายเอง|Manual",
};
export type Kind = keyof typeof kinds;
export type Trigger = {
  kind: Kind;
  belt?: number;
  distance?: number;
  settle?: number;
  stop?: boolean;
  fps?: number;
  frames?: number;
};
export type Signal = {
  id: number;
  start: number;
  end: number;
  item?: number;
  lastItem?: number;
  fell?: boolean;
};
export type Pulse = {
  time: number;
  source?: number;
  edge?: number;
  occurrence: number;
};
export type Miss = { camera: number; time: number; source?: number };
export type Hold = { at: number; duration: number };
export type ManualTimes = Record<number, number[]>;
export const modeOf = (a: Action): Kind =>
  a.trigger?.kind ?? (a.after < 0 ? "rise" : "timeline");
export const sensorMode = (k: Kind) =>
  k === "rise" || k === "fall" || k === "encoder";
export const settleTime = (a: Action) =>
  a.op === "Inspect" && a.trigger?.stop ? (a.trigger.settle ?? 100) / 1000 : 0;
export const shotKey = (camera: number, id: number, occurrence = 0) =>
  camera + "/" + id + "/" + occurrence;
export function validTrigger(a: Action) {
  const t = a.trigger;
  if (t === undefined) return true;
  if (
    !t ||
    a.op !== "Inspect" ||
    typeof t.kind !== "string" ||
    !Object.hasOwn(kinds, t.kind)
  )
    return false;
  const inRange = (n: number, min: number, max: number) =>
    Number.isFinite(n) && n >= min && n <= max;
  return (
    (sensorMode(t.kind) ? a.after <= 0 : a.after >= 0) &&
    (t.stop === undefined ||
      (typeof t.stop === "boolean" && (!t.stop || sensorMode(t.kind)))) &&
    Number.isSafeInteger(t.belt ?? 0) &&
    (t.belt ?? 0) >= 0 &&
    inRange(t.distance ?? 0, 0, 1e5) &&
    inRange(t.settle ?? 0, 0, 1e5) &&
    inRange(t.fps ?? 2, 0.1, 500) &&
    inRange(t.frames ?? 5, 1, 500) &&
    Number.isInteger(t.frames ?? 5)
  );
}
// All callers use the same distance/time pair, including gravity, dragging
// the playhead, encoder triggers spanning several Run blocks, and 3D belt marks.
export function runSeconds(b: Block, t: number) {
  let elapsed = Math.max(0, Math.min(t, b.end) - b.begin);
  for (const h of b.holds ?? [])
    elapsed -= Math.min(h.duration, Math.max(0, elapsed - h.at));
  return elapsed;
}
export function runTime(b: Block, seconds: number) {
  return (
    b.begin +
    seconds +
    (b.holds ?? []).reduce(
      (sum, h) => sum + (h.at < seconds - 1e-7 ? h.duration : 0),
      0,
    )
  );
}
function encoderAt(
  runs: Block[],
  speed: number,
  start: number,
  distance: number,
) {
  if (!distance) return start;
  for (const b of runs) {
    if (b.end <= start) continue;
    const offset = runSeconds(b, start);
    const available = b.to - b.from - offset * speed;
    if (available + 1e-7 >= distance)
      return runTime(b, offset + distance / speed);
    distance -= Math.max(0, available);
  }
  return Infinity;
}
export function pulses(
  a: Action,
  camera: Part,
  parts: Part[],
  prev: Block[],
  signals: Signal[],
  manual: ManualTimes,
  base: number,
): Pulse[] {
  const k = modeOf(a),
    t = a.trigger;
  if (k === "manual")
    return (manual[a.id] ?? []).map((time, occurrence) => ({
      time,
      occurrence,
    }));
  if (k === "burst")
    return Array.from({ length: t?.frames ?? 5 }, (_, occurrence) => ({
      time: base + occurrence / (t?.fps ?? 2),
      occurrence,
    }));
  if (k === "timeline") return [{ time: base, occurrence: 0 }];
  const belt = parts.find((p) => p.id === t?.belt && p.k === 3);
  if ((k === "encoder" || t?.stop) && !belt) return [];
  const runs = prev.filter(
    (b) => !b.waiting && b.op === "Run" && b.part === belt?.id,
  );
  const out: Pulse[] = [];
  for (const s of signals) {
    if (s.id !== -a.after || (k === "fall" && !s.fell)) continue;
    const source = k === "fall" ? s.lastItem : s.item;
    if (camera.motion?.target && source && source !== camera.motion.target)
      continue;
    const edge = k === "fall" ? s.end : s.start;
    const start =
      k === "encoder"
        ? encoderAt(runs, belt!.d.speed, edge, t?.distance ?? 50)
        : edge;
    if (Number.isFinite(start))
      out.push({ time: start + a.start, edge, source, occurrence: out.length });
  }
  return out;
}
// Store pauses by the amount of belt travel, not a wall-clock time. A later
// trigger therefore stays tied to the same workpiece as earlier stops shift it.
export function planHolds(prev: Block[], scheduled: Block[]) {
  const map = new Map<number, Hold[]>();
  for (const b of scheduled) {
    if (b.waiting || b.op !== "Inspect" || !b.trigger?.stop) continue;
    const run = prev.find(
      (r) =>
        r.op === "Run" &&
        r.part === b.trigger?.belt &&
        !r.waiting &&
        r.begin < b.end &&
        b.begin < r.end,
    );
    if (!run) continue;
    const at = +runSeconds(run, b.begin).toFixed(12);
    const pauses = map.get(run.id) ?? [];
    const match = pauses.find((h) => Math.abs(h.at - at) < 1e-7);
    const duration = +(b.end - Math.max(b.begin, run.begin)).toFixed(9);
    if (match)
      match.duration = Math.max(
        match.duration,
        +(b.end - runTime(run, at)).toFixed(9),
      );
    else pauses.push({ at, duration });
    map.set(run.id, pauses);
  }
  for (const holds of map.values()) holds.sort((a, b) => a.at - b.at);
  return map;
}
