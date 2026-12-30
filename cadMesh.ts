import * as T from "three";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";

// Avoid Uint8Array.from(string, ...), which creates a large temporary array.
export function decode(data: string) {
  if (typeof data !== "string") throw Error("Invalid CAD data");
  const native = Uint8Array as Uint8ArrayConstructor & {
    fromBase64?: (data: string) => Uint8Array<ArrayBuffer>;
  };
  if (native.fromBase64) return native.fromBase64(data);
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function stl(bytes: Uint8Array<ArrayBuffer>) {
  const buffer = bytes.buffer;
  if (
    buffer.byteLength < 84 ||
    new DataView(buffer).getUint32(80, true) * 50 + 84 !== buffer.byteLength
  ) {
    if (!/^\s*solid/i.test(new TextDecoder().decode(bytes.subarray(0, 80))))
      throw Error("Invalid STL");
  }
  const geo = new STLLoader().parse(buffer);
  geo.computeVertexNormals();
  return finish(geo);
}

export function finish(geo: T.BufferGeometry) {
  const pos = geo.getAttribute("position");
  if (!pos?.count || pos.count % 3 || !pos.array.every(Number.isFinite))
    throw Error("Invalid geometry");
  geo.center();
  geo.computeBoundingBox();
  if (!geo.hasAttribute("normal")) geo.computeVertexNormals();
  geo.computeBoundingSphere();
  if (
    !geo.boundingSphere?.radius ||
    !Number.isFinite(geo.boundingSphere.radius)
  )
    throw Error("Invalid bounds");
  return geo;
}

export async function projectDocument(file: Blob, assembly: boolean) {
  const doc = JSON.parse(await file.text());
  if ((doc.kind === "vision-assembly") !== assembly)
    throw Error("Wrong document type");
  if (
    ![2, 3].includes(doc.version) ||
    typeof doc.title !== "string" ||
    !Array.isArray(doc.parts) ||
    !Array.isArray(doc.assets)
  )
    throw Error("Invalid project");
  return doc;
}
