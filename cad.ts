import { brand } from "./brand";
import { readUtilities, type Utilities } from "./utilities";
import { validFinish } from "./workpieceFinish";
import { validOutput } from "./illumination";
import { identity, byCategory, isRobot } from "./catalog";
import * as T from "three";
import { library, type Part } from "./model";
import { alignLights } from "./lightMount";
import { readHousing } from "./housing";
import { isVisionLight, optics, VISION } from "./visionLogic";
import type { Job, MeshData } from "./cadWorker";
import { decode, projectDocument, stl } from "./cadMesh";
export type Asset = { data: string; kind: string; geo: T.BufferGeometry };

function unpack({
  data,
  kind,
  attributes,
  groups,
  userData,
  box,
  sphere,
}: MeshData): Asset {
  const geo = new T.BufferGeometry();
  for (const { name, array, size } of attributes)
    geo.setAttribute(name, new T.BufferAttribute(array, size));
  geo.groups = groups;
  geo.userData = userData;
  geo.boundingBox = new T.Box3().copy(box);
  geo.boundingSphere = new T.Sphere().copy(sphere);
  return { geo, data, kind };
}

async function runImport(job: Job, signal?: AbortSignal) {
  signal?.throwIfAborted();
  const worker = new Worker(new URL("./cadWorker.ts", import.meta.url), {
    type: "module",
  });
  let cancel: () => void;
  try {
    const result = await new Promise<{ assets: MeshData[]; doc?: any }>(
      (resolve, reject) => {
        cancel = () => reject(signal?.reason);
        signal?.addEventListener("abort", cancel, { once: true });
        worker.onerror = worker.onmessageerror = () =>
          reject(Error("CAD worker failed"));
        worker.onmessage = ({ data }) =>
          data ? resolve(data) : reject(Error("Invalid file"));
        worker.postMessage(job);
      },
    );
    return { doc: result.doc, assets: result.assets.map(unpack) };
  } finally {
    signal?.removeEventListener("abort", cancel!);
    worker.terminate();
  }
}
export async function parseModel(
  file: Blob,
  kind: string,
  signal?: AbortSignal,
) {
  return (await runImport({ source: file, kind }, signal)).assets[0];
}
export async function parse(data: string, kind: string): Promise<Asset> {
  // Small generated fixtures and headless tests don't need a worker.
  if (
    kind === "stl" &&
    (typeof Worker === "undefined" || data.length < 256 * 1024)
  )
    return { data, kind, geo: stl(decode(data)) };
  return (await runImport({ source: data, kind })).assets[0];
}
export function piece(asset: Asset, index: number) {
  const entry = asset.geo.userData.pieces?.[index];
  if (!entry || !Number.isInteger(index)) throw Error();
  const [start, count] = entry;
  const geo = new T.BufferGeometry();
  geo.setAttribute(
    "position",
    new T.BufferAttribute(
      asset.geo.attributes.position.array.slice(start * 3, (start + count) * 3),
      3,
    ),
  );
  if (asset.geo.hasAttribute("normal"))
    geo.setAttribute(
      "normal",
      new T.BufferAttribute(
        asset.geo.attributes.normal.array.slice(start * 3, (start + count) * 3),
        3,
      ),
    );
  else geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  geo.userData.ranges = asset.geo.userData.ranges
    .filter(([a]: number[]) => a >= start / 3 && a < (start + count) / 3)
    .map(([a, b]: number[]) => [a - start / 3, b - start / 3]);
  return { ...asset, geo };
}
export function packParts(parts: Part[]) {
  const assets: Asset[] = [];
  function index(asset: Asset) {
    const id = assets.findIndex(
      (a) => a.kind === asset.kind && a.data === asset.data,
    );
    return id < 0 ? assets.push(asset) - 1 : id;
  }
  const rows = parts.map(({ asset, housing, ...rest }) => ({
    ...rest,
    asset: asset && index(asset),
    housing: housing && { ...housing, asset: index(housing.asset) },
  }));
  return {
    parts: rows,
    assets: assets.map(({ data, kind }) => ({ data, kind })),
  };
}
export type Snapshot = {
  utilities?: Utilities;
  parts: Part[];
  covers: ReadonlySet<number>;
  hidden: ReadonlySet<number>;
  opacity: ReadonlyMap<number, number>;
};

