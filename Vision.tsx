import { VisionGrid } from "./VisionGrid";
import { VisionFeed } from "./VisionFeed";
import { useMemo, useState, useImperativeHandle, type Ref } from "react";
import {
  Camera,
  ChevronDown,
  ChevronUp,
  ScanLine,
  LayoutGrid,
} from "lucide-react";
import * as T from "three";
import { make, type Part } from "./model";
import { worldOf, create, processingMs } from "./motion";
import { TriggerEditor } from "./TriggerEditor";
import { modeOf, sensorMode, type Miss } from "./triggers";
import {
  byWorkpiece,
  cameraPhase,
  phaseLabels,
  isTarget,
  isTelecentric,
  mounts,
  NO_BUILTIN_LIGHT,
  photograph,
  VISION,
  type Override,
  type Report,
} from "./visionLogic";
import { fields, units, options } from "./parameters";
import "./vision.css";

type Tr = (s: string) => string;
type Info = { tr: Tr; name: (p: Part) => string; parts: Part[] };
export function inspectionDemo(): Part[] {
  const belt: Part = make(3, 1),
    item = make(6, 2, 0, 60, 0, 1),
    cam: Part = make(VISION, 3, 0, 360, 0),
    tray = make(15, 4, 120, 0, 260);
  tray.name = "NG";
  cam.motion = {
    target: 2,
    reject: 4,
    actions: [{ id: 1, start: 0, value: 1, after: 0, op: "Inspect" }],
  };
  belt.motion = {
    actions: [{ id: 2, start: 0, value: 300, after: 1, op: "Run" }],
  };
  return [belt, item, cam, tray];
}
export function triggerDemo(): Part[] {
  const belt: Part = make(3, 1),
    cam: Part = make(VISION, 3, 0, 360, 0),
    tray = make(15, 4, 120, 0, 275),
    sensor: Part = make(5, 5, 31, 60, -168, 1);
  belt.d.length = 1100;
  belt.d.speed = 200;
  tray.name = "NG";
  sensor.rot[1] = -Math.PI / 2;
  sensor.d.on = 0;
  sensor.motion = { range: 255 };
  const items = [2, 6, 7].map((id, i) => make(6, id, -100 - 180 * i, 60, 0, 1));
  items[1].d.width = 148;
  belt.motion = {
    actions: [{ id: 1, op: "Run", value: 600, start: 0, after: 0 }],
  };
  cam.motion = {
    reject: 4,
    actions: [
      {
        id: 2,
        op: "Inspect",
        value: 1,
        start: 0,
        after: -5,
        trigger: { kind: "rise", belt: 1 },
      },
    ],
  };
  return [belt, ...items, sensor, cam, tray];
}
export { VisionBody } from "./VisionBody";
const pass = () => {};
export function FieldOfView({
  p,
  flash,
  alpha,
}: {
  p: Part;
  flash: boolean;
  alpha: number;
}) {
  const { wd, fovW, fovH, mount } = p.d;
  const parallel = isTelecentric(p.d);
  const { walls, wire } = useMemo(() => {
    const w = fovW / 2,
      h = fovH / 2,
      pts = [
        [-w, -wd, -h],
        [w, -wd, -h],
        [w, -wd, h],
        [-w, -wd, h],
      ],
      rim = pts.map(([x, , z]) => (parallel ? [x, 0, z] : [0, 0, 0])),
      edges: number[] = [],
      sides: number[] = [];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      sides.push(...rim[i], ...pts[i], ...pts[j]);
      edges.push(...rim[i], ...pts[i], ...pts[i], ...pts[j]);
      if (parallel) {
        sides.push(...rim[i], ...pts[j], ...rim[j]);
        edges.push(...rim[i], ...rim[j]);
      }
    }
    edges.push(
      0,
      0,
      0,
      0,
      -wd,
      0,
      -w / 6,
      -wd,
      0,
      w / 6,
      -wd,
      0,
      0,
      -wd,
      -h / 6,
      0,
      -wd,
      h / 6,
    );
    return { walls: new Float32Array(sides), wire: new Float32Array(edges) };
  }, [wd, fovW, fovH, parallel]);
  const c = flash ? "#fff4c5" : "#0dd9ee";
  return (
    <group rotation={mounts[mount]}>
      {p.showFov !== false && (
        <>
          <mesh raycast={pass}>
            <bufferGeometry>
              <bufferAttribute attach="attributes-position" args={[walls, 3]} />
            </bufferGeometry>
            <meshBasicMaterial
              color={c}
              transparent
              opacity={alpha * (flash ? 0.2 : 0.073)}
              side={T.DoubleSide}
              depthWrite={false}
            />
          </mesh>
          <lineSegments raycast={pass}>
            <bufferGeometry>
              <bufferAttribute attach="attributes-position" args={[wire, 3]} />
            </bufferGeometry>
            <lineBasicMaterial
              color={c}
              depthWrite={false}
              transparent
              opacity={alpha * 0.9}
            />
          </lineSegments>
        </>
      )}
      {(p.showFov !== false || flash) && (
        <mesh raycast={pass} rotation-x={-Math.PI / 2} position-y={-wd + 0.6}>
          <planeGeometry args={[fovW, fovH]} />
          <meshBasicMaterial
            color={c}
            transparent
            opacity={(flash ? 0.65 : 0.14) * alpha}
            side={T.DoubleSide}
            depthWrite={false}
          />
        </mesh>
      )}
      {flash && p.d.lighting !== NO_BUILTIN_LIGHT && (
        <pointLight
          color="#fff3d5"
          intensity={130000}
          distance={wd * 1.6}
          position-y={-wd * 0.35}
        />
      )}
    </group>
  );
}
export function VisionSettings({
  selected,
  select,
  p,
  parts,
  tr,
  name,
  patch,
}: {
  p: Part;
  patch: (v: Partial<Part>) => void;
  selected: number;
  select: (id: number) => void;
} & Info) {
  const { lens, ...d } = p.d;
  const actions = p.motion?.actions ?? [],
    inspections = actions.filter((a) => a.op === "Inspect"),
    action = inspections.find((a) => a.id === selected) ?? inspections[0];
  const targets = parts.filter(isTarget),
    trays = parts.filter((a) => a.k === 15);
  return (
    <div className="visionSettings">
      <strong>
        <Camera size={17} />
        {tr("ตรวจสอบด้วยภาพ|Vision inspection")}
      </strong>
      <label>
        {tr(fields.lens)}
        <select
          value={lens}
          onChange={(e) => patch({ d: { ...p.d, lens: +e.target.value } })}
        >
          {options.lens.map((name, i) => (
            <option key={name} value={i}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <small className="lensHint">
        {tr(
          isTelecentric(p.d)
            ? "ขนาดภาพคงที่ทุกระยะ ยังตรวจช่วง WD|Constant image scale. WD tolerance still applies."
            : "ยิ่งใกล้ ภาพยิ่งใหญ่ กำหนด FOV ที่ WD|Closer parts appear larger. FOV is specified at WD.",
        )}
      </small>
      <label>
        <input
          type="checkbox"
          checked={p.showFov !== false}
          onChange={(e) => patch({ showFov: e.target.checked })}
        />
        {tr("แสดงกรอบ FOV และ WD|Show FOV and WD")}
      </label>
      {inspections.length > 1 && (
        <label>
          {tr("คำสั่ง|Action")}
          <select value={action.id} onChange={(e) => select(+e.target.value)}>
            {inspections.map((a) => (
              <option key={a.id} value={a.id}>
                Inspect #{a.id}
              </option>
            ))}
          </select>
        </label>
      )}
      {action ? (
        <TriggerEditor
          action={action}
          parts={parts}
          tr={tr}
          name={name}
          change={(next) =>
            patch({
              motion: {
                ...p.motion,
                actions: actions.map((a) => (a.id === next.id ? next : a)),
              },
            })
          }
        />
      ) : (
        <button
          onClick={() => {
            const id =
              1 +
              Math.max(
                0,
                ...parts.flatMap(
                  (p) => p.motion?.actions?.map((a) => a.id) ?? [],
                ),
              );
            patch({
              motion: { ...p.motion, actions: [...actions, create(p, id, 0)] },
            });
          }}
        >
          {tr("＋ ตั้งทริกเกอร์|＋ Add trigger")}
        </button>
      )}
      {action && sensorMode(modeOf(action)) && !!p.motion?.target && (
        <small>
          {tr("เลือกชิ้นตรวจอัตโนมัติเพื่อตรวจทุกชิ้น|Choose Auto to inspect every part")}
        </small>
      )}
      {(["target", "reject"] as const).map((k) => {
        const list = k === "target" ? targets : trays;
        const value = p.motion?.[k] ?? 0;
        return (
          <label key={k}>
            {tr(k === "target" ? "ชิ้นตรวจ|Target" : "ถาด NG|NG tray")}
            <select
              value={value}
              onChange={(e) =>
                patch({ motion: { ...p.motion, [k]: +e.target.value } })
              }
            >
              <option value={0}>
                {tr(k === "target" ? "อัตโนมัติ|Auto" : "แสดงสีเท่านั้น|Color only")}
              </option>
              {!!value && !list.some((a) => a.id === value) && (
                <option disabled value={value}>
                  {tr("ไม่มีชิ้นนี้|Missing part")}
                </option>
              )}
              {list.map((a) => (
                <option key={a.id} value={a.id}>
                  {name(a)}
                </option>
              ))}
            </select>
          </label>
        );
      })}
      {Object.entries(d).map(([k, v]) => {
        const min = k === "delay" || k === "tolerance" ? 0 : 1;
        const update = (n: number) => patch({ d: { ...p.d, [k]: n } });
        return (
          <label key={k}>
            {tr(fields[k])}
            {options[k] ? "" : " " + (units[k] ?? "mm")}
            {options[k] ? (
              <select value={v} onChange={(e) => update(+e.target.value)}>
                {options[k].map((s, i) => (
                  <option key={i} value={i}>
                    {tr(s)}
                  </option>
                ))}
              </select>
            ) : (
              <input
                key={v}
                type="number"
                min={min}
                max={100000}
                step="any"
                defaultValue={v}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.currentTarget.blur();
                }}
                onBlur={(e) => {
                  const n = e.target.valueAsNumber;
                  if (n >= min && n <= 100000 && n !== v) update(n);
                  else e.target.value = String(v);
                }}
              />
            )}
          </label>
        );
      })}
      <div>
        <ScanLine size={15} />
        Vision Inspect{" "}
        <b>{+(d.delay + processingMs(p, action)).toFixed(3)} ms</b>
      </div>
      <small>
        {tr(
          "กด ＋ ที่แถวกล้องในแผนภูมิเวลาเพื่อเพิ่มการตรวจ|Use ＋ on the camera lane to schedule an inspection",
        )}
      </small>
    </div>
  );
}
export const flashing = (r: Report, t: number) =>
  t >= r.capture && t < Math.min(r.end, r.capture + 0.06);
export function VisionHUD({
  parts: display,
  previewCamera,
  cameras,
  tr,
  name,
  reports,
  frameAt,
  jump,
  playing,
  toggle,
  missed,
  shoot,
  time,
  active,
  forced,
  force,
  fault,
}: Info & {
  fault: boolean;
  cameras: Part[];
  previewCamera: Ref<(part?: Part) => void>;
  reports: Report[];
  frameAt: (time: number) => Part[];
  jump: (time: number) => void;
  playing: boolean;
  toggle: () => void;
  missed: Miss[];
  shoot: (id: number) => void;
  time: number;
  active: boolean;
  forced: Record<number, Override>;
  force: (id: number, mode: Override) => void;
}) {
  const [drag, preview] = useState<Part>();
  useImperativeHandle(previewCamera, () => preview, []);
  const parts =
    drag && !active
      ? display.map((p) => (p.id === drag.id ? drag : p))
      : display;
  const [live, setLive] = useState(false);
  const [fold, setFold] = useState(false),
    [camera, choose] = useState(0);
  const [view, setView] = useState<"grid" | "single" | "detail">("grid");
  const selected = cameras.find((a) => a.id === camera) ?? cameras[0];
  const cam = parts.find((a) => a.id === selected?.id);
  if (!cam) return null;
  const multi = cameras.length > 1;
  if (multi && view === "grid") {
    return (
      <div className={"visionHud" + (fold ? "" : " gridHud")}>
        <button
          className="visionTop"
          aria-expanded={!fold}
          onClick={() => setFold(!fold)}
        >
          <LayoutGrid />
          <strong>VISION</strong>
          <b>
            {cameras.length} {tr("กล้อง|cameras")}
          </b>
          {fold ? <ChevronDown /> : <ChevronUp />}
        </button>
        {!fold && (
          <VisionGrid
            cameras={cameras}
            reports={reports}
            frameAt={frameAt}
            time={active ? time : -1}
            tr={tr}
            name={name}
            single={() => setView("single")}
            open={(id) => {
              choose(id);
              setLive(false);
              setView("detail");
            }}
          />
        )}
      </div>
    );
  }
  const mode = fault ? "ng" : (forced[cam.id] ?? "auto"),
    d = cam.d;
  const manual =
    cam.motion?.actions?.filter(
      (a) => a.op === "Inspect" && modeOf(a) === "manual",
    ) ?? [];
  const timeline = reports.filter((a) => a.camera === cam.id);
  const current = active ? timeline.filter((a) => a.begin <= time) : [];
  const r =
      (multi && !live && current.filter((a) => a.capture <= time).at(-1)) ||
      current.at(-1),
    done = current.filter((a) => a.end <= time);
  const groups = byWorkpiece(done);
  const ng = done.filter((a) => a.ng).length,
    lost = active
      ? missed.filter((a) => a.camera === cam.id && a.time <= time).length
      : 0;
  const ready = !!r && time >= r.end,
    captured = !!r && time >= r.capture;
  const shot =
    captured && !live
      ? r.shot
      : photograph(
          parts,
          !live && r?.source
            ? { ...cam, motion: { ...cam.motion, target: r.source } }
            : cam,
          worldOf,
        );
  const status =
    live && ready
      ? "LIVE"
      : ready
        ? r.ng
          ? "NG"
          : "OK"
        : !r
          ? "LIVE"
          : !captured
            ? tr("รอถ่าย|Trigger")
            : flashing(r, time)
              ? "FLASH"
              : tr("ประมวลผล|Processing");
  const color = ready && !live ? (r.ng ? "#ff7889" : "#54edbe") : "#7edcff";
  const latest = current.at(-1);
  const phase = cameraPhase(latest, time);
  const tray = parts.find((p) => p.k === 15 && p.id === r?.tray);
  const routes =
    latest && phase === "Complete"
      ? latest.next.map((id) => {
          const device = parts.find((p) =>
            p.motion?.actions?.some((a) => a.id === id),
          );
          const action = device?.motion?.actions?.find((a) => a.id === id);
          const dest =
            action?.op === "Transfer" &&
            parts.find((p) => p.id === action.table);
          const afterIndex = dest && parts.some((p) =>
            p.k === 4 && p.motion?.actions?.some((a) =>
              a.id === action.after && a.op === "Index"));
          return (
            (afterIndex ? tr("หลังโต๊ะหมุนเปลี่ยนสถานี · |After index · ") : "") +
            "#" +
            id +
            (device ? " " + name(device) : "") +
            (dest ? " → " + name(dest) : "")
          );
        })
      : [];
  const item = parts.find(
    (p) => p.id === (live ? shot?.item : (r?.source ?? shot?.item)),
  );
  const reason =
    ready && !live && r.mode !== "auto"
      ? tr("บังคับผล|Forced")
      : !shot
        ? tr("ไม่พบชิ้นงาน|No target")
        : !shot.inside
          ? tr("พ้นกรอบภาพ|Outside FOV")
          : !shot.focused
            ? tr("นอกระยะ WD|Outside WD")
            : tr("อยู่ในกรอบ|In view");
  const reasonText =
    (item ? "#" + item.id + " · " : "") +
    reason +
    (!live && ready && r.ng && tray && item && !item.fixed
      ? " → " + name(tray)
      : "");
  return (
    <div className="visionHud" data-status={status}>
      <button
        className="visionTop"
        aria-expanded={!fold}
        onClick={() => setFold(!fold)}
      >
        <Camera />
        <strong>VISION</strong>
        <b style={{ color }}>{status}</b>
        {fold ? <ChevronDown /> : <ChevronUp />}
      </button>
      {!fold && (
        <>
          {cameras.length > 1 && (
            <select
              aria-label="Camera"
              value={cam.id}
              onChange={(e) => choose(+e.target.value)}
            >
              {cameras.map((a) => (
                <option value={a.id} key={a.id}>
                  {name(a)}
                </option>
              ))}
            </select>
          )}
          {multi && (
            <button className="toGrid" onClick={() => setView("grid")}>
              <LayoutGrid />
              {tr("ตารางกล้อง|Camera grid")}
            </button>
          )}
          <div className="cameraSignal" data-phase={phase}>
            <strong>{tr(phaseLabels[phase])}</strong>
            {latest && <div>Inspect #{latest.action}</div>}
          </div>
          <VisionFeed
            onBack={
              multi && view === "detail" ? () => setView("grid") : undefined
            }
            parts={parts}
            cam={cam}
            frameAt={frameAt}
            jump={jump}
            timeline={timeline}
            active={active}
            frame={captured ? r : undefined}
            shot={shot}
            live={live}
            setLive={setLive}
            tr={tr}
            label={name(cam)}
            time={active ? time : 0}
            playing={playing}
            toggle={toggle}
            info={reasonText}
            status={status}
            color={color}
          />
          <div className="visionReadout">
            {shot
              ? Math.round(shot.width * 10) / 10 +
                " × " +
                Math.round(shot.height * 10) / 10 +
                " mm"
              : "—"}
            <strong>
              WD {shot ? Math.round(shot.distance * 10) / 10 : "—"}
            </strong>
          </div>
          <div className="visionReason">{reasonText}</div>
          {routes.length > 0 && (
            <div className="visionRoute" data-ng={latest?.ng}>
              <strong>
                {latest?.ng ? "NG" : "OK"} · {tr("ผลพร้อม|Result ready")}{" "}
                {latest!.end.toFixed(3)} s
              </strong>
              {routes.map((route) => (
                <div key={route}>{route}</div>
              ))}
            </div>
          )}
          <small>{tr("ผลภาพจากกล้องนี้ในรอบปัจจุบัน|This camera · shots this cycle")}</small>
          <div className="visionTotals">
            <b>OK {done.length - ng}</b>
            <b>NG {ng}</b>
            <span>
              {tr("พลาด|Miss")} {lost}
            </span>
          </div>
          {groups.size > 0 && (
            <details className="shotHistory">
              <summary>
                {tr("ผลรายชิ้น|Part results")} · {groups.size}
              </summary>
              {[...groups].map(([id, group]) => (
                <div key={id}>
                  <strong>
                    #{id} · {group.ng ? "NG" : "OK"}
                  </strong>
                  {group.shots.map((s) => (
                    <div key={s.key}>
                      <span>{s.capture.toFixed(3)} s</span>
                      <span>{+((s.end - s.capture) * 1000).toFixed(3)} ms</span>
                      <b>{s.ng ? "NG" : "OK"}</b>
                    </div>
                  ))}
                </div>
              ))}
            </details>
          )}
          {manual.map((a) => (
            <button key={a.id} className="shootNow" onClick={() => shoot(a.id)}>
              <Camera size={14} />
              {tr("ถ่ายภาพ|Capture")}
              {manual.length > 1 ? " #" + a.id : ""}
            </button>
          ))}
          <div className="visionMode">
            {(["auto", "ok", "ng"] as const).map((k) => (
              <button
                key={k}
                disabled={fault}
                title={tr(
                  k === "auto"
                    ? "ตรวจตาม FOV และ WD|Check FOV and WD"
                    : k === "ng"
                      ? "บังคับ NG|Force NG"
                      : "บังคับ OK|Force OK",
                )}
                aria-label={k === "auto" ? "Auto" : "Force " + k.toUpperCase()}
                aria-pressed={mode === k}
                onClick={() => force(cam.id, k)}
              >
                {k === "auto" ? "Auto" : k.toUpperCase()}
              </button>
            ))}
          </div>
          <small>
            {tr(
              fault
                ? "จำลอง NG จากแถบความปลอดภัย|NG test active"
                : "จำลองผลตรวจ|Simulated result",
            )}{" "}
            ·{" "}
            {r
              ? +((r.end - r.capture) * 1000 + d.delay).toFixed(3)
              : +(d.delay + d.processing).toFixed(3)}{" "}
            ms
          </small>
        </>
      )}
    </div>
  );
}
