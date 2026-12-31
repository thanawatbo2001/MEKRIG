import { workpieceWidth } from "./parameters";
import * as T from "three";
import type { Part, Vec } from "./model";

export const VISION = 16;
export const RING_LIGHT = 17;
export const COAX_LIGHT = 18;
export const isVisionLight = (k: number) =>
  k === RING_LIGHT || k === COAX_LIGHT;
// Append to the legacy lighting choices without renumbering existing projects.
export const NO_BUILTIN_LIGHT = 4;
export const optics = {
  lens: 0,
  wd: 240,
  fovW: 180,
  fovH: 130,
  tolerance: 15,
  mount: 0,
  lighting: 1,
  delay: 120,
  processing: 320,
};
const half = Math.PI / 2;
export const mounts: Vec[] = [
  [0, 0, 0],
  [Math.PI, 0, 0],
  [0, 0, half],
  [0, 0, -half],
  [-half, 0, 0],
  [half, 0, 0],
];
export const isTarget = (p: Part) =>
  (p.k === 6 || p.k === 7) && !p.drive && !p.rig?.robot;
export type Override = "auto" | "ok" | "ng";
export type Shot = {
  item: number;
  width: number;
  height: number;
  distance: number;
  cx: number;
  cy: number;
  w: number;
  h: number;
  round: boolean;
  inside: boolean;
  focused: boolean;
  bottomHole?: boolean;
};
export type Report = {
  action: number;
  next: number[];
  key: string;
  mode: Override;
  source?: number;
  edge?: number;
  camera: number;
  begin: number;
  capture: number;
  end: number;
  shot?: Shot;
  ng: boolean;
  tray?: number;
};
type Matrix = (scene: Part[], p: Part) => T.Matrix4;
// In lens coordinates the principal ray is -Y and image down is +Z.
// Both the geometric inspection and the renderer use this exact transform.
export function lensView(scene: Part[], camera: Part, matrix: Matrix) {
  return matrix(scene, camera)
    .multiply(
      new T.Matrix4().makeRotationFromEuler(
        new T.Euler(...mounts[camera.d.mount]),
      ),
    )
    .invert();
}
export function opticalView(scene: Part[], camera: Part, matrix: Matrix) {
  return new T.Matrix4()
    .makeRotationX(Math.PI / 2)
    .multiply(lensView(scene, camera, matrix));
}
export const isTelecentric = (d: Part["d"]) => d.lens === 1;

