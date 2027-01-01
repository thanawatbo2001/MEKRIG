import { transferIssue, type Block, type compile } from "./motion";
import type { Part } from "./model";
import { modeOf, sensorMode } from "./triggers";

type Tr = (s: string) => string;
type State = "scheduled" | "waiting" | "skipped";
export type SequenceRow = {
  block: Block;
  state: State;
  reason: string;
  count: number;
};

// One entry per authored command, even for cameras with multiple exposures.
export function sequenceStatus(
  parts: Part[],
  chart: ReturnType<typeof compile>,
  tr: Tr,
) {
  const children = new Map<number, SequenceRow[]>();
  const rows = new Map<number, SequenceRow>();
  const byPart = new Map(parts.map((p) => [p.id, p]));
  for (const b of chart.blocks) {
    const existing = rows.get(b.id);
    if (existing) {
      existing.count++;
      continue;
    }
    const row: SequenceRow = {
      block: b,
      state: b.waiting ? "waiting" : "scheduled",
      reason: "",
      count: 1,
    };
    rows.set(b.id, row);
    if (!b.waiting) continue;
    const device = byPart.get(b.part);
    const mode = modeOf(b);
    const missing = b.op === "Transfer" && transferIssue(parts, b);
    if (b.pocketIssue) row.reason = tr(b.pocketIssue);
    else if (missing) row.reason = tr(missing);
    else if (
      ["MoveJ", "MoveL"].includes(b.op) &&
      !device?.setup?.points?.[b.point ?? 0]
    )
      row.reason = tr("เลือกจุดสอนหุ่นยนต์|Select a robot point");
    else if (b.missedTrigger)
      row.reason = tr("กล้องไม่พร้อมเมื่อมีสัญญาณ|Camera busy at trigger");
    else if (mode === "manual")
      row.reason = tr("รอกดถ่ายภาพ|Awaiting manual capture");
    else if (sensorMode(mode)) {
      const id = -b.after;
      const sensor = byPart.get(id);
      const edge = mode === "fall" ? "OFF" : "ON";
      const received = chart.signals.some(
        (s) => s.id === id && (mode !== "fall" || s.fell),
      );
      row.reason =
        sensor?.k !== 5
          ? tr("เลือกเซนเซอร์|Select a sensor")
          : [
              sensor.name || tr("เซนเซอร์|Sensor"),
              "#" + id,
              edge,
              received
                ? tr("· ตรวจชิ้นงานและสายพาน|· Check target and belt")
                : tr("· ไม่พบสัญญาณ|· No signal"),
              mode === "encoder" ? "· Encoder" : "",
            ]
              .join(" ")
              .trim();
    } else if (b.indexVerdict) {
      const label = byPart.get(b.item!)?.name || tr("ชิ้นงาน|Part");
      const item = label + " (#" + b.item + ")";
      if (b.indexVerdict === "processing" || b.indexVerdict === "unchecked") {
        row.reason = item + " · " + (b.indexVerdict === "processing"
          ? tr("ยังประมวลผลไม่เสร็จเมื่อถึงเวลาหยิบ ลองเพิ่มเวลาหน่วงก่อนหยิบ|Still processing at pick request. Increase the delay before pickup.")
          : tr("ยังไม่มีผลตรวจเมื่อถึงเวลาหยิบ|Not inspected at pick request"));
      } else {
        row.state = "skipped";
        row.reason = item + " → " + b.indexVerdict.toUpperCase() + " · " +
          tr("ต้องการ|Requires") + " " + b.when!.toUpperCase();
      }
    } else if (b.when && !b.indexSource) {
      const results = chart.reports.filter(
        (r) =>
          r.action === b.after &&
          (b.op !== "Transfer" || b.item === (r.source ?? r.shot?.item)),
      );
      if (results.length && results.every((r) => r.ng !== (b.when === "ng"))) {
        row.state = "skipped";
        row.reason =
          "#" +
          b.after +
          " → " +
          (results[0].ng ? "NG" : "OK") +
          " · " +
          tr("ต้องการ|Requires") +
          " " +
          b.when.toUpperCase();
      } else
        row.reason =
          tr("รอผล|Awaiting result") +
          " #" +
          b.after +
          " · " +
          b.when.toUpperCase() +
          (b.op === "Transfer" ? " · " + tr("ชิ้นงาน|Part") + " #" + b.item : "");
    } else {
      row.reason = tr("รอคำสั่ง|Awaiting action") + " #" + b.after;
      const group = children.get(b.after) ?? [];
      group.push(row);
      children.set(b.after, group);
    }
  }
  // A downstream index on an unused OK route is also intentionally skipped.
  const skipped = [...rows.values()].filter((row) => row.state === "skipped");
  for (const parent of skipped) {
    for (const child of children.get(parent.block.id) ?? []) {
      child.state = "skipped";
      child.reason =
        tr("ข้ามตามคำสั่ง|Skipped with action") + " #" + parent.block.id;
      skipped.push(child);
    }
  }
  return [...rows.values()].sort((a, b) => a.block.id - b.block.id);
}
