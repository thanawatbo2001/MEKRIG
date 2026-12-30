import { packParts, readProject } from "./cad";
import { alignLights, isMounted, lightsOn } from "./lightMount";
import { make, type Part } from "./model";
import { VISION } from "./visionLogic";

// Transfer hardware and optical settings only. Rebuild IDs on both sides of
// the file boundary so no machine, mate, trigger or action reference survives.
function rebuild(
  camera: Part,
  lamps: Part[],
  id: number,
  name: string,
  x: number,
) {
  const parts: Part[] = [camera, ...lamps].map((p, i) => ({
    ...make(p.k, id + i),
    name: i ? p.name : name,
    size: [...p.size],
    d: { ...p.d },
    catalog: p.catalog,
    housing: p.housing,
    ...(i
      ? {
          parent: id,
          lightDistance: p.lightDistance,
          lightOutput: p.lightOutput,
        }
      : { rot: [...camera.rot], pos: [x, 360, 0], showFov: camera.showFov }),
  }));
  return alignLights(parts);
}

export function saveAssembly(parts: Part[], camera: Part, name: string) {
  const title = name.trim();
  const lamps = lightsOn(parts, camera);
  if (!title || camera.k !== VISION || !lamps.length)
    throw Error("Missing camera or lights");
  const members = rebuild(camera, lamps, 1, title, 0);
  return new Blob(
    [
      JSON.stringify({
        kind: "vision-assembly",
        version: 3,
        title,
        ...packParts(members),
      }),
    ],
    { type: "application/json" },
  );
}

export async function loadAssembly(
  file: Blob,
  scene: Part[],
  firstId: number,
  signal?: AbortSignal,
) {
  const { parts, title } = await readProject(file, true, signal);
  const cameras = parts.filter((p) => p.k === VISION);
  if (
    cameras.length !== 1 ||
    !title.trim() ||
    cameras[0].parent ||
    parts.length < 2 ||
    parts.some(
      (p) => p !== cameras[0] && (!isMounted(p) || p.parent !== cameras[0].id),
    ) ||
    !Number.isSafeInteger(firstId + parts.length - 1) ||
    firstId < 1 ||
    scene.some((p) => p.id >= firstId && p.id < firstId + parts.length)
  )
    throw Error("Invalid assembly");
  let x = 0;
  while (scene.some((p) => p.k === VISION && Math.abs(p.pos[0] - x) < 150))
    x += 180;
  return rebuild(
    cameras[0],
    lightsOn(parts, cameras[0]),
    firstId,
    title.trim(),
    x,
  );
}

// CAD can exceed localStorage limits. Keep blobs in a separate, origin-local
// library, fetching only keys for the list. An add never overwrites a preset.
function libraryRequest<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
) {
  return new Promise<T>((resolve, reject) => {
    const open = indexedDB.open("machinesim-vision", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("assemblies");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      try {
        const tx = db.transaction("assemblies", mode);
        const req = run(tx.objectStore("assemblies"));
        tx.oncomplete = () => resolve(req.result);
        tx.onabort = () => reject(tx.error);
      } catch (e) {
        reject(e);
      } finally {
        db.close();
      }
    };
  });
}
export const assemblyLibrary = {
  names: async () =>
    (await libraryRequest("readonly", (s) => s.getAllKeys())).map(String),
  add: (name: string, data: Blob) =>
    libraryRequest("readwrite", (s) => s.add(data, name)),
  read: async (name: string): Promise<Blob> => {
    const file = await libraryRequest("readonly", (s) => s.get(name));
    if (!(file instanceof Blob)) throw Error("Unavailable preset");
    return file;
  },
  remove: (name: string) => libraryRequest("readwrite", (s) => s.delete(name)),
};
