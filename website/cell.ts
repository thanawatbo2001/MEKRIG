import * as T from "three";
import { createDelta } from "./delta";
import { buildSolid } from "../SeriesC";
import { frame, plinth, platen, tray } from "../Mechanics";
import { camera as cameraBody, lamp } from "../VisionBody";
import { sorter } from "../sorter";
import { compile, sample, worldOf } from "../motion";
import { linear, bowl } from "../Feeders";
import { workpiece } from "../model";
import { forward } from "../robot";
import { opticalCamera, opticalView } from "../visionLogic";

export function cell(canvas: HTMLCanvasElement) {
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: "low-power",
  });
  const world = new T.Scene(),
    view = new T.PerspectiveCamera(33, 1, 1, 8000);
  world.add(new T.HemisphereLight(0xe4efff, 0x96afff, 1.6));
  for (const [x, y, z, color, power] of [
    [400, 850, 480, 0xfffaff, 2.3],
    [-350, 380, -570, 0x72bfff, 2.8],
    [-460, 0, 240, 0x78afff, 1.1],
  ]) {
    const light = new T.DirectionalLight(color, power);
    light.position.set(x, y, z);
    world.add(light);
  }
  const parts = sorter(),
    plan = compile(parts);
  const robot = createDelta(parts[2]),
    rest = forward(parts[2]).pos;
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.24,
    roughness: 0.31,
  });
  function solid(draw: Parameters<typeof buildSolid>[0], ...args: number[]) {
    return new T.Mesh(buildSolid(draw, ...args), material);
  }
  const disk = solid(platen, parts[4].d.stations);
  const light = solid(lamp, 1, 1),
    normal = solid(lamp, 1, 0);
  const nodes = parts.map((p) => {
    const group = new T.Group(),
      d = p.d;
    switch (p.k) {
      case 0:
        group.add(solid(frame, d.length, d.profile));
        break;
      case 8:
        group.add(solid(bowl, d.radius, 1));
        break;
      case 9:
        group.add(solid(linear, d.length, d.width, 1));
        break;
      case 13:
        group.add(robot.root);
        break;
      case 16:
        group.add(solid(cameraBody, d.lens), light, normal);
        group.rotation.x = Math.PI;
        break;
      case 4:
        group.add(solid(plinth), disk);
        break;
      case 15:
        group.add(solid(tray, d.length, d.width, d.height, d.wall));
        break;
      case 6:
        group.add(solid(workpiece, d.length, d.height, d.width, d.shape));
        break;
    }
    world.add(group);
    return group;
  });
  const grid = new T.GridHelper(1700, 34, 0x367ac9, 0x254576);
  grid.material.transparent = true;
  grid.material.opacity = 0.34;
  grid.position.y = -1;
  world.add(grid);
  // Freeze a real upward render of each workpiece at its exposure, before delivery.
  const lens = opticalCamera(parts[3].d);
  const captures = plan.reports.map((r) => {
    const scene = sample(
      parts,
      plan.blocks,
      r.capture,
      plan.paths,
      false,
      plan.reports,
    );
    const pic = document.createElement("canvas");
    pic.width = pic.height = 180;
    const ctx = pic.getContext("2d")!;
    const product = scene.find((p) => p.id === r.shot?.item);
    if (product) {
      const object = nodes[scene.indexOf(product)];
      object.visible = true;
      nodes.forEach((n) => (n.visible = n === object));
      grid.visible = false;
      worldOf(scene, product).decompose(
        object.position,
        object.quaternion,
        object.scale,
      );
      opticalView(scene, scene[3], worldOf)
        .invert()
        .decompose(lens.position, lens.quaternion, lens.scale);
      renderer.setSize(180, 180, false);
      renderer.render(world, lens);
      ctx.drawImage(canvas, 0, 0);
    }
    return pic;
  });
  nodes.forEach((n) => (n.visible = true));
  grid.visible = true;
  const readout = document
    .querySelector<HTMLCanvasElement>("#capture")!
    .getContext("2d")!;
  let last = -2,
    w = 0,
    h = 0;
  const target = new T.Vector3();
  // [x,y,z, camera distance, azimuth, elevation]
  const shots = [
    [-192, 350, 0, 1650, -0.36, 0.32],
    [-420, 125, -40, 885, -0.25, 0.58],
    [-47, 315, 0, 1120, -0.5, 0.22],
    [0, 211, 0, 480, -0.58, 0.17],
    [123, 109, 42, 780, 0.29, 0.62],
    [-187, 350, 0, 1740, -0.36, 0.33],
  ];
  function draw(t: number, time: number) {
    if (w !== canvas.clientWidth || h !== canvas.clientHeight) {
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      if (!w || !h) return;
      const scale = Math.min(devicePixelRatio, 1.45, 1240 / Math.max(w, h));
      renderer.setSize(w * scale, h * scale, false);
      view.aspect = w / h;
      view.updateProjectionMatrix();
    }
    const state = sample(
      parts,
      plan.blocks,
      time,
      plan.paths,
      false,
      plan.reports,
    );
    state.forEach((p, i) => {
      const group = nodes[i];
      if (p.k === 16) {
        group.position.fromArray(p.pos);
        return;
      }
      worldOf(state, p).decompose(
        group.position,
        group.quaternion,
        group.scale,
      );
    });
    const arm = state[2];
    const [x, y, z] = arm.tool ?? rest;
    robot.move(x, y, z, 0, arm.gripped);
    disk.rotation.y = (state[4].d.angle * Math.PI) / 180;
    light.visible = plan.reports.some((r) => Math.abs(time - r.capture) < 0.12);
    normal.visible = !light.visible;
    const id = plan.reports.filter((r) => time >= r.capture).length - 1;
    if (last !== id) {
      last = id;
      readout.clearRect(0, 0, 180, 180);
      if (id >= 0) readout.drawImage(captures[id], 0, 0);
    }
    const i = Math.min(4, Math.floor(t));
    const [cx, cy, cz, d, a, e] = shots[i].map((v, j) =>
      T.MathUtils.lerp(
        v,
        shots[i + 1][j],
        T.MathUtils.smoothstep(t - i, 0.14, 0.85),
      ),
    );
    const angle = a + Math.PI * 2 * T.MathUtils.smoothstep(t, 4.48, 5);
    target.set(cx, cy, cz);
    view.position
      .set(Math.sin(angle), e, Math.cos(angle))
      .normalize()
      .multiplyScalar(d * Math.max(1, 1.4 / view.aspect))
      .add(target);
    view.lookAt(target);
    renderer.render(world, view);
  }
  return { draw, plan };
}
