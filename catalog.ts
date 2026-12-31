import {
  driveDefaults,
  profilePatch,
  profileMode,
  type Drive,
} from "./cadDrive";
import { RING_LIGHT, COAX_LIGHT } from "./visionLogic";
import { library, type Part } from "./model";
import { fields, units, options } from "./parameters";

export type Identity = {
  category: string;
  brand: string;
  model: string;
  datasheet: string;
  reference: boolean;
};
export type Preset = Identity & { specs: Record<string, number> };
export type Tr = (label: string) => string;
export const isRobot = (k: number) => k >= 10 && k <= 14;
const tool = { gripper: 1, tcp: 45, grip: 0 };
const feed = { pitch: 36, rate: 180, hz: 50, amp: 1 };
const robot = { speed: 450, accel: 1800, jSpeed: 120, ...tool, gripper: 0 };
type Group = "d" | "motion" | "feed" | "setup" | "drive";
type Schema = {
  category: string;
  k: number;
  label: string;
  groups: Partial<Record<Group, Record<string, number>>>;
  defaults: Record<string, number>;
};
function schema(
  category: string,
  k: number,
  extra: Schema["groups"] = {},
): Schema {
  const { travel, on, ...d } = (library[k]?.[1] ?? {}) as Part["d"];
  const groups = { d, ...extra };
  return {
    category,
    k,
    label: k === -1 ? "หัวจับ|Gripper" : library[k][0],
    groups,
    defaults: Object.assign({}, ...Object.values(groups)),
  };
}
export const schemas = [
  schema("cylinder", 1, { motion: { flow: 80, extend: 0, retract: 0 } }),
  schema("slide", 2),
  schema("index", 4, { motion: { index: 0.5 } }),
  schema("gripper", -1, { setup: tool }),
  schema("conveyor", 3),
  schema("vision", 16),
  schema("ringLight", RING_LIGHT),
  schema("coaxLight", COAX_LIGHT),
  schema("sensor", 5, { motion: { range: 100 } }),
  schema("bowl", 8, { feed }),
  schema("linearFeeder", 9, { feed }),
  ...["pickPlace", "scara", "sixAxis", "delta", "cartesian"].map((key, i) =>
    schema(key, i + 10, { setup: robot }),
  ),
  schema("frame", 0),
  schema("workpiece", 6),
  schema("tray", 15),
  schema("cad", 7, { drive: driveDefaults }),
];
export const byCategory = new Map(schemas.map((s) => [s.category, s]));
export const names: Record<string, string> = {
  ...fields,
  flow: "ตัวคูณความเร็ว|Speed factor",
  extend: "เวลายืด|Extend time",
  retract: "เวลาหด|Retract time",
  index: "เวลาต่อครั้ง|Index time",
  range: "ระยะตรวจจับ|Range",
  tcp: "ระยะ TCP|TCP",
  gripper: "หัวจับ|Tool",
  grip: "เวลาจับ|Grip time",
  accel: fields.acc,
  jSpeed: "ความเร็วเชิงมุม|Angular speed",
  pitch: "ระยะคิว|Pitch",
  rate: "อัตราป้อน|Feed rate",
  hz: "ความถี่|Frequency",
  amp: "ระยะสั่น|Amplitude",
  mode: "การเคลื่อนที่|Motion profile",
  axis: "แกน|Axis",
};
const unitMap: Record<string, string> = {
  ...units,
  flow: "%",
  extend: "s",
  retract: "s",
  index: "s",
  grip: "s",
  accel: "mm/s²",
  jSpeed: "°/s",
  rate: "pcs/min",
  hz: "Hz",
};
export const enums: Record<string, string[]> = {
  ...options,
  gripper: ["สุญญากาศ|Vacuum", "คีมจับ|Gripper"],
  mode: [
    "อิสระ|Free",
    "ยึดอยู่กับที่|Fixed",
    "เลื่อนแนวตรง|Linear slide",
    "แกนหมุน|Rotary axis",
    "ตามชุดเคลื่อนที่|Moving child group",
  ],
  axis: ["X", "Y", "Z"],
};
export const unit = (key: string) => (enums[key] ? "" : (unitMap[key] ?? "mm"));
const bounds: Record<string, [number, number]> = {
  tolerance: [0, 1e5],
  delay: [0, 1e5],
  bar: [0.01, 1e5],
  flow: [10, 100],
  extend: [0, 1e5],
  retract: [0, 1e5],
  index: [0.001, 1e5],
  stations: [1, 64],
  grip: [0, 30],
  radius: [20, 1e5],
  pitch: [26, 500],
  hz: [1, 200],
  amp: [0.01, 5],
  rate: [1, 10000],
  tcp: [1, 10000],
  jSpeed: [1, 10000],
};
export const limits = (key: string): [number, number] =>
  bounds[key] ?? [1, 100000];
