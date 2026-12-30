import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Gauge, Trash2, X } from "lucide-react";
import type { Part } from "./model";
import type { Block } from "./motion";
import {
  consumption,
  emptyMachine,
  toKW,
  readUtilities,
  type Load,
  type Machine,
  type Unit,
  type Utilities,
} from "./utilities";
import "./utility.css";
export type UtilityOptions = {
  settings: Utilities;
  selected: number;
  apply: (s: Utilities) => void;
};
type Props = UtilityOptions & {
  parts: Part[];
  blocks: Block[];
  seconds: number;
  tr: (s: string) => string;
  name: (p: Part) => string;
  readOnly: boolean;
};
const fmt = (n: number) =>
  n > 0 && n < 0.001 ? "<0.001" : Number(n.toFixed(3)).toLocaleString("en-US");
type Totals = ReturnType<typeof consumption>;
function Numbers({ t }: { t: Totals }) {
  return (
    <>
      {[
        ["NL/min", fmt(t.air) + (t.unknownRod ? "*" : "")],
        ["kW", fmt(t.kw) + (t.missingPower ? "*" : "")],
        ["HP", fmt(t.hp)],
      ].map(([unit, val]) => (
        <div key={unit}>
          <small>{unit}</small>
          <strong>{val}</strong>
        </div>
      ))}
    </>
  );
}
export function UtilityPanel(props: Props) {
  const { settings, parts, blocks, seconds, tr } = props;
  const totals = useMemo(
    () => consumption(parts, settings, blocks, seconds),
    [parts, settings, blocks, seconds],
  );
  const [open, set] = useState(false);
  return (
    <>
      <button
        className="utilityKpi"
        aria-label="Utilities"
        title={tr(
          "ลม · ไฟฟ้าขาเข้า · แรงม้าเพลา|Air · Input power · Shaft horsepower",
        )}
        onClick={() => set(true)}
      >
        <Gauge />
        <Numbers t={totals} />
      </button>
      {open &&
        createPortal(
          <Editor {...props} close={() => set(false)} />,
          document.body,
        )}
    </>
  );
}
function Editor({
  settings,
  parts,
  blocks,
  seconds,
  tr,
  name,
  selected,
  readOnly,
  apply,
  close,
}: Props & { close: () => void }) {
  const [draft, set] = useState(settings);
  const [id, choose] = useState(
    parts.some((p) => p.id === selected) ? selected : 0,
  );
  const part = parts.find((p) => p.id === id);
  const m = draft[id] ?? emptyMachine();
  const totals = consumption(parts, draft, blocks, seconds);
  const sub = consumption(part ? [part] : [], { [id]: m }, blocks, seconds);
  const patch = (v: Partial<Machine>) =>
    set({ ...draft, [id]: { ...m, ...v } });
  const update = (index: number, v: Partial<Load>) =>
    patch({ loads: m.loads.map((l, i) => (i === index ? { ...l, ...v } : l)) });
  const [invalid, error] = useState(false);
  const num = (
    label: string,
    value: number | undefined,
    onChange: (n: number | undefined) => void,
    max = 1e9,
    min = 0,
    step = "any",
  ) => (
    <label>
      {label}
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        required={value !== undefined}
        value={value ?? ""}
        onChange={(e) =>
          onChange(e.target.value === "" ? undefined : e.target.valueAsNumber)
        }
      />
    </label>
  );
  const kinds = {
    motor: tr("มอเตอร์|Motor"),
    electric: tr("โหลดไฟฟ้า|Electrical load"),
    air: tr("ลม|Air"),
  };
  const warnRod =
    part?.k === 1 && m.mode === "detail" && m.automatic && m.rod >= part.d.bore;
  return (
    <dialog
      className="utilityDialog"
      ref={(el) => {
        if (el && !el.open) el.showModal();
      }}
      onCancel={close}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (readOnly) return;
          try {
            readUtilities(draft, new Map(parts.map((p) => [p.id, p])));
          } catch {
            error(true);
            return;
          }
          apply(draft);
          close();
        }}
      >
        <div className="uTitle">
          <h2>Utilities</h2>
          <button type="button" aria-label={tr("ปิด|Close")} onClick={close}>
            <X />
          </button>
        </div>
        <div className="uTotals">
          <b>{tr("ทั้งโครงการ|Project total")}</b>
          <Numbers t={totals} />
          <div>
            <small>NL/{tr("รอบ|cycle")}</small>
            <strong>
              {totals.cycle === undefined ? "—" : fmt(totals.cycle)}
            </strong>
          </div>
          <div>
            <small>Nm³/h</small>
            <strong>{fmt(totals.air * 0.06)}</strong>
          </div>
        </div>
        {totals.missingPower && (
          <p className="uWarn">
            {tr(
              "* kW ยังไม่รวมมอเตอร์ที่ไม่ได้ระบุประสิทธิภาพ|* kW excludes motors with no efficiency specified",
            )}
          </p>
        )}
        {totals.unknownRod && (
          <p className="uWarn">
            {tr(
              "* ลมขากลับคิดเต็มพื้นที่เมื่อไม่ทราบขนาดก้านหรือขนาดไม่ถูกต้อง|* Full bore used on return for missing or invalid rods",
            )}
          </p>
        )}
        <div className="uBody">
          <label>
            {tr("เลือกเครื่องหรือพาร์ท|Machine or part")}
            <select value={id} onChange={(e) => choose(+e.target.value)}>
              <option value="0">
                {tr("อุปกรณ์เพิ่มเติม (ไม่มีโมเดล)|Extra equipment (no model)")}
              </option>
              {parts.map((p) => (
                <option key={p.id} value={p.id}>
                  #{p.id} · {name(p)} {draft[p.id] ? " •" : ""}
                </option>
              ))}
            </select>
          </label>
          <fieldset disabled={readOnly} key={id}>
            <div className="uLine">
              <label>
                <input
                  type="checkbox"
                  checked={m.enabled}
                  onChange={() => patch({ enabled: !m.enabled })}
                />
                {tr("นับรวม|Include")}
              </label>
              <select
                aria-label={tr("วิธีคำนวณ|Calculation mode")}
                value={m.mode}
                onChange={(e) =>
                  patch({
                    mode: e.target.value === "summary" ? "summary" : "detail",
                  })
                }
              >
                <option value="detail">{tr("แยกรายการ|Detailed")}</option>
                <option value="summary">{tr("กรอกยอดรวม|Summary")}</option>
              </select>
              <div>
                {fmt(sub.air)} NL/min · {fmt(sub.kw)} kW · {fmt(sub.hp)} HP
              </div>
            </div>
            {m.mode === "summary" ? (
              <>
                <p>
                  {tr(
                    "ยอดนี้แทนรายการและลมอัตโนมัติของพาร์ทนี้เท่านั้น พาร์ทอื่นและอุปกรณ์เพิ่มเติมยังนับแยก|Replaces this part’s entries and automatic air only. Other parts and extras still count.",
                  )}
                </p>
                <div className="uLine">
                  {(["kw", "hp", "air"] as const).map((k, i) => (
                    <div key={k}>
                      {num(
                        [
                          tr("ไฟขาเข้า|Input") + " (kW)",
                          tr("กำลังเพลา|Shaft") + " (HP)",
                          "NL/min",
                        ][i],
                        m.summary[k],
                        (v) =>
                          patch({ summary: { ...m.summary, [k]: v ?? 0 } }),
                      )}
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <>
                {part?.k === 1 && (
                  <div className="uLine">
                    <label>
                      <input
                        type="checkbox"
                        checked={m.automatic}
                        onChange={() => patch({ automatic: !m.automatic })}
                      />
                      {tr("คำนวณลมตามรอบ|Automatic cycle air")}
                    </label>
                    {m.automatic &&
                      num(
                        tr("ก้านสูบ mm (0 = ไม่ทราบ)|Rod mm (0 = unknown)"),
                        m.rod,
                        (v) => patch({ rod: v ?? 0 }),
                        part.d.bore,
                      )}
                    <div>
                      Ø{part.d.bore} × {part.d.stroke} mm · {part.d.bar} bar(g)
                    </div>
                    {warnRod && (
                      <p className="uWarn">
                        {tr("ก้านต้องเล็กกว่ารูใน|Rod must be smaller than bore")}
                      </p>
                    )}
                  </div>
                )}
                {m.loads.map((l, i) => (
                  <div key={i} className="uLoad">
                    <input
                      type="checkbox"
                      aria-label={tr("นับรายการ|Include item")}
                      checked={l.enabled}
                      onChange={() => update(i, { enabled: !l.enabled })}
                    />
                    <label>
                      {kinds[l.kind]}
                      <input
                        type="text"
                        placeholder={tr("ชื่ออุปกรณ์|Equipment name")}
                        value={l.name}
                        onChange={(e) => update(i, { name: e.target.value })}
                      />
                    </label>
                    {num(
                      tr("จำนวน|Qty"),
                      l.qty,
                      (n) => update(i, { qty: n ?? 0 }),
                      1e6,
                      1,
                      "1",
                    )}
                    {num(
                      l.kind === "air"
                        ? "NL/min"
                        : l.kind === "motor"
                          ? tr("เพลา/ตัว|Shaft/unit")
                          : tr("ขาเข้า/ตัว|Input/unit"),
                      l.value,
                      (n) => update(i, { value: n ?? 0 }),
                    )}
                    {l.kind !== "air" && (
                      <label>
                        {tr("หน่วย|Unit")}
                        <select
                          value={l.unit}
                          onChange={(e) => {
                            const unit = e.target.value as Unit;
                            update(i, {
                              unit,
                              value: +(
                                (l.value * toKW[l.unit]) /
                                toKW[unit]
                              ).toPrecision(12),
                            });
                          }}
                        >
                          {(l.kind === "motor"
                            ? Object.keys(toKW)
                            : ["W", "kW"]
                          ).map((u) => (
                            <option key={u}>{u}</option>
                          ))}
                        </select>
                      </label>
                    )}
                    {l.kind === "motor" &&
                      num(
                        tr("ประสิทธิภาพ %|Efficiency %"),
                        l.efficiency,
                        (n) => update(i, { efficiency: n }),
                        100,
                        0.01,
                      )}
                    <button
                      type="button"
                      aria-label={tr("ลบรายการ|Remove item")}
                      onClick={() =>
                        patch({ loads: m.loads.filter((_, j) => j !== i) })
                      }
                    >
                      <Trash2 />
                    </button>
                  </div>
                ))}
                <div className="uAdd">
                  {(["motor", "electric", "air"] as const).map((kind) => (
                    <button
                      key={kind}
                      type="button"
                      onClick={() =>
                        patch({
                          loads: [
                            ...m.loads,
                            {
                              kind,
                              name: "",
                              qty: 1,
                              value: 0,
                              enabled: true,
                              unit: kind === "electric" ? "W" : "kW",
                            },
                          ],
                        })
                      }
                    >
                      + {kinds[kind]}
                    </button>
                  ))}
                </div>
                <p>
                  {tr(
                    "เลือกหน่วยก่อนกรอกสเปกต่อเครื่อง เปลี่ยนหน่วยแล้วค่าจะแปลงตาม • kW มอเตอร์ = กำลังเพลา ÷ ประสิทธิภาพ หากกรอกไฟขาเข้าแยกให้เว้นประสิทธิภาพว่าง|Choose the unit before entering ratings. Switching units converts values. Motor input = shaft power ÷ efficiency. Leave efficiency blank for separately entered input.",
                  )}
                </p>
              </>
            )}
          </fieldset>
          <p>
            {tr(
              "รวมเฉพาะข้อมูลที่กำหนด ไม่เดาสเปกจาก STEP • ลมประมาณจากระยะเคลื่อนจริงที่ 20°C อ้างอิง 0°C และ 1.01325 bar ไม่รวมการรั่ว|Specified loads only. STEP ratings are not inferred. Air uses actual travel at 20°C, normalized to 0°C and 1.01325 bar, excluding leaks.",
            )}
          </p>
        </div>
        <div className="uActions">
          {invalid && (
            <div className="uWarn">
              {tr("ตรวจค่าของทุกรายการ|Check all entries")}
            </div>
          )}
          <button type="button" onClick={close}>
            {tr(readOnly ? "ปิด|Close" : "ยกเลิก|Cancel")}
          </button>
          {!readOnly && (
            <button className="active" type="submit" disabled={warnRod}>
              {tr("บันทึก|Apply")}
            </button>
          )}
        </div>
      </form>
    </dialog>
  );
}
