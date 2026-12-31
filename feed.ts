import type { Part, Vec } from "./model";
import type { Block } from "./motion";
import * as T from "three";
// Decorative samples are for standalone feeders only. A destination rail
// starts empty and must show only the workpieces actually delivered to it.
export function hasFeederPayload(parts: Part[], feeder: Part) {
  return parts.some((p) =>
    (p.batch !== undefined &&
      (p.parent === feeder.id ||
        parts.find((host) => host.id === p.parent)?.feed?.rail === feeder.id)) ||
    (feeder.k === 9 && p.motion?.actions?.some(
      (a) => a.op === "Transfer" && a.table === feeder.id,
    )),
  );
}

export function feedSpeeds(d: Part["d"], f: Part["feed"] = {}) {
  const throughput = ((f.rate ?? 180) * (f.pitch ?? 36)) / 60;
  const vibration = (f.hz ?? 50) * (f.amp ?? 1) * 2;
  return {
    throughput,
    vibration,
    effective: Math.min(d.speed, throughput, vibration),
  };
}
export const rate = (p: Part) => feedSpeeds(p.d, p.feed).effective;
export const feedDistance = (k: number, d: Part["d"]) =>
  k === 8 ? 2 * Math.PI * (d.radius - 19) : d.length;
export function advance(parts: Part[], blocks: Block[], time: number) {
  const result = parts.slice();
  for (const source of parts.filter(
    (p) =>
      p.k === 8 ||
      (p.k === 9 && !parts.some((a) => a.k === 8 && a.feed?.rail === p.id)),
  )) {
    const rail =
      source.k === 8
        ? parts.find((a) => a.id === source.feed?.rail && a.k === 9)
        : source;
    const queued = parts
      .filter((a) => a.parent === source.id && a.batch !== undefined)
      .sort((a, b) => a.batch! - b.batch!);
    if (!queued.length) continue;
    const pitch = Math.max(
      source.feed?.pitch ?? 36,
      ...queued.map((a) => a.d.length + 2),
    );
    const radius = source.d.radius - 19,
      arc = source.k === 8 ? 2 * Math.PI * radius : 0;
    const runs = blocks.filter((b) => !b.waiting);
    const beltAt = (id: number, t: number) =>
      runs
        .filter((b) => b.part === id && b.op === "Feed")
        .reduce(
          (s, b) =>
            s +
            b.value *
              T.MathUtils.clamp((t - b.begin) / (b.end - b.begin || 1), 0, 1),
          0,
        );
    const dist = beltAt(source.id, time);
    const handed = runs.filter(
      (b) =>
        b.op === "Transfer" &&
        b.begin < time &&
        queued.some((q) => q.id === b.item),
    );
    const released = runs.filter(
      (b) => b.part === rail?.id && b.op === "Release" && b.begin <= time,
    );
    const gate = rail?.feed?.gate !== false;
    let ahead = Infinity;
    for (const [i, item] of queued.entries()) {
      if (handed.some((b) => b.item === item.id)) continue;
      let s = dist - i * pitch;
      if (source.k === 9) s += 12 + (queued.length - 1) * pitch;
      if (rail && source.k === 8 && s >= 0) {
        let enter = 0;
        for (const b of runs.filter(
          (b) => b.part === source.id && b.op === "Feed",
        ))
          if (b.to >= i * pitch) {
            enter = b.begin + (i * pitch - b.from) / rate(source);
            break;
          }
        s = beltAt(rail.id, time) - beltAt(rail.id, enter);
      }
      const length = rail?.d.length ?? 0;
      const cap = length - pitch / 2;
      const rel = released[i];
      if (rel && rail && s >= cap)
        s = Math.max(s, cap + Math.max(0, time - rel.begin) * rate(rail));
      if (gate && (!rel || s < cap)) s = Math.min(s, cap);
      else if (rel && rail)
        s = Math.min(
          s,
          length +
            item.d.length / 2 +
            rate(rail) * Math.sqrt((2 * Math.max(0, 60 + rail.pos[1])) / 9810),
          cap + Math.max(0, time - rel.begin) * rate(rail),
        );
      s = Math.min(s, ahead - pitch);
      ahead = s;
      let pos: Vec,
        parent = source.id,
        rot: Vec = [0, 0, 0];
      if (s < 0 && source.k === 8) {
        const a =
          Math.max(-2 * Math.PI, s / radius) * (source.feed?.cw ? -1 : 1);
        pos = [
          radius * Math.cos(a),
          153 + 82 * Math.max(-1, s / arc),
          -radius * Math.sin(a),
        ];
        rot = [0, a + Math.PI / 2, 0];
      } else if (rail) {
        parent = rail.id;
        const fallTime = Math.max(
          0,
          (s - length - item.d.length / 2) / rate(rail),
        );
        pos = [
          s - length / 2,
          Math.max(-rail.pos[1], 60 - 4905 * fallTime * fallTime),
          0,
        ];
      } else pos = [radius, 153, 0];
      const amp = source.feed?.amp ?? 1;
      if (
        dist > 0 &&
        runs.some(
          (b) =>
            b.part === source.id &&
            b.op === "Feed" &&
            b.begin <= time &&
            b.end > time,
        )
      )
        pos[1] +=
          amp *
          Math.abs(Math.sin(2 * Math.PI * (source.feed?.hz ?? 50) * time));
      result[parts.indexOf(item)] = { ...item, pos, rot, parent };
    }
  }
  return result;
}
