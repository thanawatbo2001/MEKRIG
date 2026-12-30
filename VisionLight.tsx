import { HousingMesh } from "./HousingMesh";
import { DoubleSide } from "three";
import type { Part } from "./model";
import { RING_LIGHT } from "./visionLogic";
import {
  Kit,
  Solid,
  pearl,
  white,
  graphite,
  seal,
  chrome,
  blue,
  glow,
  sides,
  tau,
} from "./SeriesC";

const diffuser = "#bbf4ff";
function light(g: Kit, ring: number, inner: number, rim: number, h: number) {
  const outer = inner + rim,
    mid = inner + rim / 2;
  const port = Math.min(5, h * 0.24, inner * 0.5);
  const screw = Math.min(2.2, rim * 0.22, inner * 0.3);
  const side = outer + (ring ? 0 : 2 * rim);
  if (ring) {
    g.ring(inner, outer, h * 0.74, h, graphite);
    g.ring(inner, outer, h * 0.17, h * 0.74, pearl);
    g.ring(inner, outer, h * 0.12, h * 0.17, blue);
    g.ring(inner, outer, 0, h * 0.12, chrome);
    g.ring(inner + 0.11 * rim, outer - 0.11 * rim, -0.04, 0, diffuser);
    for (let i = 0; i < 48; i++) {
      const a = (tau * i) / 48;
      g.drum(
        [mid * Math.cos(a), 0, mid * Math.sin(a)],
        Math.min(mid * 0.035, rim * 0.1),
        0.12,
        white,
        "y",
        8,
      );
    }
  } else {
    for (const i of sides) {
      g.box([i * mid, h / 2, 0], [rim, h, inner * 2], i > 0 ? diffuser : pearl);
      g.box(
        [0, h / 2, i * mid],
        [outer * 2, h, rim],
        pearl,
        Math.min(2, rim * 0.15),
      );
      g.box(
        [0, h * 0.95, i * mid],
        [outer * 2, h * 0.04, rim * 1.01],
        graphite,
      );
      g.box(
        [i * (mid + rim * 0.018), h * 0.95, 0],
        [rim * 0.98, h * 0.04, inner * 2],
        graphite,
      );
      for (const j of sides)
        g.bolt([i * inner * 0.88, h * (0.5 + j * 0.37), outer], screw, "z");
    }
    g.box(
      [outer + rim * 0.2, h / 2, 0],
      [rim * 0.4, h * 0.91, outer * 2],
      graphite,
    );
    g.box(
      [outer + rim * 1.2, h / 2, 0],
      [rim * 1.6, h * 0.88, outer * 2],
      white,
      rim * 0.22,
    );
    for (let i = -2; i <= 2; i++)
      g.box(
        [outer + rim * 1.2, h * (0.5 + i * 0.1), outer],
        [rim, h * 0.027, rim * 0.05],
        seal,
      );
    g.box([0, h * 0.32, outer], [inner, h * 0.12, 0.2], graphite);
  }
  g.badge(0, h * 0.49, outer, (ring ? 0.58 : 1.1) * inner, h * 0.19);
  for (const i of sides) {
    g.bolt([i * mid, h, 0], screw);
    g.bolt([0, h, i * mid], screw);
  }
  g.drum([side, h / 2, 0], port * 1.3, port * 1.6, graphite, "x", 6);
  g.drum([side + port * 1.5, h / 2, 0], port, port * 1.5, chrome, "x");
  g.drum([side + port * 2.25, h / 2, 0], port * 0.75, port * 0.1, seal, "x");
}
// Origin at the exit aperture, facing local -Y. The beam splitter is a
// visual cue only and must never tint, occlude or intercept a camera ray.
export function VisionLight({
  p,
  optical = false,
}: {
  p: Part;
  optical?: boolean;
}) {
  if (p.housing) return <HousingMesh model={p.housing} />;
  const { height: h, rim, clearDiameter, clearWidth } = p.d;
  const ring = p.k === RING_LIGHT,
    inner = (ring ? clearDiameter : clearWidth) / 2;
  const rise = Math.min(inner * 2, h * 0.84);
  return (
    <>
      <Solid draw={light} args={[+ring, inner, rim, h]} />
      {!ring && !optical && (
        <mesh
          position-y={h / 2}
          rotation={[Math.PI / 2, -Math.atan2(rise, 2 * inner), 0, "ZXY"]}
          raycast={() => {}}
        >
          <planeGeometry args={[Math.hypot(rise, 2 * inner), inner * 2]} />
          <meshBasicMaterial
            color={glow}
            transparent
            opacity={0.52}
            side={DoubleSide}
            depthWrite={false}
          />
        </mesh>
      )}
    </>
  );
}
