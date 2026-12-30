import type { Part, Vec } from "./model";

export const driveDefaults = {
  mode: 0,
  axis: 0,
  stroke: 250,
  speed: 500,
  acc: 2500,
  dec: 2500,
  angle: 90,
  jSpeed: 90,
};
export type Drive = typeof driveDefaults;
export function validDrive(d: Drive) {
  return (
    !!d &&
    (d.mode === 2 || d.mode === 3) &&
    [0, 1, 2].includes(d.axis) &&
    Object.keys(d).length === Object.keys(driveDefaults).length &&
    (["stroke", "speed", "acc", "dec", "angle", "jSpeed"] as const).every(
      (k) =>
        Number.isFinite(d[k]) &&
        d[k] >= 1 &&
        d[k] <= (k === "jSpeed" ? 10000 : 100000),
    )
  );
}
export const profileMode = (p: Part) =>
  p.drive?.mode ?? (p.fixed ? 1 : p.moving ? 4 : 0);
// Fixed and moving-child profiles use the existing assembly flags, so changing
// Fix/Float or reparenting a part cannot leave a stale mode in the project.
export function profilePatch(
  p: Part,
  d: Drive,
  host?: Part,
): Partial<Part> | null {
  const { mode } = d;
  if (
    p.k !== 7 ||
    !p.asset ||
    p.rig?.robot ||
    (mode === 1 && p.parent) ||
    (mode === 4 && !host)
  )
    return null;
  if (p.motion?.actions?.length && mode !== profileMode(p)) return null;
  const driven = mode === 2 || mode === 3;
  if (driven && !validDrive(d)) return null;
  const moving = mode === 4;
  const pos = [...p.pos] as Vec;
  if (host && [1, 2].includes(host.k) && !!p.moving !== moving) {
    const offset =
      host.d.stroke * (host.d.travel / 100 - (host.k === 2 ? 0.5 : 0));
    pos[0] += moving ? -offset : offset;
  }
  return {
    pos,
    moving,
    fixed: mode === 1,
    drive: driven ? d : undefined,
    rig: undefined,
  };
}
