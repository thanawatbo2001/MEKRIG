import * as T from "three";
import type { Part } from "./model";
import {
  Kit,
  Solid,
  pearl,
  chrome,
  alloy,
  white,
  graphite,
  seal,
  blue,
  sides,
  tau,
} from "./SeriesC";

// Sweep a rectangular track in the same direction and 82 mm rise as feed.advance.
function sweep(
  g: Kit,
  r: number,
  w: number,
  low: number,
  h: number,
  rise: number,
  dir: number,
  color: string,
) {
  const geo = new T.BoxGeometry(w, h, tau, 1, 1, 96);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const u = 0.5 - pos.getZ(i) / tau,
      a = (u - 1) * tau * dir,
      radius = r + pos.getX(i);
    pos.setXYZ(
      i,
      radius * Math.cos(a),
      low + pos.getY(i) + rise * u,
      -radius * Math.sin(a),
    );
  }
  if (dir < 0) {
    const idx = geo.index!;
    for (let i = 0; i < idx.count; i += 3)
      idx.setXYZ(i, idx.getX(i + 2), idx.getX(i + 1), idx.getX(i));
  }
  geo.computeVertexNormals();
  g.add(geo, color);
}
export function bowl(g: Kit, r: number, dir: number) {
  const track = r - 19,
    w = Math.min(35, track * 1.75);
  g.drum([0, 6, 0], r * 0.89, 12, graphite, "y", 64);
  g.drum([0, 29, 0], r * 0.94, 34, pearl, "y", 64);
  g.drum([0, 50, 0], r * 0.89, 8, seal, "y", 64);
  g.drum([0, 59.5, 0], r, 11, alloy, "y", 64);
  g.drum([0, 65, 0], r * 0.27, 3, chrome);
  g.bolt([0, 67, 0], 5);
  g.ring(r - 2.5, r + 2.5, 65, 139, white);
  g.ring(r - 2.5, r + 2.5, 139, 143, graphite);
  g.ring(r - 2.5, r + 2.5, 143, 147, chrome);
  g.badge(0, 29, r * 0.94, r * 0.46, 12);
  sweep(g, track, w, 68, 6, 82, dir, graphite);
  sweep(g, track - w * 0.46, w * 0.08, 73, 6, 82, dir, chrome);
  sweep(g, track + w * 0.46, w * 0.08, 73, 6, 82, dir, chrome);
  g.box([track, 150, -55 * dir], [w, 6, 110], graphite);
  for (const i of sides)
    g.box([track + i * w * 0.46, 155, -55 * dir], [w * 0.08, 6, 110], chrome);
}
export function linear(g: Kit, l: number, w: number, gate: number) {
  const rail = Math.min(w * 0.13, 5);
  g.box([0, 5, 0], [l * 0.76, 10, w], graphite, 3);
  g.box([0, 25, 0], [l * 0.75, 32, w], white, 5);
  g.box([0, 44, 0], [l * 0.7, 8, w * 0.88], seal, 2);
  g.box([0, 53, 0], [l, 10, w], graphite, 3);
  g.box([0, 59, 0], [l, 2, w - 2 * rail], alloy);
  for (const i of sides) {
    const z = (i * (w - rail)) / 2;
    g.box([0, 69, z], [l, 22, rail], pearl, 2);
    g.box([0, 81, z], [l, 4, rail], chrome, 1);
    g.bolt([i * l * 0.33, 25, w / 2], 3, "z");
    for (const j of [-0.44, -0.22, 0, 0.22, 0.44])
      g.bolt([j * l, 82.98, z], rail * 0.36);
    if (gate) g.box([l * 0.475, 70, z], [l * 0.05, 21, rail * 1.6], blue, 1);
  }
  g.badge(l * 0.16, 24, w / 2, l * 0.18, 12);
  g.box([-l * 0.15, 24, w / 2], [l * 0.19, 12, 0.4], graphite);
  for (let i = 0; i < 3; i++)
    g.box(
      [l * (-0.22 + i * 0.018), 24, w / 2 + 0.3],
      [l * 0.009, 6, 0.2],
      i ? chrome : blue,
    );
}
function sample(g: Kit) {
  g.drum([0, 0, 0], 9, 12, white, "y", 16);
  g.drum([0, 6, 0], 4, 1, graphite, "y", 12);
}
export function Feeders({ p }: { p: Part }) {
  const { radius: r, length: l, width: w } = p.d,
    dir = p.feed?.cw ? -1 : 1;
  const spiral = p.k === 8,
    count = spiral ? 8 : 6,
    path = spiral ? tau * (r - 19) : l;
  return (
    <>
      {spiral ? (
        <Solid draw={bowl} args={[r, dir]} />
      ) : (
        <Solid draw={linear} args={[l, w, +(p.feed?.gate !== false)]} />
      )}
      {!p.loaded &&
        Array.from({ length: count }, (_, i) => {
          const u = T.MathUtils.euclideanModulo(
              i / count + (p.belt ?? 0) / path,
              1,
            ),
            a = tau * u * dir;
          return (
            <group
              key={i}
              position={
                spiral
                  ? [
                      (r - 19) * Math.cos(a),
                      77 + 82 * u,
                      -(r - 19) * Math.sin(a),
                    ]
                  : [(l - 18) * (u - 0.5), 66, 0]
              }
              scale={
                spiral
                  ? Math.min(1, (r - 19) / 11)
                  : Math.min(1, w / 30, l / 120)
              }
            >
              <Solid draw={sample} />
            </group>
          );
        })}
    </>
  );
}
