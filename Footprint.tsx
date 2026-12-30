import { useFrame, useThree } from "@react-three/fiber";
import {
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type Ref,
  type RefObject,
} from "react";
import * as T from "three";
import { visitMeshes, type ViewTools } from "./ViewportKeys";
import "./footprint.css";

type Groups = ViewTools["groups"];
type Entry = { geometry: T.BufferGeometry; matrix: T.Matrix4; box: T.Box3 };

// Measure actual world vertices, not rotated local bounding boxes. Translation
// alone does not require another pass over large imported meshes.
export function measureMachine(
  groups: Groups,
  cache = new WeakMap<T.Mesh, Entry>(),
) {
  const bounds = new T.Box3(),
    v = new T.Vector3();
  visitMeshes(
    groups,
    () => true,
    (mesh) => {
      const { geometry, matrixWorld: m } = mesh;
      const old = cache.get(mesh);
      if (
        old &&
        old.geometry === geometry &&
        old.matrix.elements.every((n, i) => i >= 12 || n === m.elements[i])
      ) {
        v.setFromMatrixPosition(m).sub(
          new T.Vector3().setFromMatrixPosition(old.matrix),
        );
        old.box.translate(v);
        old.matrix.copy(m);
        bounds.union(old.box);
        return;
      }
      const box = new T.Box3();
      const points = geometry.getAttribute("position");
      for (let i = 0; i < points.count; i++)
        box.expandByPoint(v.fromBufferAttribute(points, i).applyMatrix4(m));
      cache.set(mesh, { geometry, matrix: m.clone(), box });
      bounds.union(box);
    },
  );
  return bounds;
}

type Point = { x: number; y: number };
type Drawing = { points: Point[]; dimensions: number[]; skip: number };
export type Draw = (value: Drawing | null) => void;
const edges = [1, 4, 2].map((bit) =>
  Array.from({ length: 8 }, (_, i) => i)
    .filter((i) => !(i & bit))
    .map((i) => [i, i | bit]),
);
const axes = ["W", "D", "H"];
const mm = (n: number) => Number(n.toFixed(2)).toLocaleString("en-US");
export function Measure({
  groups,
  draw,
}: {
  groups: Groups;
  draw: RefObject<Draw | null>;
}) {
  const cache = useRef(new WeakMap<T.Mesh, Entry>());
  const last = useRef("");
  // This overlay mounts without adding a mesh to trigger its first frame.
  const invalidate = useThree((s) => s.invalidate);
  useLayoutEffect(() => {
    invalidate();
  }, [invalidate]);
  useFrame(({ camera, size }) => {
    if (!draw.current) return;
    const box = measureMachine(groups, cache.current);
    camera.updateMatrixWorld();
    const key = [
      ...box.min,
      ...box.max,
      ...camera.matrixWorld.elements,
      ...camera.projectionMatrix.elements,
      size.width,
      size.height,
    ].join(",");
    if (last.current === key) return;
    last.current = key;
    if (box.isEmpty()) return draw.current(null);
    const { x, y, z } = box.getSize(new T.Vector3());
    const dir = camera.getWorldDirection(new T.Vector3());
    const skip = [dir.x, dir.z, dir.y].findIndex((n) => Math.abs(n) > 0.995);
    const points = Array.from({ length: 8 }, (_, i) => {
      const v = new T.Vector3(
        i & 1 ? box.max.x : box.min.x,
        i & 2 ? box.max.y : box.min.y,
        i & 4 ? box.max.z : box.min.z,
      ).project(camera);
      return {
        x: ((1 + v.x) * size.width) / 2,
        y: ((1 - v.y) * size.height) / 2,
        z: v.z,
      };
    });
    draw.current({
      points: points.some((v) => v.z > 1 || v.z < -1) ? [] : points,
      dimensions: [x, z, y],
      skip,
    });
  });
  return null;
}

// Pick a silhouette edge. Prefer floor dimensions below the machine
// and put height on the left as the user orbits the view.
function Dimension({
  points,
  index,
  length,
}: {
  points: Point[];
  index: number;
  length: number;
}) {
  for (const [i, j] of edges[index]
    .slice()
    .sort(([a], [b]) =>
      index === 2 ? points[a].x - points[b].x : points[b].y - points[a].y,
    )) {
    const a = points[i],
      b = points[j],
      dx = b.x - a.x,
      dy = b.y - a.y,
      l = Math.hypot(dx, dy);
    if (l < 28) continue;
    const side = points.map((p) => ((p.x - a.x) * -dy + (p.y - a.y) * dx) / l);
    if (Math.min(...side) < -0.1 && Math.max(...side) > 0.1) continue;
    const sign = Math.max(...side) > 0.1 ? -1 : 1;
    const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
    const label = axes[index] + "  " + mm(length) + " mm";
    const w = label.length * 7 + 14;
    const offset = sign * 32;
    return (
      <g transform={`translate(${a.x} ${a.y}) rotate(${angle})`}>
        <path
          d={`M0 0V${offset + sign * 8} M${l} 0V${offset + sign * 8} M0 ${offset}H${l}`}
          stroke="currentColor"
          fill="none"
        />
        <path
          d={`M0 ${offset}l9 -3v6z M${l} ${offset}l-9 -3v6z`}
          fill="currentColor"
        />
        <g
          transform={`translate(${l / 2} ${offset + (l < w + 24 ? sign * 16 : 0)}) rotate(${Math.abs(angle) > 90 ? 180 : 0})`}
        >
          <rect
            x={-w / 2}
            y={-11}
            width={w}
            height="22"
            rx="5"
            fill="currentColor"
          />
          <text textAnchor="middle" y="4">
            {label}
          </text>
        </g>
      </g>
    );
  }
  return null;
}

export function Footprint({
  draw,
  tr,
}: {
  draw: Ref<Draw>;
  tr: (s: string) => string;
}) {
  const [data, set] = useState<Drawing | null>(null);
  useImperativeHandle(draw, () => set, []);
  if (!data) return null;
  const { points, dimensions, skip } = data;
  const area = (dimensions[0] * dimensions[1]) / 1e6;
  return (
    <div className="machineBounds">
      {points.length > 0 && (
        <svg width="100%" height="100%" aria-hidden="true">
          <g stroke="currentColor" strokeDasharray="5 4" opacity=".8">
            {edges.flat().map(([i, j]) => (
              <line
                key={i + "-" + j}
                x1={points[i].x}
                y1={points[i].y}
                x2={points[j].x}
                y2={points[j].y}
              />
            ))}
          </g>
          {dimensions.map(
            (length, index) =>
              index !== skip && (
                <Dimension key={index} {...{ length, index, points }} />
              ),
          )}
        </svg>
      )}
      <output aria-label={tr("ขนาดเครื่อง|Machine dimensions")}>
        <div>
          {dimensions.map((n, i) => (
            <div key={i}>
              <b>{axes[i]}</b> {mm(n)}
            </div>
          ))}{" "}
          mm
        </div>
        <strong>
          {tr("พื้นที่ติดตั้ง|Footprint")}{" "}
          {area > 0 && area < 0.0001 ? "< 0.0001" : Number(area.toFixed(4))} m²
        </strong>
      </output>
    </div>
  );
}
