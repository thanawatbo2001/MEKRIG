import { Euler, Matrix4, Vector3 } from "three";
import type { Asset } from "./cad";
import type { Vec } from "./model";

export type Housing = {
  asset: Asset;
  name: string;
  unit: "mm" | "m";
  rotation: Vec; // degrees in the local housing frame
  offset: Vec; // mm after alignment
  color: string;
};

export function housing(
  asset: Asset,
  name: string,
  color = "#5a89ae",
): Housing {
  return {
    asset,
    name,
    color,
    unit: "mm",
    rotation: [0, 0, 0],
    offset: [0, 0, 0],
  };
}

export function readHousing(
  h: Omit<Housing, "asset"> & { asset: number },
  assets: Asset[],
): Housing {
  const valid = (v: Vec) =>
    Array.isArray(v) &&
    v.length === 3 &&
    v.every((n) => Number.isFinite(n) && Math.abs(n) <= 1e6);
  if (
    !h ||
    !Number.isInteger(h.asset) ||
    !assets[h.asset] ||
    typeof h.name !== "string" ||
    !h.name.trim() ||
    !["mm", "m"].includes(h.unit) ||
    typeof h.color !== "string" ||
    !/^#[0-9a-f]{6}$/i.test(h.color) ||
    !valid(h.rotation) ||
    !valid(h.offset)
  ) {
    throw Error("Invalid CAD housing");
  }
  const { name, color, unit, rotation, offset } = h;
  return { asset: assets[h.asset], name, color, unit, rotation, offset };
}

// parse() centres the CAD. Align the lower face of its rotated bounding
// box to the optical origin, without transforming the shared source mesh.
export function housingPose(h: Housing) {
  const scale = h.unit === "m" ? 1000 : 1;
  const rotation = new Euler(...h.rotation.map((n) => (n * Math.PI) / 180));
  const box = h.asset.geo
    .boundingBox!.clone()
    .applyMatrix4(new Matrix4().makeRotationFromEuler(rotation));
  const size = box.getSize(new Vector3()).multiplyScalar(scale);
  const position = new Vector3(...h.offset);
  position.y -= box.min.y * scale;
  return { rotation, scale, position, size };
}
