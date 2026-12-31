import { driveDefaults, profilePatch, profileMode } from "./cadDrive";
import { enums, names, unit } from "./catalog";
import React, { useState } from "react";
import type { Part, Vec } from "./model";
import {
  linearJoint,
  home,
  limits,
  teachPose,
  inverse,
  forward,
  type Setup,
} from "./robot";
type Props = {
  p: Part;
  parts: Part[];
  patch: (d: Partial<Part>) => void;
  batch: () => void;
  name: (p: Part) => string;
  tr: (s: string) => string;
};
export function Config({ p, parts, patch, batch, name, tr }: Props) {
  const [error, err] = useState(""),
    [point, edit] = useState<Vec>();
  const storeKey = "machine.profiles." + p.k;
  const [profiles, updateProfiles] = useState<
    Record<string, { setup: Setup; d: typeof p.d }>
  >(() => {
    try {
      return JSON.parse(localStorage.getItem(storeKey) ?? "{}");
    } catch {
      return {};
    }
  });
  const s = p.setup ?? {},
    f = p.feed ?? {};
  const set = (d: Setup) => patch({ setup: { ...s, ...d } });
  const feed = (d: Partial<typeof f>) => patch({ feed: { ...f, ...d } });
  const num = (
    label: string,
    x: number,
    fn: (n: number) => void,
    min = -10000,
    max = 10000,
  ) => (
    <label key={label}>
      {tr(label)}
      <input
        type="number"
        aria-label={tr(label)}
        key={x}
        step="any"
        min={min}
        max={max}
        defaultValue={+x.toFixed(3)}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
        onBlur={(e) => {
          const v = +e.target.value;
          if (e.target.value && v >= min && v <= max && v !== +x.toFixed(3))
            fn(v);
          // Restore the last accepted value when a rejected jog leaves x unchanged.
          e.target.value = String(+x.toFixed(3));
        }}
      />
    </label>
  );
  if (p.k === 8 || p.k === 9)
    return (
      <div className="spec">
        {num(
          "จำนวน|Quantity",
          f.count ?? 6,
          (n) => feed({ count: Math.round(n) }),
          1,
          100,
        )}
        {num(
          "ระยะคิว mm|Pitch mm",
          f.pitch ?? 36,
          (n) => feed({ pitch: n }),
          26,
          500,
        )}
        {num("ชิ้น/นาที|Parts/min", f.rate ?? 180, (n) => feed({ rate: n }), 1)}
        {num(
          "ความถี่ Hz|Frequency Hz",
          f.hz ?? 50,
          (n) => feed({ hz: n }),
          1,
          200,
        )}
        {num(
          "ระยะสั่น mm|Amplitude mm",
          f.amp ?? 1,
          (n) => feed({ amp: n }),
          0.01,
          5,
        )}
        {p.k === 8 ? (
          <>
            <label>
              CW
              <input
                type="checkbox"
                checked={!!f.cw}
                onChange={(e) => feed({ cw: e.target.checked })}
              />
            </label>
            <label>
              {tr("รางออก|Outlet")}
              <select
                value={f.rail ?? 0}
                onChange={(e) => feed({ rail: +e.target.value })}
              >
                <option value={0}>—</option>
                {parts
                  .filter((a) => a.k === 9)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {name(a)}
                    </option>
                  ))}
              </select>
            </label>
          </>
        ) : (
          <label>
            Stopper
            <input
              type="checkbox"
              checked={f.gate !== false}
              onChange={(e) => feed({ gate: e.target.checked })}
            />
          </label>
        )}
        <button className="active" onClick={batch}>
          {tr("เติมชิ้นงานเข้าคิว|Load queue")}
        </button>
        <small>
          {tr(
            "ตั้ง Feed ทั้งถาดและราง • Release ปล่อยทีละชิ้น|Run Feed on bowl and rail. Release opens one slot.",
          )}
        </small>
      </div>
    );
  if (p.k === 7 && p.asset) {
    const r = p.rig ?? { robot: 0, joint: 0, pivot: [0, 0, 0] as Vec, axis: 1 };
    const mode = profileMode(p),
      drive = p.drive ?? driveDefaults;
    const host = parts.find((a) => a.id === p.parent);
    const locked = !!p.motion?.actions?.length;
    const parameters =
      mode === 2
        ? (["stroke", "speed", "acc", "dec"] as const)
        : (["angle", "jSpeed"] as const);
    return (
      <>
        <div className="spec driveCard">
          <strong>{tr("การเคลื่อนที่ CAD|CAD motion")}</strong>
          <label>
            {tr("รูปแบบ|Profile")}
            <select
              aria-label="Motion Profile"
              disabled={locked || !!r.robot}
              value={mode}
              onChange={(e) => {
                const change = profilePatch(
                  p,
                  { ...drive, mode: +e.target.value },
                  host,
                );
                if (change) patch(change);
              }}
            >
              {enums.mode.map((label, i) => (
                <option
                  value={i}
                  key={i}
                  disabled={(i === 4 && !host) || (i === 1 && !!host)}
                >
                  {tr(label)}
                </option>
              ))}
            </select>
          </label>
          {p.drive && (
            <>
              <label>
                {tr("แกนเฉพาะที่|Local axis")}
                <select
                  aria-label="CAD axis"
                  value={drive.axis}
                  onChange={(e) =>
                    patch({ drive: { ...drive, axis: +e.target.value } })
                  }
                >
                  {enums.axis.map((axis, i) => (
                    <option key={i} value={i}>
                      {axis}
                    </option>
                  ))}
                </select>
              </label>
              {parameters.map((key) =>
                num(
                  names[key]
                    .split("|")
                    .map((n) => n + " " + unit(key))
                    .join("|"),
                  drive[key],
                  (n) => patch({ drive: { ...drive, [key]: n } }),
                  1,
                  key === "jSpeed" ? 10000 : 100000,
                ),
              )}
              <p>
                {tr(
                  mode === 2
                    ? "กด ＋ ในแผนภูมิเวลาเพื่อเพิ่มระยะเลื่อนจากจุดเริ่มต้น|Add a target distance from the start with ＋ in the timeline"
                    : "หมุนรอบจุดกำเนิดโมเดลที่นำเข้า กด ＋ ในแผนภูมิเวลาเพื่อกำหนดมุม|Rotate around the imported model origin. Set a target angle with ＋ in the timeline.",
                )}
              </p>
            </>
          )}
          <small>
            {tr(
              locked
                ? "ลบบล็อกของชิ้นนี้ก่อนเปลี่ยนรูปแบบ|Remove this part’s blocks before switching profiles"
                : r.robot
                  ? "ถอดข้อต่อหุ่นยนต์ก่อนเปลี่ยนรูปแบบ|Detach the robot joint to change profiles"
                  : mode === 4
                    ? "เคลื่อนตามชิ้นแม่|Follows the parent part"
                    : mode === 0 && !host
                      ? "ผูกกับชิ้นแม่เพื่อใช้โหมดตามชุดเคลื่อนที่|Attach to a parent to use Moving child group"
                      : "",
            )}
          </small>
        </div>
        <details className="spec">
          <summary>{tr("ผูกข้อต่อ CAD|CAD joint")}</summary>
          <label>
            Robot
            <select
              disabled={!!p.drive}
              value={r.robot}
              onChange={(e) =>
                patch({
                  rig: +e.target.value
                    ? { ...r, robot: +e.target.value }
                    : undefined,
                })
              }
            >
              <option value={0}>—</option>
              {parts
                .filter((a) => a.k >= 10 && a.k <= 14)
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {name(a)}
                  </option>
                ))}
            </select>
          </label>
          {num(
            "Joint",
            r.joint + 1,
            (n) => patch({ rig: { ...r, joint: Math.round(n) - 1 } }),
            1,
            6,
          )}
          <label>
            Axis
            <select
              value={r.axis}
              onChange={(e) => patch({ rig: { ...r, axis: +e.target.value } })}
            >
              {["X", "Y", "Z"].map((v, i) => (
                <option key={i} value={i}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          {r.pivot.map((x, i) =>
            num("Pivot " + "XYZ"[i], x, (n) => {
              const v = [...r.pivot] as Vec;
              v[i] = n;
              patch({ rig: { ...r, pivot: v } });
            }),
          )}
        </details>
      </>
    );
  }
  if (p.k < 10 || p.k > 14) return null;
  const j = home(p),
    ranges = limits(p),
    points = s.points ?? [];
  let tcp: Vec = [0, 0, 0];
  try {
    tcp = forward(p, j).pos;
  } catch {}
  function jog(q: number[] | null) {
    try {
      if (!q) throw Error();
      teachPose(p, q);
      set({ j: q });
      err("");
      edit(undefined);
    } catch {
      err(tr("เกินช่วงข้อต่อหรือเอื้อมไม่ถึง|Joint limit or unreachable"));
    }
  }
  const axes =
    p.k === 10 || p.k === 14
      ? ["X", "Y", "Z", "R"]
      : j.map((_, i) => "J" + (i + 1));
  const axisLabel = (i: number) =>
    axes[i] + " " + (linearJoint(p.k, i) ? "mm" : "°");
  return (
    <div className="spec teach">
      <strong>Teach Pendant</strong>
      <details>
        <summary>{tr("สเปกตามรุ่น|Model profile")}</summary>
        <select
          aria-label="Profiles"
          className="w-full"
          value=""
          onChange={(e) => {
            const current = profiles[e.target.value];
            if (current)
              patch({ d: current.d, setup: { ...s, ...current.setup } });
          }}
        >
          <option value="" disabled>
            {tr("เลือกสเปกที่บันทึกไว้|Load saved profile")}
          </option>
          {Object.keys(profiles).map((key) => (
            <option key={key}>{key}</option>
          ))}
        </select>
        <label>
          {tr("ผู้ผลิต|Brand")}
          <input
            list="brands"
            value={s.brand ?? ""}
            onChange={(e) => set({ brand: e.target.value })}
          />
        </label>
        <datalist id="brands">
          {["FANUC", "YASKAWA", "ABB", "Mitsubishi", "Epson"].map((b) => (
            <option key={b}>{b}</option>
          ))}
        </datalist>
        <label>
          {tr("รุ่น|Model")}
          <input
            value={s.model ?? ""}
            onChange={(e) => set({ model: e.target.value })}
          />
        </label>
        <button
          disabled={!s.brand || !s.model}
          onClick={() => {
            const { points, j, ...setup } = s;
            const data = {
              ...profiles,
              [s.brand + " " + s.model]: { setup, d: p.d },
            };
            try {
              localStorage.setItem(storeKey, JSON.stringify(data));
              updateProfiles(data);
            } catch {
              err("Storage unavailable");
            }
          }}
        >
          {tr("เก็บสเปกในเครื่อง|Save profile")}
        </button>
        <small>
          {tr(
            "กรอกค่าตามคู่มือรุ่นจริง ค่าเริ่มต้นเป็นค่าจำลอง|Enter manufacturer values. Defaults are generic.",
          )}
        </small>
        {num("TCP mm", s.tcp ?? 45, (n) => set({ tcp: n }), 1)}
        {num(
          "เชิงเส้น mm/s|Linear mm/s",
          s.speed ?? 450,
          (n) => set({ speed: n }),
          1,
        )}
        {num(
          "ความเร่ง mm/s²|Accel mm/s²",
          s.accel ?? 1800,
          (n) => set({ accel: n }),
          1,
          100000,
        )}
        {num(
          "เชิงมุม °/s|Angular °/s",
          s.jSpeed ?? 120,
          (n) => set({ jSpeed: n }),
          1,
        )}
        {ranges.map(([min, max], i) => (
          <div key={i}>
            {num(
              axisLabel(i) + " min",
              min,
              (n) =>
                set({ limits: ranges.map((r, k) => (k === i ? [n, max] : r)) }),
              -10000,
              j[i],
            )}
            {num(
              axisLabel(i) + " max",
              max,
              (n) =>
                set({ limits: ranges.map((r, k) => (k === i ? [min, n] : r)) }),
              j[i],
            )}
          </div>
        ))}
      </details>
      <label>
        {tr("หัวจับ|Tool")}
        <select
          value={s.gripper ?? 0}
          onChange={(e) => set({ gripper: +e.target.value })}
        >
          <option value={0}>Vacuum</option>
          <option value={1}>Gripper</option>
        </select>
      </label>
      <label>
        {tr("คำนวณเวลาหยิบวาง|Auto transfer time")}
        <input
          type="checkbox"
          checked={!!s.auto}
          onChange={(e) => set({ auto: e.target.checked })}
        />
      </label>
      {num("Grip s", s.grip ?? 0, (n) => set({ grip: n }), 0, 30)}
      <details open>
        <summary>Jog · {axes.join(" / ")}</summary>
        {p.k === 11 && (
          <small>
            {tr(
              "J1 ฐาน · J2 ข้อศอก · J3 เลื่อนลง (+) · J4 ข้อมือ|J1 base · J2 elbow · J3 down (+) · J4 wrist",
            )}
          </small>
        )}
        {j.map((v, i) => (
          <div className="jog" key={i}>
            <button onClick={() => jog(j.map((x, k) => (k === i ? x - 5 : x)))}>
              −
            </button>
            {num(axisLabel(i), v, (n) =>
              jog(j.map((x, k) => (k === i ? n : x))),
            )}
            <button onClick={() => jog(j.map((x, k) => (k === i ? x + 5 : x)))}>
              +
            </button>
          </div>
        ))}
      </details>
      <details>
        <summary>IK · XYZ (mm)</summary>
        {(point ?? tcp).map((v, i) =>
          num("XYZ"[i] + " mm", v, (n) => {
            const next = [...(point ?? tcp)] as Vec;
            next[i] = n;
            edit(next);
          }),
        )}
        <button onClick={() => jog(inverse(p, point ?? tcp))}>
          {tr("ไปยังจุด|Solve IK")}
        </button>
      </details>
      {error && <p role="alert">{error}</p>}
      <button
        className="active"
        onClick={() => {
          try {
            set({ points: [...points, teachPose(p, j)] });
          } catch {
            err("Limit");
          }
        }}
      >
        ＋ Teach P{points.length + 1}
      </button>
      <div className="flex flex-wrap gap-1">
        {points.map((a, i) => (
          <button key={i} title={a.pos.join(", ")} onClick={() => jog(a.j)}>
            P{i + 1}
          </button>
        ))}
      </div>
      <label>
        {tr("ระยะเอื้อม / เส้นทาง|Envelope / path")}
        <input
          type="checkbox"
          checked={!!s.show}
          onChange={(e) => set({ show: e.target.checked })}
        />
      </label>
    </div>
  );
}
