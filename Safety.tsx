import React, { useState, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as T from "three";
import { sample, compile, labels } from "./motion";
import type { Part } from "./model";
export type Rule = {
  type: "home" | "blocked";
  source: number;
  delay: number;
  enabled: boolean;
};
type Chart = ReturnType<typeof compile>;
type Tr = (s: string) => string;
const faults = [
  "ประตูเปิด|Door open",
  "แรงดันลมต่ำ|Low air",
  "หมดเวลาแกน|Actuator timeout",
  "เซนเซอร์ค้าง|Sensor jam",
  "คัดชิ้นงาน NG|NG reject",
  "หยุดฉุกเฉิน|E-Stop",
];
export function firstTrip(parts: Part[], chart: Chart) {
  const hits: { at: number; reason: string }[] = [];
  for (const p of parts)
    for (const rule of p.rules ?? []) {
      if (!rule.enabled) continue;
      const source = parts.find((a) => a.id === rule.source);
      if (!source) {
        hits.push({ at: 0, reason: "Missing input #" + rule.source });
        continue;
      }
      if (rule.type === "home") {
        for (const b of chart.blocks.filter(
          (b) => !b.waiting && b.part === p.id && b.op === "Extend",
        )) {
          const a = sample(parts, chart.blocks, b.begin, chart.paths).find(
            (a) => a.id === rule.source,
          );
          if (!a || a.d.travel > 0.0001)
            hits.push({
              at: b.begin,
              reason: "#" + p.id + " Extend · #" + rule.source + " ≠ 0%",
            });
        }
      } else {
        for (const s of chart.signals.filter((s) => s.id === rule.source)) {
          for (const b of chart.blocks.filter(
            (b) => !b.waiting && b.part === p.id && b.op === "Run",
          )) {
            const at = Math.max(b.begin, s.start + rule.delay);
            if (at < Math.min(s.end, b.end))
              hits.push({
                at,
                reason:
                  "#" +
                  p.id +
                  " · Sensor #" +
                  rule.source +
                  " ON > " +
                  rule.delay +
                  " s",
              });
          }
        }
      }
    }
  return hits.sort((a, b) => a.at - b.at)[0];
}
export function Tower({ state }: { state: number }) {
  const ref = useRef<T.Group>(null);
  useFrame(({ camera, size }) => {
    const o = ref.current;
    if (!o) return;
    // Orbit may have moved since the last render. Project with the current pose.
    camera.updateMatrixWorld();
    const pos = new T.Vector3(
      1 - 54 / size.width,
      1 - 136 / size.height,
      0,
    ).unproject(camera);
    o.position.copy(pos);
    o.quaternion.copy(camera.quaternion);
    o.rotateX(0.13);
    o.scale.setScalar(
      (2 * pos.distanceTo(camera.position) * Math.tan((21 * Math.PI) / 180)) /
        size.height /
        Math.hypot(
          1,
          (((1 - 54 / size.width) * size.width) / size.height) *
            Math.tan((21 * Math.PI) / 180),
          (1 - 136 / size.height) * Math.tan((21 * Math.PI) / 180),
        ),
    );
  });
  return (
    <group ref={ref}>
      {[0, 1, 2, 3, 4, 5, 6].map((i) => {
        const c =
          i % 2 === 0
            ? "#586a80"
            : i === 1
              ? "#ff3844"
              : i === 3
                ? "#ffc329"
                : "#24e896";
        const on = i === state;
        return (
          <mesh
            key={i}
            position-y={(3 - i) * 10}
            renderOrder={100}
            raycast={() => {}}
          >
            <cylinderGeometry args={[10, 10, i % 2 ? 17 : 3, 24]} />
            <meshStandardMaterial
              transparent
              depthWrite={false}
              depthTest={false}
              color={on ? c : i % 2 ? "#243248" : c}
              emissive={on ? c : "#000000"}
              emissiveIntensity={0.65}
            />
          </mesh>
        );
      })}
    </group>
  );
}
export function useSafety(
  parts: Part[],
  chart: Chart,
  playing: boolean,
  time: number,
  stop: () => void,
  save: (p: Part[]) => void,
  tr: Tr,
  name: (p: Part) => string,
  flags: number[],
  set: (v: number[]) => void,
) {
  const [open, show] = useState(false),
    [alarm, latch] = useState(""),
    [log, record] = useState<{ stamp: string; t: number; cause: string }[]>([]);
  const [draft, edit] = useState({
    target: 0,
    index: -1,
    type: "home",
    source: 0,
    delay: 2,
    enabled: true,
  } as Rule & { target: number; index: number });
  const trip = useMemo(() => firstTrip(parts, chart), [parts, chart]);
  const push = (cause: string, t = time) =>
    record((old) =>
      [{ stamp: new Date().toLocaleTimeString(), t, cause }, ...old].slice(
        0,
        100,
      ),
    );
  const fault = (n: number) => {
    const on = !flags.includes(n);
    if (n === 4 && !parts.some((a) => a.k === 6 || a.k === 7)) return;
    set(on ? [...flags, n] : flags.filter((v) => v !== n));
    push((on ? "ON · " : "OFF · ") + tr(faults[n]));
    if (on && [0, 2, 3, 5].includes(n)) {
      stop();
      latch(tr(faults[n]));
      show(true);
    }
  };
  const resetBlocked = flags.some((n) => [0, 2, 3, 5].includes(n));
  function guard(t: number) {
    if (alarm) return true;
    if (trip && t >= trip.at) {
      stop();
      latch(trip.reason);
      push(trip.reason, trip.at);
      show(true);
      return true;
    }
    return false;
  }
  const state = alarm ? 1 : flags.length || !playing ? 3 : 5;
  const targets = parts.filter((a) => a.k === (draft.type === "home" ? 1 : 3));
  const target = targets.find((a) => a.id === draft.target) ?? targets[0];
  const sources = parts.filter(
    (a) => a.k === (draft.type === "home" ? 1 : 5) && a !== target,
  );
  const source = sources.find((a) => a.id === draft.source) ?? sources[0];
  function update(p: Part, rules: Rule[]) {
    save(parts.map((a) => (a === p ? { ...p, rules } : a)));
    edit({ ...draft, index: -1 });
  }
  const button = (
    <>
      <button
        aria-expanded={open}
        className={alarm ? "flash4" : "safety4"}
        onClick={() => show(!open)}
      >
        {alarm ? "⚠ Alarm" : tr("ความปลอดภัย|Safety")}
      </button>
      <button
        className="estop4"
        aria-pressed={flags.includes(5)}
        onClick={() => fault(5)}
      >
        {flags.includes(5) ? tr("ปลด E-Stop|Release E-Stop") : "E-Stop"}
      </button>
    </>
  );
  const panel = (
    <>
      <button
        className={"status4 " + (alarm ? "flash4" : "")}
        onClick={() => show(!open)}
        aria-label={tr("สถานะเครื่อง|Machine status")}
        data-state={state}
      >
        {alarm ||
          flags.map((n) => tr(faults[n])).join(" · ") ||
          (playing ? tr("ทำงาน|Running") : tr("พัก|Paused"))}
      </button>
      {open && (
        <div className="safetyPanel">
          <div className="flex justify-between items-center">
            <strong>{tr("จำลองเหตุขัดข้อง|Fault simulation")}</strong>
            <button onClick={() => show(false)}>×</button>
          </div>
          <div className="flex flex-wrap gap-1">
            {faults.slice(0, 5).map((s, i) => (
              <button
                key={i}
                disabled={i === 4 && !parts.some((a) => [6, 7].includes(a.k))}
                aria-pressed={flags.includes(i)}
                className={flags.includes(i) ? "flash4" : ""}
                onClick={() => fault(i)}
              >
                {tr(s)}
              </button>
            ))}
          </div>
          {alarm && (
            <p role="alert">
              {alarm} ·{" "}
              {resetBlocked
                ? tr("ปิดเหตุขัดข้องก่อนรีเซ็ต|Clear active faults first")
                : tr("แก้เงื่อนไขแล้วรีเซ็ต|Correct condition and reset")}
            </p>
          )}
          <button
            disabled={resetBlocked || !alarm}
            onClick={() => {
              latch("");
              push("Reset Alarm");
            }}
          >
            {tr("รีเซ็ต Alarm|Reset Alarm")}
          </button>
          <details open>
            <summary>Interlock</summary>
            {parts.flatMap(
              (a) =>
                a.rules?.map((r, i) => (
                  <div key={a.id + "-" + i} className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={r.enabled}
                      onChange={() =>
                        update(
                          a,
                          a.rules!.map((b) =>
                            b === r ? { ...r, enabled: !r.enabled } : b,
                          ),
                        )
                      }
                    />
                    <button
                      onClick={() => edit({ ...r, target: a.id, index: i })}
                    >
                      #{a.id} ← #{r.source}{" "}
                      {r.type === "home" ? "0%" : "ON > " + r.delay + "s"} ✎
                    </button>
                    <button
                      onClick={() =>
                        update(
                          a,
                          a.rules!.filter((b) => b !== r),
                        )
                      }
                    >
                      ×
                    </button>
                  </div>
                )) ?? [],
            )}
            <select
              aria-label="Rule"
              value={draft.type}
              onChange={(e) =>
                edit({
                  ...draft,
                  type: e.target.value as Rule["type"],
                  target: 0,
                  source: 0,
                  index: -1,
                })
              }
            >
              <option value="home">
                {tr(
                  "ยืดได้เมื่ออีกกระบอกหดสุด|Extend only if other cylinder is home",
                )}
              </option>
              <option value="blocked">
                {tr("หยุดเมื่อเซนเซอร์ค้าง|Stop on blocked sensor")}
              </option>
            </select>
            {target && source ? (
              <>
                <label>
                  {tr("อุปกรณ์|Device")}
                  <select
                    disabled={draft.index >= 0}
                    value={target.id}
                    onChange={(e) =>
                      edit({ ...draft, target: +e.target.value })
                    }
                  >
                    {targets.map((a) => (
                      <option key={a.id} value={a.id}>
                        {name(a)}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {tr("ตรวจจาก|Check")}
                  <select
                    value={source.id}
                    onChange={(e) =>
                      edit({ ...draft, source: +e.target.value })
                    }
                  >
                    {sources.map((a) => (
                      <option key={a.id} value={a.id}>
                        {name(a)}
                      </option>
                    ))}
                  </select>
                </label>
                {draft.type === "blocked" && (
                  <label>
                    {tr("เวลาค้าง (s)|Delay (s)")}
                    <input
                      type="number"
                      min="0"
                      step=".1"
                      value={draft.delay}
                      onChange={(e) =>
                        edit({ ...draft, delay: Math.max(0, +e.target.value) })
                      }
                    />
                  </label>
                )}
                <button
                  className="active"
                  onClick={() => {
                    const rules = [...(target.rules ?? [])];
                    rules[draft.index < 0 ? rules.length : draft.index] = {
                      type: draft.type,
                      source: source.id,
                      enabled: draft.enabled,
                      delay: draft.delay,
                    };
                    update(target, rules);
                  }}
                >
                  {draft.index < 0
                    ? tr("เพิ่มกฎ|Add rule")
                    : tr("บันทึกกฎ|Save rule")}
                </button>
              </>
            ) : (
              <small>
                {tr(
                  draft.type === "home"
                    ? "เพิ่มกระบอกลม 2 ตัว|Add two cylinders"
                    : "เพิ่มสายพานและเซนเซอร์|Add conveyor and sensor",
                )}
              </small>
            )}
          </details>
          <strong>Alarm Log</strong>
          <table>
            <thead>
              <tr>
                <th>{tr("เวลา|Time")}</th>
                <th>s</th>
                <th>{tr("สาเหตุ|Cause")}</th>
              </tr>
            </thead>
            <tbody>
              {log.map((r, i) => (
                <tr key={i}>
                  <td>{r.stamp}</td>
                  <td>{r.t.toFixed(2)}</td>
                  <td>{r.cause}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
  return {
    state,
    button,
    panel,
    guard,
    trip,
    alarm,
    flags,
    open: () => show(true),
  };
}
