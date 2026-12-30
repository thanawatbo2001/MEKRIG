import { createRoot, extend } from "@react-three/fiber";
import { useLayoutEffect } from "react";
import { Model, make, library } from "./model";
import { Surface } from "./Appearance";
import { hit } from "./pick";
import { forward, home } from "./robot";
import { VisionBody } from "./VisionBody";
import * as T from "three";
extend(T);
const W = 480,
  H = 300;
const canvas = document.createElement("canvas");
const gl = new T.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: true,
  preserveDrawingBuffer: true,
});
const camera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 8000);
const scene = new T.Scene();
const root = createRoot(canvas);
function Part({ p, done }) {
  useLayoutEffect(done, [p]);
  return (
    <>
      <hemisphereLight args={["#ffffff", "#acc4e5", 1.54]} />
      <directionalLight position={[4, 6, 3]} intensity={2.15} />
      <directionalLight
        position={[-3, 2, -4]}
        intensity={1.24}
        color="#dbeaff"
      />
      {p.k === 16 ? <VisionBody p={p} flash={false} /> : <Model p={p} />}
    </>
  );
}
window.renderLibrary = async () => {
  await root.configure({
    gl,
    camera,
    scene,
    frameloop: "never",
    size: { width: W, height: H, top: 0, left: 0 },
    dpr: 2,
  });
  const sheet = document.createElement("canvas"),
    atlas = document.createElement("canvas");
  sheet.width = W * 3;
  sheet.height = (H + 43) * 6;
  atlas.width = 192 * 3;
  atlas.height = 144 * 6;
  const ctx = sheet.getContext("2d"),
    icons = atlas.getContext("2d");
  icons.imageSmoothingQuality = "high";
  const stats = [];
  const order = [1, 3, 12, 0, 6, 15, 2, 4, 5, 16, 17, 18, 8, 9, 10, 11, 13, 14];
  for (const [i, k] of order.entries()) {
    const p = make(k, k + 1);
    if ([10, 11, 12, 14].includes(k)) p.setup = { gripper: 1 };
    if (k === 11) p.setup.j = [-50, 95, 130, 0];
    if (k === 16) p.d.mount = 2;
    const below = k === 17;
    await new Promise((resolve) =>
      root.render(
        <Part
          p={p}
          done={() => {
            resolve();
          }}
        />,
      ),
    );
    camera.position
      .set(
        [5, 16].includes(k) ? 1.5 : 0.72,
        below
          ? -1.27
          : [8, 15, 4, 18].includes(k)
            ? 1.14
            : k === 13
              ? 0.18
              : k === 9
                ? 1.24
                : 0.61,
        1.52,
      )
      .normalize()
      .multiplyScalar(3600);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    scene.updateMatrixWorld(true);
    const bounds = new T.Box3(),
      v = new T.Vector3();
    scene.traverse((o) => {
      if (!o.isMesh) return;
      const m = camera.matrixWorldInverse.clone().multiply(o.matrixWorld),
        pos = o.geometry.attributes.position;
      for (let j = 0; j < pos.count; j++)
        bounds.expandByPoint(v.fromBufferAttribute(pos, j).applyMatrix4(m));
    });
    const size = bounds.getSize(new T.Vector3()),
      center = bounds.getCenter(new T.Vector3());
    if (!(size.x > 0 && size.y > 0 && Number.isFinite(size.length())))
      throw Error("Empty geometry " + k);
    const f = Math.max(size.x / W, size.y / H) * 0.56;
    camera.left = center.x - W * f;
    camera.right = center.x + W * f;
    camera.top = center.y + H * f;
    camera.bottom = center.y - H * f;
    camera.updateProjectionMatrix();
    gl.render(scene, camera);
    stats.push([k, gl.info.render.calls, gl.info.render.triangles]);
    if (k === 17 || k === 18) {
      const ray = new T.Raycaster(
        new T.Vector3(0, 200, 0),
        new T.Vector3(0, -1, 0),
      );
      if (ray.intersectObjects(scene.children, true).length)
        throw Error("Aperture blocked " + k);
    }
    if (k === 1) {
      const barrel = scene.children.find((o) => o.isMesh);
      const [face] = barrel.geometry.userData.ranges.find(
        (r) => r[2]?.normal[0] === 1 && r[2].radius > 10,
      );
      const axis = hit(p.id, scene, barrel, face, new T.Vector3(), "Axis");
      if (axis.n[0] !== 1 || axis.p[1] !== 26)
        throw Error("Axis lost after batching");
    }
    const x = (i % 3) * W,
      y = Math.floor(i / 3) * (H + 43);
    const bg = ctx.createLinearGradient(0, y, 0, y + H);
    bg.addColorStop(0, "#41556b");
    bg.addColorStop(1, "#182839");
    ctx.fillStyle = bg;
    ctx.fillRect(x, y, W, H);
    ctx.drawImage(canvas, x, y, W, H);
    ctx.fillStyle = "#101e30";
    ctx.fillRect(x, y + H, W, 43);
    ctx.font = "bold 18px sans-serif";
    ctx.fillStyle = "#57d4ff";
    ctx.fillText(String(i + 1).padStart(2, "0") + "C", x + 20, y + H + 26);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(library[k][0].split("|").at(-1), x + 80, y + H + 26);
    const index = k < 7 ? k : k - 1,
      ratio =
        Math.min(192 / (size.x / (2 * f)), 144 / (size.y / (2 * f))) * 0.92;
    icons.save();
    icons.translate(
      ((index % 3) + 0.5) * 192,
      (Math.floor(index / 3) + 0.5) * 144,
    );
    icons.beginPath();
    icons.rect(-96, -72, 192, 144);
    icons.clip();
    icons.drawImage(
      canvas,
      (-W * ratio) / 2,
      (-H * ratio) / 2,
      W * ratio,
      H * ratio,
    );
    icons.restore();
  }
  const load = await checkScene(order);
  return {
    stats,
    load,
    sheet: sheet.toDataURL(),
    atlas: atlas.toDataURL("image/webp", 0.94),
  };
};

