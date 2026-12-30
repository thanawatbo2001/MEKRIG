import { brand } from "./brand";
import { schemas, keyOf, validate, type Preset, type Tr } from "./catalog";
const meta = ["category", "brand", "model", "datasheet", "reference"];
const columns = [
  ...meta,
  ...new Set(schemas.flatMap((x) => Object.keys(x.defaults))),
];
export const storageKey = "machinesim.catalog.v1";
export function encodeJSON(rows: Preset[]) {
  return JSON.stringify({ version: 1, presets: rows }, null, 2);
}
// Prefix spreadsheet formulas and preserve a literal leading apostrophe on round-trip.
function cell(value: string | number | boolean | undefined) {
  let s = String(value ?? "");
  if (/^[=+\-@']/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s;
}
export function encodeCSV(rows: Preset[]) {
  return (
    "\uFEFF" +
    [
      columns.join(","),
      ...rows.map((p) => {
        const fields: Record<string, string | number | boolean> = {
          ...p.specs,
          brand: p.brand,
          model: p.model,
          category: p.category,
          datasheet: p.datasheet,
          reference: p.reference,
        };
        return columns.map((key) => cell(fields[key])).join(",");
      }),
    ].join("\r\n")
  );
}
function csvRows(text: string) {
  const rows: string[][] = [];
  let row: string[] = [],
    raw = "",
    quoted = false,
    endQuote = false;
  function invalid(): never {
    throw Error("รูปแบบ CSV ไม่ถูกต้อง|Malformed CSV");
  }
  for (let i = 0; i <= text.length; i++) {
    const c = text[i] ?? "\n";
    if (quoted) {
      if (c !== '"') raw += c;
      else if (text[i + 1] === '"') {
        raw += '"';
        i++;
      } else {
        quoted = false;
        endQuote = true;
      }
    } else if (c === "," || c === "\n" || c === "\r") {
      row.push(raw.trim().replace(/^'(?=[=+\-@'])/, ""));
      raw = "";
      endQuote = false;
      if (row.length > columns.length) invalid();
      if (c !== ",") {
        if (row.some(Boolean)) rows.push(row);
        row = [];
        if (c === "\r" && text[i + 1] === "\n") i++;
      }
    } else if (endQuote) invalid();
    else if (c === '"') {
      if (raw) invalid();
      quoted = true;
    } else raw += c;
  }
  if (quoted) invalid();
  return rows;
}
export function decodeCatalog(raw: string, csv: boolean, tr: Tr): Preset[] {
  const text = raw.replace(/^\uFEFF/, "");
  let records: unknown[];
  if (csv) {
    const [head, ...rows] = csvRows(text);
    if (
      !head ||
      head.some((h) => !columns.includes(h)) ||
      new Set(head).size !== head.length ||
      meta.slice(0, 3).some((h) => !head.includes(h))
    )
      throw Error(
        tr(
          "ตรวจสอบชื่อคอลัมน์ CSV โดยใช้ไฟล์ส่งออกเป็นตัวอย่าง|Check CSV headers against an exported file",
        ),
      );
    records = rows.map((r, i) => {
      const fields = Object.fromEntries(head.map((h, j) => [h, r[j] ?? ""]));
      if (
        r.length > head.length ||
        !/^(true|false|0|1|)$/i.test(fields.reference ?? "")
      )
        throw Error(tr("ข้อมูลผิดที่แถว |Invalid row ") + (i + 2));
      const specs: Record<string, number> = {};
      for (const key of head)
        if (!meta.includes(key) && fields[key] !== "")
          specs[key] = Number(fields[key]);
      return {
        category: fields.category,
        brand: fields.brand,
        model: fields.model,
        datasheet: fields.datasheet,
        reference: /^(true|1)$/i.test(fields.reference),
        specs,
      };
    });
  } else {
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      throw Error(tr("อ่าน JSON ไม่ได้|Invalid JSON"));
    }
    records = Array.isArray(data)
      ? data
      : data?.version === 1
        ? data.presets
        : null;
  }
  if (!Array.isArray(records) || !records.length || records.length > 5000)
    throw Error(tr("กรุณาใช้แค็ตตาล็อก 1–5,000 รายการ|Expected 1–5,000 presets"));
  const seen = new Set<string>();
  return records.map((r, i) => {
    try {
      const v = validate(r);
      if (seen.has(keyOf(v))) throw Error("รุ่นซ้ำในไฟล์|Duplicate model in file");
      seen.add(keyOf(v));
      return v;
    } catch (e) {
      throw Error(
        tr("รายการที่ |Record ") + (i + 1) + " · " + tr((e as Error).message),
      );
    }
  });
}
export function mergeCatalog(
  current: Preset[],
  incoming: Preset[],
  replace: boolean,
) {
  const merged = new Map(current.map((p) => [keyOf(p), p]));
  for (const p of incoming)
    if (replace || !merged.has(keyOf(p))) merged.set(keyOf(p), p);
  return [...merged.values()];
}
export function downloadCatalog(rows: Preset[], csv: boolean) {
  const blob = new Blob([csv ? encodeCSV(rows) : encodeJSON(rows)], {
    type: csv ? "text/csv;charset=utf-8" : "application/json",
  });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = brand + "-Catalog." + (csv ? "csv" : "json");
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
