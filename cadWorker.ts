import * as T from "three";
import init from "occt-import-js";
import wasm from "occt-import-js/dist/occt-import-js.wasm?url";
import { decode, finish, projectDocument, stl } from "./cadMesh";

// One worker per import. Reuse the WASM instance across the parts of a project.
let engine: ReturnType<typeof init> | undefined;
async function step(bytes: Uint8Array) {
  engine ??= init({ locateFile: () => wasm });
  const result = (await engine).ReadStepFile(bytes, null);
  if (!result.success) throw Error("Invalid STEP");
  const ranges: number[][] = [],
    pieces: number[][] = [];
  const count = result.meshes.reduce((n, m) => n + m.index.array.length, 0);
  const all = new Float32Array(count * 3);
  const normals = result.meshes.every(
    (m) =>
      m.attributes.normal?.array.length === m.attributes.position.array.length,
  )
    ? new Float32Array(count * 3)
    : null;
  let offset = 0;
  for (const m of result.meshes) {
    const indices = m.index.array,
      vertices = m.attributes.position.array,
      surface = m.attributes.normal?.array;
    pieces.push([offset, indices.length]);
    for (const f of m.brep_faces ?? [])
      ranges.push([offset / 3 + f.first, offset / 3 + f.last]);
    for (const i of indices) {
      for (let k = 0; k < 3; k++) {
        all[offset] = vertices[i * 3 + k];
        if (normals && surface) normals[offset] = surface[i * 3 + k];
        offset++;
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.userData = { ranges, pieces };
  geo.setAttribute("position", new T.BufferAttribute(all, 3));
  if (normals?.every(Number.isFinite))
    geo.setAttribute("normal", new T.BufferAttribute(normals, 3));
  return finish(geo);
}

function encode(file: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
export type Job = { source: Blob | string; kind: string };
async function mesh({ source, kind }: Job, transfers: Transferable[]) {
  if (!["stl", "step", "stp"].includes(kind)) throw Error("Invalid model type");
  const bytes =
    typeof source === "string"
      ? decode(source)
      : new Uint8Array(await source.arrayBuffer());
  // Prefer direct conversion from the bytes we are about to parse.
  const native = bytes as Uint8Array & { toBase64?: () => string };
  const data =
    typeof source === "string"
      ? source
      : (native.toBase64?.() ?? (await encode(source)));
  const geo = kind === "stl" ? stl(bytes) : await step(bytes);
  const attributes = Object.entries(geo.attributes).map(([name, attr]) => {
    transfers.push(attr.array.buffer);
    return { name, array: attr.array, size: attr.itemSize };
  });
  return {
    data,
    kind,
    attributes,
    groups: geo.groups,
    userData: geo.userData,
    box: geo.boundingBox!,
    sphere: geo.boundingSphere!,
  };
}
export type MeshData = Awaited<ReturnType<typeof mesh>>;
self.onmessage = async ({ data: job }: MessageEvent<Job>) => {
  try {
    const transfers: Transferable[] = [];
    const assets: MeshData[] = [];
    let doc;
    if (job.kind === "project" || job.kind === "assembly") {
      if (!(job.source instanceof Blob)) throw Error();
      doc = await projectDocument(job.source, job.kind === "assembly");
      for (const a of doc.assets)
        assets.push(await mesh({ source: a.data, kind: a.kind }, transfers));
      delete doc.assets;
    } else assets.push(await mesh(job, transfers));
    self.postMessage({ assets, doc }, { transfer: transfers });
  } catch {
    self.postMessage(null);
  }
};