// FOV is specified at WD. Ideal telecentric rays remain parallel even
// outside the focus band, which is evaluated separately at the front face.
export function fieldAt(d: Part["d"], distance: number) {
  if (isTelecentric(d)) return { width: d.fovW, height: d.fovH };
  return {
    width: (d.fovW * distance) / d.wd,
    height: (d.fovH * distance) / d.wd,
  };
}
export function opticalCamera(d: Part["d"]) {
  const near = Math.min(0.5, d.wd / 100),
    far = Math.max(30000, d.wd * 4);
  const camera = isTelecentric(d)
    ? new T.OrthographicCamera(
        -d.fovW / 2,
        d.fovW / 2,
        d.fovH / 2,
        -d.fovH / 2,
        near,
        far,
      )
    : new T.PerspectiveCamera(
        T.MathUtils.radToDeg(2 * Math.atan(d.fovH / (2 * d.wd))),
        d.fovW / d.fovH,
        near,
        far,
      );
  // Keep the physical sensor aspect ratio independent of layout resizes.
  return Object.assign(camera, { manual: true });
}
export function validCamera(p: Part) {
  const d = p.d;
  return (
    Object.keys(optics).every(
      (k) => Number.isFinite(d[k]) && d[k] >= 0 && d[k] <= 100000,
    ) &&
    (d.lens === 0 || isTelecentric(d)) &&
    d.wd >= 1 &&
    d.fovW >= 1 &&
    d.fovH >= 1 &&
    d.processing >= 1 &&
    Number.isInteger(d.mount) &&
    !!mounts[d.mount] &&
    Number.isInteger(d.lighting) &&
    d.lighting <= NO_BUILTIN_LIGHT &&
    (p.showFov === undefined || typeof p.showFov === "boolean") &&
    [p.motion?.target, p.motion?.reject].every(
      (i) => i === undefined || (Number.isSafeInteger(i) && i >= 0),
    )
  );
}
// Project the bounds of the workpiece onto the opening at the measured
// distance. The camera origin is the front of the lens, looking down local Y.
export function photograph(
  scene: Part[],
  camera: Part,
  matrix: Matrix,
): Shot | undefined {
  const d = camera.d;
  const view = lensView(scene, camera, matrix);
  let shot: Shot | undefined,
    score = Infinity;
  for (const p of scene) {
    if (
      !isTarget(p) ||
      (camera.motion?.target && p.id !== camera.motion.target)
    )
      continue;
    const l = p.d.length / 2,
      w = workpieceWidth(p.d) / 2;
    const box = p.asset
      ? p.asset.geo.boundingBox!.clone()
      : new T.Box3(new T.Vector3(-l, 0, -w), new T.Vector3(l, p.d.height, w));
    const scale = p.unit === "m" ? 1000 : 1;
    box.applyMatrix4(
      view
        .clone()
        .multiply(matrix(scene, p))
        .scale(new T.Vector3(scale, scale, scale)),
    );
    const z = -box.max.y;
    if (z <= 0) continue;
    const width = box.max.x - box.min.x,
      height = box.max.z - box.min.z;
    const { width: fw, height: fh } = fieldAt(d, z);
    const cx = (box.min.x + box.max.x) / (2 * fw),
      cy = (box.min.z + box.max.z) / (2 * fh);
    const sx = width / fw,
      sy = height / fh;
    if (Math.abs(cx) > (1 + sx) / 2 || Math.abs(cy) > (1 + sy) / 2) continue;
    const rank = Math.hypot(cx, cy) + Math.abs(z - d.wd) / d.wd;
    if (rank >= score) continue;
    score = rank;
    shot = {
      ...(d.requireHole === 1
        ? {
            bottomHole:
              d.mount === 1 &&
              p.k === 6 &&
              p.d.shape === 2 &&
              new T.Vector3(0, 1, 0).transformDirection(
                view.clone().multiply(matrix(scene, p)),
              ).y < -0.999,
          }
        : {}),
      item: p.id,
      width,
      height,
      distance: z,
      cx,
      cy,
      w: sx,
      h: sy,
      round: !!p.d.shape && d.mount < 2,
      inside:
        Math.abs(cx) + sx / 2 <= 0.500001 && Math.abs(cy) + sy / 2 <= 0.500001,
      focused: Math.abs(z - d.wd) <= d.tolerance + 1e-6,
    };
  }
  return shot;
}
export function result(shot: Shot | undefined, mode: Override) {
  return mode === "auto"
    ? !!shot?.inside && shot.focused && shot.bottomHole !== false
    : mode === "ok";
}

// Only captured observations belong to a part at this instant. Never route
// using an unfinished exposure or a future result when scrubbing the timeline.
// As in tally(), a single NG anywhere in the cycle rejects the workpiece.
export function itemInspection(reports: Report[], item: number, time: number) {
  let deciding: Report | undefined;
  for (const r of reports) {
    if (r.capture > time || (r.source ?? r.shot?.item) !== item) continue;
    if (r.end > time) return { state: "processing" as const };
    if (!deciding?.ng) deciding = r;
  }
  if (!deciding) return { state: "unchecked" as const };
  return { state: deciding.ng ? "ng" as const : "ok" as const, report: deciding };
}

export function byWorkpiece(reports: Report[]) {
  const groups = new Map<number, { ng: boolean; shots: Report[] }>();
  for (const r of reports) {
    const item = r.source ?? r.shot?.item;
    if (item === undefined) continue;
    const group = groups.get(item) ?? { ng: false, shots: [] as Report[] };
    group.ng ||= r.ng;
    group.shots.push(r);
    groups.set(item, group);
  }
  return groups;
}

// A part inspected repeatedly or by two cameras only counts once per cycle.
export function tally(reports: Report[]) {
  const outcomes = byWorkpiece(reports);
  const ng = [...outcomes.values()].filter((group) => group.ng).length;
  return { pass: outcomes.size - ng, ng };
}

// Reports are ordered by exposure. Keep the previous image through the
// next trigger delay, and rebuild the selection on rewind.
export function latestExposures(reports: Report[], time: number) {
  const latest = new Map<number, Report>();
  for (const r of reports) {
    if (r.capture <= time) latest.set(r.camera, r);
  }
  return latest;
}

// Independent of the held image. A camera is busy during the trigger delay too.
export function cameraPhase(current: Report | undefined, time: number) {
  return !current || time < current.begin
    ? "Ready"
    : time < current.end
      ? "Busy"
      : "Complete";
}
export const phaseLabels = {
  Ready: "พร้อม|Ready",
  Busy: "กำลังตรวจ|Busy",
  Complete: "เสร็จสิ้น|Complete",
};
