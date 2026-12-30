import { housingPose } from "./housing";
import { Euler, Vector3 } from "three";
import type { Part, Vec } from "./model";
import {
  fieldAt,
  isVisionLight,
  mounts,
  RING_LIGHT,
  VISION,
} from "./visionLogic";

export type MountedLight = Part & { lightDistance: number };
export function isMounted(p: Part): p is MountedLight {
  return p.lightDistance !== undefined;
}

export function lightsOn(parts: Part[], camera: Part) {
  return parts
    .filter(isMounted)
    .filter((p) => p.parent === camera.id)
    .sort((a, b) => a.lightDistance - b.lightDistance);
}

export function canMount(parts: Part[], light: Part, camera: Part) {
  if (
    !isVisionLight(light.k) ||
    camera.k !== VISION ||
    light.fixed ||
    light.mates?.some((m) => !m.off)
  )
    return false;
  // The new camera parent must not be a child of this light.
  let ancestor: Part | undefined = camera;
  for (let steps = 0; ancestor?.parent; steps++) {
    if (steps >= parts.length) return false;
    const id: number = ancestor.parent;
    if (id === light.id) return false;
    ancestor = parts.find((a) => a.id === id);
  }
  return true;
}

export const bodyDepth = (light: Part) =>
  (light.housing ? housingPose(light.housing).size.y : light.d.height) *
  light.size[1];
const shift = (light: Part) => (light.housing?.offset[1] ?? 0) * light.size[1];
export const housingEnd = (light: MountedLight) =>
  light.lightDistance - shift(light);
const start = (light: MountedLight) => housingEnd(light) - bodyDepth(light);

// Try the first open slot from the lens. A ring normally sits towards the
// workpiece so a coaxial housing can still be added behind it.
export function suggestedDistance(parts: Part[], light: Part, camera: Part) {
  const others = lightsOn(parts, camera)
    .filter((a) => a.id !== light.id)
    .sort((a, b) => start(a) - start(b));
  const depth = bodyDepth(light);
  const gap = 5;
  let exit = depth + gap;
  for (const other of others) {
    if (exit + gap <= start(other)) break;
    exit = Math.max(exit, housingEnd(other) + gap + depth);
  }
  const front = camera.d.wd - 20 - shift(light);
  if (
    light.k === RING_LIGHT &&
    front >= exit &&
    others.every((a) => housingEnd(a) + gap <= front - depth)
  )
    return front + shift(light);
  return Math.min(100000, Math.max(0, exit + shift(light)));
}

// parent + lightDistance are authoritative. Materialise the same local pose
// used by the editor, Mate solver, motion sampling and both optical views.
export function alignLights(parts: Part[]): Part[] {
  if (!parts.some(isMounted)) return parts;
  const byId = new Map(parts.map((p) => [p.id, p]));
  return parts.map((light) => {
    if (!isMounted(light)) return light;
    const camera = byId.get(light.parent);
    const d = light.lightDistance;
    if (
      !camera ||
      !mounts[camera.d.mount] ||
      !Number.isFinite(d) ||
      d < 0 ||
      d > 100000 ||
      light.moving ||
      !canMount(parts, light, camera)
    )
      throw Error("Invalid light mount");
    const rot: Vec = [...mounts[camera.d.mount]];
    const pos = new Vector3(0, -d, 0).applyEuler(new Euler(...rot)).toArray();
    return { ...light, rot, pos };
  });
}

// These are axial envelope checks, not a full mesh collision test.
export function mountWarnings(
  camera: Part,
  light: MountedLight,
  group: MountedLight[],
) {
  const exit = light.lightDistance;
  const warnings: string[] = [];
  if (start(light) < 0)
    warnings.push("ตัวเรือนล้ำหน้าเลนส์|Housing extends behind lens");
  if (Math.max(exit, housingEnd(light)) >= camera.d.wd)
    warnings.push("ถึงหรือเลยระนาบ WD|At or beyond WD");
  if (
    group.some(
      (a) =>
        a.id !== light.id &&
        start(a) < housingEnd(light) &&
        start(light) < housingEnd(a),
    )
  )
    warnings.push("ช่วงติดตั้งซ้อนกัน|Mounting ranges overlap");
  const field = fieldAt(camera.d, exit);
  const w = field.width / light.size[0],
    h = field.height / light.size[2];
  if (
    light.k === RING_LIGHT
      ? Math.hypot(w, h) > light.d.clearDiameter + 1e-6
      : Math.max(w, h) > light.d.clearWidth + 1e-6
  )
    warnings.push("ช่องแสงบังขอบภาพ|Aperture clips FOV");
  return warnings;
}
