import type { compile } from "./motion";
import type { SequenceRow } from "./sequenceStatus";
import type { Part } from "./model";
import { transferLegs } from "./pockets";
import { tally, VISION } from "./visionLogic";

// Count the first completed inspection and first physical sort independently.
// Replay and seeks read the same events without touching cumulative counters.
export function sortingProgress(
  parts: Part[],
  chart: ReturnType<typeof compile>,
) {
  const devices = new Map(parts.map((p) => [p.id, p]));
  const checked = new Map<number, number>();
  const sorted = new Map<number, number>();
  const firstNG = new Set<number>();
  let enabled = false;
  for (const r of chart.reports) {
    const item = r.source ?? r.shot?.item;
    if (item === undefined) continue;
    checked.set(item, Math.min(checked.get(item) ?? Infinity, r.end));
    // Mirror the automatic NG tray in sample(), including first-NG priority.
    const tray = devices.get(r.tray!)?.k === 15;
    if (tray) enabled = true;
    if (!r.ng || firstNG.has(item)) continue;
    firstNG.add(item);
    const part = devices.get(item);
    if (tray && part && !part.fixed) sorted.set(item, r.end);
  }
  for (const b of chart.blocks) {
    if (b.op !== "Transfer" || !b.when) continue;
    const destination = devices.get(b.table!);
    if (!destination || destination.k === VISION) continue;
    enabled = true;
    if (
      b.waiting ||
      !b.resultKey ||
      b.item === undefined ||
      !checked.has(b.item)
    )
      continue;
    const release = b.end - transferLegs(b)[4];
    sorted.set(b.item, Math.min(sorted.get(b.item) ?? Infinity, release));
  }
  if (!enabled) return;
  const timestamps = (events: Map<number, number>) => {
    const times = [...events.values()].sort((a, b) => a - b);
    return (time: number) => {
      let lo = 0,
        hi = times.length;
      while (lo < hi) {
        const mid = Math.floor((lo + hi) / 2);
        if (times[mid] <= time) lo = mid + 1;
        else hi = mid;
      }
      return lo;
    };
  };
  return {
    checked: timestamps(checked),
    sorted: timestamps(sorted),
    total: sorted.size,
  };
}

// Rates are independent averages over simulated time. Never multiply a rounded
// hourly figure by the number of pieces or the length of the shift.
export function production(
  chart: ReturnType<typeof compile>,
  sequence: SequenceRow[],
) {
  const vision = sequence.some((r) => r.block.op === "Inspect");
  const pending = sequence.some((r) => r.state === "waiting");
  const unidentified = chart.reports.filter(
    (r) => (r.source ?? r.shot?.item) === undefined,
  ).length;
  const forced = chart.reports.some((r) => r.mode !== "auto");
  const inspected = tally(chart.reports);
  const pieces = inspected.pass + inspected.ng;
  const missed = chart.missed.length;
  const validCycle = chart.duration > 0 && !pending;
  const validParts =
    validCycle && vision && pieces > 0 && !missed && !unidentified;
  const rates = (hours: number) => {
    const rate = (n: number) =>
      Math.floor((3600 * hours * n) / chart.duration + 1e-9);
    return {
      cycles: validCycle ? rate(1) : null,
      checked: validParts ? rate(pieces) : null,
      pass: validParts ? rate(inspected.pass) : null,
      ng: validParts ? rate(inspected.ng) : null,
    };
  };
  return {
    vision,
    pending,
    missed,
    unidentified,
    forced,
    perCycle: { checked: pieces, ...inspected },
    hourly: rates(1),
    shift: rates(8),
  };
}
