import { IndexContents } from "./IndexContents";
import { IndexGuides } from "./IndexGuides";
import { SpecNumber } from "./SpecNumber";
import { InstallDialog, UpdateNotice, useOfflineApp } from "./OfflineApp";
import { brand, release } from "./brand";
import { appendSnapshot } from "./history";
import { usePresentation } from "./Presentation";
import { useRecovery } from "./Recovery";
import { Footprint, Measure, type Draw } from "./Footprint";
import { Ruler } from "lucide-react";
const useLocalSample =
  import.meta.env.DEV || import.meta.env.MODE === "local-demo";
import { FinishEditor } from "./FinishEditor";
import type { Finish } from "./workpieceFinish";
import { HousingEditor } from "./HousingEditor";
import { housing } from "./housing";
import { VisionAssemblyDialog } from "./VisionAssemblyDialog";
import { loadAssembly } from "./visionAssembly";
import { LightMounts } from "./LightMounts";
import { alignLights, isMounted, suggestedDistance } from "./lightMount";
import {
  stepInspection,
  lightInspection,
  mountedInspection,
  lightingInspection,
  materialInspection,
  multiInspection,
  sortingInspection,
} from "./visionSample";
import { VISION, isVisionLight, RING_LIGHT } from "./visionLogic";
import {
  VisionHUD,
  VisionBody,
  VisionSettings,
  FieldOfView,
  flashing,
  inspectionDemo,
  triggerDemo,
} from "./Vision";
import { CatalogManager, SheetLink } from "./CatalogManager";
import { byCategory, isRobot, withPreset, type Preset } from "./catalog";
import { feedDistance, hasFeederPayload } from "./feed";
import { ParameterHints } from "./ParameterHints";
import {
  fields,
  units,
  options,
  editSpec,
  fieldLabel,
  visibleField,
} from "./parameters";
import { sensorZone } from "./sensor";
import { Tower } from "./Safety";
import {
  ghostPercent,
  xrayPercent,
  OpacityControl,
  Surface,
  useTheme,
  tintAxes,
} from "./Appearance";
import { PartMenu, usePartMenu } from "./PartMenu";
import { Config } from "./Config";
import { sorter } from "./sorter";
import { indexCell, indexCellTitle } from "./indexCell";
import { batchParts, feederDemo, cellDemo } from "./model";
import { Diagnostics, Library } from "./Workspace";
import { PartBrowser } from "./PartBrowser";
import { alternateCamera, frustumScale, workspaceFov } from "./projection";
import { useViewportKeys, type ViewTools } from "./ViewportKeys";
import { useLayout } from "./layout";
import { useMotion, Specs } from "./Timing";
import { withoutParts } from "./partEdits";
import { compile, applyRig } from "./motion";
import { useAssembly, Mark } from "./Assembly";
import { solve } from "./mates";
import {
  parseModel,
  readProject,
  projectBlob,
  downloadJson,
  saveJsonAs,
  type Snapshot,
  piece,
} from "./cad";
import React, { useState, useRef, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { Canvas, useThree } from "@react-three/fiber";
import { OrbitControls, TransformControls, Grid } from "@react-three/drei";
import {
  Box,
  Boxes,
  LibraryBig,
  FolderOpen,
  Save,
  FilePlus2,
  Download,
  FileInput,
  FileDown,
  Scan,
  Maximize,
  PanelLeftClose,
  PanelLeftOpen,
  X,
  Eye,
  Shield,
  ScanLine,
  Undo,
  EyeOff,
  Blend,
  Move,
  Rotate3d,
  Undo2,
  Redo2,
  Copy,
  Trash2,
  Bot,
  Axis3D,
  ArrowRight,
  Container,
  Grab,
  Plus,
  Minus,
  ArrowRightLeft,
  SlidersHorizontal,
  GalleryHorizontalEnd,
  Disc3,
  Radio,
  Camera as VisionIcon,
  CircleDot,
  SquareDot,
} from "lucide-react";
import * as T from "three";
import {
  Model,
  WorkpieceMaterial,
  library,
  make,
  Part,
  Vec,
  transferDemo,
} from "./model";
import "./style.css";
import { BomDialog } from "./BomDialog";
function MenuBar({
  labels,
  panels,
}: {
  labels: string[];
  panels: React.ReactNode[];
}) {
  const [open, setOpen] = useState(-1);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open < 0) return;
    const dismiss = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(-1);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        ref.current
          ?.querySelector<HTMLButtonElement>("[aria-expanded=true]")
          ?.focus();
        setOpen(-1);
      }
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  return (
    <div className="commandBar" ref={ref}>
      {labels.map((label, i) => (
        <div key={i}>
          <button
            aria-expanded={open === i}
            onClick={() => setOpen(open === i ? -1 : i)}
          >
            {label}
          </button>
          {open === i && (
            <div
              className="commands"
              onClick={(e) => {
                if ((e.target as Element).closest("button")) setOpen(-1);
              }}
            >
              {panels[i]}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
const icons = [
  Minus,
  ArrowRightLeft,
  SlidersHorizontal,
  GalleryHorizontalEnd,
  Disc3,
  Radio,
  Box,
  Box,
  Container,
  ArrowRight,
  Grab,
  Bot,
  Bot,
  Bot,
  Axis3D,
  Box,
  VisionIcon,
  CircleDot,
  SquareDot,
];
const zero: Vec = [0, 0, 0],
  rad = Math.PI / 180;
const views: Vec[] = [
  [850, 720, 1050],
  [0, 70, 1450],
  [1450, 70, 0],
  [0, 1450, 0.001],
];
function Camera({
  orthographic,
  view,
  tools,
  presenting,
}: {
  presenting: boolean;
  orthographic: boolean;
  view: number[];
  tools: ViewTools;
}) {
  const camera = useThree((s) => s.camera),
    orbit = useRef<any>(null);
  const size = useThree((s) => s.size);
  const set = useThree((s) => s.set);
  const invalidate = useThree((s) => s.invalidate);
  const pendingTarget = useRef<T.Vector3 | null>(null);
  useViewportKeys(tools, orbit);
  React.useLayoutEffect(() => {
    const controls = orbit.current;
    if (orthographic !== (camera instanceof T.OrthographicCamera)) {
      // OrbitControls is recreated for the new camera. Restore its pan before
      // the first frame instead of running the current view preset again.
      pendingTarget.current = controls.target.clone();
      set({ camera: alternateCamera(camera, controls.target, size) });
      return;
    }
    if (pendingTarget.current) {
      controls.target.copy(pendingTarget.current);
      pendingTarget.current = null;
      controls.maxDistance = Math.max(15000, camera.position.distanceTo(controls.target) * 1.5);
      controls.update();
      invalidate();
      return;
    }
    camera.position.set(...views[view[0]]);
    if (mountExample && view[0] === 0) camera.position.set(310, 365, 675);
    else if (lightExample && view[0] === 0) camera.position.set(270, 575, 540);
    else if (stepExample && view[0] === 0) camera.position.multiplyScalar(0.52);
    if (coverDemo && view[0] === 0) camera.position.multiplyScalar(1.15);
    const targetY = mountExample ? 145 : 115;
    orbit.current.target.set(0, visionDemo && view[0] === 0 ? targetY : 70, 0);
    if (sorterExample && view[0] === 0) {
      camera.position.set(-790, 850, 1470);
      orbit.current.target.set(-150,350,0);
    }
    if (indexCellExample && view[0] === 0) {
      // Reserve the left of the viewport for the live camera panel.
      const width = Math.max(220, size.width - 266);
      const scale = Math.max(1, (1.07 * size.height) / width);
      const x = -65 - (185 * scale * 790) / Math.max(size.height, 320);
      orbit.current.target.set(x, 130, 0);
      camera.position.set(355, 990, 1290).multiplyScalar(scale).add(orbit.current.target);
    }
    if (camera instanceof T.OrthographicCamera) {
      camera.zoom = size.height / (frustumScale * camera.position.distanceTo(controls.target));
      camera.updateProjectionMatrix();
    }
    controls.update();
    invalidate();
  }, [view, camera, orthographic]);
  useEffect(() => {
    if (!presenting) return;
    const frame = requestAnimationFrame(() => tools.fit.current());
    return () => cancelAnimationFrame(frame);
  }, [presenting, size.width, size.height, view, tools.fit]);
  return (
    <OrbitControls
      makeDefault
      ref={orbit}
      minDistance={30}
      maxDistance={15000}
      minZoom={size.height / (frustumScale * Math.max(15000, camera.far / 2))}
      maxZoom={size.height / (frustumScale * 30)}
    />
  );
}
function SensorBeam({ part, alpha }: { part: Part; alpha: number }) {
  const zone = sensorZone(part),
    center = zone.getCenter(new T.Vector3()),
    size = zone.getSize(new T.Vector3());
  const color = part.d.on ? "#00e68a" : "#00bfff";
  return (
    <group position={center}>
      <mesh raycast={() => {}}>
        <boxGeometry args={[size.x, size.y, size.z]} />
        <meshBasicMaterial
          transparent
          opacity={0.19 * alpha}
          depthWrite={false}
          color={color}
        />
      </mesh>
      <mesh raycast={() => {}}>
        <boxGeometry args={[size.x, 3, 3]} />
        <meshBasicMaterial
          toneMapped={false}
          color={color}
          transparent={alpha < 1}
          opacity={alpha}
          depthWrite={alpha === 1}
        />
      </mesh>
      <mesh raycast={() => {}} position-x={size.x / 2}>
        <boxGeometry args={[1, size.y, size.z]} />
        <meshBasicMaterial
          transparent
          opacity={0.65 * alpha}
          depthWrite={false}
          color={color}
        />
      </mesh>
    </group>
  );
}
const initial: Part[] = [
  make(3, 1),
  make(6, 2, 110, 60, 0, 1),
  make(0, 3, -300, 0, -220),
  make(2, 4, 0, 40, -220, 3),
  make(5, 5, 250, 60, -158, 1),
];
initial[2].pos[0] = 0;
initial[0].motion = {
  actions: [{ id: 1, op: "Run", value: 350, start: 0, after: 0 }],
};
initial[3].motion = {
  actions: [
    { id: 2, op: "Move", value: 320, start: 0.25, after: 0 },
    { id: 3, op: "Move", value: 0, start: 0.2, after: 2 },
  ],
};
initial[4].rot[1] = -Math.PI / 2;
initial[4].motion = { range: 165 };
initial[4].d.on = 0;

const materialExample =
  new URLSearchParams(location.search).get("demo") === "vision-materials";
const cadExample =
  new URLSearchParams(location.search).get("demo") === "vision-cad";
const illuminationExample =
  new URLSearchParams(location.search).get("demo") === "vision-illumination";
const mountExample =
  materialExample ||
  cadExample ||
  illuminationExample ||
  new URLSearchParams(location.search).get("demo") === "vision-mounts";
const lightExample =
  new URLSearchParams(location.search).get("demo") === "vision-lights";
const stepExample =
  new URLSearchParams(location.search).get("demo") === "step-vision";
const triggerExample =
  new URLSearchParams(location.search).get("demo") === "trigger";
const multiExample =
  new URLSearchParams(location.search).get("demo") === "vision-grid";
const sortingExample =
  new URLSearchParams(location.search).get("demo") === "vision-sort";
const visionDemo =
  sortingExample ||
  multiExample ||
  mountExample ||
  lightExample ||
  stepExample ||
  triggerExample ||
  new URLSearchParams(location.search).get("demo") === "vision";
const indexCellExample = new URLSearchParams(location.search).get("demo") === "index-vision";
const sorterExample = new URLSearchParams(location.search).get("demo")==="sorter";
const blankProject = location.search === "?new";
const demo = new URLSearchParams(location.search).get("demo") === "transfer";
const coverDemo = new URLSearchParams(location.search).get("demo") === "xray";
const cell =
  coverDemo || new URLSearchParams(location.search).get("demo") === "cell";
// Two ordinary fixed panels. Only their cover tags affect the X-Ray view.
function coveredCell(): Part[] {
  const panel = (
    id: number,
    name: string,
    x: number,
    z: number,
    length: number,
    width: number,
  ): Part => ({
    ...make(6, id, x, 0, z),
    name,
    fixed: true,
    color: "#7895b4",
    d: { shape: 0, length, width, height: 365 },
  });
  return [
    ...cellDemo(),
    panel(13, "Front cover", 35, 305, 1020, 12),
    panel(14, "Side cover", 551, 0, 12, 622),
  ];
}
const feeder = new URLSearchParams(location.search).get("demo") === "feed";
// Visibility edits share the original parts array so the running simulation
// and its counters survive a view change, including undo/redo.
function hiddenBranch(parts: Part[], hidden: ReadonlySet<number>) {
  const result = new Set(hidden);
  if (!hidden.size) return result;
  const children = new Map<number, number[]>();
  for (const { id, parent } of parts) {
    if (!children.has(parent)) children.set(parent, []);
    children.get(parent)!.push(id);
  }
  // Set iteration visits each child added during the traversal.
  for (const id of result)
    for (const child of children.get(id) ?? []) result.add(child);
  return result;
}

function App({ sample }: { sample?: Part[] }) {
  const [kits, showKits] = useState(false);
  const [engineering, mode3] = useState(true);
  const [catalog, setCatalog] = useState<"browse" | "save" | "tool" | null>(
    null,
  );
  const [showTree, setShowTree] = useState(
    indexCellExample || coverDemo || lightExample || mountExample,
  );
  const [orthographic, setOrthographic] = useState(false);
  const [footprint, measure] = useState(false);
  const offline = useOfflineApp();
  const [showInstall, setShowInstall] = useState(false);
  const [showBom, setShowBom] = useState(false);
  const drawBounds = useRef<Draw>(null);
  const [xray, setXray] = useState(false);
  const [scenePick, revealPick] = useState(0);

  const [en, lang] = useState(false),
    [history, set] = useState<Snapshot[]>(() => [
      {
        hidden: new Set<number>(),
        covers: new Set<number>(coverDemo ? [13, 14] : []),
        opacity: new Map<number, number>(),
        parts:
          sample ??
          (visionDemo
            ? triggerExample
              ? triggerDemo()
              : inspectionDemo()
            : coverDemo
              ? coveredCell()
              : cell
                ? cellDemo()
                : feeder
                  ? feederDemo()
                  : demo
                    ? transferDemo()
                    : blankProject
                      ? []
                      : initial),
      },
    ]),
    [cursor, go] = useState(0),
    [picked, setPicked] = useState<number[]>(
      blankProject
        ? []
        : visionDemo
          ? [materialExample ? 2 : lightExample ? 7 : 3]
          : [coverDemo ? 13 : 2],
    ),
    [snap, grid] = useState(10),
    [socket, toggle] = useState(false),
    [rotate, mode] = useState(false),
    [view, look] = useState([0]);
  const refs = useRef(new Map<number, T.Group>()),
    fit = useRef<() => void>(() => {}),
    next = useRef(
      sample
        ? Math.max(...sample.map((p) => p.id)) + 1
        : triggerExample
          ? 8
          : coverDemo
            ? 15
            : cell
              ? 13
              : feeder
                ? 10
                : 6,
    );
  const { parts, hidden, opacity, covers, utilities = {} } = history[cursor];
  const byId = React.useMemo(
    () => new Map(parts.map((a) => [a.id, a])),
    [parts],
  );
  const selection = React.useMemo(
    () => new Set(picked.filter((i) => byId.has(i))),
    [picked, byId],
  );
  const id = [...selection].at(-1) ?? 0,
    p = byId.get(id),
    multiple = selection.size > 1;
  const mounted = p && isMounted(p);
  function select(partId: number) {
    setPicked(partId ? [partId] : []);
  }
  function pick(partId: number, additive: boolean, fromTree = false) {
    const next = additive ? new Set(selection) : new Set<number>();
    if (!next.delete(partId)) next.add(partId);
    setPicked([...next]);
    if (fromTree && solo) isolate([...next]);
    if (!fromTree && showTree) revealPick((n) => n + 1);
  }
  const isXray = (partId: number) => xray && covers.has(partId);
  function toggleCover(partId: number) {
    const nextCovers = new Set(covers);
    if (!nextCovers.delete(partId)) nextCovers.add(partId);
    commit({ ...history[cursor], covers: nextCovers });
  }
  // Isolation is a temporary view, separate from saved visibility and Undo.
  const [soloIds, setSoloIds] = useState<number[]>([]);
  const isolated = React.useMemo(
    () => new Set(soloIds.filter((i) => byId.has(i))),
    [soloIds, byId],
  );
  const solo = isolated.size > 0;
  function isolate(ids: 0 | number[]) {
    setSoloIds(ids || []);
  }
  const [draftOpacity, previewOpacity] = useState<number | null>(null);
  function opacityFor(partId: number) {
    if (partId === id && draftOpacity !== null) return draftOpacity;
    const level = opacity.get(partId) ?? 100;
    return isolated.has(partId) && level === 0 ? 100 : level;
  }
  const concealed = React.useMemo(
    () =>
      solo
        ? new Set(parts.filter((a) => !isolated.has(a.id)).map((a) => a.id))
        : hiddenBranch(parts, hidden),
    [parts, hidden, solo, isolated],
  );
  const canShowAll =
    !!solo || hidden.size > 0 || [...opacity.values()].includes(0);
  function showAll() {
    isolate(0);
    const levels = new Map([...opacity].filter(([, value]) => value > 0));
    if (hidden.size || levels.size !== opacity.size)
      commit({ ...history[cursor], hidden: new Set(), opacity: levels });
  }
  function commit(snapshot: Snapshot) {
    const updated = appendSnapshot(history, cursor, snapshot);
    if (
      updated.length === 1 &&
      !confirm(
        tr(
          "ข้อมูล CAD เดิมใหญ่เกินพื้นที่ Undo การเปลี่ยนแปลงนี้จะล้างประวัติและย้อนกลับไม่ได้ ต้องการทำต่อไหม?|The previous CAD exceeds the undo budget. This change clears history and cannot be undone. Continue?",
        ),
      )
    )
      return false;
    set(updated);
    go(updated.length - 1);
    return true;
  }
  function togglePart(partId: number) {
    const nextHidden = new Set(hidden);
    if (!nextHidden.delete(partId)) nextHidden.add(partId);
    commit({ ...history[cursor], hidden: nextHidden });
  }
  function toggleUnderPointer(hit: number) {
    // A child may extend beyond a hidden assembly. Reveal its outermost
    // hidden parent first, preserving any independently hidden children.
    let target = hit;
    for (let i = hit; i; i = byId.get(i)?.parent ?? 0)
      if (hidden.has(i)) target = i;
    togglePart(target);
  }
  function setOpacity(partId: number, percent: number) {
    previewOpacity(null);
    if (percent === 0 && isolated.has(partId)) isolate(0);
    if (percent === (opacity.get(partId) ?? 100)) return;
    const nextOpacity = new Map(opacity);
    if (percent === 100) nextOpacity.delete(partId);
    else nextOpacity.set(partId, percent);
    commit({ ...history[cursor], opacity: nextOpacity });
  }
  const tr = (s: string) => s.split("|")[+en] ?? s,
    name = (a: Part) =>
      a.name || (a.asset ? "CAD" : tr(library[a.k][0])) + " " + a.id;
  const visionTitle = materialExample
    ? "Vision · Materials"
    : cadExample
      ? "Vision · CAD"
      : illuminationExample
        ? "Vision · Illumination"
        : "Vision · Mounts";
  const [title, setTitle] = useState(
      indexCellExample ? indexCellTitle : sorterExample ? "Delta · Bottom Vision" : blankProject
        ? "Untitled"
        : lightExample || mountExample
          ? mountExample
            ? visionTitle
            : "Vision · Lights"
          : visionDemo
            ? stepExample
              ? "Vision · " +
                (sample?.find((p) => p.asset)?.name.split(" · ")[0] ?? "CAD")
              : triggerExample
                ? "Vision · Sensor Trigger"
                : multiExample
                  ? "Vision · Multi-camera"
                  : sortingExample
                    ? "Vision · Sorting"
                    : "Vision · OK / NG"
            : cell
              ? coverDemo
                ? "SCARA · X-Ray"
                : "SCARA Cell"
              : feeder
                ? "Feeder"
                : demo
                  ? "Station 1"
                  : "Line 01",
    ),
    [importing, setImporting] = useState<AbortController>(),
    [error, fail] = useState("");
  const recovery = useRecovery(history[cursor], title, tr);
  const cad = useRef<HTMLInputElement>(null),
    project = useRef<HTMLInputElement>(null);
  const busy = !!importing;
  async function withImport(
    file: Blob,
    task: (signal: AbortSignal) => Promise<void>,
  ) {
    if (busy) throw new DOMException("Busy", "AbortError");
    const size = file.size / 1024 ** 2;
    if (
      size >= 32 &&
      !confirm(
        size.toFixed(1) +
          " MiB · " +
          tr(
            "ไฟล์ใหญ่อาจใช้หน่วยความจำมาก นำเข้าต่อหรือไม่?|Large files may use substantial memory. Continue importing?",
          ),
      )
    )
      throw new DOMException("Cancelled", "AbortError");
    const controller = new AbortController();
    setImporting(controller);
    const timer = window.setTimeout(
      () => controller.abort(new DOMException("Timeout", "TimeoutError")),
      120000,
    );
    try {
      await task(controller.signal);
    } finally {
      window.clearTimeout(timer);
      setImporting(undefined);
    }
  }
  async function load(
    input: HTMLInputElement | Blob,
    kind: "part" | "housing" | "project" = "part",
  ) {
    const json = kind === "project";
    const recovered = input instanceof Blob;
    const file = recovered ? input : input.files?.[0];
    if (!file) return;
    if (!recovered) input.value = "";
    if (json && !recovery.mayReplace()) return;
    const fileName =
      file instanceof File ? file.name : tr("สำเนากู้คืน|Recovery copy");
    fail("");
    try {
      await withImport(file, async (signal) => {
        if (json) {
          const doc = await readProject(file, false, signal);
          signal.throwIfAborted();
          solve(doc.parts);
          compile(doc.parts);
          if (
            !save(
              doc.parts,
              doc.hidden,
              doc.opacity,
              doc.covers,
              doc.utilities,
              {
                title: doc.title,
                recovered,
              },
            )
          )
            throw Error("Invalid project");
          next.current = doc.parts.reduce(
            (n, a) => Math.max(n, a.id + 1),
            next.current,
          );
          setXray(false);
          isolate(0);
          setTitle(doc.title);
          select(doc.parts.at(-1)?.id ?? 0);
          look([0]);
        } else {
          if (!(file instanceof File)) throw Error();
          const asset = await parseModel(
            file,
            file.name.split(".").pop()!.toLowerCase(),
            signal,
          );
          signal.throwIfAborted();
          if (kind === "housing") {
            patch({ housing: housing(asset, file.name, p?.housing?.color) });
            return;
          }
          const a: Part = {
            ...make(7, next.current, 0, -asset.geo.boundingBox!.min.y, 260),
            name: file.name,
            asset,
            unit: "mm",
            color: "#8196ad",
          };
          if (!save([...parts, a])) return;
          next.current++;
          isolate(0);
          select(a.id);
        }
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      if (recovered) throw err;
      if (err instanceof DOMException && err.name === "TimeoutError") {
        fail(
          tr(
            "นำเข้าเกิน 2 นาที งานเดิมยังอยู่ ลองลดขนาดไฟล์|Import timed out after 2 minutes. Your project is unchanged. Try a smaller file.",
          ),
        );
        return;
      }
      console.warn(String(err), (err as Error)?.stack);
      fail(
        fileName +
          " — " +
          tr(
            json
              ? "เปิดโปรเจกต์ไม่ได้ ตรวจสอบไฟล์ JSON|Invalid project JSON"
              : "อ่านโมเดลไม่ได้ ตรวจสอบไฟล์ STL หรือ STEP|Cannot read STL or STEP geometry",
          ),
      );
    }
  }
  const host = parts.find((a) => a.id === p?.parent);
  const offset = (a?: Part) =>
    a && [1, 2].includes(a.k)
      ? a.d.stroke * (a.d.travel / 100 - (a.k === 2 ? 0.5 : 0))
      : 0;
  const theme = useTheme(tr);
  const assembly = useAssembly(parts, p, refs.current, save, tr, name, fail);
  const presentation = usePresentation(tr, fail);
  const [inspectionId, setInspectionId] = useState(0);
  function selectCommandDevice(partId: number, inspection: number) {
    pick(partId, false);
    setInspectionId(inspection);
    if (layout.folded("properties")) layout.side("properties");
    if (inspection) {
      requestAnimationFrame(() => {
        document.querySelector(".visionSettings .triggerEditor")
          ?.scrollIntoView({ block: "nearest" });
      });
    }
  }
  const motion = useMotion(
    parts,
    save,
    tr,
    name,
    fail,
    !!assembly.panel,
    !engineering,
    {
      settings: utilities,
      selected: id,
      apply: (value) => commit({ ...history[cursor], utilities: value }),
    },
    selectCommandDevice,
    engineering ? [] : presentation.hidden,
  );
  const layout = useLayout(motion.open, motion.expand, tr);
  const context = usePartMenu(engineering && !assembly.panel, (partId, fromTree) => {
    if (!selection.has(partId)) pick(partId, false, fromTree);
    else if (showTree && !fromTree) revealPick((n) => n + 1);
  });
  const selectionLabel = tr("เลือกแล้ว|Selected") + " · " + selection.size;
  const soloLabel = solo
    ? tr("ออกจากแยกดู|Exit isolate")
    : multiple
      ? tr("แยกดูที่เลือก|Isolate selected")
      : tr("แยกดูชิ้นนี้|Isolate part");
  const allLabel = tr("แสดงทั้งหมด|Show all");
  const toggleSolo = () => isolate(solo ? 0 : [...selection]);
  const soloName =
    isolated.size === 1
      ? name(byId.get([...isolated][0])!)
      : isolated.size + tr(" ชิ้น| parts");
  const revealSelected = [...selection].some(
    (i) => concealed.has(i) || opacityFor(i) === 0,
  );
  const makeSolid = [...selection].every((i) => opacityFor(i) < 100);
  function toggleSelectedVisibility() {
    const nextHidden = new Set(hidden),
      levels = new Map(opacity);
    for (const i of selection) {
      if (!revealSelected) nextHidden.add(i);
      else {
        if (levels.get(i) === 0) levels.delete(i);
        for (
          let ancestor = i;
          ancestor;
          ancestor = byId.get(ancestor)?.parent ?? 0
        )
          nextHidden.delete(ancestor);
      }
    }
    commit({ ...history[cursor], hidden: nextHidden, opacity: levels });
  }
  function toggleSelectedOpacity() {
    const levels = new Map(opacity);
    for (const i of selection)
      if (makeSolid) levels.delete(i);
      else levels.set(i, ghostPercent);
    commit({ ...history[cursor], opacity: levels });
  }
  const mateAction = {
    icon: ArrowRightLeft,
    label: "Mate",
    run: mate,
    disabled: motion.playing,
    separator: true,
  };
  const deleteAction = {
    icon: Trash2,
    label: multiple ? tr("ลบที่เลือก|Delete selected") : tr("ลบ|Delete"),
    run: removePart,
    disabled: motion.playing,
    separator: true,
    danger: true,
    shortcut: "Del",
  };
  const multiActions = [
    {
      icon: solo ? Undo : Scan,
      label: soloLabel,
      run: toggleSolo,
      disabled: false,
    },
    {
      icon: revealSelected ? Eye : EyeOff,
      label: tr(
        revealSelected ? "แสดงที่เลือก|Show selected" : "ซ่อนที่เลือก|Hide selected",
      ),
      run: toggleSelectedVisibility,
      disabled: solo,
    },
    {
      icon: Blend,
      label:
        tr(
          makeSolid
            ? "กลับเป็นทึบ 100%|Make opaque (100%)"
            : "ทำให้โปร่งใส|Make transparent",
        ) + (makeSolid ? "" : " (" + ghostPercent + "%)"),
      run: toggleSelectedOpacity,
      disabled: revealSelected,
    },
    { icon: Eye, label: allLabel, run: showAll, disabled: !canShowAll },
    ...(selection.size === 2 ? [mateAction] : []),
    deleteAction,
  ];
  const visibilityTools = (
    <>
      <button
        className={solo ? "active" : ""}
        disabled={(!p && !solo) || !!assembly.panel}
        onClick={toggleSolo}
      >
        <Scan />
        {soloLabel}
      </button>
      <button disabled={!canShowAll} onClick={showAll}>
        <Eye />
        {allLabel}
      </button>
    </>
  );
  useEffect(() => {
    if (!soloIds.length) return;
    if (!solo || assembly.panel) {
      isolate(0);
      return;
    }
    function exit(e: KeyboardEvent) {
      if (
        e.key !== "Escape" ||
        e.defaultPrevented ||
        e.repeat ||
        e.isComposing ||
        (e.target instanceof Element &&
          e.target.closest("input,textarea,select,[contenteditable=true]"))
      )
        return;
      isolate(0);
    }
    window.addEventListener("keydown", exit);
    return () => window.removeEventListener("keydown", exit);
  }, [solo, soloIds, !!assembly.panel]);
  useEffect(() => {
    if (assembly.panel && motion.active) motion.reset();
  }, [!!assembly.panel, motion.active]);
  function save(
    list: Part[],
    visibility = hidden,
    levels = opacity,
    tags = covers,
    specs = utilities,
    opened?: { title: string; recovered: boolean },
  ) {
    const ids = new Set(
      list.flatMap((a) => [
        -a.id,
        ...(a.motion?.actions ?? []).map((b) => b.id),
      ]),
    );
    list = list.map((a) =>
      a.motion?.actions?.some((b) => b.after && !ids.has(b.after))
        ? {
            ...a,
            motion: {
              ...a.motion,
              actions: a.motion.actions.map((b) =>
                b.after && !ids.has(b.after)
                  ? {
                      ...b,
                      after: 0,
                      trigger:
                        b.trigger ??
                        (b.op === "Inspect" && b.after < 0
                          ? { kind: "rise" as const }
                          : undefined),
                    }
                  : b,
              ),
            },
          }
        : a,
    );
    try {
      list = alignLights(list);
      compile(list);
    } catch {
      fail(tr("ตรวจสอบสเปกและลำดับคำสั่ง|Check motion specs and links"));
      return;
    }
    motion.reset();

    try {
      list = solve(list).parts;
    } catch {
      fail(assembly.conflict);
      set(
        history.map((h, i) =>
          i === cursor ? { ...h, parts: [...h.parts] } : h,
        ),
      );
      return;
    }
    assembly.close();

    const snapshot: Snapshot = {
      parts: list,
      utilities: Object.fromEntries(
        Object.entries(specs).filter(
          ([key]) => key === "0" || ids.has(-Number(key)),
        ),
      ),
      covers: new Set(list.filter((a) => tags.has(a.id)).map((a) => a.id)),
      opacity: new Map([...levels].filter(([id]) => ids.has(-id))),
      hidden: new Set(
        list.filter((a) => visibility.has(a.id)).map((a) => a.id),
      ),
    };
    if (opened) {
      // Undo and redo must never cross a project or recovery session.
      set([snapshot]);
      go(0);
      recovery.loaded(snapshot, opened.title, opened.recovered);
    } else return commit(snapshot);
    return true;
  }
  function newPart(k: number) {
    if (isVisionLight(k)) {
      const count = parts.filter((a) => a.k === k).length;
      return make(
        k,
        next.current,
        k === RING_LIGHT ? -140 : 140,
        140,
        count * 140,
      );
    }
    return make(
      k,
      next.current,
      0,
      k === VISION ? 360 : k === 6 ? 180 : 0,
      k === VISION ? 0 : 220 + (parts.length % 4) * 100,
    );
  }
  function applyCatalogPreset(v: Preset, insert: boolean) {
    const k = byCategory.get(v.category)!.k;
    const base = insert
      ? {
          ...newPart(k),
          name: v.brand + " " + v.model,
        }
      : p;
    if (!base || (!insert && multiple)) return false;
    let updated: Part;
    try {
      updated = withPreset(base, v, host);
    } catch {
      return false;
    }
    if (
      !save(
        insert
          ? [...parts, updated]
          : parts.map((a) => (a === base ? updated : a)),
      )
    )
      return false;
    if (insert) {
      next.current++;
      isolate(0);
      select(updated.id);
    }
    layout.side("properties");
    fail("");
    return true;
  }
  function patch(data: Partial<Part>) {
    save(parts.map((a) => (a === p ? { ...a, ...data } : a)));
  }
  function add(k: number, copy = false) {
    const a: Part =
      copy && p
        ? {
            ...p,
            mates: undefined,
            rules: undefined,
            motion: p.motion ? { ...p.motion, actions: [] } : undefined,
            fixed: false,
            id: next.current,
            pos: [
              p.pos[0],
              p.pos[1],
              p.pos[2] + (isVisionLight(k) ? 140 : 100),
            ] as Vec,
          }
        : newPart(k);
    next.current++;
    if (copy && p && isMounted(p) && host) {
      a.lightDistance = suggestedDistance(parts, a, host);
    }
    const tags =
      copy && p && covers.has(p.id) ? new Set(covers).add(a.id) : covers;
    save(
      [...parts, a],
      hidden,
      opacity,
      tags,
      copy && p && utilities[p.id]
        ? { ...utilities, [a.id]: utilities[p.id] }
        : utilities,
    );
    isolate(0);
    select(a.id);
  }
  function loadBatch() {
    if (!p) return;
    const existing = parts.filter(
      (a) => a.parent === p.id && a.batch !== undefined,
    );
    const capacity = Math.floor(feedDistance(p.k, p.d) / (p.feed?.pitch ?? 36));
    const n = Math.min(capacity, p.feed?.count ?? 6) - existing.length;
    if (n <= 0) {
      fail(tr("คิวเต็มหรือมีชิ้นงานครบแล้ว|Queue full or already loaded"));
      return;
    }
    const batch = batchParts(
      p,
      next.current - existing.length,
      existing.length + n,
    ).slice(existing.length);
    next.current += n;
    save([...parts, ...batch]);
  }
  function descendant(a: Part): boolean {
    return (
      a.id === id ||
      (!!a.parent && descendant(parts.find((b) => b.id === a.parent)!))
    );
  }
  function attach(parent: number) {
    const o = refs.current.get(id)!,
      target = refs.current.get(parent);
    o.updateWorldMatrix(true, false);
    const m = o.matrixWorld.clone();
    if (target) {
      target.updateWorldMatrix(true, false);
      m.premultiply(target.matrixWorld.clone().invert());
    }
    const v = new T.Vector3(),
      q = new T.Quaternion(),
      s = new T.Vector3();
    m.decompose(v, q, s);
    if (target && socket) {
      const bounds = new T.Box3();
      target.children[0].traverse((c) => {
        if (c instanceof T.Mesh) {
          c.geometry.computeBoundingBox();
          bounds.union(
            c.geometry.boundingBox
              .clone()
              .applyMatrix4(
                target.matrixWorld.clone().invert().multiply(c.matrixWorld),
              ),
          );
        }
      });
      v.set(0, bounds.max.y, 0);
    }
    patch({
      parent,
      moving: false,
      pos: v.toArray(),
      rot: new T.Euler().setFromQuaternion(q).toArray().slice(0, 3) as Vec,
      size: s.toArray(),
    });
  }
  // Canvas commits independently of the inspector. Bind when the selected
  // group actually mounts, including a newly added or reparented part.
  const [obj, bind] = useState<T.Group>();
  const previewCamera = useRef<((part?: Part) => void) | null>(null);
  // Reparenting replaces the R3F group on the next canvas commit. Detach
  // the gizmo in the same commit as the old group, including on Undo.
  function mountedInTree(part: Part, group: T.Group) {
    let node: T.Object3D | null = group;
    for (let i = part.id; i; i = byId.get(i)?.parent ?? 0) {
      if (!node || refs.current.get(i) !== node) return false;
      node = node.parent;
    }
    return node instanceof T.Scene;
  }
  const baseScene =
    motion.active && !assembly.panel ? motion.scene : applyRig(assembly.scene);
  const reject =
    motion.safety.flags.includes(4) && !motion.reports.length
      ? baseScene.find((a) => a.k === 6 || a.k === 7)
      : undefined;
  // Drag in both views without compiling motion or creating an undo step
  // for every intermediate level. Commit once when the control is released.
  const [trial, setTrial] = useState<{ source: Part; finish: Finish }>();
  const draft =
    trial && trial.source === p && !multiple ? trial.finish : undefined;
  const display = baseScene.map((a) => {
    const item = draft && a.id === id ? { ...a, finish: draft } : a;
    return a === reject ? { ...item, color: "#ff2649" } : item;
  });

  // Red rejection highlights belong to the editor. A downstream camera
  // still sees the original material, including when replaying a capture.
  const physicalColors = React.useCallback(
    (scene: Part[]) =>
      scene.map((part) => {
        const original = byId.get(part.id);
        return original &&
          original.color !== part.color &&
          (part.k === 6 || part.k === 7)
          ? { ...part, color: original.color }
          : part;
      }),
    [byId],
  );
  const cameraFrameAt = React.useCallback(
    (time: number) => physicalColors(motion.frameAt(time)),
    [motion.frameAt, physicalColors],
  );
  const cameras = display.filter(
    (a) => a.k === VISION && !concealed.has(a.id) && opacityFor(a.id) > 0,
  );
  const strobe = (i: number) =>
    motion.active &&
    motion.reports.some((r) => r.camera === i && flashing(r, motion.time));
  // Bucket once per scene update, preserving the order of siblings.
  const children = new Map<number, Part[]>();
  for (const part of display) {
    const siblings = children.get(part.parent);
    if (siblings) siblings.push(part);
    else children.set(part.parent, [part]);
  }
  function tree(parent?: Part): React.ReactNode {
    return children.get(parent?.id ?? 0)?.map((a) => (
      <group
        key={a.id}
        ref={(o) => {
          if (o) {
            refs.current.set(a.id, o);
            if (a.id === id && o !== obj) bind(o);
          } else refs.current.delete(a.id);
        }}
        position={[
          a.pos[0] +
            (a.moving
              ? offset(motion.active ? parent : byId.get(a.parent))
              : 0),
          a.pos[1],
          a.pos[2],
        ]}
        rotation={a.rot}
        scale={a.size}
      >
        <Surface
          xray={isXray(a.id)}
          hidden={concealed.has(a.id) || opacityFor(a.id) === 0}
          alpha={opacityFor(a.id) / 100}
          dark={theme.dark}
          edges={theme.edges}
          interactive={engineering && !motion.active && !assembly.panel}
          selected={selection.has(a.id)}
          onPointerDown={(e) => context.press(a.id, e)}
          onClick={(e) => {
            e.stopPropagation();
            if (engineering && e.delta < 4) {
              if (assembly.panel) assembly.click(a.id, e);
              else {
                if (motion.active && !motion.playing) motion.reset();
                pick(a.id, e.ctrlKey || e.metaKey);
              }
            }
          }}
        >
          {a.k === VISION ? (
            <VisionBody p={a} flash={strobe(a.id)} />
          ) : a.asset ? (
            <mesh geometry={a.asset.geo} scale={a.unit === "m" ? 1000 : 1}>
              <WorkpieceMaterial p={a} />
            </mesh>
          ) : (
            <Model
              p={
                a.k === 8 || a.k === 9
                  ? {
                      ...a,
                      loaded: hasFeederPayload(parts, a),
                    }
                  : a
              }
            />
          )}
        </Surface>
        {a.k === 4 && !concealed.has(a.id) && opacityFor(a.id) > 0 &&
          (a.indexTable?.arrow !== false || a.indexTable?.numbers !== false) && (
            <IndexGuides part={byId.get(a.id)!} opacity={opacityFor(a.id)/100} />
          )}
        {a.k === VISION && !concealed.has(a.id) && opacityFor(a.id) > 0 && (
          <FieldOfView
            p={a}
            flash={strobe(a.id)}
            alpha={opacityFor(a.id) / 100}
          />
        )}
        {!concealed.has(a.id) && opacityFor(a.id) > 0 && a.k === 5 && (
          <SensorBeam part={a} alpha={opacityFor(a.id) / 100} />
        )}
        {!concealed.has(a.id) &&
          opacityFor(a.id) > 0 &&
          assembly.marks.map((f, i) =>
            f?.id === a.id ? (
              <Mark dark={theme.dark} key={i} f={f} index={i} />
            ) : null,
          )}
        {tree(a)}
      </group>
    ));
  }

  function num(
    value: number,
    change: (n: number) => void,
    min = -1e6,
    max = 1e6,
    integer = false,
  ) {
    return <SpecNumber key={value} value={value} min={min} max={max} change={change} tr={tr} integer={integer} />;
  }
  function removePart() {
    if (!selection.size || motion.playing || assembly.panel) return;
    if (multiple && !window.confirm(
      tr("ลบชิ้นส่วนที่เลือก|Delete selected parts") + " (" + selection.size + ")?\n" +
      tr("Mate ที่เกี่ยวข้องจะถูกลบด้วย ชิ้นลูกที่ไม่ได้เลือกจะยังอยู่|Related mates will be removed. Unselected children will be kept.")
    )) return;
    if (save(withoutParts(parts, selection))) select(0);
  }
  const [saving, setSaving] = useState(false);
  async function download(as = false) {
    if (saving) return;
    const fileName = as
      ? window.prompt(tr("ชื่อโปรเจกต์ใหม่|Save project as"), title)?.trim()
      : title;
    if (fileName === undefined || (as && !fileName)) return;
    try {
      fail("");
      const blob = projectBlob(history[cursor], fileName, tr);
      if (!blob) return;
      if (as) {
        setSaving(true);
        try {
          const result = await saveJsonAs(blob, fileName);
          if (result === "cancelled") return;
          if (result === "saved") {
            recovery.exported();
            return;
          }
        } catch {
          // A download may land in a different folder. Ask before exporting CAD there.
          if (!window.confirm(
            tr("บันทึกโดยตรงไม่สำเร็จ ต้องการดาวน์โหลดสำเนาผ่านเบราว์เซอร์แทนไหม?|Direct save failed. Download a copy through your browser instead?") +
            "\n" + fileName + ".json"
          )) return;
        }
      }
      downloadJson(blob, fileName || brand);
      recovery.downloadRequested(fileName || brand);
    } catch {
      fail(
        tr(
          "บันทึก JSON ไม่สำเร็จ ตรวจสอบสิทธิ์หรือพื้นที่ว่าง แล้วลองบันทึก / ส่งออกอีกครั้ง|Could not save JSON. Check permissions or free space and retry Save / Export.",
        ),
      );
    } finally {
      setSaving(false);
    }
  }
  const undo = () => {
    assembly.close();
    go(cursor - 1);
  };
  const redo = () => {
    assembly.close();
    go(cursor + 1);
  };
  const openProject = () => project.current?.click();
  const importCAD = () => cad.current?.click();
  function mate() {
    if (motion.playing) return;
    if (selection.size > 2) {
      fail(tr("เลือกไม่เกิน 2 ชิ้นเพื่อเริ่ม Mate|Select up to two parts to start a mate"));
      return;
    }
    layout.side("properties");
    if (!p) return assembly.start();
    const chosen = [...selection].map(i => byId.get(i)!);
    // A may move, B is the reference. Never drive a parent from its child.
    const movable = chosen.find(part => {
      if (part.fixed || isMounted(part)) return false;
      let other = chosen.find(x => x !== part);
      while (other?.parent) {
        if (other.parent === part.id) return false;
        other = byId.get(other.parent);
      }
      return true;
    });
    if (!movable && multiple) {
      fail(tr("ปลดล็อกชิ้นที่จะขยับหรือถอดไฟออกจากกล้องก่อน|Float the moving part or detach the mounted light first"));
      return;
    }
    const reference = chosen.find(x => x !== movable);
    if (assembly.startSelected(movable, reference)) select(movable?.id ?? id);
  }
  useEffect(() => {
    if (!engineering || busy || saving) return;
    function editKey(e: KeyboardEvent) {
      if (e.defaultPrevented || e.isComposing || e.altKey ||
        document.querySelector("dialog[open],.veil,.commandBar .commands,[popover]:popover-open") ||
        (e.target instanceof Element && e.target.closest("input,textarea,select,[contenteditable]:not([contenteditable=false]),[role=textbox]"))) return;
      if (assembly.panel) {
        if (e.key === "Escape" && !e.repeat && !document.querySelector(".partMenu")) {
          e.preventDefault();
          assembly.close();
        }
        return;
      }
      const ctrl = e.ctrlKey || e.metaKey;
      const key = (e.code || e.key).replace(/^Key/, "").toLowerCase();
      const del = !ctrl && !e.shiftKey && e.key === "Delete";
      if (!del && !(ctrl && (key === "z" || (!e.shiftKey && ["a","y","d"].includes(key))))) return;
      if (del && e.target instanceof Element && e.target.closest(".timing")) return;
      e.preventDefault();
      if (e.repeat || motion.playing) return;
      context.close();
      if (del) removePart();
      else if (key === "a") {
        const visible = parts.filter(a => !concealed.has(a.id) && opacityFor(a.id) > 0);
        setPicked(visible.map(a => a.id));
        layout.side("properties");
      } else if (key === "d") {
        if (p && !multiple) add(p.k, true);
      } else if (key === "y" || e.shiftKey) {
        if (cursor < history.length - 1) redo();
      } else if (cursor > 0) undo();
    }
    window.addEventListener("keydown", editKey);
    return () => window.removeEventListener("keydown", editKey);
  });
  const movePart = (turn: boolean) => {
    if (motion.active) motion.reset();
    mode(turn);
  };
  const wideButton = engineering && (
    <button
      className="wideToggle"
      aria-pressed={layout.wide}
      title={tr(
        layout.wide
          ? "คืนแผงด้านข้างตามผังเดิม|Restore previous side panels"
          : "ซ่อนแผงด้านข้างชั่วคราว|Temporarily hide side panels",
      )}
      onClick={() => layout.setWide(!layout.wide)}
    >
      {layout.wide ? <PanelLeftOpen /> : <PanelLeftClose />}
      {tr(layout.wide ? "คืนแผง|Restore panels" : "ขยาย 3D|Expand 3D")}
    </button>
  );
  const projectionButton = (
    <button
      className={"projectionToggle" + (orthographic ? " active" : "")}
      aria-pressed={orthographic}
      onClick={() => setOrthographic((enabled) => !enabled)}
      title={orthographic
        ? tr("ภาพฉายขนาน · กดเพื่อกลับเป็น Perspective|Orthographic · Switch to Perspective")
        : tr("Perspective · กดเพื่อใช้ภาพฉายขนาน ขนาดไม่เปลี่ยนตามระยะ|Perspective · Switch to Orthographic for constant scale at any depth")}
    >
      Orthographic
    </button>
  );
  const fitButton = (
    <button
      title={tr("จัดภาพให้พอดี (F)|Fit view (F)")}
      aria-keyshortcuts="F"
      onClick={() => fit.current()}
    >
      <Maximize />
      {tr("พอดี|Fit")}
    </button>
  );
  const newTab = (url: string) => window.open(url, "_blank", "noopener");
  const kitsButton = (
    <button className="catalogLaunch" onClick={() => showKits(true)}>
      <VisionIcon />
      {tr("พรีเซ็ตชุดกล้อง|Camera assemblies")}
    </button>
  );
  const catalogButton = (
    <button className="catalogLaunch" onClick={() => setCatalog("browse")}>
      <LibraryBig />
      {tr("คลังสเปก|Catalog Manager")}
    </button>
  );
  const quick = (
    <div className="quick">
      <button title={tr("เปิดโปรเจกต์|Import Project")} onClick={openProject}>
        <FolderOpen />
      </button>
      <button
        title={tr("บันทึกโปรเจกต์|Export Project")}
        onClick={() => download()}
      >
        <Save />
      </button>
      <button title={tr("ย้อนกลับ|Undo")} disabled={!cursor} onClick={undo}>
        <Undo2 />
      </button>
      <button
        title={tr("ทำซ้ำ|Redo")}
        disabled={cursor === history.length - 1}
        onClick={redo}
      >
        <Redo2 />
      </button>
      <button title={tr("ประกอบชิ้นส่วน|Add mate")} disabled={motion.playing || selection.size > 2} onClick={mate}>
        <ArrowRightLeft />
      </button>
    </div>
  );
  return (
    <>
      {kits && (
        <VisionAssemblyDialog
          parts={parts}
          camera={!multiple && p?.k === VISION ? p : undefined}
          tr={tr}
          close={() => showKits(false)}
          insert={(file) =>
            withImport(file, async (signal) => {
              const added = await loadAssembly(
                file,
                parts,
                next.current,
                signal,
              );
              signal.throwIfAborted();
              if (!save([...parts, ...added]))
                throw Error("Invalid camera assembly");
              next.current += added.length;
              isolate(0);
              pick(added[0].id, false, true);
              setShowTree(true);
              layout.side("properties");
              fail("");
            })
          }
        />
      )}
      {engineering && !motion.playing && !busy && !saving && !error &&
        !showInstall && !recovery.downloadNotice && (
          <UpdateNotice
            update={offline.update}
            dirty={recovery.dirty}
            save={() => download()}
            tr={tr}
          />
        )}
      {recovery.downloadNotice}
      {recovery.dialog((blob) => load(blob, "project"))}
      {showInstall && (
        <InstallDialog app={offline} tr={tr} close={() => setShowInstall(false)} />
      )}
      {showBom && (
        <BomDialog
          parts={parts}
          title={title}
          tr={tr}
          close={() => setShowBom(false)}
        />
      )}
      {catalog && (
        <CatalogManager
          icons={icons}
          selected={multiple ? undefined : p}
          name={p ? name(p) : ""}
          initial={catalog}
          close={() => setCatalog(null)}
          use={applyCatalogPreset}
          tr={tr}
        />
      )}
      {p && context.at && selection.has(context.at.id) && (
        <PartMenu
          at={context.at}
          close={context.close}
          name={multiple ? selectionLabel : name(p)}
          icon={multiple ? Boxes : (icons[p.k] ?? Box)}
          actions={
            multiple
              ? multiActions
              : [
                  {
                    icon: EyeOff,
                    disabled: !!solo,
                    label: tr(
                      parts.some((a) => a.parent === id)
                        ? "ซ่อนทั้งชุด|Hide group"
                        : "ซ่อนชิ้นส่วน|Hide part",
                    ),
                    run: () => togglePart(id),
                  },
                  {
                    icon: Blend,
                    label:
                      opacityFor(id) === 100
                        ? tr("ทำให้โปร่งใส|Make transparent") +
                          " (" +
                          ghostPercent +
                          "%)"
                        : tr("กลับเป็นทึบ 100%|Make opaque (100%)"),
                    run: () =>
                      setOpacity(
                        id,
                        opacityFor(id) === 100 ? ghostPercent : 100,
                      ),
                  },
                  {
                    icon: solo ? Undo : Scan,
                    label: soloLabel,
                    run: toggleSolo,
                  },
                  {
                    icon: Eye,
                    label: allLabel,
                    run: showAll,
                    disabled: !canShowAll,
                  },
                  {
                    icon: Shield,
                    label: tr(
                      covers.has(id)
                        ? "เลิกกำหนดเป็นฝาครอบ|Unmark cover"
                        : "กำหนดเป็นฝาครอบ|Mark as cover",
                    ),
                    run: () => toggleCover(id),
                  },
                  mateAction,
                  {
                    icon: Move,
                    label: tr("ย้าย|Move"),
                    disabled: motion.playing || p.fixed || mounted,
                    run: () => movePart(false),
                  },
                  {
                    icon: Rotate3d,
                    label: tr("หมุน|Rotate"),
                    disabled: motion.playing || p.fixed || mounted,
                    run: () => movePart(true),
                  },
                  {
                    icon: Copy,
                    label: tr("ทำสำเนา|Duplicate"),
                    shortcut: "Ctrl+D",
                    disabled: motion.playing,
                    run: () => add(p.k, true),
                  },
                  deleteAction,
                ]
          }
        />
      )}
      <input
        hidden
        type="file"
        ref={cad}
        accept=".stl,.step,.stp"
        onChange={(e) => load(e.target)}
      />
      <input
        hidden
        type="file"
        ref={project}
        accept=".json"
        onChange={(e) => load(e.target, "project")}
      />
      {importing && (
        <dialog
          className="importProgress"
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          aria-label={tr("นำเข้าไฟล์|Import file")}
          onKeyDown={(e) => e.stopPropagation()}
          onCancel={(e) => {
            e.preventDefault();
            importing.abort();
          }}
        >
          <div className="veil">
            <progress />
            <span role="status">{tr("กำลังอ่านไฟล์…|Loading file…")}</span>
            <button onClick={() => importing.abort()}>
              {tr("ยกเลิกนำเข้า|Cancel import")}
            </button>
          </div>
        </dialog>
      )}
      {saving && (
        <div className="veil" role="status">
          <progress />
          {tr("กำลังบันทึก JSON…|Saving JSON…")}
        </div>
      )}
      {error && (
        <button role="alert" className="error" onClick={() => fail("")}>
          {error} ×
        </button>
      )}
      <header
        className={"flex items-center gap-2 " + (engineering ? "" : "showcase")}
      >
        <div className="productBrand">
          <strong>{brand}</strong>
          <small>{release}</small>
        </div>
        {engineering && (
          <>
            <MenuBar
              labels={[
                "ไฟล์|File",
                "แก้ไข|Edit",
                "มุมมอง|View",
                "แทรก|Insert",
                "ประกอบ|Assembly",
              ].map(tr)}
              panels={[
                <>
                  <button onClick={() => newTab("?new")}>
                    <FilePlus2 />
                    {tr("ใหม่ (เปิดแท็บใหม่)|New (opens in a new tab)")}
                  </button>
                  <button onClick={openProject}>
                    <FolderOpen />
                    {tr("เปิดโปรเจกต์|Open project")} · JSON
                  </button>
                  {recovery.menu}
                  <button onClick={() => download()}>
                    <Save />
                    {tr("บันทึก / ส่งออก|Save / Export")} · JSON
                  </button>
                  <button onClick={() => download(true)}>
                    <FileDown />
                    {tr("บันทึกเป็น…|Save as…")}
                  </button>
                  <button onClick={() => setShowBom(true)}>
                    <FileDown />
                    BOM · {tr("รายการอุปกรณ์|Bill of materials")}
                  </button>
                  <hr />
                  <button onClick={importCAD}>
                    <FileInput />
                    {tr("นำเข้า CAD|Import CAD")} · STL / STEP
                  </button>
                  {!useLocalSample && (
                    <button onClick={() => setShowInstall(true)}>
                      <Download />
                      {tr("ติดตั้งและใช้ออฟไลน์|Install & use offline")}
                    </button>
                  )}
                  <h3>{tr("ตัวอย่าง|Examples")}</h3>
                  {[
                    ["belt", "Conveyor"],
                    ["index-vision", tr("โต๊ะหมุน · ตรวจและคัดแยก OK / NG|Index table · Vision sorting")],
                    ["vision", tr("กล้องตรวจสอบ · OK / NG|Vision · OK / NG")],
                    [
                      "vision-materials",
                      tr(
                        "ผิวชิ้นงาน · เปรียบเทียบวัสดุ|Surface finish · Compare materials",
                      ),
                    ],
                    [
                      "vision-cad",
                      tr("ชุดกล้อง · ตัวเรือน CAD|Camera assembly · CAD housings"),
                    ],
                    [
                      "vision-illumination",
                      tr(
                        "แสงในภาพกล้อง · Ring + Co-axial|Illumination · Ring + Co-axial",
                      ),
                    ],
                    [
                      "vision-mounts",
                      tr("ไฟบนแกนกล้อง · 2 ชุด|Camera-mounted lights · 2 units"),
                    ],
                    [
                      "vision-lights",
                      tr(
                        "ไฟตรวจสอบ · Ring / Co-axial|Vision lights · Ring / Co-axial",
                      ),
                    ],
                    [
                      "vision-sort",
                      tr("ผลตรวจสั่ง SCARA คัดแยก|Vision sorting · SCARA"),
                    ],
                    [
                      "vision-grid",
                      tr("ดูกล้องพร้อมกัน · 4 สถานี|Camera grid · 4 stations"),
                    ],
                    ["step-vision", tr("ภาพกล้อง 3D · CAD|3D camera · CAD")],
                    [
                      "trigger",
                      tr("เซนเซอร์สั่งถ่าย · 3 ชิ้น|Sensor trigger · 3 parts"),
                    ],
                    ["transfer", "Pick → Station 1"],
                    ["sorter", "Delta · Bottom Vision → Index / NG"],
                    ["feed", "Bowl → Linear"],
                    ["cell", "Feeder → SCARA → Index → Tray"],
                    ["xray", tr("SCARA · ฝาครอบ X-Ray|SCARA · X-Ray covers")],
                  ].map(([id, label]) => (
                    <button key={id} onClick={() => newTab("?demo=" + id)}>
                      {label}
                    </button>
                  ))}
                </>,
                <>
                  <button disabled={!cursor} onClick={undo}>
                    <Undo2 />
                    {tr("ย้อนกลับ|Undo")}
                  </button>
                  <button
                    disabled={cursor === history.length - 1}
                    onClick={redo}
                  >
                    <Redo2 />
                    {tr("ทำซ้ำ|Redo")}
                  </button>
                  <hr />
                  <button
                    disabled={!p || p.fixed || mounted || multiple}
                    title={tr(
                      "ลากลูกศรเพื่อย้ายชิ้นส่วน|Drag an arrow to move the part",
                    )}
                    onClick={() => movePart(false)}
                  >
                    <Move />
                    {tr("ย้าย|Move")}
                  </button>
                  <button
                    disabled={!p || p.fixed || mounted || multiple}
                    title={tr(
                      "ลากวงแหวนเพื่อหมุนชิ้นส่วน|Drag a ring to rotate the part",
                    )}
                    onClick={() => movePart(true)}
                  >
                    <Rotate3d />
                    {tr("หมุน|Rotate")}
                  </button>
                  <button
                    disabled={!p || multiple}
                    onClick={() => p && add(p.k, true)}
                  >
                    <Copy />
                    {tr("ทำสำเนา|Duplicate")}
                  </button>
                  <button disabled={!p || motion.playing || !!assembly.panel} onClick={removePart}>
                    <Trash2 />
                    {deleteAction.label}
                  </button>
                </>,
                <>
                  {[
                    "สามมิติ|Iso",
                    "หน้า|Front",
                    "ข้าง|Side",
                    "บน|Top",
                    "รีเซ็ต|Reset",
                  ].map((a, i) => (
                    <button key={a} onClick={() => look([i % 4])}>
                      {tr(a)}
                    </button>
                  ))}
                  <hr />
                  {fitButton}
                  {projectionButton}
                  {wideButton}
                  {theme.edgeButton}
                  {visibilityTools}
                  <small className="viewKeyHint">
                    {tr("ชี้ชิ้นงานในภาพ 3D|Hover over a part in 3D")}
                    <br />
                    {tr("Tab ซ่อน · Shift+Tab แสดง|Tab hide · Shift+Tab show")}
                  </small>
                  <label>
                    {tr("กริด|Grid")}
                    <select
                      value={snap}
                      onChange={(e) => grid(+e.target.value)}
                    >
                      {[0, 10, 50].map((n) => (
                        <option key={n} value={n}>
                          {n ? n + " mm" : tr("ปิด|Off")}
                        </option>
                      ))}
                    </select>
                  </label>
                  <h3>{tr("หน้าต่าง|Panels")}</h3>
                  {(["library", "properties"] as const).map((id) => (
                    <button
                      key={id}
                      aria-pressed={!layout.folded(id)}
                      onClick={() => layout.side(id, !layout.folded(id))}
                    >
                      {layout.folded(id) ? "○" : "✓"}{" "}
                      {tr(
                        id === "library"
                          ? "คลังชิ้นส่วน|Part library"
                          : "คุณสมบัติ|Properties",
                      )}
                    </button>
                  ))}
                  <button
                    onClick={() => {
                      layout.side("library");
                      setShowTree(true);
                    }}
                  >
                    <Boxes />
                    {tr("โครงสร้าง|Structure")}
                  </button>
                  {layout.reset}
                </>,
                <>
                  <button
                    onClick={() => {
                      layout.side("library");
                      setShowTree(false);
                    }}
                  >
                    <Boxes />
                    {tr("คลังชิ้นส่วน|Part library")}
                  </button>
                  {catalogButton}
                  {kitsButton}
                  <button onClick={importCAD}>
                    <FileInput />
                    {tr("นำเข้า CAD|Import CAD")}
                  </button>
                  <hr />
                  {library.map(([label], k) =>
                    k === 7 ? null : (
                      <button key={k} onClick={() => add(k)}>
                        {tr(label)}
                      </button>
                    ),
                  )}
                </>,
                <>
                  <button disabled={motion.playing || selection.size > 2} onClick={mate}>
                    <ArrowRightLeft />
                    Mate
                  </button>
                  {assembly.fixed}
                  <button aria-pressed={socket} onClick={() => toggle(!socket)}>
                    {socket ? "✓" : "○"} {tr("จับจุดยึด|Socket snap")}
                  </button>
                </>,
              ]}
            />
            {quick}
          </>
        )}
        <button
          className="active mode36"
          title={tr(
            engineering
              ? "เข้าโหมดนำเสนอ|Enter presentation mode"
              : "กลับโหมดวิศวกรรม|Return to engineering mode",
          )}
          onClick={() => {
            assembly.close();
            layout.setWide(false);
            if (!engineering) presentation.leave();
            mode3(!engineering);
          }}
        >
          {engineering ? tr("วิศวกรรม|Engineering") : tr("นำเสนอ|Presentation")}
        </button>
        <input
          className="mr-auto"
          readOnly={!engineering}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          title={tr("ชื่อโครงการ|Project name")}
        />
        {engineering ? recovery.badge : presentation.toolbar}
        <button
          className="xraySwitch"
          aria-label={tr("X-Ray ฝาครอบ|X-Ray covers")}
          aria-pressed={xray}
          title={tr(
            "ดูทะลุฝาครอบและเลือกชิ้นด้านใน|See and select parts through covers",
          )}
          onClick={() => setXray(!xray)}
        >
          <ScanLine />
          X-Ray <small>{covers.size}</small>
        </button>
        {theme.toolbar}
        <button onClick={() => lang(!en)}>{en ? "TH" : "EN"}</button>
      </header>
      {motion.kpi}
      <main
        className={engineering ? (layout.wide ? "wideScene" : "") : "present"}
        style={layout.style}
      >
        {layout.panel(
          "library",
          <PartBrowser
            parts={parts}
            covers={covers}
            xray={xray}
            concealed={concealed}
            solo={!!solo}
            visibilityTools={visibilityTools}
            togglePart={togglePart}
            opacityFor={opacityFor}
            setOpacity={setOpacity}
            selected={id}
            selection={selection}
            title={title}
            name={name}
            tr={tr}
            scenePick={scenePick}
            showTree={showTree}
            switchTab={setShowTree}
            icons={icons}
            onMenu={context.treeMenu}
            onPick={(partId, additive) => {
              assembly.close();
              if (!solo && motion.active && !motion.playing) motion.reset();
              pick(partId, additive, true);
            }}
          >
            <button className="cad" onClick={() => cad.current?.click()}>
              <Plus />
              {tr("นำเข้า CAD|Import CAD")}
            </button>
            {catalogButton}
            {kitsButton}
            <div className="mt-3" />
            <Library tr={tr} add={add} />
          </PartBrowser>,
          showTree ? tr("โครงสร้าง|Structure") : undefined,
        )}
        <section {...context.viewport}>
          {motion.safety.panel}
          {engineering && (
            <Diagnostics parts={motion.scene} tr={tr} name={name} />
          )}
          {cameras.length > 0 && !assembly.panel && (
            <VisionHUD
              tr={tr}
              name={name}
              cameras={cameras}
              previewCamera={previewCamera}
              parts={physicalColors(display)}
              reports={motion.reports}
              frameAt={cameraFrameAt}
              jump={motion.jump}
              playing={motion.playing}
              toggle={motion.toggle}
              missed={motion.missed}
              shoot={motion.shoot}
              time={motion.time}
              active={motion.active}
              forced={motion.forced}
              force={motion.force}
              fault={motion.safety.flags.includes(4)}
            />
          )}
          <Canvas
            frameloop="demand"
            camera={{ fov: workspaceFov, near: 1, far: 30000, position: views[0] }}
            onPointerMissed={(e) =>
              e.button === 0 &&
              !assembly.panel &&
              !e.ctrlKey &&
              !e.metaKey &&
              select(0)
            }
          >
            <color
              attach="background"
              args={[theme.dark ? "#1b2430" : "#eef3f9"]}
            />
            <ambientLight intensity={theme.dark ? 1.24 : 1.6} />
            {theme.dark && (
              <directionalLight
                position={[-650, 480, -700]}
                color="#acd9ff"
                intensity={2.1}
              />
            )}
            <directionalLight position={[500, 900, 400]} intensity={2.3} />
            {engineering && (
              <Grid
                infiniteGrid
                position={[0, -1, 0]}
                cellSize={50}
                sectionSize={250}
                sectionColor={theme.dark ? "#465973" : "#9eafc6"}
                cellColor={theme.dark ? "#303f51" : "#cad5e3"}
                fadeDistance={4500}
              />
            )}
            <Camera
              orthographic={orthographic}
              presenting={!engineering}
              view={view}
              tools={{
                groups: refs.current,
                footprint,
                fit,
                canHide: engineering && !solo && !assembly.panel,
                blocked: !!context.at || busy,
                canPick: (i, restore) =>
                  restore
                    ? concealed.has(i)
                    : !concealed.has(i) && !isXray(i) && opacityFor(i) > 0,
                togglePart: toggleUnderPointer,
              }}
            />
            <Tower state={motion.safety.state} />
            {tree()}
            {footprint && <Measure groups={refs.current} draw={drawBounds} />}
            {engineering &&
              !motion.active &&
              !assembly.panel &&
              obj &&
              p &&
              !multiple &&
              !p.fixed &&
              !mounted &&
              !isXray(id) &&
              !concealed.has(id) &&
              opacityFor(id) > 0 &&
              mountedInTree(p, obj) && (
                <TransformControls
                  ref={(o) => tintAxes(o, theme.dark)}
                  object={obj}
                  mode={rotate ? "rotate" : "translate"}
                  translationSnap={snap || null}
                  size={0.76}
                  onObjectChange={() => {
                    if (!previewCamera.current) return;
                    const pos = obj.position.toArray();
                    pos[0] -= p.moving ? offset(host) : 0;
                    previewCamera.current({
                      ...p,
                      pos,
                      rot: [obj.rotation.x, obj.rotation.y, obj.rotation.z],
                    });
                  }}
                  onMouseUp={() => {
                    previewCamera.current?.();
                    const rot = [
                      obj.rotation.x,
                      obj.rotation.y,
                      obj.rotation.z,
                    ] as Vec;
                    const pos = obj.position.toArray();
                    obj.position.set(
                      p.pos[0] + (p.moving ? offset(host) : 0),
                      p.pos[1],
                      p.pos[2],
                    );
                    obj.rotation.set(...p.rot);
                    patch({
                      pos: [
                        pos[0] - (p.moving ? offset(host) : 0),
                        pos[1],
                        pos[2],
                      ],
                      rot,
                    });
                  }}
                />
              )}
          </Canvas>
          {engineering && xray && !covers.size && (
            <div className="coverHint" role="status">
              {tr(
                "ยังไม่มีฝาครอบ เลือกชิ้นส่วนแล้วกด “ฝาครอบ X-Ray” ในคุณสมบัติ|No covers yet. Select a part and enable X-Ray cover in Properties.",
              )}
            </div>
          )}
          {engineering && solo && (
            <div className="soloBar">
              <Scan size={17} />
              <strong title={soloName}>
                {tr("แยกดู|Isolated")} · {soloName}
              </strong>
              <button onClick={() => isolate(0)}>
                {tr("คืนการแสดงผล|Restore view")} <kbd>Esc</kbd>
              </button>
            </div>
          )}
          {footprint && <Footprint tr={tr} draw={drawBounds} />}
          <nav className="cameraViews">
            <button
              className="measureToggle"
              aria-pressed={footprint}
              aria-label={tr("ขนาดเครื่อง|Machine dimensions")}
              title={tr(
                "ขนาดรวมทุกพาร์ท รวมชิ้นที่ซ่อน|Measure all parts, including hidden parts",
              )}
              onClick={() => measure(!footprint)}
            >
              <Ruler />
              <span>{tr("ขนาด|Size")}</span>
            </button>
            {fitButton}
            {projectionButton}
            {["สามมิติ|Iso", "หน้า|Front", "ข้าง|Side", "บน|Top", "รีเซ็ต|Reset"]
              .slice(0, engineering ? 5 : 4)
              .map((s, i) => (
                <button
                  key={i}
                  title={tr(
                    [
                      "มุมมองสามมิติ|Isometric view",
                      "มองจากด้านหน้า|Front view",
                      "มองจากด้านข้าง|Side view",
                      "มองจากด้านบน|Top view",
                      "คืนมุมกล้องเริ่มต้น|Reset camera view",
                    ][i],
                  )}
                  onClick={() => look([i % 4])}
                >
                  {tr(s)}
                </button>
              ))}
          </nav>
          <nav className="bottom">
            {wideButton}
            {theme.edgeButton}
            <button
              className={!rotate ? "active" : ""}
              disabled={multiple || mounted}
              title={tr("ลากลูกศรเพื่อย้ายชิ้นส่วน|Drag an arrow to move the part")}
              onClick={() => movePart(false)}
            >
              <Move />
              {tr("ย้าย|Move")}
            </button>
            <button
              className={rotate ? "active" : ""}
              disabled={multiple || mounted}
              title={tr("ลากวงแหวนเพื่อหมุนชิ้นส่วน|Drag a ring to rotate the part")}
              onClick={() => movePart(true)}
            >
              <Rotate3d />
              {tr("หมุน|Rotate")}
            </button>
          </nav>
        </section>
        {layout.panel(
          "properties",
          <aside key={multiple ? "multi" : id}>
            {multiple ? (
              <div className="multiPanel">
                <div className="multiTitle">
                  <Boxes size={19} />
                  <strong>{selectionLabel}</strong>
                  <button
                    onClick={() => select(0)}
                    title={tr("ล้างการเลือก|Clear selection")}
                  >
                    <X />
                  </button>
                </div>
                <p>
                  {tr(
                    "Ctrl + คลิก เพื่อเพิ่มหรือเอาออก · Ctrl+A เลือกทุกชิ้นที่มองเห็น|Ctrl + click to toggle · Ctrl+A selects all visible parts",
                  )}
                </p>
                <div className="multiList">
                  {[...selection].map((i) => (
                    <button
                      key={i}
                      title={
                        tr("เอาออกจากการเลือก|Deselect") +
                        " · " +
                        name(byId.get(i)!)
                      }
                      onClick={() => pick(i, true, true)}
                    >
                      <span>{name(byId.get(i)!)}</span>
                      <X />
                    </button>
                  ))}
                </div>
                {multiActions.map(({ icon: Icon, label, run, disabled }) => (
                  <button key={label} disabled={disabled} onClick={run} className={run === removePart ? "removeItem" : undefined}>
                    <Icon />
                    {label}
                  </button>
                ))}
                <p>
                  {tr(
                    "เลือกชิ้นเดียวเพื่อย้าย หมุน หรือแก้ไขสเปก|Select a single part to move, rotate or edit specs",
                  )}
                </p>
              </div>
            ) : (
              (assembly.panel ?? (
                <>
                  {!p && assembly.toolbar}
                  {p ? (
                    <div key={p.id}>
                      <input
                        key={name(p)}
                        defaultValue={name(p)}
                        onBlur={(e) => {
                          if (e.target.value !== name(p))
                            patch({ name: e.target.value.trim() });
                        }}
                      />
                      {p.k === 4 && (
                        <IndexContents
                          table={p}
                          parts={parts}
                          phase={motion.scene.find(a => a.id === p.id)?.d.angle ?? p.d.angle}
                          visits={motion.visits}
                          reports={motion.reports}
                          time={motion.time}
                          tr={tr}
                        />
                      )}
                      {[p.catalog, p.toolCatalog].map(
                        (v, i) =>
                          v && (
                            <div className="catalogTag" key={i}>
                              {i ? tr("หัวจับ · |Tool · ") : ""}
                              {v.brand} · {v.model}
                              {v.reference && tr(" (ตัวอย่าง)|(Reference)")}
                              <SheetLink info={v} tr={tr} />
                            </div>
                          ),
                      )}
                      {p.k !== VISION && !isVisionLight(p.k) && (
                        <details className="propertyGroup" open>
                          <summary>{tr("สเปกชิ้นส่วน|Part specs")}</summary>
                          {Object.entries(p.d).map(([key, v]) => {
                            if (!visibleField(p.k, p.d, key)) return null;
                            const edit = (n: number) =>
                              patch({
                                d: editSpec(
                                  p.d,
                                  key,
                                  key === "stations" ? Math.round(n) : n,
                                ),
                              });
                            return (
                              <label key={key}>
                                {tr(fieldLabel(p.k, p.d, key))}{" "}
                                {options[key] ? "" : (units[key] ?? "mm")}
                                {options[key] ? (
                                  <select
                                    value={v}
                                    onChange={(e) => edit(+e.target.value)}
                                  >
                                    {options[key].map((s, i) => (
                                      <option key={i} value={i}>
                                        {tr(s)}
                                      </option>
                                    ))}
                                  </select>
                                ) : key === "profile" ? (
                                  <select
                                    value={v}
                                    onChange={(e) => edit(+e.target.value)}
                                  >
                                    <option>20</option>
                                    <option>40</option>
                                  </select>
                                ) : (
                                  num(
                                    v,
                                    edit,
                                    key === "travel"
                                      ? 0
                                      : key === "radius"
                                        ? 20
                                        : key === "bar"
                                          ? 0.01
                                          : 1,
                                    key === "stations"
                                      ? 64
                                      : key === "travel"
                                        ? 100
                                        : 100000,
                                    key === "stations",
                                  )
                                )}
                              </label>
                            );
                          })}
                          {p.k === 4 && (
                            <>
                              <label style={{display:"block"}}>
                                {tr("ทิศหมุนเมื่อมองจากบน|Top view direction")}
                                <select style={{width:"100%"}} value={p.indexTable?.clockwise ? "cw" : "ccw"}
                                  onChange={e => patch({ indexTable: { ...p.indexTable, clockwise: e.target.value === "cw" } })}>
                                  <option value="ccw">{tr("↺ ทวนเข็ม (CCW)|↺ Counterclockwise (CCW)")}</option>
                                  <option value="cw">{tr("↻ ตามเข็ม (CW)|↻ Clockwise (CW)")}</option>
                                </select>
                              </label>
                              {(["numbers","arrow"] as const).map(key => (
                                <label key={key}>
                                  {tr(key === "numbers" ? "แสดงเลขสถานี|Show station numbers" : "แสดงลูกศรทิศหมุน|Show direction arrow")}
                                  <input type="checkbox" style={{width:18}} checked={p.indexTable?.[key] !== false}
                                    onChange={e=>patch({indexTable:{...p.indexTable,[key]:e.target.checked}})}/>
                                </label>
                              ))}
                              <small>{tr("เลขสถานีอยู่กับฐาน เรียงตามทิศหมุน จุดสีฟ้าคือเบ้าแรกบนโต๊ะหมุน|Stations stay fixed and follow the selected order. The blue dot marks pocket 1.")}</small>
                            </>
                          )}
                          <ParameterHints
                            k={p.k}
                            d={p.d}
                            feed={p.feed}
                            tr={tr}
                            resetAngle={(angle) =>
                              patch({ d: { ...p.d, angle } })
                            }
                          />
                          {p.asset && (
                            <>
                              <label>
                                {tr("หน่วยโมเดล|Model unit")}
                                <select
                                  value={p.unit}
                                  onChange={(e) =>
                                    patch({
                                      unit: e.target.value as "mm" | "m",
                                    })
                                  }
                                >
                                  <option>mm</option>
                                  <option>m</option>
                                </select>
                              </label>
                              <p className="mt-3">
                                {p.asset.geo
                                  .boundingBox!.getSize(new T.Vector3())
                                  .multiplyScalar(p.unit === "m" ? 1000 : 1)
                                  .toArray()
                                  .map((n) => +n.toFixed(3))
                                  .join(" × ")}{" "}
                                mm
                              </p>
                            </>
                          )}
                          {p.asset &&
                            p.asset.geo.userData.pieces?.length > 1 && (
                              <button
                                disabled={!!p.drive}
                                title={
                                  p.drive
                                    ? tr(
                                        "เลือกอิสระก่อนแยก STEP|Select Free before splitting STEP",
                                      )
                                    : undefined
                                }
                                className="active"
                                onClick={() => {
                                  const list: Part[] =
                                    p.asset!.geo.userData.pieces.map(
                                      (_: unknown, i: number) => ({
                                        ...p,
                                        id: i ? next.current++ : p.id,
                                        name: p.name + " · " + (i + 1),
                                        asset: piece(p.asset!, i),
                                        piece: i,
                                        mates: i ? undefined : p.mates,
                                      }),
                                    );
                                  save(
                                    parts.flatMap((a) =>
                                      a === p ? list : [a],
                                    ),
                                  );
                                }}
                              >
                                {tr("แยกชิ้น STEP|Split STEP")} (
                                {p.asset.geo.userData.pieces.length})
                              </button>
                            )}
                          {p.k === 5 && (
                            <Specs
                              p={p}
                              name={name}
                              parts={parts}
                              tr={tr}
                              edit={(s) =>
                                patch({ motion: { ...p.motion, ...s } })
                              }
                            />
                          )}
                        </details>
                      )}
                      {motion.quickActions(p)}
                      {[1, 2, 3, 4, 8, 9, 10, 11, 12, 13, 14].includes(p.k) && (
                        <details className="propertyGroup">
                          <summary>
                            {tr("ตั้งค่าการเคลื่อนที่|Motion settings")}
                          </summary>
                          <Specs
                            p={p}
                            name={name}
                            parts={parts}
                            tr={tr}
                            edit={(s) =>
                              patch({ motion: { ...p.motion, ...s } })
                            }
                          />
                        </details>
                      )}
                      {p.k === VISION && kitsButton}
                      {(p.k === VISION || isVisionLight(p.k)) && (
                        <>
                          <HousingEditor
                            part={p}
                            tr={tr}
                            num={num}
                            change={(h) => patch({ housing: h })}
                            load={(input) => load(input, "housing")}
                          />
                          <LightMounts
                            preview={previewCamera}
                            part={p}
                            parts={parts}
                            name={name}
                            tr={tr}
                            update={(light) =>
                              save(
                                parts.map((a) =>
                                  a.id === light.id ? light : a,
                                ),
                              )
                            }
                          />
                        </>
                      )}
                      {isVisionLight(p.k) && (
                        <div className="spec">
                          <strong>
                            {p.k === RING_LIGHT ? "Ring" : "Co-axial"} ·{" "}
                            {tr("ขนาด|Dimensions")} (mm)
                          </strong>
                          {Object.entries(p.d)
                            .filter(([key]) => !p.housing || key !== "height")
                            .map(([key, value]) => (
                              <label key={key}>
                                {tr(fields[key])}
                                {num(
                                  value,
                                  (n) => patch({ d: { ...p.d, [key]: n } }),
                                  1,
                                  100000,
                                )}
                              </label>
                            ))}
                          <p>
                            {tr(
                              "จุดอ้างอิงกลางช่องแสง · ทิศ −Y|Aperture centre · Facing −Y",
                            )}
                          </p>
                          {tr(
                            mounted
                              ? "ถอดไฟก่อนย้าย หมุน หรือใช้ Mate กำหนดตำแหน่ง|Detach to move, rotate or position with mates."
                              : "ติดตั้งไฟบนแกนเลนส์เพื่อจำลองแสงในภาพกล้อง|Mount on the lens axis to illuminate the camera feed.",
                          )}
                        </div>
                      )}
                      {p.k === VISION && (
                        <VisionSettings
                          selected={inspectionId}
                          select={setInspectionId}
                          p={p}
                          parts={parts}
                          tr={tr}
                          name={name}
                          patch={patch}
                        />
                      )}
                      <Config
                        key={p.id}
                        p={p}
                        parts={parts}
                        tr={tr}
                        patch={patch}
                        batch={loadBatch}
                        name={name}
                      />
                      <details className="propertyGroup">
                        <summary>
                          {tr("ตำแหน่ง หมุน และสเกล|Position, rotation & scale")}
                        </summary>
                        {(["pos", "rot", "size"] as const)
                          .filter(
                            (key) => (!p.fixed && !mounted) || key === "size",
                          )
                          .map((key) => (
                            <div key={key}>
                              <h3>
                                {tr(
                                  {
                                    pos: "ตำแหน่ง (มม.)|Position (mm)",
                                    rot: "หมุน (°)|Rotation (°)",
                                    size: "มาตราส่วน|Scale",
                                  }[key],
                                )}
                              </h3>
                              <div className="flex gap-1">
                                {p[key].map((v, j) => (
                                  <div key={j} className="min-w-0 flex-1">
                                    {"XYZ"[j]}
                                    {num(
                                      key === "rot" ? v / rad : v,
                                      (n) => {
                                        const vec = [...p[key]];
                                        vec[j] = key === "rot" ? n * rad : n;
                                        patch({ [key]: vec });
                                      },
                                      key === "size" ? 0.01 : -1e6,
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          ))}
                      </details>
                      <details className="propertyGroup">
                        <summary>
                          {tr("ประกอบและยึดชิ้นส่วน|Assembly & mates")}
                        </summary>
                        {assembly.toolbar}
                        {assembly.fixed}
                        <label>
                          {tr("ผูกกับ|Attach to")}
                          <select
                            disabled={p.fixed || mounted}
                            value={p.parent}
                            onChange={(e) => attach(+e.target.value)}
                          >
                            <option value={0}>{tr("อิสระ|None")}</option>
                            {parts
                              .filter((a) => !descendant(a))
                              .map((a) => (
                                <option key={a.id} value={a.id}>
                                  {name(a)}
                                </option>
                              ))}
                          </select>
                        </label>
                        {host && !p.drive && [1, 2].includes(host.k) && (
                          <label>
                            {tr("ตามชุดเคลื่อนที่|Moving group")}
                            <input
                              type="checkbox"
                              checked={!!p.moving}
                              onChange={(e) =>
                                patch({
                                  moving: e.target.checked,
                                  pos: [
                                    p.pos[0] +
                                      (e.target.checked ? -1 : 1) *
                                        offset(host),
                                    p.pos[1],
                                    p.pos[2],
                                  ],
                                })
                              }
                            />
                          </label>
                        )}
                      </details>
                      <details className="propertyGroup">
                        <summary>{tr("รูปลักษณ์|Appearance")}</summary>
                        {(p.k === 6 || p.k === 7) && (
                          <FinishEditor
                            part={p}
                            tr={tr}
                            patch={patch}
                            draft={draft}
                            preview={(finish) =>
                              setTrial(
                                finish ? { source: p, finish } : undefined,
                              )
                            }
                          />
                        )}
                        <button
                          className="coverTag"
                          aria-pressed={covers.has(id)}
                          onClick={() => toggleCover(id)}
                        >
                          <Shield />
                          {tr("ฝาครอบ X-Ray|X-Ray cover")}
                          <small>
                            {tr(covers.has(id) ? "ใช่|Yes" : "ไม่|No")}
                          </small>
                        </button>
                        {isXray(id) && !concealed.has(id) && (
                          <div className="coverNote">
                            {tr(
                              "คลิกทะลุได้ · ความทึบขณะนี้|Click through · Current opacity",
                            )}{" "}
                            {Math.min(xrayPercent, opacityFor(id))}%
                          </div>
                        )}
                        <OpacityControl
                          xray={isXray(id)}
                          tr={tr}
                          hidden={concealed.has(id)}
                          value={opacityFor(id)}
                          preview={previewOpacity}
                          apply={(n) => setOpacity(id, n)}
                        />
                      </details>
                      <details className="propertyGroup">
                        <summary>{tr("พรีเซ็ต|Presets")}</summary>
                        <button
                          className="catalogSave"
                          onClick={() => setCatalog("save")}
                        >
                          <Save />
                          {tr("บันทึกเป็นพรีเซ็ต|Save as Preset")}
                        </button>
                        {isRobot(p.k) && (
                          <button
                            className="catalogSave"
                            onClick={() => setCatalog("tool")}
                          >
                            <Grab />
                            {tr("บันทึกสเปกหัวจับ|Save gripper preset")}
                          </button>
                        )}
                      </details>
                      <div className="flex gap-2 mt-5">
                        <button
                          className="active"
                          onClick={() => add(p.k, true)}
                        >
                          <Copy />
                          {tr("ทำสำเนา|Duplicate")}
                        </button>
                        <button
                          className="text-red-600"
                          disabled={motion.playing}
                          onClick={removePart}
                        >
                          <Trash2 />
                          {tr("ลบ|Delete")}
                        </button>
                      </div>
                    </div>
                  ) : (
                    tr("เลือกชิ้นส่วนเพื่อแก้ไข|Select a part to edit")
                  )}
                </>
              ))
            )}
          </aside>,
        )}
        {engineering ? layout.panel("timeline", motion.panel) : motion.panel}
      </main>
    </>
  );
}
const root = createRoot(document.getElementById("root")!);
async function startStepExample() {
  root.render(<div className="stepLoad">กำลังโหลดตัวอย่างกล้อง 3D …</div>);
  try {
    if (cadExample) {
      const { cadInspection } = await import("./visionCadSample");
      const scene = await cadInspection();
      compile(scene);
      root.render(<App sample={scene} />);
      return;
    }
    const local = useLocalSample
      ? (await import("./localSample")).default
      : undefined;
    let asset;
    if (local) {
      const file = await fetch(local.url);
      if (!file.ok) throw Error("STEP " + file.status);
      asset = await parseModel(await file.blob(), "step");
    }
    const scene = stepInspection(asset, local?.name);
    compile(scene);
    root.render(<App sample={scene} />);
  } catch (error) {
    console.error(error);
    root.render(
      <div className="stepLoad">
        เปิดตัวอย่างกล้อง 3D ไม่สำเร็จ <a href="?demo=trigger">เปิดตัวอย่างเซนเซอร์</a>
      </div>,
    );
  }
}
if (stepExample || cadExample) void startStepExample();
else if (indexCellExample) root.render(<App sample={indexCell()} />);
else if (sorterExample) root.render(<App sample={sorter()} />);
else if (sortingExample) root.render(<App sample={sortingInspection()} />);
else if (multiExample) root.render(<App sample={multiInspection()} />);
else if (materialExample) root.render(<App sample={materialInspection()} />);
else if (illuminationExample)
  root.render(<App sample={lightingInspection()} />);
else if (mountExample) root.render(<App sample={mountedInspection()} />);
else if (lightExample) root.render(<App sample={lightInspection()} />);
else root.render(<App />);
