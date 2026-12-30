import { HousingMesh } from "./HousingMesh";
import { mounts, NO_BUILTIN_LIGHT } from "./visionLogic";
import type { Part } from "./model";
import {
  Kit,
  Solid,
  pearl,
  white,
  graphite,
  seal,
  alloy,
  chrome,
  blue,
  glow,
  green,
  sides,
  tau,
} from "./SeriesC";

export function camera(g: Kit, lens: number) {
  g.box([0, 82, 0], [70, 72, 64], pearl, 7);
  g.box([0, 113, 0], [71, 3, 65], graphite, 1.4);
  g.box([0, 119, 0], [72, 9, 66], white, 4);
  g.box([0, 46, 0], [72, 13, 66], graphite, 5);
  g.box([0, 88, 32], [44, 9, 1.5], graphite, 0.7);
  g.box([0, 69, 32], [34, 7, 1], graphite);
  for (let i = 0; i < 4; i++)
    g.box([-12 + 3 * i, 69, 32.6], [1, 3, 0.3], i ? chrome : blue);
  for (const i of sides)
    for (const j of sides) {
      g.bolt([i * 28, 39.5, j * 26], 3);
      g.bolt([i * 19, 123.5, j * 18], 3.2);
    }
  g.drum([0, 130, 0], 10, 14, chrome);
  for (let i = 0; i < 4; i++) g.drum([0, 126 + i * 3, 0], 10.5, 1, alloy);
  g.drum([0, 141, 0], 7, 10, seal);
  g.drum([0, 23, 0], lens ? 24 : 22, 38, seal);
  g.drum([0, 35, 0], 26, 6, alloy);
  g.drum([0, 29, 0], 25, 2, blue);
  g.drum([0, 20, 0], 25, 12, graphite);
  for (let i = 0; i < 40; i++) {
    const a = (tau * i) / 40;
    g.box([25 * Math.sin(a), 20, 25 * Math.cos(a)], [1, 9, 1], alloy, 0, [
      0,
      a,
      0,
    ]);
  }
  g.drum([0, 12, 0], 25, 3, chrome);
  g.drum([0, 6, 0], 22, 9, graphite);
  g.drum([0, 2, 0], 20, 3, blue);
  g.drum([0, 1, 0], 18, 2, seal);
  g.drum([0, 0.2, 0], 15, 0.5, "#15496c");
  g.drum([6, -0.05, 6], 2, 0.15, glow);
}
export function lamp(g: Kit, lighting: number, flash: number) {
  const color = flash ? white : "#94eaff";
  g.box([-6, 88, 33], [22, 2.4, 0.6], flash ? white : blue);
  g.drum([14, 88, 33], 1.7, 1, flash ? white : green, "z", 12);
  if (lighting === NO_BUILTIN_LIGHT) return;
  if (lighting === 2) {
    for (const i of sides) {
      g.box([0, 6, i * 33], [73, 8, 7], color, 1);
      g.box([i * 33, 6, 0], [7, 8, 59], color, 1);
    }
  } else if (lighting === 1) {
    g.ring(27, 37, 5, 10, graphite);
    g.ring(28, 36, 1, 5, color);
  } else g.ring(19, 23, 1, 4, color);
}
export function VisionBody({ p, flash }: { p: Part; flash: boolean }) {
  return (
    <group rotation={mounts[p.d.mount]}>
      {p.housing ? (
        <HousingMesh model={p.housing} />
      ) : (
        <>
          <Solid draw={camera} args={[p.d.lens]} />
          <Solid draw={lamp} args={[p.d.lighting, +flash]} />
        </>
      )}
    </group>
  );
}
