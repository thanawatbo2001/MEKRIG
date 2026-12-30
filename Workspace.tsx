import { useRef, useState } from "react";
import { RING_LIGHT, COAX_LIGHT } from "./visionLogic";
import atlas from "./library-c.webp";
import { library, type Part } from "./model";
import { inverse, forward, home, valid } from "./robot";
import * as T from "three";
type Tr = (s: string) => string;
// Indexed by library k. Imported CAD is not a library item.
const synonyms = [
  "อลูมิเนียม โปรไฟล์ aluminium extrusion t-slot",
  "ลูกสูบ นิวเมติก pneumatic piston",
  "สไลด์ เซอร์โว linear actuator axis",
  "เบลท์ ลำเลียง belt",
  "จานหมุน อินเด็กซ์ rotary turntable",
  "เซ็นเซอร์ พร็อกซิมิตี้ proximity photoelectric",
  "กล่อง box cylinder part",
  "",
  "ชาม ป้อนสั่น vibratory",
  "รางสั่น รางตรง vibratory",
  "หยิบ วาง pick place robot",
  "สคาร่า 4 axis",
  "หกแกน 6 แกน articulated",
  "เดลต้า parallel",
  "แกนฉาก gantry xyz",
  "ถาด tray pallet",
  "วิชั่น เลนส์ cctv telecentric",
  "ไฟวงแหวน ringlight",
  "ไฟร่วมแกน coaxial",
];
const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/[-·•/|&]/g, " ")
    .trim();
export function Library({ tr, add }: { tr: Tr; add: (n: number) => void }) {
  const [query, set] = useState("");
  const groups = [
    "โครงสร้างและชิ้นงาน|Structure & parts",
    "ชุดขับและเซนเซอร์|Drives & sensing",
    "ไฟตรวจสอบ|Vision lighting",
    "ระบบป้อน|Feeders",
    "หุ่นยนต์|Robots",
  ];
  const notes = [
    "2020 / 4040",
    "Bore · Stroke",
    "XYZ · Move",
    "Run · mm/s",
    "Station · Index",
    "ON / OFF",
    "Box / Cylinder",
    "",
    "CW / CCW",
    "Stopper",
    "XYZR",
    "4 axes",
    "J1 – J6",
    "Parallel",
    "XYZR",
    "Place",
    "Vision · WD / FOV",
    "Vision · Ø76 mm",
    "Vision · 72 × 72 mm",
  ];
  const search = useRef<HTMLInputElement>(null);
  const words = normalize(query).split(/\s+/);
  const matches = [
    [0, 6, 15],
    [1, 2, 3, 4, 5, 16],
    [RING_LIGHT, COAX_LIGHT],
    [8, 9],
    [10, 11, 12, 13, 14],
  ].map((list) =>
    list.filter((k) => {
      const text = normalize([library[k][0], notes[k], synonyms[k]].join(" "));
      return words.every((word) => text.includes(word));
    }),
  );
  const count = matches.flat().length;
  return (
    <>
      <input
        ref={search}
        type="search"
        aria-label={tr("ค้นหาชิ้นส่วน|Search parts")}
        placeholder={tr("ค้นหาชิ้นส่วน|Search parts")}
        value={query}
        onChange={(e) => set(e.target.value)}
      />
      {query.trim() && (
        <div role="status" className="partResults">
          {count ? (
            <>
              {tr("พบ|Results")} · {count}
            </>
          ) : (
            <>
              <strong>{tr("ไม่พบชิ้นส่วน|No parts found")}</strong>
              <p>{tr("ลองค้นหา “สายพาน” หรือ “belt”|Try “belt” or “sensor”")}</p>
              <button
                onClick={() => {
                  set("");
                  search.current?.focus();
                }}
              >
                {tr("ล้างคำค้น|Clear search")}
              </button>
            </>
          )}
        </div>
      )}
      {matches.map((rows, i) => {
        return rows.length ? (
          <details key={i + query} open className="category">
            <summary>{tr(groups[i])}</summary>
            {rows.map((k) => {
              const title = tr(library[k][0]);
              return (
                <button
                  key={k}
                  className="part"
                  aria-label={title}
                  title={tr("เพิ่ม|Add") + " " + title + " · " + notes[k]}
                  onClick={() => add(k)}
                >
                  <Preview k={k} />
                  <div>
                    {title}
                    <small>{notes[k]}</small>
                  </div>
                  <span className="ml-auto">＋</span>
                </button>
              );
            })}
          </details>
        ) : null;
      })}
    </>
  );
}
export function Diagnostics({
  parts,
  tr,
  name,
}: {
  parts: Part[];
  tr: Tr;
  name: (p: Part) => string;
}) {
  const warnings: string[] = [];
  for (const r of parts.filter((a) => a.k >= 10 && a.k <= 14)) {
    try {
      const tip = r.tool ?? forward(r).pos;
      if (r.tool ? !inverse(r, r.tool) : !valid(r, home(r)))
        warnings.push(name(r) + " · " + tr("เกินระยะเอื้อม|Out of reach"));
      if (r.parent) continue;
      const tcp = new T.Vector3(...tip)
        .applyEuler(new T.Euler(...r.rot))
        .add(new T.Vector3(...r.pos));
      for (const a of parts.filter(
        (a) => !a.parent && [0, 3, 4, 9, 15].includes(a.k),
      )) {
        const local = tcp
          .clone()
          .sub(new T.Vector3(...a.pos))
          .applyEuler(
            new T.Euler().setFromQuaternion(
              new T.Quaternion().setFromEuler(new T.Euler(...a.rot)).invert(),
            ),
          );
        if (
          local.y >= 0 &&
          local.y < (a.d.height ?? a.d.profile ?? (a.k === 4 ? 80 : 60)) &&
          Math.abs(local.x) < (a.d.length ?? 270) / 2 &&
          Math.abs(local.z) < (a.d.width ?? a.d.profile ?? 270) / 2
        )
          warnings.push("TCP × " + name(a));
      }
    } catch {
      warnings.push(name(r) + " · Limit");
    }
  }
  return warnings.length ? (
    <div className="diag">{warnings.join(" · ")}</div>
  ) : null;
}

// Three columns, six rows in library order, skipping imported CAD (k=7).
function Preview({ k }: { k: number }) {
  const index = k < 7 ? k : k - 1;
  return (
    <i
      aria-hidden
      className="libraryPreview"
      style={{
        backgroundImage: "url(" + atlas + ")",
        backgroundPosition:
          (index % 3) * 50 + "% " + Math.floor(index / 3) * 20 + "%",
      }}
    />
  );
}
