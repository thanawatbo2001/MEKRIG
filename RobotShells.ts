import * as T from "three";
import {
  Kit,
  sides,
  tau,
  pearl,
  white,
  alloy,
  chrome,
  graphite,
  seal,
  blue,
  green,
} from "./SeriesC";

export function pedestal(g: Kit, h: number) {
  g.box([0, 9, 0], [156, 18, 156], graphite, 8);
  for (const i of sides) for (const j of sides) g.bolt([i * 62, 18, j * 62], 7);
  g.drum([0, 29, 0], 66, 22, alloy);
  g.drum([0, h / 2 + 3, 0], 61, h - 38, pearl, "y", 40, 48);
  g.drum([0, h - 17, 0], 53, 12, graphite);
  g.drum([0, h - 11, 0], 54, 3, blue);
  g.badge(0, 51, 59, 46, 12);
}
// Local +X connects the two pivots. The visible caps on both sides
// remain coaxial with the robot's shoulder, elbow and wrist.
export function arm(g: Kit, l: number, r: number, last: number) {
  g.box([l / 2, 0, 0], [l, r * 1.77, r * 1.56], white, r * 0.57);
  for (const i of sides) {
    const z = i * r * 0.78;
    if (last) g.badge(l * 0.44, 0, z, l * 0.31, r * 0.36);
    else {
      g.box([l / 2, 0, z], [l * 0.88, r * 0.21, 2], graphite);
      g.box([l * 0.33, 0, z + i * 1.2], [l * 0.19, r * 0.064, 0.6], blue);
    }
  }
  if (last)
    for (const fraction of [0.18, 0.78])
      g.box(
        [l * fraction, 0, 0],
        [l * 0.038, r * 1.79, r * 1.59],
        graphite,
        l * 0.018,
      );
}
export function rotary(g: Kit, r: number) {
  g.drum([0, 0, 0], r, 2 * r, pearl, "z", 40);
  for (const i of sides) {
    g.drum([0, 0, i * r], r * 0.9, r * 0.12, graphite, "z");
    g.drum([0, 0, i * r * 1.08], r * 0.76, r * 0.09, white, "z");
    g.drum([0, 0, i * r * 1.13], r * 0.38, r * 0.03, alloy, "z");
    g.drum([0, 0, i * r * 1.15], r * 0.28, r * 0.03, blue, "z");
  }
}
export function scaraArm(g: Kit, l: number, upper: number) {
  g.box([l / 2, 0, 0], [l, 46, 86], white, 11);
  g.box([l / 2, -21, 0], [l, 4, 86], graphite, 1);
  for (const x of [0, l]) {
    g.drum([x, 0, 0], 43, 46, white);
    g.drum([x, -21, 0], 43.2, 4, graphite);
    g.drum([x, 24, 0], 32, 4, alloy);
    g.drum([x, 27, 0], 27, 4, pearl);
  }
  if (upper) {
    g.drum([0, -29, 0], 30, 12, graphite);
    g.drum([0, -27, 0], 31, 3, blue);
    for (let i = 0; i < 6; i++)
      g.bolt(
        [20 * Math.cos((i * tau) / 6), 29, 20 * Math.sin((i * tau) / 6)],
        2,
      );
    g.drum([l, 30, 0], 21, 8, graphite);
  } else g.drum([0, 30, 0], 18, 3, blue);
}
export function gantry(g: Kit, r: number, h: number, cart: number) {
  for (const i of sides) {
    const x = (i * r) / 2;
    for (const z of cart ? [-100, 150] : [-100]) {
      g.box([x, 9, z], [80, 18, 90], graphite, 5);
      g.box([x, 22, z], [58, 8, 62], chrome, 3);
      g.box([x, h / 2 + 12, z], [46, h - 24, 46], white, 6);
      g.box([x, h * 0.51, z + 23], [7, h * 0.51, 1], alloy);
      g.box([x, h * 0.67, z + 23.5], [7, h * 0.12, 1], blue);
      g.box([x, h - 37, z], [50, 12, 52], graphite, 3);
    }
    if (cart) {
      g.box([x, h - 23, 25], [52, 46, 320], pearl, 5);
      g.box([x, h, 25], [27, 6, 310], graphite);
      for (const j of sides) {
        g.box([x, h - 21, 25 + j * 155], [53, 52, 10], chrome, 2);
        g.bolt([x, h - 21, 25 + j * 160], 5, "z");
      }
    }
  }
}
export function bridge(g: Kit, r: number) {
  g.box([0, 0, 0], [r + 60, 56, 54], pearl, 7);
  g.box([0, 0, 26], [r, 33, 6], graphite);
  for (const i of sides) {
    g.box([i * r * 0.5, 0, 0], [8, 56, 55], seal, 3);
    g.box([0, 12 * i, 29], [r, 2, 1], alloy);
    for (const j of sides) g.bolt([i * (r * 0.5 + 15), j * 13, 27], 3, "z");
  }
  g.badge(-r * 0.29, 0, 29, r * 0.18, 12);
}
export function carriage(g: Kit) {
  g.box([0, 0, 0], [70, 86, 70], pearl, 8);
  g.box([0, -43, 0], [65, 13, 65], graphite, 4);
  g.box([0, 53, 0], [49, 28, 49], white, 5);
  g.box([0, 68, 0], [49, 8, 49], graphite, 2);
  g.badge(0, 9, 35, 39, 9);
  for (const i of sides) g.bolt([i * 22, -22, 35], 3, "z");
}
export function deltaHead(g: Kit, r: number) {
  g.drum([0, 14, 0], r * 0.35, 28, graphite, "y", 48);
  g.drum([0, 24, 0], r * 0.34, 14, pearl, "y", 48);
  g.drum([0, 32, 0], r * 0.18, 5, chrome);
  g.drum([0, 35, 0], r * 0.1, 3, graphite);
}
export function drive(g: Kit) {
  g.box([0, 0, 0], [70, 57, 86], white, 14);
  for (const i of sides) {
    g.drum([0, 0, i * 43], 23, 6, graphite, "z");
    g.drum([0, 0, i * 47], 15, 3, blue, "z");
  }
}
export function crossPin(g: Kit) {
  g.drum([0, 0, 0], 10, 56, chrome, "z", 16);
  for (const i of sides) g.drum([0, 0, i * 21], 13, 12, graphite, "z", 16);
}
export function flange(g: Kit) {
  g.drum([0, 6, 0], 28, 12, graphite);
  g.drum([0, 13, 0], 24, 3, chrome);
  g.drum([0, 15, 0], 20, 2, blue);
}
export function endTool(g: Kit, gripper: number, held: number) {
  g.drum([0, 39, 0], 18, 12, chrome);
  g.drum([0, 32, 0], 21, 6, graphite);
  g.drum([0, 29, 0], 19, 2, held ? green : blue);
  if (!gripper) {
    g.drum([0, 20, 0], 7, 16, chrome);
    g.drum([0, 7, 0], 14, 11, held ? green : blue, "y", 24, 7);
    g.drum([0, 1, 0], 14, 2, seal);
    return;
  }
  g.box([0, 23, 0], [67, 11, 32], graphite, 3);
  g.box([0, 17, 0], [64, 4, 29], chrome, 1);
  for (const i of sides) {
    const x = i * (held ? 14 : 28);
    g.box([x, 12, 0], [11, 8, 16], alloy, 2);
    g.box([x, 3, 0], [6, 15, 13], graphite, 1);
    g.box([x - i * 3, 0, 0], [3, 10, 12], seal);
    g.bolt([x, 12, 8], 2, "z");
  }
  const hose = new T.CatmullRomCurve3([
    new T.Vector3(15, 42, 1),
    new T.Vector3(38, 38, 4),
    new T.Vector3(42, 22, 5),
    new T.Vector3(32, 22, 5),
  ]);
  g.add(new T.TubeGeometry(hose, 12, 1.6, 6), blue);
}
