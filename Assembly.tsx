import { isMounted } from "./lightMount";
import React, { useState } from "react";
import { Line } from "@react-three/drei";
import * as T from "three";
import {
  blank,
  keys,
  types,
  solve,
  count,
  type Mate,
  type Ref,
  type Kind,
} from "./mates";
import { hit, preset } from "./pick";
import type { Part } from "./model";
import type { ThreeEvent } from "@react-three/fiber";
type Pick = Ref & { highlight?: number[] };
const colors = ["#1463ff", "#05b879", "#ee8500", "#9649ea"];
export function Mark({
  f,
  index,
  dark,
}: {
  f: Pick;
  index: number;
  dark: boolean;
}) {
  const color = dark
      ? ["#4ad4ff", "#58fab2", "#ffb952", "#d6a0ff"][index]
      : colors[index],
    u = new T.Vector3(...f.n),
    p = new T.Vector3(...f.p);
  return (
    <group>
      {f.highlight && (
        <mesh raycast={() => {}} renderOrder={5}>
          <bufferGeometry>
            <bufferAttribute
              attach="attributes-position"
              args={[new Float32Array(f.highlight), 3]}
            />
          </bufferGeometry>
          <meshBasicMaterial
            color={color}
            transparent
            opacity={0.58}
            depthWrite={false}
            depthTest={false}
            side={T.DoubleSide}
          />
        </mesh>
      )}
      <Line
        raycast={() => {}}
        points={[
          p.clone().addScaledVector(u, -25),
          p.clone().addScaledVector(u, 65),
        ]}
        color={color}
        lineWidth={3}
        depthTest={false}
        transparent
        renderOrder={6}
      />
      <mesh position={p} raycast={() => {}} renderOrder={7}>
        <sphereGeometry args={[6, 16, 12]} />
        <meshBasicMaterial color={color} depthTest={false} transparent />
      </mesh>
    </group>
  );
}
export function useAssembly(
  parts: Part[],
  p: Part | undefined,
  refs: Map<number, T.Group>,
  save: (a: Part[]) => void,
  tr: (s: string) => string,
  name: (p: Part) => string,
  fail: (s: string) => void,
) {
  const [draft, set] = useState<Mate>(),
    [at, slot] = useState(0),
    [mode, pick] = useState("Face"),
    [edit, index] = useState(-1),
    [preview, show] = useState(true);
  const conflict = tr(
    "Mate ขัดกัน วนกลับ หรือข้อมูลไม่ครบ ลองกลับทิศหรือเปลี่ยนจุดอ้างอิง|Conflicting, cyclic or invalid mates. Check references and alignment.",
  );
  const names = (id: number) => {
    const a = parts.find((b) => b.id === id);
    return a ? name(a) : "—";
  };
  const start = (m = blank(), i = -1) => {
    set(m);
    slot(0);
    index(i);
    show(true);
    fail("");
  };
  function startSelected(a?: Part, b?: Part) {
    const m = blank();
    if ((a && !refs.has(a.id)) || (b && !refs.has(b.id))) {
      fail(
        tr(
          "รอให้โมเดลโหลดเสร็จแล้วลองอีกครั้ง|Wait for the model to load and try again",
        ),
      );
      return false;
    }
    if (a) m.a = preset(a.id, refs.get(a.id)!, "-Y");
    if (b) m.b = preset(b.id, refs.get(b.id)!, "+Y");
    start(m);
    pick("Face");
    slot(a && !b ? 1 : 0);
    // Suggested faces are editable. Do not move either part on menu open.
    show(false);
    return true;
  }
  const close = () => {
    set(undefined);
    fail("");
  };
  const modify = (data: Partial<Mate>) => set({ ...draft!, ...data });
  function choose(f: Pick) {
    if (!draft) return;
    const part = parts.find((a) => a.id === f.id);
    if (at === 0 && part && isMounted(part)) {
      fail(
        tr(
          "ถอดไฟจากแกนเลนส์ก่อนกำหนดเป็น A|Detach the light from the lens axis before using it as A",
        ),
      );
      return;
    }
    if (at === 0 && part?.fixed) {
      fail(tr("ปลดล็อก A ก่อน|Float A first"));
      return;
    }
    if (at === 0 && edit >= 0 && f.id !== draft.a.id) {
      fail(tr("แก้ไขได้เฉพาะชิ้นเดิม|Keep the original A when editing"));
      return;
    }
    fail("");
    modify({ [keys[at]]: f, base: undefined });
    slot(Math.min(count(draft.kind) - 1, at + 1));
  }
  function click(id: number, e: ThreeEvent<MouseEvent>) {
    try {
      choose(
        hit(id, refs.get(id)!, e.object as T.Mesh, e.faceIndex!, e.point, mode),
      );
    } catch {
      fail(
        tr(
          "เลือกผิวไม่ได้ ลองผิวทรงกระบอกหรือเลือกแกน X Y Z|Cannot fit this reference. Try a cylindrical surface or X Y Z axis.",
        ),
      );
    }
  }
  let candidate: Part[] | undefined,
    err = "";
  const m = draft,
    k = m?.kind;
  const enabled =
    !!m && keys.slice(0, count(m.kind)).every((key) => m[key]?.id);
  if (m && enabled) {
    try {
      const clean = { ...m };
      for (const [i, key] of keys.entries()) {
        if (i >= count(m.kind)) {
          delete clean[key];
          continue;
        }
        const { highlight, ...f } = m[key] as Pick;
        clean[key] = f;
      }
      candidate = solve(
        parts.map((a) => {
          if (a.id !== m.a.id) return a;
          const mates = [...(a.mates ?? [])];
          mates[edit < 0 ? mates.length : edit] = clean;
          return { ...a, mates };
        }),
      ).parts;
    } catch {
      err = conflict;
    }
  }
  const labels: Partial<Record<Kind, string>> = {
    Distance: "mm",
    Angle: "°",
    Tangent: tr("รัศมี mm|Radius mm"),
    "Limit Distance": "Min mm",
    "Limit Angle": "Min °",
    Slot: "Min mm",
    Gear: tr("อัตราทด A/B|Ratio A/B"),
    "Linear Coupler": "A/B",
    "Rack & Pinion": tr("รัศมี mm|Radius mm"),
    Screw: "Lead mm",
    "Cam Follower": tr("ระยะยก mm|Lift mm"),
    "Universal Joint": tr("มุมเพลา °|Shaft °"),
  };
  const rows = parts.flatMap((a) =>
    (a.mates ?? []).map((r, i) => {
      const update = (mates: Mate[]) =>
        save(parts.map((b) => (a === b ? { ...a, mates } : b)));
      return (
        <div className="relation" key={a.id + "-" + i}>
          <strong>{r.kind}</strong>
          <div>
            {name(a)} ← {names(r.b.id)}
          </div>
          <div className="flex gap-1">
            <button disabled={isMounted(a)} onClick={() => start(r, i)}>
              {tr("แก้ไข|Edit")}
            </button>
            <button
              disabled={isMounted(a)}
              onClick={() =>
                update(
                  a.mates!.map((t) => (t === r ? { ...t, off: !r.off } : t)),
                )
              }
            >
              {r.off ? tr("เปิด|Resume") : tr("พัก|Suppress")}
            </button>
            <button onClick={() => update(a.mates!.filter((t) => t !== r))}>
              {tr("ลบ Mate|Remove")}
            </button>
          </div>
        </div>
      );
    }),
  );
  const toolbar = (
    <>
      <button
        className="active w-full justify-center mb-2"
        onClick={() => start()}
      >
        ＋ Mate
      </button>
      {rows.length > 0 && (
        <details open>
          <summary>Mates · {rows.length}</summary>
          {rows}
        </details>
      )}
    </>
  );
  const panel = m && k && (
    <div className="mates">
      <h2>{edit < 0 ? tr("สร้าง Mate|New mate") : tr("แก้ไข Mate|Edit mate")}</h2>
      <select
        aria-label="Mate type"
        value={k}
        onChange={(e) => {
          const kind = e.target.value as Kind;
          modify({
            kind,
            base: undefined,
            value:
              kind === "Angle"
                ? 45
                : kind === "Tangent"
                  ? (m.a.r ?? 0)
                  : ["Gear", "Linear Coupler"].includes(kind)
                    ? 1
                    : [
                          "Screw",
                          "Rack & Pinion",
                          "Cam Follower",
                          "Universal Joint",
                        ].includes(kind)
                      ? 10
                      : 0,
          });
          slot(0);
        }}
      >
        {["Standard", "Advanced", "Mechanical"].map((s, i) => (
          <optgroup key={i} label={s}>
            {types.slice([0, 8, 15][i], [8, 15, 23][i]).map((t) => (
              <option key={t}>{t}</option>
            ))}
          </optgroup>
        ))}
      </select>
      <p>
        {tr(
          "คลิก A ชิ้นที่จะย้าย แล้วคลิก B ชิ้นอ้างอิง หรือเลือกจากรายการด้านล่าง|Pick moving A, then reference B in 3D or use the lists below.",
        )}
      </p>
      <div className="flex gap-1">
        {["Face", "Edge", "Axis"].map((s, i) => (
          <button
            key={s}
            className={mode === s ? "active" : ""}
            onClick={() => pick(s)}
          >
            {tr(["ผิว|Face", "ขอบ|Edge", "แกน|Axis"][i])}
          </button>
        ))}
      </div>
      {keys.slice(0, count(k)).map((key, i) => {
        const r = m[key];
        return (
          <button
            key={key}
            className={at === i ? "active target" : "target"}
            style={{ borderLeft: "4px solid " + colors[i] }}
            onClick={() => slot(i)}
          >
            {key.toUpperCase()} ·{" "}
            {r?.id ? names(r.id) + " / " + r.label : tr("เลือก|Pick")}
          </button>
        );
      })}
      {edit < 0 && (
        <small>
          {tr(
            "A คือชิ้นที่ขยับ B คือชิ้นอ้างอิง เลือกผิวแล้วตรวจตัวอย่างก่อนยืนยัน|A moves relative to B. Check faces and preview before applying.",
          )}
        </small>
      )}
      {k === "Width" && (
        <p>
          {tr(
            "C ผิวตรงข้ามของ A และ D ผิวตรงข้ามของ B|C and D are opposite faces on A and B respectively.",
          )}
        </p>
      )}
      {k === "Symmetric" && <p>{tr("C ระนาบสมมาตร|C is the mirror plane")}</p>}
      <label>
        {keys[at].toUpperCase()}
        <select
          aria-label="Part reference"
          value={m[keys[at]]?.id || 0}
          onChange={(e) => {
            const id = +e.target.value;
            modify({
              [keys[at]]: preset(id, refs.get(id)!, "+Y"),
              base: undefined,
            });
          }}
        >
          <option value={0} disabled>
            —
          </option>
          {parts.map((a) => (
            <option
              key={a.id}
              disabled={
                at === 0 &&
                (a.fixed || isMounted(a) || (edit >= 0 && m.a.id !== a.id))
              }
              value={a.id}
            >
              {name(a)}
            </option>
          ))}
        </select>
      </label>
      <small>{tr("หน้ากรอบชิ้นงาน / แกนกลาง|Bounding faces / center axes")}</small>
      <div className="grid grid-cols-3 gap-1">
        {["+X", "+Y", "+Z", "-X", "-Y", "-Z", "X", "Y", "Z"].map((l) => (
          <button
            key={l}
            disabled={!m[keys[at]]?.id}
            onClick={() => {
              const id = m[keys[at]]!.id;
              choose(preset(id, refs.get(id)!, l));
            }}
          >
            {l}
          </button>
        ))}
      </div>
      {labels[k] && (
        <label>
          {labels[k]}
          <input
            type="number"
            step="any"
            value={m.value}
            onChange={(e) => modify({ value: +e.target.value })}
          />
        </label>
      )}
      {(k.startsWith("Limit") || k === "Slot") && (
        <label>
          Max
          <input
            type="number"
            value={m.max}
            onChange={(e) => modify({ max: +e.target.value })}
          />
        </label>
      )}
      {k === "Path" && (
        <>
          <p>XYZ · B (mm)</p>
          <textarea
            value={m.path}
            onChange={(e) => modify({ path: e.target.value })}
          />
        </>
      )}
      {k === "Slot" && (
        <p>
          {tr(
            "A จุดกลางสลัก B แนวร่องตรง ระบุช่วงเลื่อนเป็น mm|A pin center, B straight slot line. Enter limits in mm.",
          )}
        </p>
      )}
      {k === "Cam Follower" && (
        <p>
          {tr("โปรไฟล์ยกแบบโคไซน์ 1 ครั้งต่อรอบ|One cosine lift per revolution")}
        </p>
      )}
      {k === "Coincident" && (
        <p>
          {tr(
            "ประกบระนาบ เลื่อนไปตามผิวได้ ถ้าจะจัดกลางให้เลือก Profile Center|Planes can slide. Use Profile Center to center both faces.",
          )}
        </p>
      )}
      {k === "Tangent" && (
        <p>
          {tr(
            "เลือกแกนทรงกระบอก A กับผิวราบ B ค่า 0 ใช้รัศมีที่ตรวจพบ|Pick cylinder axis A and plane B. Zero uses detected radius.",
          )}
        </p>
      )}
      {types.indexOf(k) >= 17 && k !== "Slot" && (
        <p>
          {tr(
            "หมุน B ตามแกนที่เลือกเพื่อขับ A จากตำแหน่งเริ่มต้น|Rotate B around its selected axis to drive A from its initial pose.",
          )}
        </p>
      )}
      {![
        "Lock",
        "Limit Angle",
        "Limit Distance",
        "Slot",
        "Path",
        "Symmetric",
        "Perpendicular",
      ].includes(k) && (
        <label>
          {tr("กลับทิศ|Flip")}
          <input
            type="checkbox"
            checked={m.flip}
            onChange={() => modify({ flip: !m.flip })}
          />
        </label>
      )}
      {k === "Concentric" && (
        <label>
          {tr("ล็อกการหมุน|Lock rotation")}
          <input
            type="checkbox"
            checked={m.lock}
            onChange={() => modify({ lock: !m.lock })}
          />
        </label>
      )}
      <label>
        {tr("แสดงตัวอย่าง|Preview")}
        <input
          type="checkbox"
          checked={preview}
          onChange={() => show(!preview)}
        />
      </label>
      {err && (
        <p className="text-red-700" role="alert">
          {err}
        </p>
      )}
      <div className="flex gap-2 mt-4">
        <button
          className="cad"
          disabled={!candidate}
          onClick={() => {
            save(candidate!);
            close();
          }}
        >
          {tr("ยืนยัน|Apply")}
        </button>
        <button onClick={close}>{tr("ยกเลิก|Cancel")}</button>
      </div>
    </div>
  );
  const fixed = p && (
    <div className="flex justify-between items-center my-2">
      <button
        disabled={!!p.parent || !!p.drive}
        title={tr(
          p.drive
            ? "ตั้งค่าที่การเคลื่อนที่ CAD|Configure CAD motion profile"
            : "ใช้กับชิ้นที่ไม่มีแม่|Root parts only",
        )}
        onClick={() =>
          save(parts.map((a) => (a === p ? { ...p, fixed: !p.fixed } : a)))
        }
      >
        {p.fixed ? tr("ปลดล็อก|Float") : tr("ยึดกับที่|Fix")}
      </button>
      <small>DOF ≈ {solve(parts).dof.get(p.id)} / 6</small>
    </div>
  );
  return {
    panel,
    toolbar,
    start,
    startSelected,
    click,
    close,
    fixed,
    conflict,
    scene: preview && candidate ? candidate : parts,
    marks: m ? keys.slice(0, count(m.kind)).map((key) => m[key]) : [],
  };
}
