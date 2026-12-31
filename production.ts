import type { compile } from "./motion";
import type { SequenceRow } from "./sequenceStatus";
import { tally } from "./visionLogic";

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
