import type { Part } from "./model";
import {
  Kit,
  Solid,
  sides,
  tau,
  pearl,
  white,
  alloy,
  chrome,
  graphite,
  seal,
  blue,
  glow,
  green,
} from "./SeriesC";

export function frame(g: Kit, l: number, f: number) {
  const cap = Math.min(l * 0.09, f * 0.12),
    span = l - 2 * cap;
  g.box([0, 0.45 * f, 0], [span, 0.9 * f, f], pearl, f * 0.06);
  g.box([0, 0.9 * f, 0], [span, 0.04 * f, 0.27 * f], graphite);
  for (const i of sides) {
    g.box(
      [0, 0.94 * f, i * 0.308 * f],
      [span, 0.12 * f, 0.38 * f],
      chrome,
      0.04 * f,
    );
    g.box([0, 0.21 * f, i * 0.499 * f], [span, 0.036 * f, 0.006 * f], alloy);
    g.box([0, 0.74 * f, i * 0.499 * f], [span, 0.026 * f, 0.006 * f], alloy);
    g.box(
      [-0.35 * span, 0.74 * f, i * 0.502 * f],
      [span * 0.18, 0.026 * f, 0.004 * f],
      blue,
    );
    g.box(
      [i * (span / 2 + cap * 0.2), f / 2, 0],
      [cap * 0.41, f, f],
      graphite,
      cap * 0.15,
    );
    g.box(
      [i * (l / 2 - cap * 0.35), f / 2, 0],
      [cap * 0.64, f, f],
      white,
      cap * 0.2,
    );
    g.drum(
      [i * (l / 2 - cap * 0.04), f / 2, 0],
      f * 0.16,
      cap * 0.06,
      alloy,
      "x",
      20,
    );
    g.drum(
      [i * (l / 2 - cap * 0.02), f / 2, 0],
      f * 0.108,
      cap * 0.04,
      graphite,
      "x",
      12,
    );
  }
}
export function cylinder(g: Kit, s: number, b: number) {
  const y = 0.65 * b,
    end = s / 2 + 24,
    span = s + 20;
  g.box([0, y, 0], [span, b * 1.29, b * 1.29], pearl, b * 0.21);
  g.badge(
    -span * 0.13,
    y,
    b * 0.646,
    Math.min(44, span * 0.53),
    Math.min(b * 0.17, span * 0.12),
  );
  for (const i of sides) {
    g.box([i * (end - 13.3), y, 0], [1.4, b * 1.29, b * 1.29], seal, b * 0.027);
    g.box([i * (end - 7), y, 0], [11.4, b * 1.3, b * 1.3], white, b * 0.1);
    g.box([i * (end - 0.8), y, 0], [1.6, b * 1.22, b * 1.22], graphite, 0.7);
    const r = Math.min(5, b * 0.13);
    g.drum([i * (end - 7), b * 1.3, 0], r, r * 0.32, graphite);
    g.drum([i * (end - 7), b * 1.3 + r * 0.16, 0], r * 0.76, r * 0.14, blue);
    g.drum([i * (end - 7), b * 1.3 + r * 0.23, 0], r * 0.53, r * 0.06, seal);
    for (const j of sides)
      for (const k of sides)
        g.bolt(
          [i * (end - 0.001 * b), y + b * 0.45 * j, b * 0.45 * k],
          b * 0.066,
          "x",
        );
  }
  g.drum([end + 1.6, y, 0], b * 0.465, 3.2, seal, "x");
  g.drum([end + 3.8, y, 0], b * 0.39, 2.4, chrome, "x");
  g.drum([end + 5, y, 0], b * 0.28, 1, graphite, "x");
}
function rodEnd(g: Kit, b: number) {
  g.drum([-6, 0, 0], b * 0.305, 4, chrome, "x", 6);
  g.drum([-2, 0, 0], b * 0.14, 4, alloy, "x", 16);
  for (let i = 0; i < 5; i++)
    g.drum([-3.7 + 0.8 * i, 0, 0], b * 0.157, 0.37, chrome, "x", 16);
  g.drum([-0.1, 0, 0], b * 0.065, 0.2, seal, "x", 8);
}
function slide(g: Kit, s: number) {
  const end = s / 2 + 60;
  g.box([0, 20, 0], [s + 120, 40, 94], graphite, 5);
  g.box([0, 32, 0], [s + 100, 14, 95], pearl, 3);
  for (const i of sides) {
    g.box([0, 44, i * 30], [s + 100, 12, 12], chrome, 1.8);
    g.box([i * (end - 5), 25, 0], [10, 50, 95], pearl, 2);
    for (const j of sides) g.bolt([i * (end - 5), 50, j * 33], 2.8);
  }
  g.box([0, 40, 0], [s + 100, 3, 40], alloy);
  g.box([-end - 50, 28, 0], [100, 56, 68], white, 8);
  g.box([-end - 80, 28, 0], [3, 56.4, 68.4], graphite, 1);
  g.badge(-end - 44, 28, 34, 42, 10);
  g.badge(s * 0.29, 31, 47.5, Math.min(72, s * 0.3 + 24), 8);
}
function carriage(g: Kit) {
  g.box([0, 54, 0], [94, 8, 94], graphite, 3);
  g.box([0, 64, 0], [100, 12, 96], white, 4);
  for (const i of sides)
    for (const j of sides) {
      g.bolt([i * 37, 69.96, j * 36], 4);
      g.drum([i * 20, 70, j * 16], 2.3, 0.24, graphite, "y", 16);
    }
  g.box([0, 64, 48], [36, 2, 0.3], blue);
}
export function conveyor(g: Kit, l: number, w: number) {
  const radius = Math.min(l / 4, 30),
    end = l / 2 - radius,
    drive = Math.min(l, 84);
  g.box(
    [0, 30, 0],
    [l - 2 * radius, 48, w - Math.min(2, w * 0.1)],
    graphite,
    3,
  );
  g.box([0, 56, 0], [l - 2 * radius, 8, w], "#52889e");
  for (const i of sides) {
    g.drum([i * end, 60 - radius, 0], radius, w, "#52889e", "z", 48);
    g.box([0, 33, i * (w / 2 + 6)], [l, 46, 12], pearl, 5);
    g.box([0, 57, i * (w / 2 + 6)], [l * 0.94, 4, 10], graphite, 1);
    g.box([0, 59, i * (w / 2 + 6)], [l * 0.94, 2, 11], white, 1);
    g.box([0, 41, i * (w / 2 + 12)], [l * 0.89, 6, 0.6], graphite);
    g.box([0, 32, i * (w / 2 + 12)], [l * 0.76, 2, 0.6], alloy);
    for (const j of sides) {
      g.drum([i * end, 30, j * (w / 2 + 12)], radius * 0.78, 8, chrome, "z");
      g.drum(
        [i * end, 30, j * (w / 2 + 16)],
        radius * 0.53,
        0.5,
        graphite,
        "z",
      );
      g.bolt([i * end, 30, j * (w / 2 + 16.4)], radius * 0.31, "z");
      g.box(
        [i * l * 0.27, 6, j * (w / 2 + 5)],
        [l * 0.085, 12, 13],
        graphite,
        2,
      );
    }
    for (let n = -1; n <= 1; n++) {
      g.box([n * l * 0.35, 45, i * (w / 2 + 12)], [l * 0.032, 28, 6], white, 2);
      g.bolt([n * l * 0.35, 46, i * (w / 2 + 15)], 3, "z");
    }
  }
  // Keep the whole transport plane at y=60 free, including the rail ends.
  const x = (drive - l) / 2;
  g.box([x, 30, w / 2 + 22], [drive * 0.86, 56, 22], graphite, 5);
  g.box([x, 30, w / 2 + 54], [drive, 60, 50], pearl, 8);
  for (let i = -3; i <= 3; i++)
    g.box(
      [x + i * drive * 0.065, 30, w / 2 + 79],
      [drive * 0.032, 28, 1],
      graphite,
    );
  for (const i of sides)
    for (const j of sides)
      g.bolt([x + i * drive * 0.37, 30 + j * 19, w / 2 + 79], 2.6, "z");
  g.badge(l * 0.2, 21, w / 2 + 12, Math.min(68, l * 0.15), 11);
}
export function plinth(g: Kit) {
  g.box([0, 7, 0], [218, 14, 218], graphite, 7);
  for (const i of sides) for (const j of sides) g.bolt([i * 93, 14, j * 93], 6);
  g.drum([0, 34, 0], 110, 40, pearl, "y", 64);
  g.drum([0, 57, 0], 105, 6, seal, "y", 64);
  g.badge(0, 34, 110, 56, 12);
}
export function platen(g: Kit, n: number) {
  g.drum([0, 64, 0], 131, 8, alloy, "y", 64);
  g.drum([0, 74, 0], 135, 12, white, "y", 64);
  g.ring(79, 81, 79.8, 80.2, alloy);
  g.ring(126, 128, 79.8, 80.2, alloy);
  g.drum([0, 80, 0], 44, 1, alloy);
  g.drum([0, 80.6, 0], 32, 1, pearl);
  g.drum([0, 81, 0], 15, 0.5, graphite);
  for (let i = 0; i < 8; i++)
    g.bolt(
      [24 * Math.cos((i * tau) / 8), 81.1, 24 * Math.sin((i * tau) / 8)],
      3,
    );
  for (let i = 0; i < n; i++) {
    const t = (tau * i) / n,
      x = 108 * Math.cos(t),
      z = -108 * Math.sin(t),
      r = Math.min(17, 290 / n);
    g.drum([x, 80.6, z], r, 1.2, graphite, "y", 24);
    g.drum([x, 81.8, z], r * 0.84, 1.4, i ? chrome : blue, "y", 24);
    g.drum([x, 82.4, z], r * 0.38, 0.2, i ? graphite : glow, "y", 16);
  }
}
function sensor(g: Kit, type: number, on: number) {
  if (type) {
    g.drum([0, 22, 0], 10, 44, chrome, "x");
    for (let i = -9; i <= 9; i++)
      g.drum([i * 1.8, 22, 0], 10.6, 0.67, alloy, "x", 20);
    for (const i of sides) g.drum([i * 9, 22, 0], 16, 5, pearl, "x", 6);
    g.drum([19.5, 22, 0], 10.5, 5, blue, "x");
    g.drum([21.9, 22, 0], 9, 0.3, graphite, "x");
    g.drum([-19, 22, 0], 11, 3, on ? green : "#fa5543", "x");
    return;
  }
  g.box([-1, 22, 0], [34, 44, 24], white, 3);
  g.box([17, 22, 0], [3, 36, 22], graphite, 1.4);
  g.box([0, 44, 0], [20, 1, 9], graphite, 0.5);
  g.drum([5, 45, 0], 3, 2, on ? green : "#fa5543");
  g.drum([-5, 45, 0], 3, 2, "#ffb135");
  for (const i of sides) {
    g.drum([19, 22 + i * 8, 0], 6.7, 2, alloy, "x", 20);
    g.drum(
      [20, 22 + i * 8, 0],
      5.6,
      1,
      i === 1 ? "#1a6092" : "#e15535",
      "x",
      20,
    );
    g.drum([20.5, 24 + i * 8, 1.6], 1.2, 0.1, white, "x", 10);
    g.bolt([-12, 22 + i * 15, 12], 2.5, "z");
  }
  g.box([-1, 22, 12], [24, 6, 0.5], graphite);
  g.box([-6, 22, 12.3], [9, 1, 0.2], blue);
}
export function tray(g: Kit, l: number, w: number, h: number, wall = 0) {
  if (wall > 0) {
    g.box([0, h / 2, 0], [l, h, w], graphite, 3);
    for (const side of sides) {
      g.box([side * (l / 2 - 2), h + wall / 2, 0], [4, wall, w], pearl, 1);
      g.box([0, h + wall / 2, side * (w / 2 - 2)], [l - 8, wall, 4], pearl, 1);
      g.box(
        [0, h + wall * 0.79, side * (w / 2 + 0.1)],
        [l * 0.75, 4, 0.2],
        "#dd5434",
      );
    }
    return;
  }
  const rim = Math.min(6, l * 0.08, w * 0.08);
  g.box([0, h / 2, 0], [l, h, w], pearl, 4);
  g.box([0, h * 0.38, 0], [l + 0.15, h * 0.1, w + 0.15], alloy);
  for (const i of sides) {
    g.box([0, h + 7, (i * w) / 2], [l, 14, 5], white, 2);
    g.box([(i * l) / 2, h + 2, 0], [5, 4, w * 0.43], graphite, 1);
    for (const j of sides) {
      g.box([(i * l) / 2, h + 7, j * w * 0.36], [5, 14, w * 0.29], white, 2);
      g.bolt([(i * l) / 2, h + 13.8, j * w * 0.48], 2);
      for (const k of sides)
        g.box(
          [i * l * 0.24 + k * l * 0.16, h, j * w * 0.24],
          [rim, 0.15, w * 0.28],
          alloy,
        );
    }
  }
  g.box([0, h, 0], [rim * 0.28, 0.13, w * 0.91], chrome);
  g.box([0, h, 0], [l * 0.91, 0.13, rim * 0.28], chrome);
  g.badge(0, h * 0.62, w / 2, Math.min(l * 0.6, 100), h * 0.48);
}
export function Mechanics({ p, optical }: { p: Part; optical: boolean }) {
  const {
    length: l,
    width: w,
    height: h,
    profile: f,
    stroke: s,
    bore: b,
    travel: t,
  } = p.d;
  switch (p.k) {
    case 0:
      return <Solid draw={frame} args={[l, f]} />;
    case 1: {
      const end = s / 2 + 40 + (s * t) / 100,
        start = s / 2 + 24;
      return (
        <>
          <Solid draw={cylinder} args={[s, b]} />
          <mesh
            position={[(start + end - 8) / 2, b * 0.65, 0]}
            rotation-z={-Math.PI / 2}
            scale-y={end - start - 8}
            castShadow
            receiveShadow
          >
            <cylinderGeometry args={[b * 0.21, b * 0.21, 1, 32]} />
            <meshStandardMaterial
              color={chrome}
              metalness={0.48}
              roughness={0.21}
            />
          </mesh>
          <group position={[end, b * 0.65, 0]}>
            <Solid draw={rodEnd} args={[b]} />
          </group>
        </>
      );
    }
    case 2:
      return (
        <>
          <Solid draw={slide} args={[s]} />
          <group position-x={s * (t / 100 - 0.5)}>
            <Solid draw={carriage} />
          </group>
        </>
      );
    case 3:
      return (
        <>
          <Solid draw={conveyor} args={[l, w]} />
          {!optical && (
            <group
              position-x={(((((p.belt ?? 0) + l / 2) % l) + l) % l) - l / 2}
            >
              {[-1, 0, 1].map((i) => (
                <mesh
                  key={i}
                  position={[0, 60.2, w * 0.24 * i]}
                  rotation-y={0.65}
                >
                  <boxGeometry
                    args={[Math.min(l * 0.01, 7), 0.4, Math.min(22, w * 0.2)]}
                  />
                  <meshStandardMaterial color={glow} />
                </mesh>
              ))}
            </group>
          )}
        </>
      );
    case 4:
      return (
        <>
          <Solid draw={plinth} />
          <group rotation-y={(p.d.angle * tau) / 360}>
            <Solid draw={platen} args={[p.d.stations]} />
          </group>
        </>
      );
    case 5:
      return <Solid draw={sensor} args={[p.d.type, p.d.on]} />;
    case 15:
      return <Solid draw={tray} args={[l, w, h, p.d.wall ?? 0]} />;
    default:
      return null;
  }
}