type Translate = (text: string) => string;

// Only manual exports ask for consent. Local drafts have a separate opt-in.
export function confirmCadExport(assets: { data: string }[], tr: Translate) {
  if (!assets.length) return true;
  const bytes = assets.reduce((total, { data }) => total + data.length, 0);
  const size =
    bytes < 1024 ** 2
      ? Math.ceil(bytes / 1024) + " KiB"
      : (bytes / 1024 ** 2).toFixed(1) + " MiB";
  return window.confirm(
    [
      tr("JSON นี้จะรวมไฟล์ CAD ต้นฉบับ|This JSON will include the original CAD files"),
      tr("จำนวนไฟล์|Files") +
        " " +
        assets.length +
        " · " +
        tr("ขนาดข้อมูล CAD ใน JSON|CAD data in JSON") +
        " " +
        size,
      tr(
        "ผู้รับดึงไฟล์ CAD ออกมาได้แม้ซ่อนพาร์ทไว้ หากเป็นแบบของบริษัท ให้บันทึกและแชร์เฉพาะในที่ที่บริษัทอนุญาต|Recipients can extract CAD files even for hidden parts. For company designs, use only approved storage and share only with authorized people.",
      ),
      tr("บันทึก JSON พร้อมไฟล์ CAD หรือไม่?|Save JSON with CAD files?"),
    ].join("\n"),
  );
}

// Manual downloads and local recovery must round-trip through the same reader.
export function projectBlob(
  { parts, hidden, opacity, covers, utilities = {} }: Snapshot,
  title: string,
  tr?: Translate,
) {
  const { parts: rows, assets } = packParts(parts);
  if (tr && !confirmCadExport(assets, tr)) return;
  return new Blob(
    [
      JSON.stringify({
        version: 3,
        utilities: Object.keys(utilities).length ? utilities : undefined,
        title,
        parts: rows,
        hiddenParts: hidden.size ? [...hidden] : undefined,
        partOpacity: opacity.size ? [...opacity] : undefined,
        coverParts: covers.size ? [...covers] : undefined,
        assets,
      }),
    ],
    { type: "application/json" },
  );
}
type SaveWindow = Window & {
  showSaveFilePicker?: (options: {
    suggestedName: string;
    types: { description: string; accept: Record<string, string[]> }[];
  }) => Promise<FileSystemFileHandle>;
};