// Exercise the editor's default edge overlays, multiple instances, variants
// and changing joint poses. Only transforms should change during playback.
function Machines({ order, step, done }) {
  useLayoutEffect(done, [step]);
  return Array.from({ length: 54 }, (_, i) => {
    const k = order[i % order.length],
      p = make(k, i + 1);
    if (k === 1 || k === 2) p.d.travel = step * 100;
    if (k === 4) p.d.angle = step * 90;
    if (k === 5) p.d.type = +(i >= 18);
    if (k === 6) p.d.shape = +(i >= 18);
    if (k === 8) p.feed = { cw: i >= 18 };
    if (k === 8 || k === 9) p.loaded = true;
    if (k >= 10 && k <= 14) {
      const j = [...home(p)];
      j[0] += step * 12;
      if (k === 12) j.splice(3, 3, step * 25, step * 45, step * 60);
      p.setup = { j, gripper: +(i < 18) };
    }
    return (
      <group
        key={i}
        position={[((i % 9) - 4) * 1050, 0, (Math.floor(i / 9) - 2.5) * 950]}
      >
        <Surface edges dark alpha={1} interactive>
          {k === 16 ? <VisionBody p={p} flash={false} /> : <Model p={p} />}
        </Surface>
      </group>
    );
  });
}
async function checkScene(order) {
  camera.position.set(2400, 7000, 4500);
  camera.lookAt(0, 0, 0);
  Object.assign(camera, {
    left: -6500,
    right: 6500,
    top: 4400,
    bottom: -4400,
    far: 20000,
  });
  camera.updateProjectionMatrix();
  let original;
  for (const step of [0, 0.5, 1]) {
    await new Promise((resolve) =>
      root.render(
        <Machines
          step={step}
          order={order}
          done={() => {
            resolve();
          }}
        />,
      ),
    );
    gl.render(scene, camera);
    const buffers = [];
    scene.traverse((o) => {
      if (o.isMesh) buffers.push(o.geometry.uuid);
    });
    if (original && buffers.join() !== original)
      throw Error("Geometry rebuilt while moving");
    original = buffers.join();
    for (let i = 0; i < scene.children.length; i++) {
      const node = scene.children[i],
        k = order[i % order.length];
      const box = new T.Box3()
        .setFromObject(node, true)
        .translate(node.position.clone().negate());
      if (!Number.isFinite(box.max.x)) throw Error("Invalid geometry " + k);
      if (k === 1 && Math.abs(box.max.x - 100 - 120 * step) > 0.02)
        throw Error("Cylinder travel");
      if (
        k === 2 &&
        Math.abs(node.children[0].children[1].position.x - (step - 0.5) * 350) >
          0.01
      )
        throw Error("Slide travel");
      if (k >= 10 && k <= 14) {
        const p = make(k, i + 1),
          j = [...home(p)];
        j[0] += step * 12;
        if (k === 12) j.splice(3, 3, step * 25, step * 45, step * 60);
        const tcp = new T.Vector3(...forward(p, j).pos);
        if (node.children[0].children.at(-1).position.distanceTo(tcp) > 0.01)
          throw Error("TCP moved " + k);
        const tool = node.children[0].children.at(-1);
        const wrist = node.children[0].children.at(-2);
        const top = new T.Vector3(0, 45, 0).applyMatrix4(tool.matrix);
        if (top.distanceTo(wrist.position) > 0.01)
          throw Error("Tool detached " + k);
      }
    }
  }
  return {
    parts: scene.children.length,
    calls: gl.info.render.calls,
    triangles: gl.info.render.triangles,
  };
}
