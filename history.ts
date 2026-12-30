import type { Asset, Snapshot } from "./cad";

// Budget the CAD retained solely for undo. A new edit always drops the redo branch.
export function appendSnapshot(
  history: Snapshot[],
  cursor: number,
  current: Snapshot,
  maxSteps = 50,
  maxBytes = 128 * 1024 ** 2,
) {
  const buffers = new Set<ArrayBufferLike>();
  const sources = new Set<string>();
  const geometries = new Set<Asset["geo"]>();
  function cost(asset: Asset) {
    const { geo, data } = asset;
    let bytes = 0;
    if (!sources.has(data)) {
      sources.add(data);
      bytes += data.length; // ASCII Base64
    }
    if (geometries.has(geo)) return bytes;
    geometries.add(geo);
    for (const attr of Object.values(geo.attributes)) {
      const buffer = attr.array.buffer;
      if (!buffers.has(buffer)) {
        buffers.add(buffer);
        bytes += buffer.byteLength;
      }
    }
    // Approximate overhead of the STEP face and piece index pairs.
    return (
      bytes +
      64 *
        ((geo.userData.ranges?.length ?? 0) +
          (geo.userData.pieces?.length ?? 0))
    );
  }
  function extra(s: Snapshot) {
    let bytes = 0;
    for (const part of s.parts) {
      if (part.asset) bytes += cost(part.asset);
      if (part.housing) bytes += cost(part.housing.asset);
    }
    return bytes;
  }
  extra(current);
  let first = cursor + 1,
    remaining = maxBytes;
  while (first > 0 && cursor + 1 - first < maxSteps) {
    remaining -= extra(history[first - 1]);
    if (remaining < 0) break;
    first--;
  }
  return [...history.slice(first, cursor + 1), current];
}