// An anchor download gives the page no completion or cancellation event.
export async function saveJsonAs(blob: Blob, title: string) {
  const host: SaveWindow = window;
  if (!host.showSaveFilePicker || window.top !== window.self)
    return "unsupported";
  let handle: FileSystemFileHandle;
  try {
    handle = await host.showSaveFilePicker({
      suggestedName: title + ".json",
      types: [
        {
          description: brand + " JSON",
          accept: { "application/json": [".json"] },
        },
      ],
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError")
      return "cancelled";
    throw error;
  }
  const stream = await handle.createWritable();
  try {
    await stream.write(blob);
    await stream.close();
    return "saved";
  } catch (error) {
    await stream.abort().catch(() => {});
    throw error;
  }
}

export function downloadJson(blob: Blob, title: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = title + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
export async function readProject(
  file: Blob,
  assembly = false,
  signal?: AbortSignal,
) {
  signal?.throwIfAborted();
  let doc, assets: Asset[];
  if (typeof Worker === "undefined") {
    doc = await projectDocument(file, assembly);
    assets = [];
    for (const a of doc.assets) assets.push(await parse(a.data, a.kind));
  } else {
    ({ doc, assets } = await runImport(
      { source: file, kind: assembly ? "assembly" : "project" },
      signal,
    ));
  }
  const parts: Part[] = doc.parts.map((a: any) => {
    if (!validFinish(a)) throw Error("Invalid surface finish");
    if (
      (a.k === 7 || (a.k === 6 && a.color !== undefined)) &&
      (typeof a.color !== "string" || !/^#[\da-f]{6}$/i.test(a.color))
    )
      throw Error("Invalid workpiece color");
    if (!validOutput(a)) throw Error("Invalid light output");
    if (
      !Number.isSafeInteger(a.id) ||
      a.id <= 0 ||
      !Number.isInteger(a.k) ||
      a.k < 0 ||
      a.k >= library.length ||
      typeof a.name !== "string" ||
      !Number.isInteger(a.parent)
    )
      throw Error();
    for (const v of [a.pos, a.rot, a.size])
      if (!Array.isArray(v) || v.length !== 3 || !v.every(Number.isFinite))
        throw Error();
    if (a.size.some((n: number) => n <= 0)) throw Error();
    if (a.indexTable !== undefined) {
      const settings = a.indexTable;
      if (a.k !== 4 || !settings || typeof settings !== "object" || Array.isArray(settings) ||
        Object.entries(settings).some(([key,value]) => !["clockwise","numbers","arrow"].includes(key) || typeof value !== "boolean"))
        throw Error("Invalid index table settings");
    }
    const keys = Object.keys(library[a.k]?.[1] ?? {});
    // Optional sorter parameters do not change older camera and tray records.
    if (a.k === VISION && a.d && Object.hasOwn(a.d, "requireHole")) {
      if (![0, 1].includes(a.d.requireHole)) throw Error("Invalid hole check");
      keys.push("requireHole");
    }
    if (a.k === 15 && a.d && Object.hasOwn(a.d, "wall")) {
      if (!(a.d.wall >= 0 && a.d.wall <= 100000))
        throw Error("Invalid bin wall");
      keys.push("wall");
    }
    // Projects saved before 6A.3 always used perspective projection.
    if (a.k === VISION && a.d && !Object.hasOwn(a.d, "lens"))
      a.d = { lens: optics.lens, ...a.d };
    if (
      !a.d ||
      Object.keys(a.d).length !== keys.length ||
      keys.some((k) => !Number.isFinite(a.d[k])) ||
      a.d.stations > 64
    )
      throw Error();
    if (doc.version === 2 && a.k === 2) {
      a.d.acc = (1000 * a.d.speed) / a.d.acc;
      a.d.dec = (1000 * a.d.speed) / a.d.dec;
    }
    if (a.catalog !== undefined) {
      a.catalog = identity(a.catalog);
      if (byCategory.get(a.catalog.category)?.k !== a.k) throw Error();
    }
    if (a.toolCatalog !== undefined) {
      a.toolCatalog = identity(a.toolCatalog);
      if (a.toolCatalog.category !== "gripper" || !isRobot(a.k)) throw Error();
    }
    if (a.housing !== undefined) {
      if (a.k !== VISION && !isVisionLight(a.k))
        throw Error("Unexpected housing");
      a.housing = readHousing(a.housing, assets);
    }
    if (a.k === 7) {
      if (
        !Number.isInteger(a.asset) ||
        !assets[a.asset] ||
        !["mm", "m"].includes(a.unit)
      )
        throw Error();
      return {
        ...a,
        asset:
          a.piece === undefined
            ? assets[a.asset]
            : piece(assets[a.asset], a.piece),
      };
    }
    return { ...a, asset: undefined };
  });
  const map = new Map(parts.map((a) => [a.id, a]));
  if (map.size !== parts.length) throw Error();
  for (let a of parts) {
    for (let i = 0; a.parent; i++) {
      if (i >= parts.length || !map.has(a.parent)) throw Error();
      a = map.get(a.parent)!;
    }
  }
  function readIds(value: unknown) {
    if (value === undefined) return new Set<number>();
    if (!Array.isArray(value) || value.some((id) => !map.has(id)))
      throw Error();
    return new Set<number>(value);
  }
  const levels: unknown = doc.partOpacity ?? [];
  if (!Array.isArray(levels)) throw Error();
  const opacity = new Map<number, number>();
  for (const pair of levels) {
    if (!Array.isArray(pair) || pair.length !== 2) throw Error();
    const [id, value] = pair;
    if (
      !map.has(id) ||
      opacity.has(id) ||
      !Number.isInteger(value) ||
      value < 0 ||
      value > 100
    )
      throw Error();
    opacity.set(id, value);
  }
  return {
    parts: alignLights(parts),
    utilities: readUtilities(doc.utilities, map),
    title: doc.title as string,
    hidden: readIds(doc.hiddenParts),
    covers: readIds(doc.coverParts),
    opacity,
  };
}