function validNumber(key: string, n: number) {
  const [min, max] = limits(key);
  return (
    Number.isFinite(n) &&
    (enums[key]
      ? Number.isInteger(n) && n >= 0 && n < enums[key].length
      : key === "profile"
        ? n === 20 || n === 40
        : n >= min && n <= max && (key !== "stations" || Number.isInteger(n)))
  );
}
export function safeLink(url: unknown): url is string {
  if (
    typeof url !== "string" ||
    url.length > 2048 ||
    !/^https?:\/\/[^\s]+$/i.test(url)
  )
    return false;
  try {
    const u = new URL(url);
    return !!u.hostname && !u.username && !u.password;
  } catch {
    return false;
  }
}
export function identity(input: unknown): Identity {
  if (!input || typeof input !== "object")
    throw Error("ข้อมูลไม่ครบ|Incomplete record");
  const {
    brand,
    model,
    category,
    datasheet = "",
    reference = false,
  } = input as Identity;
  if (!byCategory.has(category))
    throw Error("ไม่พบประเภทอุปกรณ์|Unknown category");
  if (
    [brand, model].some(
      (s) =>
        typeof s !== "string" ||
        !s.trim() ||
        s.length > 120 ||
        /[\u0000-\u001f]/.test(s),
    ) ||
    typeof reference !== "boolean"
  )
    throw Error(
      "ตรวจสอบยี่ห้อ รุ่น และสถานะตัวอย่าง|Check brand, model and reference flag",
    );
  if (datasheet !== "" && !safeLink(datasheet))
    throw Error(
      "ลิงก์ต้องขึ้นต้นด้วย http หรือ https|Enter a valid http or https link",
    );
  return {
    category,
    brand: brand.trim(),
    model: model.trim(),
    datasheet,
    reference,
  };
}
export function validate(input: unknown): Preset {
  const info = identity(input);
  const { specs } = input as Preset;
  const defaults = byCategory.get(info.category)!.defaults;
  if (
    !specs ||
    typeof specs !== "object" ||
    Array.isArray(specs) ||
    Object.keys(specs).some((k) => !Object.hasOwn(defaults, k))
  )
    throw Error("ช่องสเปกไม่ตรงกับประเภท|Unexpected spec fields");
  const values = { ...specs };
  if (info.category === "vision" && !Object.hasOwn(values, "lens"))
    values.lens = defaults.lens;
  for (const key of Object.keys(defaults))
    if (!validNumber(key, values[key]))
      throw Error("ตรวจสอบค่า " + key + "|Check value for " + key);
  return { ...info, specs: values };
}
export const keyOf = (p: Identity) =>
  JSON.stringify([p.category, p.brand.toLowerCase(), p.model.toLowerCase()]);
export function fromPart(p: Part, asTool = false): Preset {
  const s = schemas.find((x) => x.k === (asTool ? -1 : p.k))!;
  const previous = asTool ? p.toolCatalog : p.catalog;
  const specs = { ...s.defaults };
  for (const [group, defaults] of Object.entries(s.groups))
    for (const key of Object.keys(defaults)) {
      const values = p[group as Group] as Record<string, unknown> | undefined;
      if (typeof values?.[key] === "number") specs[key] = values[key];
    }
  if (p.k === 7) specs.mode = profileMode(p);
  return {
    category: s.category,
    brand: (!asTool && p.setup?.brand) || previous?.brand || "",
    model: (!asTool && p.setup?.model) || previous?.model || p.name,
    datasheet: previous?.datasheet ?? "",
    reference: previous?.reference ?? false,
    specs,
  };
}
export function compatible(v: Preset, p?: Part) {
  const k = byCategory.get(v.category)!.k;
  return !!p && (k === -1 ? isRobot(p.k) : p.k === k);
}
export function withPreset(p: Part, v: Preset, host?: Part): Part {
  if (!compatible(v, p)) throw Error("ประเภทไม่ตรงกัน|Incompatible category");
  const { specs, ...info } = validate(v);
  const s = byCategory.get(info.category)!;
  const next: Part = {
    ...p,
    ...(s.k === -1 ? { toolCatalog: info } : { catalog: info }),
  };
  if (s.k === 7) {
    const patch = profilePatch(p, specs as Drive, host);
    if (!patch) throw Error("CAD profile conflict");
    return { ...next, ...patch };
  }
  for (const [group, defaults] of Object.entries(s.groups)) {
    const g = group as Group;
    const values = Object.fromEntries(
      Object.keys(defaults).map((k) => [k, specs[k]]),
    );
    Object.assign(next, { [g]: { ...p[g], ...values } });
  }
  if (isRobot(s.k)) {
    next.setup = { ...next.setup, brand: v.brand, model: v.model };
    next.toolCatalog = undefined;
  }
  return next;
}

