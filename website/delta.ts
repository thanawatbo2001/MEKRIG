import * as T from "three";
import { buildSolid, graphite } from "../SeriesC";
import * as shell from "../RobotShells";
import { forward, inverse, toolLength } from "../robot";
import type { Part } from "../model";

const reach = 420,
  height = 480;
const delta: Part = {
  id: 1,
  k: 13,
  parent: 0,
  name: "Delta",
  pos: [0, 0, 0],
  rot: [0, 0, 0],
  size: [1, 1, 1],
  d: { reach, height },
  setup: { tcp: 56, gripper: 1 },
};
const home = [-26, -26, -26];
const center = forward(delta, home).pos;

const up = new T.Vector3(0, 1, 0);

export function createDelta(machine: Part = delta) {
  const { reach, height } = machine.d;
  const length = toolLength(machine);

  const root = new T.Group();
  const surface = new T.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.24,
    roughness: 0.31,
  });
  const rodMaterial = new T.MeshStandardMaterial({
    color: graphite,
    metalness: 0.36,
    roughness: 0.31,
  });
  const rodGeometry = new T.CylinderGeometry(5, 5, 1, 20);
  function solid(draw: Parameters<typeof buildSolid>[0], ...args: number[]) {
    const mesh = new T.Mesh(buildSolid(draw, ...args), surface);
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  }
  const head = solid(shell.deltaHead, reach);
  const arms = home.map((_, i) => {
    const angle = (i * Math.PI * 2) / 3,
      x = Math.cos(angle),
      z = Math.sin(angle);
    const arm = solid(shell.arm, reach * 0.32, 21, 0),
      drive = solid(shell.drive),
      pin = solid(shell.crossPin);
    drive.position.set(x * reach * 0.3, height + 70, z * reach * 0.3);
    arm.position.copy(drive.position);
    drive.rotation.y = pin.rotation.y = -angle;
    arm.rotation.set(0, -angle, 0, "YXZ");
    const rods = [-21, 21].map((offset) => {
      const rod = new T.Mesh(rodGeometry, rodMaterial);
      root.add(rod);
      return { rod, shift: new T.Vector3(-z * offset, 0, x * offset) };
    });
    return { arm, drive, pin, rods, direction: new T.Vector3(x, 0, z) };
  });
  const flange = solid(shell.flange),
    tool = solid(shell.endTool, machine.setup?.gripper ?? 1, 0);
  tool.rotation.y = Math.PI / 6;
  tool.scale.y = length / 45;
  const axis = new T.Vector3();
  const open = tool.geometry;
  let closed: T.BufferGeometry | undefined;
  function pose(phase: number, radius: number) {
    move(radius * Math.cos(phase), center[1], radius * Math.sin(phase));
    tool.rotation.y = Math.PI / 6;
  }
  function move(x: number, y: number, z: number, spread = 0, grip = false) {
    const joints = inverse(machine, [x, y, z], home) ?? home;
    head.position.y = height + 70 + spread * 120;
    tool.geometry = grip
      ? (closed ??= buildSolid(shell.endTool, machine.setup?.gripper ?? 1, 1))
      : open;
    const state = forward(machine, joints);
    tool.position.fromArray(state.pos);
    flange.position.copy(tool.position).y += length;
    tool.rotation.y = -root.rotation.y;
    tool.position.y -= spread * 108;
    flange.position.y -= spread * 56;
    arms.forEach(({ arm, drive, direction, pin, rods }, i) => {
      drive.position.copy(direction).multiplyScalar(reach * 0.3 + spread * 96);
      drive.position.y = height + 70;
      arm.position.copy(drive.position).addScaledVector(direction, spread * 65);

      arm.rotation.z = (-joints[i] * Math.PI) / 180;
      pin.position.fromArray(state.arms[i]);
      axis.copy(flange.position).sub(pin.position).y += 8;
      for (const { rod, shift } of rods) {
        rod.position.copy(pin.position).addScaledVector(axis, 0.5).add(shift);
        rod.scale.y = axis.length();
      }
      pin.position.addScaledVector(direction, spread * 212);
      for (const { rod } of rods)
        rod.position.addScaledVector(direction, spread * 115);
      axis.normalize();
      for (const { rod } of rods) rod.quaternion.setFromUnitVectors(up, axis);
    });
  }
  return { root, pose, move };
}
