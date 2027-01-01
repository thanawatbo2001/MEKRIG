import type { Part } from "./model";
import type { Block } from "./motion";
import { indexSign, stationAngle } from "./indexTable";
import type { Report } from "./visionLogic";

export type Seat = { table: number; pocket: number; item: number };
export type Visit = Seat & { from: number; until: number };
const eps = 1e-7;

// Station numbers refer to the base. Pocket IDs stay with the rotating disk.
// A custom angle between detents must not be rounded to the nearest station.
function shifted(table: Part, number: number, degrees: number) {
  const n = table.d.stations;
  const steps = (indexSign(table) * degrees * n) / 360;
  if (Math.abs(steps - Math.round(steps)) > eps) return;
  return 1 + ((((number - 1 + Math.round(steps)) % n) + n) % n);
}

export function seatedPocket(table: Part, x: number, z: number) {
  for (let i = 1; i <= table.d.stations; i++) {
    const a = stationAngle(table, i);
    if (Math.hypot(x - 108 * Math.cos(a), z + 108 * Math.sin(a)) <= 1) return i;
  }
}

export function pocketRows(
  table: Part,
  phase: number,
  visits: Visit[],
  time: number,
) {
  const contents = new Map<number, number[]>();
  for (const v of visits) {
    if (v.table !== table.id || time < v.from || time >= v.until) continue;
    const items = contents.get(v.pocket) ?? [];
    items.push(v.item);
    contents.set(v.pocket, items);
  }
  return Array.from({ length: table.d.stations }, (_, i) => ({
    pocket: i + 1,
    station: shifted(table, i + 1, phase - table.d.angle),
    items: contents.get(i + 1) ?? [],
  })).sort((a, b) => (a.station ?? 0) - (b.station ?? 0));
}

// The same five legs drive both the rendered gripper and the occupancy events.
export function transferLegs(b: Block) {
  return b.legs ?? [0.14, 0.144, 0.432, 0.144, 0.14].map((r) => r * b.value);
}

// Rebuild on every scheduling pass. No mutable playhead state survives a seek,
// project reload or change of the vision branch.
export function planPockets(
  parts: Part[],
  blocks: Block[],
  initial: Seat[],
  reports: Report[],
) {
  const visits: Visit[] = [];
  const tables = new Map(parts.filter((p) => p.k === 4).map((p) => [p.id, p]));
  if (!tables.size) return visits;
  const devices = new Map(parts.map((p) => [p.id, p]));
  const turns = new Map<number, Block[]>();
  const busy = new Map<number, number>();
  const current = new Map<number, Visit>();
  const occupants = new Map<string, Set<Visit>>();
  const key = (table: number, pocket: number) => table + "/" + pocket;
  function load(seat: Seat, from: number) {
    const v = { ...seat, from, until: Infinity };
    visits.push(v);
    current.set(seat.item, v);
    const id = key(seat.table, seat.pocket);
    const entries = occupants.get(id) ?? new Set();
    entries.add(v);
    occupants.set(id, entries);
  }
  function unload(v: Visit, until: number) {
    v.until = until;
    current.delete(v.item);
    occupants.get(key(v.table, v.pocket))?.delete(v);
  }
  for (const seat of initial) load(seat, 0);
  for (const b of blocks) {
    if (b.waiting || b.op !== "Index") continue;
    const list = turns.get(b.part) ?? [];
    list.push(b);
    turns.set(b.part, list);
  }
  const moving = (table: number, start: number, end: number) =>
    turns.get(table)?.some((t) => t.begin < end - eps && t.end > start + eps);
  // Reserve a destination at pickup. At equal pickup times release an
  // outbound load first so a second robot can reuse its pocket.
  const transfers = blocks
    .filter((b) => !b.waiting && b.op === "Transfer")
    .map((b) => {
      const [approach, , , down, back] = transferLegs(b);
      const grip = devices.get(b.part)?.setup?.grip ?? 0;
      return {
        b,
        pick: b.begin + approach + grip,
        land: b.end - back - grip - down,
        release: b.end - back,
      };
    })
    .sort(
      (a, b) =>
        a.pick - b.pick ||
        Number(tables.has(a.b.table!)) - Number(tables.has(b.b.table!)) ||
        a.b.id - b.b.id,
    );
  const tracked = new Set(initial.map((v) => v.item));
  for (const { b } of transfers) if (tables.has(b.table!)) tracked.add(b.item!);
  // A legacy automatic tray rejection removes its workpiece from the disk.
  const rejects = new Map<number, number>();
  for (const r of reports) {
    const item = r.source ?? r.shot?.item;
    if (item && r.ng && !rejects.has(item))
      rejects.set(item, r.tray ? r.end : Infinity);
  }
  function clearRejected(t: number) {
    for (const [id, end] of rejects) {
      if (!Number.isFinite(end) || end > t) continue;
      const v = current.get(id);
      if (v) unload(v, Math.max(v.from, end));
    }
  }
  for (const { b, pick, land, release } of transfers) {
    clearRejected(pick);
    const item = b.item!;
    const source = current.get(item);
    const table = tables.get(b.table!);
    const block = (reason: string) => {
      b.waiting = true;
      b.pocketIssue = reason;
    };
    if (b.indexSource && (source?.table !== b.indexSource || source.from > b.begin + eps)) {
      block("ไม่พบชิ้นงานบนโต๊ะหมุนที่เลือก|Workpiece not on selected table");
      continue;
    }
    if (!tracked.has(item)) continue;
    if ((busy.get(item) ?? 0) > b.begin + eps) {
      block("ชิ้นงานกำลังถูกย้าย|Workpiece already in transfer");
      continue;
    }
    if (source && moving(source.table, b.begin, pick)) {
      block("โต๊ะหมุนกำลังเคลื่อนที่ระหว่างหยิบ|Table moves during pickup");
      continue;
    }
    if (table) {
      if (moving(table.id, land, release)) {
        block("โต๊ะหมุนกำลังเคลื่อนที่ระหว่างวาง|Table moves during placement");
        continue;
      }
      const step =
        turns
          .get(table.id)
          ?.filter((t) => t.end <= release + eps)
          .at(-1)?.to ?? 0;
      const target = b.station ?? 1;
      const pocket = b.fixedStation ? shifted(table, target, -step) : target;
      if (!pocket) {
        block("เบ้าไม่ตรงสถานีวาง|No pocket aligned at load station");
        continue;
      }
      const taken = occupants.get(key(table.id, pocket));
      const other =
        taken &&
        [...taken].find(
          (v) => v.item !== item && (rejects.get(v.item) ?? Infinity) > land,
        );
      if (other) {
        block(
          "เบ้า " +
            pocket +
            " มีชิ้นงาน #" +
            other.item +
            "|Pocket " +
            pocket +
            " occupied by #" +
            other.item,
        );
        continue;
      }
      b.pocket = pocket;
    }
    if (source) unload(source, pick);
    if (table) load({ table: table.id, pocket: b.pocket!, item }, release);
    busy.set(item, b.end);
  }
  clearRejected(Infinity);
  return visits;
}