const patterns: Record<string, string> = {
  bore: "bore(?:\\s+(?:size|diameter))?|รูใน|ขนาดกระบอก(?:สูบ)?|เส้นผ่านศูนย์กลาง(?:ลูกสูบ)?|[ø⌀φ]",
  stroke: "stroke(?:\\s+length)?|ระยะชัก|ระยะเลื่อน",
  bar: "pressure|แรงดัน(?:ลม)?|ความดัน",
  speed: "speed|velocity|ความเร็ว(?:สูงสุด)?",
  acc: "acceleration|accel|อัตราเร่ง",
  accel: "acceleration|accel|อัตราเร่ง",
  dec: "deceleration|decel|อัตราหน่วง",
  flow: "flow|อัตราไหล",
  reach: "reach|ระยะแขน",
  width: "width|กว้าง",
  height: "height|สูง",
  length: "length|ยาว",
  range: "sensing distance|range|ระยะตรวจจับ",
  stations: "stations?|สถานี",
  angle: "angle|มุม",
  index: "index time|เวลาต่อครั้ง",
  tcp: "tcp",
  grip: "grip time|เวลาจับ",
  jSpeed: "angular speed|ความเร็วเชิงมุม",
};

const qty =
  "(mm/s[²2]|m/s[²2]|mm/min|mm/s|m/s|mm|cm|m(?![a-z])|mpa|kpa|bar|ms|s(?![a-z])|%|°/s|°)";
export function extract(text: string, category: string) {
  const results: Record<string, number> = {};
  const cleaned = text
    .slice(0, 12000)
    .replace(/มม\./g, "mm")
    .replace(/บาร์/g, "bar")
    .replace(/\b0,(\d+)/g, "0.$1")
    .replace(/(\d),(?=\d{3}\b)/g, "$1")
    .replace(/(\d),(\d)/g, "$1.$2")
    .replace(/\/sec\b/gi, "/s")
    .replace(/\^2/g, "²");
  for (const key of Object.keys(byCategory.get(category)!.defaults)) {
    if (!patterns[key] || enums[key]) continue;
    const regexp = new RegExp(
      "(?<![a-z])(?:" +
        patterns[key] +
        ")\\s*(?:\\(max\\.?\\)|max\\.?)?[\\s:=.\\[(]*" +
        qty +
        "?[\\s\\]):=ø⌀φ]*(\\d+(?:\\.\\d+)?)\\s*" +
        qty +
        "?",
      "i",
    );
    const m = regexp.exec(cleaned);
    if (!m) continue;
    const rest = cleaned.slice(m.index + m[0].length);
    // Never infer the upper bound of a range or treat an unsupported unit as the default.
    if (
      /^\s*(?:[-~–—/]|to\b)\s*\d/i.test(rest) ||
      /^\s*(?:psi|pa|kgf?|inches|inch|in\b|ft\b|rpm|cm\/s|["″])/i.test(rest)
    )
      continue;
    const u = (m[3] || m[1] || unit(key)).toLowerCase().replace("²", "2");
    const normal = unit(key).toLowerCase().replace("²", "2");
    const factors: Record<string, number> = {
      "bar:mpa": 10,
      "bar:kpa": 0.01,
      "mm:m": 1000,
      "mm:cm": 10,
      "mm/s:m/s": 1000,
      "mm/s:mm/min": 1 / 60,
      "mm/s2:m/s2": 1000,
      "s:ms": 0.001,
    };
    const n = +(
      Number(m[2]) * (u === normal ? 1 : factors[normal + ":" + u])
    ).toFixed(6);
    if (validNumber(key, n)) results[key] = n;
  }
  return results;
}
