import { fieldLabel, visibleField } from "./parameters";
import { enums, fromPart, names, schemas, unit, type Tr } from "./catalog";
import type { Part } from "./model";
import type { Asset } from "./cad";

export function buildBom(parts: Part[], tr: Tr, includeWorkpieces = false) {
  const headers = [
    "ประเภท|Type",
    "ยี่ห้อ|Brand",
    "รุ่น|Model",
    "สเปก|Specifications",
    "จำนวน|Qty",
    "ชื่อในฉาก|Scene names",
  ].map(tr);
  const groups = new Map<
    string,
    { fields: string[]; count: number; labels: Set<string> }
  >();
  // Local references keep CAD bytes out of both the table and CSV.
  const files = new Map<string, number>();
  function source(asset: Asset, units = "mm", piece?: number) {
    if (!files.has(asset.data)) files.set(asset.data, files.size + 1);
    return (
      asset.kind.toUpperCase() +
      " #" +
      files.get(asset.data) +
      (piece == null ? "" : "." + (piece + 1)) +
      " (" +
      units +
      ")"
    );
  }
  function add(p: Part, tool = false) {
    const k = tool ? -1 : p.k;
    const schema = schemas.find((s) => s.k === k)!;
    const info = tool ? p.toolCatalog : p.catalog;
    const brand = ((!tool && p.setup?.brand) || info?.brand || "").trim();
    const model = ((!tool && p.setup?.model) || info?.model || "").trim();
    const specs = tool ? fromPart(p, true).specs : { ...schema.groups.d };
    // Catalog dimensions exclude transient travel and sensor state.
    if (!tool)
      for (const key of Object.keys(specs)) specs[key] = p.d[key] ?? specs[key];
    const details = Object.entries(specs)
      .filter(([key]) => visibleField(k, specs, key))
      .map(([key, value]) => {
        const option = enums[key]?.[value];
        return (
          tr(fieldLabel(k, specs, key, names[key] ?? key)) +
          " " +
          (option ? tr(option) : (value + " " + unit(key)).trim())
        );
      });
    if (!tool) {
      if (p.asset) details.push(source(p.asset, p.unit, p.piece));
      if (p.housing)
        details.push(
          tr("ตัวเรือน|Housing") + " " + source(p.housing.asset, p.housing.unit),
        );
      if (p.size.some((n) => n !== 1))
        details.push(tr("สเกล|Scale") + " " + p.size.join(" × "));
    }
    const key = JSON.stringify([
      k,
      brand.toLowerCase(),
      model.toLowerCase(),
      details,
    ]);
    const group = groups.get(key) ?? {
      fields: [tr(schema.label), brand, model, details.join(" · ")],
      count: 0,
      labels: new Set<string>(),
    };
    group.count++;
    group.labels.add(p.name.trim() || "#" + p.id);
    groups.set(key, group);
  }
  for (const part of parts) {
    if (part.k === 6 && !includeWorkpieces) continue;
    add(part);
    if (part.toolCatalog) add(part, true);
  }
  const rows = Array.from(groups.values(), (g) => [
    ...g.fields,
    String(g.count),
    [...g.labels].join(", "),
  ]);
  return {
    headers,
    rows,
    total: Array.from(groups.values()).reduce((n, g) => n + g.count, 0),
  };
}

export function bomCsv({ headers, rows }: ReturnType<typeof buildBom>) {
  function cell(s: string) {
    const safe = /^[\s\x00-\x1f]*[=+@\-']|^[\t\r\n]/.test(s) ? "'" + s : s;
    return /[",\r\n]/.test(safe)
      ? '"' + safe.replaceAll('"', '""') + '"'
      : safe;
  }
  return (
    "\uFEFF" +
    [headers, ...rows].map((row) => row.map(cell).join(",")).join("\r\n") +
    "\r\n"
  );
}
