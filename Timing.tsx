import { sequenceStatus } from "./sequenceStatus";
import { SequenceList } from "./SequenceList";
import { SpecNumber } from "./SpecNumber";
import type { Metric } from "./Presentation";
import { UtilityPanel, type UtilityOptions } from "./UtilityPanel";
import { TriggerEditor } from "./TriggerEditor";
import {
  kinds,
  modeOf,
  sensorMode,
  settleTime,
  type ManualTimes,
} from "./triggers";
import { TimelineClock } from "./TimelineClock";
import { production, sortingProgress } from "./production";
import { ProductionKpi } from "./ProductionKpi";
import { VISION, type Override } from "./visionLogic";
import { useSafety } from "./Safety";
import { Flow } from "./Flow";
import React, { useEffect, useMemo, useState, useRef } from "react";
import {
  air,
  isPickable,
  isDestination,
  transferIssue,
  timing,
  type Block,
  create,
  compile,
  sample,
  labels,
  operation,
  processingMs,
  servo,
  type Action,
  type Spec,
} from "./motion";
import type { Part } from "./model";
import { rate as feedRate } from "./feed";
type Tr = (s: string) => string;
export function Specs({
  p,
  parts,
  edit,
  tr,
  name,
}: {
  p: Part;
  parts: Part[];
  edit: (s: Spec) => void;
  tr: Tr;
  name: (p: Part) => string;
}) {
  const m = p.motion ?? {},
    d = p.d;
  const input = (
    key: keyof Spec,
    label: string,
    value: number,
    min: number,
    max = 1e5,
  ) => (
    <label>
      {tr(label)}
      <SpecNumber
        key={key + value}
        value={value}
        exact
        min={min}
        max={max}
        change={(n) => edit({ [key]: n })}
        tr={tr}
      />
    </label>
  );
  if (p.k === VISION) return null;
  if (p.k >= 10 && p.k <= 14)
    return (
      <p className="spec">
        {tr(
          "เลือกชิ้นงานและจุดวางในบล็อกหยิบไปวาง ถ้าใช้โต๊ะหมุนให้เลือกสถานีด้วย|Choose a workpiece and destination in the transfer block. For an index table, select a station too.",
        )}
      </p>
    );
  if ([8, 9].includes(p.k))
    return (
      <p className="spec">
        {tr(
          "เพิ่มคำสั่งป้อนในแผนภูมิเวลา ผูกชิ้นงานเพื่อให้เคลื่อนตาม|Add Feed in the timeline. Attach a part to move it.",
        )}
      </p>
    );
  if (p.k === 1)
    return (
      <div className="spec">
        {input("flow", "ตัวคูณความเร็ว %|Speed factor %", m.flow ?? 80, 10, 100)}
        <p>
          ↑ {air(p).toFixed(3)} s · ↓ {air(p, true).toFixed(3)} s
        </p>
        <small>
          {tr(
            "เวลาเต็มช่วงโดยประมาณ ใส่ 0 เพื่อคำนวณอัตโนมัติ|Estimated full stroke. Enter 0 for auto.",
          )}
        </small>
        {input("extend", "ยืด (s)|Extend (s)", m.extend ?? 0, 0)}
        {input("retract", "หด (s)|Retract (s)", m.retract ?? 0, 0)}
        <details>
          <summary>{tr("สูตรประมาณ|Estimate formula")}</summary>v = 300 × (
          {m.flow ?? 80}/100) × √({d.bar}/6) × (40/{d.bore})² mm/s
          <br />↑ = {d.stroke}/v · ↓ = 0.84 × ↑<br />
          {tr(
            "ความเร็วอ้างอิง 300 mm/s เส้นผ่านศูนย์กลางก้านสูบ 40% ของขนาดกระบอกสูบ ไม่รวมโหลด|Assumes 300 mm/s baseline, rod 40% of bore, no load.",
          )}
        </details>
      </div>
    );
  if (p.k === 2)
    return (
      <p className="spec">
        {tr("เริ่มที่|Starts at")} {+((d.stroke * d.travel) / 100).toFixed(3)} mm /{" "}
        {d.stroke} mm
        <br />
        {tr("เต็มช่วง|Full stroke")} ·{" "}
        {servo(d.stroke, d.speed, d.acc, d.dec).duration.toFixed(3)} s
      </p>
    );
  if (p.k === 3)
    return (
      <p className="spec">
        {tr(
          "เดินตามระยะที่ตั้งในบล็อก แล้วหยุดอัตโนมัติ ผูกชิ้นงานกับสายพานเพื่อให้เคลื่อนตาม|Run for the block distance, then stop. Attach workpieces to the belt.",
        )}{" "}
        · {(p.d.length / p.d.speed).toFixed(2)} s / {p.d.length} mm
      </p>
    );
  if (p.k === 4)
    return input(
      "index",
      "เวลาต่อครั้ง (s)|Index time (s)",
      m.index ?? 0.5,
      0.001,
    );
  if (p.k === 5)
    return (
      <>
        <small>
          {tr(
            "วัดตามแกน +X ของเซนเซอร์จากหน้าหัวตรวจ|Measured from the sensing face along the sensor’s local +X axis",
          )}
        </small>
        {input("range", "ระยะตรวจจับ (mm)|Range (mm)", m.range ?? 100, 1)}
        <label>
          {tr("เป้าหมาย|Target")}
          <select
            value={m.target ?? 0}
            onChange={(e) => edit({ target: +e.target.value })}
          >
            <option value={0}>{tr("ชิ้นงาน / CAD|Workpiece / CAD")}</option>
            {parts
              .filter((a) => a !== p)
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {name(a)}
                </option>
              ))}
          </select>
        </label>
      </>
    );
  return null;
}
export function useMotion(
  parts: Part[],
  save: (a: Part[]) => boolean | undefined,
  tr: Tr,
  name: (p: Part) => string,
  fail: (s: string) => void,
  editing = false,
  presenting = false,
  utility: UtilityOptions,
  onCommand: (partId: number, inspectionId: number) => void,
  hiddenKpis: readonly Metric[] = [],
) {
  const [graph, flow] = useState(false);
  const [open, expand] = useState(() => {
      try {
        return localStorage.getItem("machinesim.timeline.open") === "true";
      } catch {
        return false;
      }
    }),
    [playing, run] = useState(false),
    [time, seek] = useState(0),
    [loop, repeat] = useState(false),
    [speed, rate] = useState(1),
    [zoom, scale] = useState(100),
    [selected, choose] = useState(0),
    [active, enable] = useState(false);
  useEffect(() => {
    try {
      localStorage.setItem("machinesim.timeline.open", String(open));
    } catch {}
  }, [open]);
  const [manual, setManual] = useState<ManualTimes>({});
  const [latched, latch] = useState<Record<string, Override>>({});
  const clearHistory = () => {
    setManual((prev) => (Object.keys(prev).length ? {} : prev));
    latch((prev) => (Object.keys(prev).length ? {} : prev));
  };
  const [forced, force] = useState<Record<number, Override>>({});
  useEffect(
    () => force((prev) => (Object.keys(prev).length ? {} : prev)),
    [parts],
  );
  const [flags, setFlags] = useState<number[]>([]);
  const ngTest = flags.includes(4);
  const chart = useMemo(() => {
      const overrides = ngTest
        ? Object.fromEntries(
            parts
              .filter((p) => p.k === VISION)
              .map((p) => [p.id, "ng" as const]),
          )
        : forced;
      return compile(parts, overrides, manual, ngTest ? {} : latched);
    }, [parts, forced, ngTest, manual, latched]),
    { duration, blocks, signals } = chart;
  const language = tr("ไทย|English");
  const sequence = useMemo(
    () => sequenceStatus(parts, chart, tr),
    [parts, chart, language],
  );
  const byCommand = useMemo(
    () => new Map(sequence.map(r => [r.block.id, r])),
    [sequence],
  );
  const ended = active && duration > 0 && time >= duration && !playing;
  const roots = useMemo(() => {
    const seen = new Set<number>();
    return blocks.filter((b) => {
      if (seen.has(b.id)) return false;
      seen.add(b.id);
      return true;
    });
  }, [blocks]);
  const tracked = parts.some((p) =>
    p.motion?.actions?.some(
      (a) => a.op === "Inspect" && modeOf(a) !== "timeline",
    ),
  );
  const output = useMemo(() => production(chart, sequence), [chart, sequence]);
  const sorting = useMemo(() => sortingProgress(parts, chart), [parts, chart]);
  // Without inspection commands the legacy safety counters describe cycles only.
  const perCycle = output.vision
    ? output.perCycle
    : { pass: Number(!ngTest && !output.pending), ng: Number(ngTest && !output.pending) };
  const scroll = useRef<HTMLDivElement>(null);
  const [counts, count] = useState({ pass: 0, ng: 0, sorted: 0 });
  const eligible = useRef(true);
  const longest = blocks.reduce<Block | undefined>(
    (best, b) =>
      !b.waiting &&
      b.end > b.begin &&
      (!best || b.end - b.begin > best.end - best.begin)
        ? b
        : best,
    undefined,
  );
  const deviceName = longest
    ? name(parts.find((p) => p.id === longest.part)!)
    : "—";
  const kpi = (
    <div className="kpi" aria-label="KPI">
      {!hiddenKpis.includes("cycle") && (
        <div>
          <small>{tr("เวลาต่อรอบ|Cycle time")}</small>
          <strong>{duration ? duration.toFixed(3) + " s" : "—"}</strong>
        </div>
      )}
      <ProductionKpi
        data={output}
        rate={!hiddenKpis.includes("rate")}
        shift={!hiddenKpis.includes("shift")}
        tr={tr}
      />
      {!hiddenKpis.includes("constraint") && (
        <div title={deviceName} className="constraint">
          <small>{tr("คอขวด · ขั้นตอนนานสุด|Bottleneck · longest step")}</small>
          <strong>
            {longest
              ? "#" +
                longest.id +
                " " +
                deviceName +
                " · " +
                tr(labels[longest.op]) +
                " " +
                (longest.end - longest.begin).toFixed(3) +
                " s"
              : "—"}
          </strong>
        </div>
      )}
      {!hiddenKpis.includes("utilities") && (
        <UtilityPanel
          {...utility}
          parts={parts}
          blocks={blocks}
          seconds={duration}
          tr={tr}
          name={name}
          readOnly={presenting || editing || playing}
        />
      )}
      {!hiddenKpis.includes("vision") && (
        <>
          {" "}
          <div className="good">
            <small>{output.vision ? tr("ตรวจ OK สะสม|Total OK") : tr("รอบปกติ|Normal cycles")}</small>
            <strong>{counts.pass}</strong>
          </div>
          <div className="reject">
            <small>{output.vision ? tr("ตรวจ NG สะสม|Total NG") : tr("รอบ NG|NG cycles")}</small>
            <strong>{counts.ng}</strong>
          </div>
          {sorting && (
            <div className="sorted" title={tr("นับชิ้นที่ปล่อยลงปลายทางตามผลตรวจเมื่อจบรอบ|Parts released by inspection result across completed cycles")}>
              <small>{tr("คัดสะสม|Total sorted")}</small>
              <strong>{counts.sorted}</strong>
            </div>
          )}
          <button className="resetCounts"
            title={tr("ล้างยอดสะสม|Reset counters")}
            onClick={() => count({ pass: 0, ng: 0, sorted: 0 })}
          >
            ↺ {tr("ล้างยอดสะสม|Reset counters")}
          </button>
        </>
      )}
    </div>
  );
  const reset = () => {
    clearHistory();
    eligible.current = true;
    run(false);
    seek(0);
    enable(false);
  };
  useEffect(() => {
    reset();
    count({ pass: 0, ng: 0, sorted: 0 });
  }, [parts]);
  const safety = useSafety(
    parts,
    chart,
    playing,
    time,
    () => run(false),
    save,
    tr,
    name,
    flags,
    setFlags,
  );
  const jump = (n: number) => {
    if (safety.alarm) {
      safety.open();
      return;
    }
    if (safety.guard(n)) {
      enable(true);
      seek(safety.trip!.at);
      return;
    }
    run(false);
    enable(true);
    eligible.current = n <= 0;
    seek(Math.max(0, Math.min(duration, n)));
  };
  const toggle = () => {
    if (safety.alarm) {
      safety.open();
      return;
    }
    if (!playing && time < duration && safety.guard(time)) return;
    if (!presenting) expand(true);
    if (!duration) {
      fail(
        tr(
          "เพิ่มคำสั่งในแผนภูมิหรือตรวจลิงก์ที่รอสัญญาณ|Add timed actions or check pending links",
        ),
      );
      return;
    }
    enable(true);
    if (time >= duration) {
      if (Object.keys(manual).length && !compile(parts).duration) {
        fail(
          tr(
            "กดถ่ายภาพในหน้าต่าง VISION เพื่อเริ่มรอบใหม่|Press Capture in VISION to start a new cycle",
          ),
        );
        return;
      }
      clearHistory();
      eligible.current = true;
      seek(0);
    }
    run(!playing);
  };
  useEffect(() => {
    if (!playing) return;
    let start = performance.now(),
      frame = 0;
    let completed = 0;
    // Captures and overrides latched during playback belong to one pass.
    // Its duration and yield may differ from the next pass, even after a seek.
    const transientCycle = Object.keys(latched).length > 0 || Object.keys(manual).length > 0;
    function tick(now: number) {
      const t = time + ((now - start) * speed) / 1000;
      if (safety.guard(t)) {
        seek(safety.trip!.at);
        return;
      }
      if (duration <= 0) return;
      const cycles = loop && !transientCycle
        ? Math.floor(t / duration)
        : Math.min(1, Math.floor(t / duration));
      if (cycles > completed) {
        const amount = cycles - completed - (eligible.current ? 0 : 1);
        eligible.current = true;
        completed = cycles;
        if (amount > 0) {
          count((c) => ({
            pass: c.pass + amount * perCycle.pass,
            ng: c.ng + amount * perCycle.ng,
            sorted: c.sorted + amount * (sorting?.total ?? 0),
          }));
        }
        if (loop && transientCycle) {
          // A partial pass does not count, but must still release its results.
          // Clearing the history rebuilds the chart and restarts this effect.
          clearHistory();
          seek(0);
          if (Object.keys(manual).length && !compile(parts).duration) run(false);
          return;
        }
      }
      if (t >= duration && !loop) {
        seek(duration);
        run(false);
        return;
      }
      seek(t % duration);
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [
    playing,
    speed,
    loop,
    duration,
    safety.alarm,
    safety.trip,
    safety.flags,
    chart,
  ]);
  useEffect(() => {
    const el = scroll.current;
    if (
      el &&
      playing &&
      (time * zoom > el.scrollLeft + el.clientWidth - 210 ||
        time * zoom < el.scrollLeft)
    )
      el.scrollLeft = Math.max(0, time * zoom - 50);
  }, [time, zoom, playing]);
  // Reconstruct at the exact shutter time even if playback skipped that frame.
  const frameAt = React.useCallback(
    (t: number) => sample(parts, blocks, t, chart.paths, false, chart.reports),
    [parts, chart, blocks],
  );
  const scene = useMemo(() => {
    if (!active) return parts;
    try {
      return frameAt(time);
    } catch {
      return null;
    }
  }, [active, parts, frameAt, time]);
  useEffect(() => {
    if (!scene) {
      reset();
      fail(tr("Mate ขัดกันระหว่างเคลื่อนที่|Mate conflict during playback"));
    }
  }, [scene]);
  const rows = parts.filter(
      (p) =>
        p.k === VISION ||
        !!p.drive ||
        (p.k >= 1 && p.k <= 5) ||
        (p.k >= 8 && p.k <= 14),
    ),
    current = blocks.find((b) => b.id === selected),
    afterIndex = current?.op === "Transfer" && roots.some(b => b.id === current.after && b.op === "Index"),
    device = parts.find((a) => a.id === current?.part),
    issue = current?.op === "Transfer" && transferIssue(parts, current);
  function update(id: number, actions: Action[]) {
    const next = parts.map((a) =>
      a.id === id ? { ...a, motion: { ...a.motion, actions } } : a,
    );
    return save(next);
  }
  function append(p: Part, op = operation(p)) {
    const end = Math.max(
      0,
      ...blocks.filter((b) => b.part === p.id && !b.waiting).map((b) => b.end),
    );
    // Avoid rounding an action into the preceding block.
    return add(p, Math.ceil(end * 100) / 100, op);
  }
  function add(p: Part, t: number, op = operation(p)) {
    const id =
      Math.max(
        0,
        ...parts.flatMap((x) => x.motion?.actions?.map((a) => a.id) ?? []),
      ) + 1;
    const saved = update(p.id, [
      ...(p.motion?.actions ?? []),
      {
        ...create(p, id, +Math.max(0, t).toFixed(2)),
        op,
        ...(p.k >= 10 && p.k <= 14
          ? {
              item: parts.find(isPickable)?.id,
              table: parts.find((a) => a.k === 4)?.id,
              station: 1,
            }
          : {}),
      },
    ]);
    if (!saved) return;
    choose(id);
    return id;
  }
  function selectCommand(id: number) {
    choose(id);
    const block = byCommand.get(id)?.block;
    if (block && !editing && !presenting)
      onCommand(block.part, block.op === "Inspect" ? block.id : 0);
  }
  function reveal(id?: number) {
    run(false);
    if (id) selectCommand(id);
    hideTip();
    flow(false);
    expand(true);
    requestAnimationFrame(() => {
      const el = scroll.current;
      const block = el?.querySelector<HTMLElement>(".block.chosen");
      if (!el || !block) return;
      block.scrollIntoView({ block: "nearest", inline: "nearest" });
      el.scrollLeft = Math.max(0, block.offsetLeft - 36);
      if (id) block.focus({preventScroll:true});
    });
  }
  // Extend the hit area into empty space only. Never steal an adjacent block's drag handles.
  function nearby(e: React.MouseEvent<HTMLDivElement>) {
    const target = (e.target as HTMLElement).closest<HTMLElement>(".block");
    if (target) return target;
    const lane = e.currentTarget;
    const x = e.clientX - lane.getBoundingClientRect().left;
    let nearest: HTMLElement | undefined, gap = 9;
    for (const node of Array.from(lane.querySelectorAll<HTMLElement>(".shortBlock"))) {
      const distance = Math.max(node.offsetLeft - x, x - node.offsetLeft - node.offsetWidth);
      if (distance < gap) {
        gap = distance;
        nearest = node;
      }
    }
    return nearest;
  }
  const tip = useRef<HTMLOutputElement>(null);
  useEffect(hideTip, [chart, zoom, playing, language]);
  function hideTip() {
    if (tip.current) tip.current.hidden = true;
  }
  function showBlockTip(e: React.PointerEvent<HTMLDivElement>) {
    const el = tip.current;
    const block = !e.buttons && nearby(e);
    if (!el || !block || !block.classList.contains("shortBlock")) return hideTip();
    const text = block.getAttribute("aria-label");
    if (!el.hidden && el.textContent === text) return;
    el.hidden = false;
    el.textContent = text;
    el.style.top = block.getBoundingClientRect().top - 35 + "px";
    el.style.left = Math.max(4, Math.min(e.clientX - 24, window.innerWidth - el.offsetWidth - 4)) + "px";
  }
  function quickActions(p: Part) {
    if (p.k === 5 || !rows.includes(p)) return null;
    const ops = [
      operation(p),
      ...(p.k === 1 ? ["Retract"] : p.k === 9 ? ["Release"] : []),
    ];
    return (
      <details className="propertyGroup" open>
        <summary>{tr("การเคลื่อนที่|Motion")}</summary>
        <div className="quickMotion">
          {ops.map((op) => (
            <button
              key={op}
              className="active"
              disabled={playing || editing}
              title={tr("เพิ่มท้ายแถวในแผนภูมิเวลา|Append to device timeline")}
              onClick={() => {
                if (!append(p, op)) return;
                reveal();
              }}
            >
              ＋ {tr(labels[op])}
            </button>
          ))}
        </div>
      </details>
    );
  }
  const [preview, setPreview] = useState<{
    id: number;
    left: number;
    width: number;
    text: string;
    x: number;
    y: number;
  }>();
  function drag(
    e: React.PointerEvent<HTMLButtonElement>,
    p: Part,
    b: Block,
    finish = false,
  ) {
    const el = e.currentTarget;
    if (
      !el.dataset.x ||
      b.occurrence ||
      b.waiting ||
      (b.op === "Inspect" && modeOf(b) === "manual")
    )
      return;
    const dx = e.clientX - Number(el.dataset.x);
    if (finish) {
      delete el.dataset.x;
      setPreview(undefined);
    }
    if (Math.abs(dx) <= 3) {
      setPreview(undefined);
      return;
    }
    const edge = el.dataset.dragSide;
    let start = b.start,
      value = b.value,
      seconds = b.end - b.begin;
    let detail = "";
    if (!edge) start = Math.max(0, +(start + dx / zoom).toFixed(2));
    else {
      const left = edge === "left";
      const t = Math.max(
        0.01,
        Math.min(
          left ? seconds + b.start : Infinity,
          +(seconds + (left ? -dx : dx) / zoom).toFixed(2),
        ),
      );
      const d = p.drive ?? p.d;
      switch (b.op) {
        case "Wait":
          value = t;
          break;
        case "Run":
          value =
            Math.max(
              0.01,
              t - (b.holds ?? []).reduce((n, h) => n + h.duration, 0),
            ) * d.speed;
          break;
        case "Feed":
          value = t * feedRate(p);
          break;
        case "Index":
          value = Math.max(1, Math.round(t / (p.motion?.index || 0.5)));
          break;
        case "Transfer":
          value = Math.max(0.01, t - 2 * (p.setup?.grip ?? 0));
          break;
        case "Rotate": {
          const d = p.drive!;
          const sign = Math.sign(b.to - b.from) || (b.from >= d.angle ? -1 : 1);
          value = Math.min(d.angle, Math.max(0, b.from + sign * t * d.jSpeed));
          detail = " • " + +value.toFixed(2) + "°";
          break;
        }
        case "Move": {
          const h = 1 / d.acc + 1 / d.dec,
            v = d.speed;
          const distance =
            t <= v * h ? (t * t) / (2 * h) : v * (t - (v * h) / 2);
          const sign =
            Math.sign(b.to - b.from) || (b.from >= d.stroke ? -1 : 1);
          value = Math.min(d.stroke, Math.max(0, b.from + sign * distance));
          break;
        }
      }
      value = +value.toFixed(4);
      seconds = timing(p, { ...b, value }, b.from).duration;
      if (b.op === "Run") {
        const travel = seconds;
        seconds += (b.holds ?? []).reduce(
          (n, h) => n + (h.at < travel ? h.duration : 0),
          0,
        );
      }
      if (left) start = Math.max(0, b.start + b.end - b.begin - seconds);
      if (["Run", "Move", "Feed"].includes(b.op))
        detail = " • " + value.toFixed(2) + " mm";
      if (b.op === "Index") detail = " × " + value;
    }
    if (finish) {
      if (start !== b.start || value !== b.value)
        change(b.id, { start, value });
      return;
    }
    const begin = b.begin + start - b.start;
    setPreview({
      id: b.id,
      left: begin * zoom,
      width: Math.max(10, seconds * zoom - 1),
      text: (edge ? seconds : begin).toFixed(3) + " s" + detail,
      x: Math.min(window.innerWidth - 191, Math.max(5, e.clientX - 70)),
      y: e.clientY - 48,
    });
  }
  function change(id: number, data: Partial<Action>) {
    const p = parts.find((p) => p.motion?.actions?.some((a) => a.id === id))!;
    update(
      p.id,
      p.motion!.actions!.map((a) => {
        if (a.id !== id) return a;
        const next = { ...a, ...data };
        if (
          data.after !== undefined &&
          data.after !== a.after &&
          !roots.some((b) => b.id === data.after && b.op === "Inspect")
        )
          delete next.when;
        if (next.op !== "Transfer" && roots.some(b => b.id === next.after && b.op === "Index"))
          delete next.when;
        if (next.op !== "Inspect") {
          delete next.trigger;
          delete next.processingMs;
        } else if (data.after !== undefined && !("trigger" in data)) {
          if (next.after < 0)
            next.trigger = sensorMode(modeOf(a)) ? a.trigger : { kind: "rise" };
          else if (sensorMode(modeOf(a)) || modeOf(a) === "manual")
            delete next.trigger;
        }
        return next;
      }),
    );
  }
  const button = (
    <button className="playPrimary" disabled={editing} onClick={toggle}>
      {playing ? tr("Ⅱ พัก|Ⅱ Pause") : tr("▶ เล่น|▶ Play")}
    </button>
  );
  const step = Math.max(1, Math.ceil(duration / 100)),
    span = Math.max(8, Math.ceil(duration) + 3);
  const drops = Array.from(chart.paths.values()).flatMap((f) =>
    (f.intervals ?? [[f.start, f.end]]).map(([start, end]) => ({ start, end })),
  );
  const pending = sequence.find(row => row.state === "waiting");
  const status = ended && pending
    ? tr("สิ้นเวลาแล้ว ยังรอ|Timeline ended, waiting for") + " #" + pending.block.id + " " +
      tr(labels[pending.block.op]) + " · " + pending.reason
    : editing
    ? tr("ยืนยันหรือยกเลิก Mate ก่อนเล่น|Finish editing the mate to play")
    : active && drops.some((f) => time >= f.start && time < f.end)
      ? tr("ชิ้นงานกำลังตก|Workpiece falling")
      : active && drops.some((f) => time >= f.end)
        ? tr("ชิ้นงานถึงพื้นแล้ว|Workpiece landed")
        : tr(
            "กด ＋ หรือดับเบิลคลิกที่ว่างเพื่อเพิ่มคำสั่ง คลิกบล็อกเพื่อแก้ไข ลากเพื่อย้ายเวลา|Use ＋ or double-click empty space to add. Click a block to edit or drag to move.",
          );
  const panel = (
    <footer className="timing">
      <div className="controls">
        {button}
        {safety.button}
        <button
          title={tr("หยุดและกลับไปเวลาเริ่มต้น|Stop and rewind")}
          onClick={reset}
        >
          ■ {tr("หยุด|Stop")}
        </button>
        <button
          title={tr("ไปเหตุการณ์ถัดไป|Jump to next event")}
          onClick={() =>
            jump(chart.events.find((n) => n > time + 0.00001) ?? 0)
          }
        >
          ▸| {tr("ถัดไป|Step")}
        </button>
        <button
          aria-pressed={loop}
          title={tr("เล่นซ้ำเมื่อจบรอบ|Repeat playback at cycle end")}
          className={loop ? "active" : ""}
          onClick={() => repeat(!loop)}
        >
          ↻ {tr("วนซ้ำ|Loop")}
        </button>
        <select
          title={tr("ความเร็วการเล่น|Playback speed")}
          aria-label="Playback speed"
          value={speed}
          onChange={(e) => rate(+e.target.value)}
        >
          {[0.25, 0.5, 1, 2].map((n) => (
            <option key={n} value={n}>
              {n}×
            </option>
          ))}
        </select>
        <TimelineClock time={time} duration={duration} pause={() => run(false)} jump={jump} tr={tr} />
        {sequence.length > 0 && (!presenting || ended) && (
          <SequenceList rows={sequence} reports={chart.reports} parts={parts} tr={tr} name={name}
            progress={sorting && !hiddenKpis.includes("vision") ? {
              checked: active ? sorting.checked(time) : 0,
              sorted: active ? sorting.sorted(time) : 0,
            } : undefined}
            missed={chart.missed.length} ended={ended} choose={presenting ? undefined : reveal} />
        )}
        <input
          type="range"
          aria-label={tr("เวลาเล่น|Playback position")}
          min={0}
          max={duration || 1}
          step=".001"
          value={time}
          onChange={(e) => jump(+e.target.value)}
        />
        {!presenting && (
          <>
            {" "}
            <button
              aria-expanded={open}
              onClick={() => expand(!open)}
              title={tr("เพิ่มและจัดลำดับคำสั่ง|Edit action sequence")}
            >
              {open ? "▾" : "▴"} {tr("แผนภูมิเวลา|Timing Chart")}
            </button>
            {open && (
              <>
                <button
                  title={tr("ย่อแผนภูมิเวลา|Zoom out timeline")}
                  onClick={() => scale(Math.max(25, zoom / 2))}
                >
                  −
                </button>
                <button
                  title={tr("ขยายแผนภูมิเวลา|Zoom in timeline")}
                  onClick={() => scale(Math.min(800, zoom * 2))}
                >
                  ＋
                </button>
              </>
            )}
          </>
        )}{" "}
      </div>
      {!presenting && open && (
        <>
          <div className="editor">
            <button className="active" onClick={() => flow(!graph)}>
              {graph ? "Timing Chart" : "Flowchart"}
            </button>
            {current && device ? (
              <>
                {preview && (
                  <output
                    className="dragHint"
                    style={{ left: preview.x, top: preview.y }}
                  >
                    {preview.text}
                  </output>
                )}
                <button onClick={() => choose(0)}>{tr("เสร็จ|Done")}</button>
                <select
                  aria-label="Action"
                  value={current.op}
                  onChange={(e) =>
                    change(selected, {
                      op: e.target.value,
                      value:
                        e.target.value === "Wait"
                          ? 1
                          : create(device, 0, 0).value,
                    })
                  }
                >
                  {[
                    operation(device),
                    ...(device.k === 1 ? ["Retract"] : []),
                    ...(device.k === 9 ? ["Release"] : []),
                    ...(device.k >= 10 && device.k <= 14
                      ? ["MoveJ", "MoveL"]
                      : []),
                    "Wait",
                  ].map((op) => (
                    <option value={op} key={op}>
                      {tr(labels[op])}
                    </option>
                  ))}
                </select>
                {["MoveJ", "MoveL"].includes(current.op) && (
                  <select
                    aria-label="Teach point"
                    value={current.point ?? 0}
                    onChange={(e) =>
                      change(selected, { point: +e.target.value })
                    }
                  >
                    {device.setup?.points?.length ? (
                      device.setup.points.map((pt, i) => (
                        <option key={i} value={i}>
                          P{i + 1}
                        </option>
                      ))
                    ) : (
                      <option>{tr("บันทึกจุดก่อน|Teach a point first")}</option>
                    )}
                  </select>
                )}
                {current.op === "Transfer" && (
                  <>
                    <label>
                      {tr("หยิบ|Pick")}
                      <select
                        aria-label="Pick item"
                        value={current.item ?? 0}
                        onChange={(e) =>
                          change(selected, { item: +e.target.value })
                        }
                      >
                        <option disabled value={0}>
                          {parts.some(isPickable)
                            ? tr("เลือก…|Select…")
                            : tr("เพิ่มชิ้นงาน|Add workpiece")}
                        </option>
                        {parts.filter(isPickable).map((a) => (
                          <option value={a.id} key={a.id}>
                            {name(a)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      {tr("วาง|Place")}
                      <select
                        aria-label="Place table"
                        value={current.table ?? 0}
                        onChange={(e) =>
                          change(selected, {
                            table: +e.target.value,
                            fixedStation: undefined,
                            station: 1,
                          })
                        }
                      >
                        <option disabled value={0}>
                          {parts.some(isDestination)
                            ? tr("เลือก…|Select…")
                            : tr("เพิ่มจุดวาง เช่น ถาด|Add destination, e.g. tray")}
                        </option>
                        {parts.filter(isDestination).map((a) => (
                          <option value={a.id} key={a.id}>
                            {name(a)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <select
                      hidden={
                        !parts.some((a) => a.id === current.table && a.k === 4)
                      }
                      aria-label="Station"
                      value={current.station ?? 1}
                      onChange={(e) =>
                        change(selected, { station: +e.target.value })
                      }
                    >
                      {Array.from(
                        {
                          length:
                            parts.find(
                              (a) => a.id === current.table && a.k === 4,
                            )?.d.stations ?? 0,
                        },
                        (_, i) => (
                          <option key={i} value={i + 1}>
                            {tr(current.fixedStation ? "สถานี|Station" : "เบ้า|Pocket")} {i + 1}
                          </option>
                        ),
                      )}
                    </select>
                    {parts.some((a) => a.id === current.table && a.k === 4) && (
                      <label>
                        <input
                          type="checkbox"
                          checked={!!current.fixedStation}
                          onChange={(e) =>
                            change(selected, { fixedStation: e.target.checked })
                          }
                        />
                        {tr("วางที่ตำแหน่งเดิมทุกครั้ง|Fixed loading position")}
                      </label>
                    )}
                  </>
                )}
                {!(
                  current.op === "Inspect" && modeOf(current) === "manual"
                ) && (
                  <label>
                    {current.after ? tr("หน่วง|Delay") : tr("เริ่ม|Start")} (s)
                    <input
                      type="number"
                      min="0"
                      step=".1"
                      value={current.start}
                      onChange={(e) =>
                        change(selected, {
                          start: Math.max(0, +e.target.value),
                        })
                      }
                    />
                  </label>
                )}
                {[
                  "Move",
                  "Rotate",
                  "Run",
                  "Feed",
                  "Transfer",
                  "Index",
                  "Wait",
                ].includes(current.op) && (
                  <label>
                    {["Wait", "Transfer"].includes(current.op)
                      ? "s"
                      : current.op === "Index"
                        ? tr("ครั้ง|Steps")
                        : current.op === "Rotate"
                          ? tr("ไปที่ °|To °")
                          : current.op === "Move"
                            ? tr("ไปที่ mm|To mm")
                            : tr("ระยะ mm|Run mm")}
                    <input
                      type="number"
                      min="0"
                      disabled={
                        current.op === "Transfer" && !!device.setup?.auto
                      }
                      value={
                        current.legs
                          ? +current.legs.reduce((s, n) => s + n, 0).toFixed(3)
                          : current.value
                      }
                      onChange={(e) =>
                        change(selected, {
                          value:
                            current.op === "Index"
                              ? Math.max(1, Math.round(+e.target.value))
                              : device.drive && current.op !== "Wait"
                                ? Math.min(
                                    device.drive.mode === 2
                                      ? device.drive.stroke
                                      : device.drive.angle,
                                    Math.max(0, +e.target.value),
                                  )
                                : Math.max(0, +e.target.value),
                        })
                      }
                    />
                  </label>
                )}
                {current.op === "Inspect" && (
                  <>
                    <button popoverTarget="triggerOptions">
                      ⚡ {tr(kinds[modeOf(current)])}
                    </button>
                    <div popover="auto" id="triggerOptions">
                      <TriggerEditor
                        action={device.motion!.actions!.find(
                          (a) => a.id === current.id,
                        )!}
                        parts={parts}
                        name={name}
                        tr={tr}
                        change={(a) => change(a.id, a)}
                      />
                      <button
                        popoverTarget="triggerOptions"
                        popoverTargetAction="hide"
                      >
                        {tr("เสร็จ|Done")}
                      </button>
                    </div>
                  </>
                )}
                {!(
                  current.op === "Inspect" && modeOf(current) === "manual"
                ) && (
                  <label>
                    {tr("เริ่มหลัง|After")}
                    <select
                      aria-label="Start after"
                      value={current.after}
                      onChange={(e) =>
                        change(selected, { after: +e.target.value, start: 0 })
                      }
                    >
                      <option value={0}>—</option>
                      {roots
                        .filter((b) => b.id !== selected)
                        .map((b) => (
                          <option key={b.id} value={b.id}>
                            #{b.id} {tr(labels[b.op])}
                          </option>
                        ))}
                      {rows
                        .filter((p) => p.k === 5)
                        .map((p) => (
                          <option key={p.id} value={-p.id}>
                            {name(p)}{" "}
                            {current.trigger?.kind === "fall" ? "OFF" : "ON"}
                          </option>
                        ))}
                    </select>
                  </label>
                )}
                {(afterIndex || current.when ||
                  roots.some(
                    (b) => b.id === current.after && b.op === "Inspect",
                  )) && (
                  <label>
                    {afterIndex ? tr("ผลของชิ้นนี้|Part result") : tr("ผลตรวจ|Result")}
                    <select
                      aria-label="Inspection result"
                      value={current.when ?? ""}
                      title={afterIndex ? tr("ดูผลเมื่อหมุนจบรวมเวลาหน่วง ถ้ามี NG แม้ครั้งเดียวให้คัดออก|Check at index end plus delay. Any NG rejects this part.") : tr(
                        "ทำครั้งเดียวเมื่อได้ผลที่เลือกครั้งแรกในรอบ|Run once on the first matching result per cycle",
                      )}
                      onChange={(e) =>
                        change(selected, {
                          when:
                            e.target.value === "ok"
                              ? "ok"
                              : e.target.value === "ng"
                                ? "ng"
                                : undefined,
                        })
                      }
                    >
                      <option value="">{afterIndex ? tr("ไม่เช็กผล|Ignore") : tr("ทุกผล|Any")}</option>
                      <option value="ok">OK</option>
                      <option value="ng">NG</option>
                    </select>
                  </label>
                )}
                {current.op === "Inspect" && (
                  <small className="inspectClock">
                    {settleTime(current) > 0
                      ? settleTime(current) * 1000 + " + "
                      : ""}
                    {device.d.delay} + {processingMs(device, current)} ms
                  </small>
                )}
                <strong>
                  {issue
                    ? tr(issue)
                    : current.waiting
                      ? !ended && byCommand.get(current.id)?.state === "skipped"
                        ? tr("ตามเงื่อนไข|Conditional")
                        : byCommand.get(current.id)?.reason
                      : (current.end - current.begin).toFixed(3) + " s"}
                </strong>
                <button
                  onClick={() => {
                    save(
                      parts.map((p) =>
                        p.motion?.actions
                          ? {
                              ...p,
                              motion: {
                                ...p.motion,
                                actions: p.motion.actions
                                  .filter((a) => a.id !== selected)
                                  .map((a) =>
                                    a.after === selected
                                      ? { ...a, after: 0 }
                                      : a,
                                  ),
                              },
                            }
                          : p,
                      ),
                    );
                    choose(0);
                  }}
                >
                  {tr("ลบบล็อก|Remove block")}
                </button>
              </>
            ) : (
              <strong>
                {graph
                  ? tr(
                      "ลากบล็อกต้นทางไปยังปลายทางเพื่อเชื่อม หรือคลิกจุดแล้วเลือกปลายทาง|Drag from source to destination or click a dot then a destination",
                    )
                  : status}
              </strong>
            )}
          </div>
          {graph ? (
            <Flow
              blocks={roots.map(
                (b) =>
                  blocks.find(
                    (x) =>
                      x.id === b.id &&
                      !x.waiting &&
                      time >= x.begin &&
                      time < x.end,
                  ) ?? b,
              )}
              parts={scene ?? parts}
              name={name}
              choose={selectCommand}
              selected={selected}
              change={change}
              time={time}
              tr={tr}
            />
          ) : (
            <div className="tracks" ref={scroll} onScroll={hideTip}>
              <output ref={tip} hidden className="dragHint" />
              <div style={{ width: 170 + span * zoom, position: "relative" }}>
                <div className="track">
                  <b>{tr("อุปกรณ์|Device")}</b>
                  <div
                    className="lane"
                    onClick={(e) =>
                      jump(
                        (e.clientX -
                          e.currentTarget.getBoundingClientRect().left) /
                          zoom,
                      )
                    }
                  >
                    {Array.from({ length: Math.ceil(span / step) }, (_, i) => (
                      <small key={i} style={{ left: i * step * zoom + 3 }}>
                        {i * step}s
                      </small>
                    ))}
                  </div>
                </div>
                {rows.map((p) => (
                  <div className="track" key={p.id}>
                    <b>
                      {p.k !== 5 && (
                        <button
                          className="addCommand"
                          title={tr("เพิ่มคำสั่ง|Add action") + " · " + name(p)}
                          onClick={() => append(p)}
                        >
                          ＋
                        </button>
                      )}
                      <span className="deviceName" title={name(p)}>
                        {name(p)}
                      </span>
                      {p.k === 5
                        ? scene?.find((a) => a.id === p.id)?.d.on
                          ? "🟢"
                          : "🔴"
                        : ""}
                    </b>
                    <div
                      className="lane"
                      style={{ backgroundSize: zoom + "px 100%" }}
                      title={p.k === 5 ? undefined : tr("ดับเบิลคลิกที่ว่างเพื่อเพิ่มคำสั่ง|Double-click empty space to add an action")}
                      onPointerMove={showBlockTip}
                      onPointerLeave={hideTip}
                      onPointerDown={hideTip}
                      onClick={(e) => {
                        const hit = nearby(e);
                        if (hit) {
                          run(false);
                          selectCommand(Number(hit.dataset.action));
                        }
                      }}
                      onDoubleClick={(e) => {
                        if (p.k !== 5 && !nearby(e))
                          add(p, (e.clientX - e.currentTarget.getBoundingClientRect().left) / zoom);
                      }}
                    >
                      {signals
                        .filter((s) => s.id === p.id)
                        .map((s, i) => (
                          <i
                            key={i}
                            style={{
                              left: s.start * zoom,
                              width: Math.max(3, (s.end - s.start) * zoom),
                            }}
                          />
                        ))}
                      {chart.missed
                        .filter((m) => m.camera === p.id)
                        .map((m, i) => (
                          <i
                            key={"miss" + i}
                            className="missedTrigger"
                            style={{ left: m.time * zoom }}
                            title={
                              tr(
                                "พลาดการถ่าย กล้องยังไม่พร้อม|Missed trigger, camera busy",
                              ) +
                              " · " +
                              m.time.toFixed(3) +
                              " s" +
                              (m.source ? " · #" + m.source : "")
                            }
                          />
                        ))}
                      {blocks
                        .filter((b) => b.part === p.id)
                        .map((b, i) => {
                          const short = !b.waiting && (b.end - b.begin) * zoom < 65;
                          const detail = byCommand.get(b.id);
                          const skipped = ended && detail?.state === "skipped";
                          const caption = "#" + b.id + " " + tr(labels[b.op]) +
                            (b.when ? " · " + b.when.toUpperCase() : "") +
                            (b.source ? " · " + tr("ชิ้นงาน|Part") + " #" + b.source : "") + " · " +
                            (b.waiting
                              ? (!ended && detail?.state === "skipped" ? tr("ตามเงื่อนไข|Conditional") : detail?.reason)
                              : (b.end - b.begin).toFixed(3) + " s");
                          const resize =
                            !b.waiting &&
                            ([
                              "Wait",
                              "Move",
                              "Rotate",
                              "Run",
                              "Feed",
                              "Index",
                            ].includes(b.op) ||
                              (b.op === "Transfer" && !p.setup?.auto));
                          return (
                            <button
                              key={b.id + "-" + b.occurrence}
                              aria-label={caption}
                              data-result={b.when}
                              data-action={b.id}
                              title={b.waiting ? caption : short ? "" :
                                "#" +
                                b.id +
                                " " +
                                tr(labels[b.op]) +
                                (b.when
                                  ? " · " +
                                    b.when.toUpperCase() +
                                    " ← #" +
                                    b.after
                                  : "") +
                                (b.source
                                  ? " · " +
                                    tr("ชิ้นงาน|Part") +
                                    " #" +
                                    b.source +
                                    " @ " +
                                    b.begin.toFixed(3) +
                                    " s ·"
                                  : "") +
                                " " +
                                (b.end - b.begin).toFixed(3) +
                                " s" +
                                (resize
                                  ? tr(
                                      " • ลากขอบเพื่อปรับเวลา | • Drag an edge to resize",
                                    )
                                  : tr(
                                      " • เวลาตามสเปกหรือรอสัญญาณ| • Device timing or pending trigger",
                                    ))
                              }
                              className={
                                "block " +
                                (longest?.id === b.id ? "bottleneck " : "") +
                                (b.id === selected ? "chosen " : "") +
                                (short ? "shortBlock " : "") +
                                (skipped ? "skipped " : "") +
                                (b.waiting ? "waiting" : "")
                              }
                              style={{
                                left:
                                  preview?.id === b.id &&
                                  !b.occurrence &&
                                  !b.waiting
                                    ? preview.left
                                    : b.waiting
                                      ? (duration + 0.2) * zoom + i * 70
                                      : b.begin * zoom,
                                width:
                                  preview?.id === b.id &&
                                  !b.occurrence &&
                                  !b.waiting
                                    ? preview.width
                                    : b.waiting
                                      ? 68
                                      : Math.max(
                                          10,
                                          (b.end - b.begin) * zoom - 1,
                                        ),
                              }}
                              onClick={(e) => {
                                e.stopPropagation();
                                selectCommand(b.id);
                              }}
                              onPointerDown={(e) => {
                                run(false);
                                choose(b.id);
                                e.currentTarget.setPointerCapture(e.pointerId);
                                e.currentTarget.dataset.x = String(e.clientX);
                                e.currentTarget.dataset.dragSide =
                                  (e.target as HTMLElement).dataset.edge ?? "";
                              }}
                              onPointerMove={(e) => drag(e, p, b)}
                              onPointerUp={(e) => drag(e, p, b, true)}
                              onLostPointerCapture={(e) => {
                                delete e.currentTarget.dataset.x;
                                setPreview(undefined);
                              }}
                            >
                              {resize && (
                                <>
                                  <span data-edge="left" />
                                  <span data-edge="right" />
                                </>
                              )}
                              {b.holds?.map((h, j, holds) => (
                                <i
                                  key={j}
                                  className="pauseStripe"
                                  style={{
                                    left:
                                      (100 *
                                        (h.at +
                                          holds
                                            .slice(0, j)
                                            .reduce(
                                              (n, x) => n + x.duration,
                                              0,
                                            ))) /
                                        (b.end - b.begin) +
                                      "%",
                                    width:
                                      (100 * h.duration) / (b.end - b.begin) +
                                      "%",
                                  }}
                                />
                              ))}
                              {b.op === "Inspect" && !b.waiting && (
                                <i
                                  className="captureTick"
                                  style={{
                                    left:
                                      (100 *
                                        (p.d.delay + settleTime(b) * 1000)) /
                                        (p.d.delay +
                                          processingMs(p, b) +
                                          settleTime(b) * 1000) +
                                      "%",
                                  }}
                                />
                              )}
                              {b.when && b.when.toUpperCase() + " "}
                              {b.source
                                ? "#" + b.source
                                : "#" +
                                  b.id +
                                  " " +
                                  (skipped ? tr("ข้าม|Skip") : b.waiting ? "…" : tr(labels[b.op]))}
                            </button>
                          );
                        })}
                    </div>
                  </div>
                ))}
                <div className="cursor" style={{ left: 170 + time * zoom }} />
              </div>
            </div>
          )}
        </>
      )}
    </footer>
  );
  return {
    quickActions,
    kpi,
    safety,
    panel,
    reset,
    active,
    playing,
    open,
    expand,
    time,
    frameAt,
    jump,
    toggle,
    visits: chart.visits,
    reports: chart.reports,
    missed: chart.missed,
    shoot: (id: number) => {
      if (editing || safety.guard(time)) return;
      const fresh = time >= duration;
      const t = fresh ? 0 : time;
      if (fresh) {
        eligible.current = true;
        latch({});
      }
      setManual((prev) => {
        const events = fresh ? {} : prev;
        return {
          ...events,
          [id]: [...(events[id] ?? []), t].sort((a, b) => a - b),
        };
      });
      enable(true);
      seek(t);
      run(true);
    },
    forced,
    force: (id: number, mode: Override) => {
      if (active && (tracked || blocks.some((b) => b.when)))
        latch(
          Object.fromEntries(
            chart.reports
              .filter((r) => r.end <= time)
              .map((r) => [r.key, r.mode]),
          ),
        );
      else latch({});
      force((prev) => ({ ...prev, [id]: mode }));
    },
    scene: scene ?? parts,
  };
}
