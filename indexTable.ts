import type { Part } from "./model";

// In the local top view +Y rotation carries +X toward -Z (CCW).
export const indexSign = (p: Part) => (p.indexTable?.clockwise ? -1 : 1);

// The legacy design angle is both the step size and the initial platen phase.
// Keep station 1 unchanged. Number subsequent positions in travel order.
export function stationAngle(p: Part, station: number, phase = p.d.angle) {
  return (
    (phase * Math.PI) / 180 +
    (indexSign(p) * (station - 1) * 2 * Math.PI) / p.d.stations
  );
}
