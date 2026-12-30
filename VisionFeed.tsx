import { memo, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { lightsOn, type MountedLight } from "./lightMount";
import { lampField } from "./illumination";
import {
  Maximize2,
  Minimize2,
  Crosshair,
  Pause,
  Play,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import * as T from "three";
import { Model, WorkpieceMaterial, type Part } from "./model";
import { worldOf } from "./motion";
import {
  opticalCamera,
  opticalView,
  VISION,
  type Report,
  type Shot,
} from "./visionLogic";
import { options } from "./parameters";
import { VisionBody } from "./VisionBody";

function PhysicalPart({ part, scene }: { part: Part; scene: Part[] }) {
  if (part.asset)
    return (
      <mesh
        geometry={part.asset.geo}
        scale={part.unit === "m" ? 1000 : 1}
        castShadow
        receiveShadow
      >
        <WorkpieceMaterial p={part} optical />
      </mesh>
    );
  if (part.k === VISION) return <VisionBody p={part} flash={false} />;
  let p = part;
  if (part.setup?.show) p = { ...part, setup: { ...part.setup, show: false } };
  if (p.k === 8 || p.k === 9)
    p = {
      ...p,
      loaded: scene.some(
        (x) =>
          x.batch !== undefined &&
          (x.parent === p.id ||
            scene.find((b) => b.id === x.parent)?.feed?.rail === p.id),
      ),
    };
  return <Model p={p} optical />;
}

// Patch only the materials in this feed's own Canvas. The design view uses
// the same geometries with separate materials and keeps its original lighting.
function CameraLamps({ lights, hd }: { lights: MountedLight[]; hd: boolean }) {
  const { scene, invalidate } = useThree();
  const applied = useRef(false);
  const field = useMemo(
    () => (lights.length ? lampField(lights.length, hd) : null),
    [lights.length, hd],
  );
  useLayoutEffect(() => {
    if (!field && !applied.current) return;
    applied.current = !!field;
    field?.update(lights);
    const hooks = field ?? T.MeshStandardMaterial.prototype;
    // Include newly created meshes, e.g. parts appearing during playback.
    scene.traverse((mesh) => {
      if (!(mesh instanceof T.Mesh)) return;
      const m = mesh.material;
      if (
        !(m instanceof T.MeshStandardMaterial) ||
        m.onBeforeCompile === hooks.onBeforeCompile
      )
        return;
      m.onBeforeCompile = hooks.onBeforeCompile;
      m.customProgramCacheKey = hooks.customProgramCacheKey;
      m.needsUpdate = true;
    });
    invalidate();
  }, [scene, invalidate, lights, field]);
  return null;
}

// The grid uses a single demand-driven renderer. Copy inside the render
// callback, before WebGL discards the back buffer.
function Snapshot({
  save,
  sensor,
}: {
  save: (src: string) => void;
  sensor: T.Camera;
}) {
  const last = useRef<typeof save>(undefined);
  useFrame(({ gl, scene }) => {
    if (last.current === save) return;
    gl.render(scene, sensor);
    last.current = save;
    save(gl.domElement.toDataURL("image/jpeg", 0.94));
  }, 1);
  return null;
}

// Physical meshes only. Never put editor helpers, X-ray, selection tint, or
// the observing camera body in the image. Keep camera space fixed and move
// the scene into it so nonuniform parent transforms are preserved.
export const OpticalScene = memo(function OpticalScene({
  scene,
  id,
  hd,
  save,
}: {
  scene: Part[];
  id: number;
  hd: boolean;
  save?: (src: string) => void;
}) {
  const cam = scene.find((p) => p.id === id)!;
  const { wd, fovW, fovH, lens } = cam.d;
  const sensor = useMemo(() => opticalCamera(cam.d), [wd, fovW, fovH, lens]);
  const view = opticalView(scene, cam, worldOf);
  const lights = lightsOn(scene, cam);
  // Leave the legacy preview unchanged for cameras without mounted lamps.
  // Keep the same dim fill when lamps are switched off for A/B comparisons.
  const fill = lights.length ? 0.1 : 1;
  const target = useMemo(() => {
    const o = new T.Object3D();
    o.position.z = -wd;
    return o;
  }, [wd]);
  const r = Math.max(fovH, fovW);
  return (
    <Canvas
      camera={sensor}
      frameloop="demand"
      shadows={hd ? "soft" : false}
      dpr={hd ? 1.65 : 1}
      gl={{ antialias: true, alpha: false }}
      fallback={<div>WebGL unavailable</div>}
    >
      {save && <Snapshot save={save} sensor={sensor} />}
      <color attach="background" args={["#101924"]} />
      <CameraLamps lights={lights} hd={hd} />
      <ambientLight intensity={0.85 * fill} />
      <primitive object={target} />
      <directionalLight
        target={target}
        position={[-r * 0.87, r * 0.9, -wd + r * 1.3]}
        color="#fff9ea"
        intensity={3.45 * fill}
        castShadow={hd}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-left={-r}
        shadow-camera-right={r}
        shadow-camera-top={r}
        shadow-camera-bottom={-r}
        shadow-camera-near={0.01}
        shadow-camera-far={r * 5}
        shadow-normalBias={r * 0.0006}
        shadow-bias={-0.00018}
      />
      <directionalLight
        target={target}
        position={[r, -r * 0.38, -wd + r * 0.45]}
        intensity={1.9 * fill}
        color="#c3e4ff"
      />
      <group matrix={view} matrixAutoUpdate={false}>
        {scene
          .filter((p) => p.id !== id)
          .map((p) => (
            <group
              key={p.id}
              matrixAutoUpdate={false}
              matrix={worldOf(scene, p)}
            >
              <PhysicalPart part={p} scene={scene} />
            </group>
          ))}
      </group>
    </Canvas>
  );
});

type Tr = (s: string) => string;
export function VisionFeed({
  parts,
  cam,
  frameAt,
  timeline,
  jump,
  active,
  frame,
  shot,
  live,
  setLive,
  tr,
  label,
  time,
  playing,
  toggle,
  info,
  status,
  color,
  onBack,
}: {
  parts: Part[];
  cam: Part;
  frameAt: (time: number) => Part[];
  jump: (time: number) => void;
  timeline: Report[];
  active: boolean;
  frame?: Report;
  shot?: Shot;
  live: boolean;
  setLive: (value: boolean) => void;
  tr: Tr;
  label: string;
  time: number;
  playing: boolean;
  toggle: () => void;
  info: string;
  status: string;
  color: string;
  onBack?: () => void;
}) {
  const [hd, quality] = useState(false),
    [cross, reticle] = useState(false),
    [large, expand] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  const capture = live ? undefined : frame?.capture;
  const frozen = useMemo(
    () => (capture === undefined ? undefined : frameAt(capture)),
    [frameAt, capture],
  );
  const ratio = cam.d.fovW / cam.d.fovH;
  const resize = (next: boolean) => {
    if (!next && onBack) return onBack();
    const el = ref.current!;
    el.close();
    if (next) el.showModal();
    else el.show();
    expand(next);
  };
  useLayoutEffect(() => {
    if (onBack) resize(true);
  }, [!!onBack]);
  const expandLabel = onBack
    ? tr("กลับตารางกล้อง|Back to grid")
    : tr(
        large
          ? "ย่อภาพกล้อง|Shrink camera view"
          : "ขยายภาพกล้อง|Expand camera view",
      );
  const qualityLabel = tr(
    hd
      ? "ใช้โหมดเร็ว|Switch to fast preview"
      : "เพิ่มความละเอียดและเงา|Enable shadows and higher resolution",
  );
  const timestamp = (capture ?? time).toFixed(3) + " s";
  const lensName = options.lens[cam.d.lens];
  const guides = tr("เส้นเล็งและกรอบตรวจ|Crosshair and inspection bounds");
  const prior = active
    ? timeline.filter((f) => f.capture < (capture ?? time) - 1e-6).at(-1)
    : undefined;
  const next = timeline.find((f) => !active || f.capture > time + 1e-6);
  const showFrame = (f: Report) => {
    setLive(false);
    jump(f.capture);
  };
  const previousLabel = tr("ภาพก่อนหน้า|Previous exposure"),
    nextLabel = tr("ภาพถัดไป|Next exposure");
  return (
    <dialog
      open
      ref={ref}
      className="opticalPanel"
      aria-label={tr("ภาพจากกล้อง 3D|3D camera view")}
      onKeyDown={(e) => {
        if (large) e.stopPropagation();
      }}
      onCancel={(e) => {
        e.preventDefault();
        resize(false);
      }}
    >
      {large && (
        <div className="feedTitle">
          <strong>
            {label} · {lensName}
          </strong>
          <b style={{ color }}>{status}</b>
        </div>
      )}
      <div
        className="feedView"
        onDoubleClick={() => resize(!large)}
        title={tr("ดับเบิลคลิกเพื่อเปลี่ยนขนาด|Double-click to resize")}
      >
        <div
          className="sensorImage"
          style={{
            width: "min(100cqw, " + ratio * 100 + "cqh)",
            aspectRatio: String(ratio),
          }}
        >
          <OpticalScene scene={frozen ?? parts} id={cam.id} hd={hd} />
          {cross && <i className="crosshair" />}
          {cross && shot && (
            <i
              className="inspectionBounds"
              style={{
                left: (0.5 + shot.cx - shot.w / 2) * 100 + "%",
                top: (0.5 + shot.cy - shot.h / 2) * 100 + "%",
                width: shot.w * 100 + "%",
                height: shot.h * 100 + "%",
                borderColor:
                  shot.inside && shot.focused ? "#70ffdc" : "#ffb650",
              }}
            />
          )}
        </div>
      </div>
      <div className="feedTools">
        <button
          onClick={() => setLive(large ? true : !live)}
          aria-pressed={live}
          aria-label={tr("ดูสดตลอด|Always live")}
          title={tr(
            live && !large
              ? "กลับไปค้างภาพเมื่อถ่าย|Hold image at exposure"
              : "ดูสดตลอด|Always live",
          )}
        >
          {large
            ? tr("ภาพสด|Live")
            : capture === undefined
              ? "LIVE"
              : timestamp}
        </button>
        {large && (
          <>
            <button aria-pressed={!live} onClick={() => setLive(false)}>
              {tr("ค้างภาพที่ถ่าย|Hold capture")}
            </button>
            {timeline.length > 0 && (
              <div className="exposureSteps">
                <button
                  aria-label={previousLabel}
                  title={previousLabel}
                  disabled={!prior}
                  onClick={() => prior && showFrame(prior)}
                >
                  <ChevronLeft />
                </button>
                <strong>
                  {active
                    ? timeline.filter((f) => f.capture <= time).length
                    : 0}{" "}
                  / {timeline.length}
                </strong>
                <button
                  aria-label={nextLabel}
                  title={nextLabel}
                  disabled={!next}
                  onClick={() => next && showFrame(next)}
                >
                  <ChevronRight />
                </button>
              </div>
            )}
          </>
        )}
        <button
          aria-pressed={hd}
          aria-label={tr("ภาพคุณภาพสูง|High quality")}
          title={qualityLabel}
          onClick={() => quality(!hd)}
        >
          {large ? tr("คุณภาพสูง|High quality") : "HD"}
        </button>
        <button
          title={guides}
          aria-label={guides}
          aria-pressed={cross}
          onClick={() => reticle(!cross)}
        >
          <Crosshair />
        </button>
        <button
          title={expandLabel}
          aria-label={expandLabel}
          onClick={() => resize(!large)}
        >
          {large ? <Minimize2 /> : <Maximize2 />}
        </button>
      </div>
      {large && (
        <div className="feedMeta">
          <div>
            <strong>
              {capture === undefined
                ? tr("ภาพสด|Live")
                : tr("ภาพที่ถ่าย|Captured")}{" "}
              · {timestamp}
            </strong>{" "}
            {info}
            {shot && " · " + +shot.distance.toFixed(1) + " mm"}
          </div>
          <div>
            FOV {cam.d.fovW} × {cam.d.fovH} mm · WD {cam.d.wd} ±{" "}
            {cam.d.tolerance} mm
          </div>
          <button onClick={toggle}>
            {playing ? <Pause /> : <Play />}
            {tr(playing ? "พัก|Pause" : "เล่น|Play")}
          </button>
        </div>
      )}
    </dialog>
  );
}
