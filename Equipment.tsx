import { Line } from "@react-three/drei";
import { forward, home, inverse, toolLength } from "./robot";
import * as T from "three";
import type { Part, Vec } from "./model";
import { Solid, blue, chrome, graphite, pearl, sides, tau } from "./SeriesC";
import * as shell from "./RobotShells";
import { Feeders } from "./Feeders";

const V = T.Vector3,
  d = tau / 360;
function shaft(a: Vec, b: Vec, r: number, color = chrome) {
  const start = new V(...a),
    end = new V(...b),
    axis = end.clone().sub(start);
  return (
    <mesh
      position={start.lerp(end, 0.5)}
      scale-y={Math.max(0.001, axis.length())}
      quaternion={new T.Quaternion().setFromUnitVectors(
        new V(0, 1, 0),
        axis.normalize(),
      )}
      castShadow
      receiveShadow
    >
      <cylinderGeometry args={[r, r, 1, 20]} />
      <meshStandardMaterial color={color} metalness={0.36} roughness={0.31} />
    </mesh>
  );
}
function Cartesian({ p, tip }: { p: Part; tip: Vec }) {
  const { height: h, reach: r } = p.d,
    [x, , z] = tip,
    cart = +(p.k === 14);
  const railZ = cart ? T.MathUtils.clamp(z, -110, 160) : -100;
  const railY = h + (cart ? 31 : 0);
  return (
    <>
      <Solid draw={shell.gantry} args={[r, h, cart]} />
      <group position={[0, railY, railZ]}>
        <Solid draw={shell.bridge} args={[r]} />
      </group>
      <mesh
        position={[x, railY, (railZ + z) / 2]}
        scale-z={Math.abs(railZ - z) + 34}
      >
        <boxGeometry args={[54, 43, 1]} />
        <meshStandardMaterial color={graphite} />
      </mesh>
      <group position={[x, railY, z]}>
        <Solid draw={shell.carriage} />
      </group>
      {shaft([x, railY + 42, z], tip, 12)}
      {sides.map((i) => (
        <group key={i}>
          {shaft([x + 20 * i, railY, z], [x + 20 * i, tip[1] + 8, z], 4)}
        </group>
      ))}
    </>
  );
}
function Delta({ p, tip, arms }: { p: Part; tip: Vec; arms: Vec[] }) {
  const { height: h, reach: r } = p.d;
  return (
    <>
      <group position-y={h + 70}>
        <Solid draw={shell.deltaHead} args={[r]} />
      </group>
      {arms.map((b, i) => {
        const a = (i * tau) / 3,
          dx = Math.cos(a),
          dz = Math.sin(a);
        const axis: Vec = [dx * r * 0.3, h + 70, dz * r * 0.3];
        const angle = Math.atan2(
          b[1] - axis[1],
          b[0] * dx + b[2] * dz - r * 0.3,
        );
        return (
          <group key={i}>
            <group position={axis} rotation-y={-a}>
              <Solid draw={shell.drive} />
              <group rotation-z={angle}>
                <Solid draw={shell.arm} args={[r * 0.32, 21, 0]} />
              </group>
            </group>
            <group position={b} rotation-y={-a}>
              <Solid draw={shell.crossPin} />
            </group>
            {sides.map((sign) => {
              const offset = sign * 21;
              return (
                <group key={sign}>
                  {shaft(
                    [b[0] - dz * offset, b[1], b[2] + dx * offset],
                    [tip[0] - dz * offset, tip[1] + 8, tip[2] + dx * offset],
                    5,
                    graphite,
                  )}
                </group>
              );
            })}
          </group>
        );
      })}
    </>
  );
}
function Scara({ p, elbow, tip }: { p: Part; elbow: Vec; tip: Vec }) {
  const { height: h, reach: r } = p.d,
    [x, , z] = tip;
  const angle = Math.atan2(z - elbow[2], x - elbow[0]);
  return (
    <>
      <Solid draw={shell.pedestal} args={[h - 26]} />
      <group position-y={h - 27} rotation-y={-Math.atan2(elbow[2], elbow[0])}>
        <Solid draw={shell.scaraArm} args={[r / 2, 0]} />
      </group>
      <group
        position={[elbow[0], h + 31, elbow[2]]}
        rotation-y={-angle}
        scale-x={Math.hypot(z - elbow[2], x - elbow[0]) / (r / 2)}
      >
        <Solid draw={shell.scaraArm} args={[r / 2, 1]} />
      </group>
      {shaft([x, h + 88, z], tip, 14)}
      {shaft([x, h + 65, z], [x, h + 119, z], 18, pearl)}
      {shaft([x, h + 119, z], [x, h + 126, z], 18, graphite)}
    </>
  );
}
function Articulated({
  p,
  elbow,
  tip,
  j,
}: {
  p: Part;
  elbow: Vec;
  tip: Vec;
  j: number[];
}) {
  const length = p.d.reach / 2,
    yaw = j[0] * d;
  const delta = new V(...tip).sub(new V(...elbow));
  // A transfer can supply a TCP outside IK limits. Still connect the
  // displayed wrist to the elbow without changing the simulated target.
  const forearmYaw = Math.atan2(delta.z, delta.x);
  const pitch = Math.atan2(delta.y, Math.hypot(delta.x, delta.z));
  return (
    <>
      <Solid draw={shell.pedestal} args={[115]} />
      <group position-y={115} rotation-y={-yaw}>
        <group rotation-z={j[1] * d}>
          <Solid draw={shell.arm} args={[length, 44, 0]} />
        </group>
        <Solid draw={shell.rotary} args={[48]} />
      </group>
      <group position={elbow} rotation={[0, -forearmYaw, pitch, "YXZ"]}>
        <group scale-x={delta.length() / length}>
          <Solid draw={shell.arm} args={[length, 33, 1]} />
        </group>
        <Solid draw={shell.rotary} args={[46]} />
      </group>
      <group position={tip} rotation-y={-yaw}>
        <Solid draw={shell.rotary} args={[30]} />
      </group>
    </>
  );
}
export function Equipment({ p }: { p: Part }) {
  if (p.k === 8 || p.k === 9) return <Feeders p={p} />;
  const j = (p.tool ? inverse(p, p.tool) : null) ?? home(p);
  const pose = forward(p, j),
    tcp = p.tool ?? pose.pos;
  const rotation =
    p.k === 12
      ? new T.Euler(j[3] * d, j[5] * d, j[4] * d, "YXZ")
      : new T.Euler(0, p.k === 13 ? 0 : j[3] * d, 0);
  const length = toolLength(p);
  const tip = new V(0, length, 0)
    .applyEuler(rotation)
    .add(new V(...tcp))
    .toArray();
  return (
    <>
      {p.setup?.show && (
        <>
          <mesh raycast={() => {}} position-y={p.k === 12 ? 115 : 0}>
            <sphereGeometry args={[p.d.reach, 32, 16]} />
            <meshBasicMaterial
              transparent
              opacity={0.05}
              depthWrite={false}
              color={blue}
            />
          </mesh>
          {(p.setup.points?.length ?? 0) > 1 && (
            <Line
              points={p.setup.points!.map((pt) => forward(p, pt.j).pos)}
              color="#ff8629"
              lineWidth={2}
            />
          )}
        </>
      )}
      {p.k === 13 ? (
        <Delta p={p} tip={tip} arms={pose.arms} />
      ) : p.k === 11 ? (
        <Scara p={p} elbow={pose.elbow} tip={tip} />
      ) : p.k === 12 ? (
        <Articulated p={p} tip={tip} elbow={pose.elbow} j={j} />
      ) : (
        <Cartesian p={p} tip={tip} />
      )}
      <group position={tip} rotation={rotation}>
        <Solid draw={shell.flange} />
      </group>
      <group position={tcp} rotation={rotation} scale-y={length / 45}>
        <Solid
          draw={shell.endTool}
          args={[p.setup?.gripper ?? 0, Number(!!p.gripped)]}
        />
      </group>
    </>
  );
}
