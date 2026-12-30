import { brand } from "./brand";
import { useState } from "react";
import { FileDown, X } from "lucide-react";
import type { Part } from "./model";
import type { Tr } from "./catalog";
import { buildBom, bomCsv } from "./bom";
import "./bom.css";

export function BomDialog({
  parts,
  title,
  tr,
  close,
}: {
  parts: Part[];
  title: string;
  tr: Tr;
  close: () => void;
}) {
  const [include, setInclude] = useState(false);
  const bom = buildBom(parts, tr, include);
  function download() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([bomCsv(bom)], { type: "text/csv;charset=utf-8" }),
    );
    a.download = (title || brand) + "-BOM.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  return (
    <dialog
      className="bomDialog"
      aria-labelledby="bomTitle"
      ref={(el) => {
        if (el && !el.open) el.showModal();
      }}
      onCancel={close}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div className="bomBar">
        <h2 id="bomTitle">BOM · {tr("รายการอุปกรณ์|Bill of materials")}</h2>
        <button aria-label={tr("ปิด|Close")} onClick={close}>
          <X />
        </button>
      </div>
      <div className="bomBar">
        <strong>
          {bom.rows.length} {tr("รายการ|lines")} · {bom.total} {tr("ชิ้น|units")}
        </strong>
        <label>
          <input
            type="checkbox"
            checked={include}
            onChange={(e) => setInclude(e.target.checked)}
          />
          {tr("รวมชิ้นงาน|Include workpieces")}
        </label>
      </div>
      <div className="bomScroll">
        {bom.rows.length ? (
          <table>
            <thead>
              <tr>
                {bom.headers.map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {bom.rows.map((row, i) => (
                <tr key={i}>
                  {row.map((cell, j) => (
                    <td key={j}>{cell || "—"}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p>{tr("ไม่มีอุปกรณ์ในรายการ|No items to list")}</p>
        )}
      </div>
      <div className="bomBar">
        <small>
          {tr(
            "นับพาร์ทในฉากรวมที่ซ่อนอยู่ และหัวจับจากแค็ตตาล็อก|Includes hidden parts and catalog grippers",
          )}
        </small>
        <button className="bomExport" disabled={!bom.total} onClick={download}>
          <FileDown />
          {tr("ส่งออก CSV|Export CSV")}
        </button>
      </div>
    </dialog>
  );
}
