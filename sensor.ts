import { Box3, Vector3 } from "three";
import type { Part } from "./model";
export function sensorZone(p: Part) {
  return new Box3(
    new Vector3(18, 12, -10),
    new Vector3(18 + (p.motion?.range ?? 100), 32, 10),
  );
}
