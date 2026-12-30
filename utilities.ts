import type { Part } from "./model";
import type { Block } from "./motion";

export const toKW = { W: 0.001, kW: 1, HP: 0.74569987158227, PS: 0.73549875 };
export type Unit = keyof typeof toKW;
export type Load = {
  name: string;
  enabled: boolean;
  qty: number;
  kind: "motor" | "electric" | "air";
  value: number;
  unit: Unit;
  efficiency?: number;
};
export type Machine = {
  enabled: boolean;
  mode: "detail" | "summary";
  rod: number;
  automatic: boolean;
  summary: { kw: number; hp: number; air: number };
  loads: Load[];
};
// Key 0 holds auxiliary equipment without a 3D model.
export type Utilities = Record<number, Machine>;
export const emptyMachine = (): Machine => ({
  enabled: true,
  mode: "detail",
  rod: 0,
  automatic: true,
  summary: { kw: 0, hp: 0, air: 0 },
  loads: [],
});
const valid = (v: number) => Number.isFinite(v) && v >= 0 && v <= 1e9;
function validLoad(l: Load) {
  return (
    l &&
    typeof l.enabled === "boolean" &&
    typeof l.name === "string" &&
    Number.isSafeInteger(l.qty) &&
    l.qty > 0 &&
    l.qty <= 1e6 &&
    valid(l.value) &&
    typeof l.unit === "string" &&
    Object.hasOwn(toKW, l.unit) &&
    (l.kind === "motor" ||
      l.kind === "air" ||
      (l.kind === "electric" && (l.unit === "W" || l.unit === "kW"))) &&
    (l.efficiency === undefined ||
      (Number.isFinite(l.efficiency) &&
        l.efficiency >= 0.01 &&
        l.efficiency <= 100))
  );
}
export function readUtilities(
  data: unknown,
  parts: Map<number, Part>,
): Utilities {
  if (data === undefined) return {};
  if (!data || typeof data !== "object" || Array.isArray(data))
    throw Error("Invalid utilities");
  for (const [id, m] of Object.entries(data as Utilities)) {
    if (
      String(+id) !== id ||
      (+id !== 0 && !parts.has(+id)) ||
      !m ||
      typeof m.enabled !== "boolean" ||
      !["detail", "summary"].includes(m.mode) ||
      !valid(m.rod) ||
      typeof m.automatic !== "boolean" ||
      !m.summary ||
      ![m.summary.kw, m.summary.hp, m.summary.air].every(valid) ||
      !Array.isArray(m.loads) ||
      !m.loads.every(validLoad)
    )
      throw Error("Invalid utility specifications");
  }
  return data as Utilities;
}

export function consumption(
  parts: Part[],
  settings: Utilities,
  blocks: Block[],
  seconds: number,
) {
  let kw = 0,
    hp = 0,
    air = 0,
    cycle = 0,
    missingPower = false,
    unknownRod = false;
  const machines = new Map(parts.map((p) => [p.id, p]));
  for (const [key, m] of Object.entries(settings)) {
    if (!m.enabled || (+key !== 0 && !machines.has(+key))) continue;
    if (m.mode === "summary") {
      kw += m.summary.kw;
      hp += m.summary.hp;
      air += m.summary.air;
      continue;
    }
    for (const l of m.loads) {
      if (!l.enabled) continue;
      const value = l.value * l.qty;
      if (l.kind === "air") {
        air += value;
        continue;
      }
      const power = value * toKW[l.unit];
      if (l.kind === "electric") kw += power;
      else {
        hp += power / toKW.HP;
        if (l.efficiency) kw += (power * 100) / l.efficiency;
        else if (power > 0) missingPower = true;
      }
    }
  }
  // Swept volume at gauge pressure, normalized to 0 °C and 1.01325 bar.
  // Assume 20 °C supply air. Ignore dead volumes, leaks and tubing.
  for (const b of blocks) {
    if (b.waiting || !["Extend", "Retract"].includes(b.op) || b.to === b.from)
      continue;
    const p = machines.get(b.part),
      m = settings[b.part];
    if (
      p?.k !== 1 ||
      (m && (!m.enabled || !m.automatic || m.mode === "summary"))
    )
      continue;
    const { bore, bar } = p.d;
    let rod = b.to < b.from ? (m?.rod ?? 0) : 0;
    if (b.to < b.from && (!rod || rod >= bore)) {
      unknownRod = true;
      rod = 0;
    }
    const liters =
      (((Math.PI * (bore ** 2 - rod ** 2)) / 4) * Math.abs(b.to - b.from)) /
      1e6;
    cycle += (((liters * (bar + 1.01325)) / 1.01325) * 273.15) / 293.15;
  }
  if (seconds > 0) air += (cycle * 60) / seconds;
  return {
    kw,
    hp,
    air,
    cycle: seconds > 0 ? (air * seconds) / 60 : undefined,
    missingPower,
    unknownRod,
  };
}
