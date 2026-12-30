import type { Part } from "./model";
import type { Action } from "./motion";
import { kinds, modeOf, sensorMode, type Kind, type Trigger } from "./triggers";

export function TriggerEditor({
  action: a,
  parts,
  name,
  tr,
  change,
}: {
  action: Action;
  parts: Part[];
  name: (p: Part) => string;
  tr: (s: string) => string;
  change: (next: Action) => void;
}) {
  const kind = modeOf(a),
    sensor = sensorMode(kind),
    t = a.trigger ?? { kind };
  const sensors = parts.filter((p) => p.k === 5),
    belts = parts.filter((p) => p.k === 3);
  const needBelt = t.stop || kind === "encoder";
  const belt = belts.find((p) => p.id === t.belt);
  const update = (patch: Partial<Trigger>) =>
    change({ ...a, trigger: { ...t, ...patch } });
  const switchKind = (k: Kind) => {
    const useSensor = sensorMode(k);
    const after = useSensor
      ? a.after < 0
        ? a.after
        : -(sensors[0]?.id ?? 0)
      : k === "manual"
        ? 0
        : Math.max(a.after, 0);
    change({
      ...a,
      after,
      when: after > 0 ? a.when : undefined,
      start: after === a.after && k !== "manual" ? a.start : 0,
      trigger:
        k === "timeline"
          ? undefined
          : {
              kind: k,
              ...(useSensor
                ? {
                    belt: belt?.id ?? belts[0]?.id,
                    stop: t.stop,
                    settle: t.settle,
                    distance: t.distance,
                  }
                : {}),
            },
    });
  };
  const number = (
    key: "distance" | "settle" | "fps" | "frames",
    label: string,
    defaultValue: number,
    min = 0,
    max = 100000,
  ) => {
    const value = t[key] ?? defaultValue;
    return (
      <label>
        {tr(label)}
        <input
          type="number"
          key={key + value}
          min={min}
          max={max}
          step={key === "frames" ? 1 : "any"}
          defaultValue={value}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
          onBlur={(e) => {
            const n = e.target.valueAsNumber;
            if (
              n >= min &&
              n <= max &&
              n !== value &&
              (key !== "frames" || Number.isInteger(n))
            )
              update({ [key]: n });
            else e.target.value = String(value);
          }}
        />
      </label>
    );
  };
  return (
    <fieldset className="triggerEditor">
      <legend>Trigger #{a.id}</legend>
      <label>
        {tr("ประมวลผลต่อภาพ (ms)|Processing per shot (ms)")}
        <input
          type="number"
          min={1}
          max={100000}
          step="any"
          key={a.id + ":" + a.processingMs}
          placeholder={tr("ตามกล้อง|Camera default")}
          defaultValue={a.processingMs ?? ""}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
          onBlur={(e) => {
            const input = e.currentTarget;
            const ms = input.value === "" ? undefined : input.valueAsNumber;
            if (!input.validity.valid)
              input.value = String(a.processingMs ?? "");
            else if (ms !== a.processingMs) change({ ...a, processingMs: ms });
          }}
        />
      </label>
      <label>
        {tr("สั่งถ่าย|Trigger")}
        <select
          aria-label="Trigger mode"
          value={kind}
          onChange={(e) => switchKind(e.target.value as Kind)}
        >
          {Object.entries(kinds).map(([k, label]) => (
            <option key={k} value={k}>
              {tr(label)}
            </option>
          ))}
        </select>
      </label>
      {sensor && (
        <>
          <label>
            {tr("เซนเซอร์|Sensor")}
            <select
              aria-label="Trigger sensor"
              value={-a.after}
              onChange={(e) =>
                change({ ...a, after: -Number(e.target.value), trigger: t })
              }
            >
              {!sensors.some((s) => s.id === -a.after) && (
                <option value={-a.after} disabled>
                  {tr("เลือกเซนเซอร์|Select sensor")}
                </option>
              )}
              {sensors.map((p) => (
                <option key={p.id} value={p.id}>
                  {name(p)}
                </option>
              ))}
            </select>
          </label>
          {kind === "encoder" &&
            number("distance", "ระยะ (mm)|Travel (mm)", 50)}
          <label>
            {tr("ขณะถ่าย|Belt motion")}
            <select
              aria-label="Belt motion"
              value={t.stop ? "stop" : "run"}
              onChange={(e) =>
                update({
                  stop: e.target.value === "stop",
                  belt: belt?.id ?? belts[0]?.id,
                })
              }
            >
              <option value="run">{tr("วิ่งต่อเนื่อง|On the fly")}</option>
              <option value="stop">{tr("หยุดถ่าย|Stop & inspect")}</option>
            </select>
          </label>
          {needBelt && (
            <label>
              {tr("สายพาน|Conveyor")}
              <select
                aria-label="Trigger conveyor"
                value={belt?.id ?? 0}
                onChange={(e) => update({ belt: +e.target.value })}
              >
                {!belt && (
                  <option value={0} disabled>
                    {tr("เลือกสายพาน|Select belt")}
                  </option>
                )}
                {belts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {name(p)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {t.stop && number("settle", "รอนิ่ง (ms)|Settle (ms)", 100)}
          <small>
            {!sensors.some((s) => s.id === -a.after)
              ? tr("เพิ่มหรือเลือกเซนเซอร์ก่อน|Add or select a sensor")
              : needBelt && !belt?.motion?.actions?.some((r) => r.op === "Run")
                ? tr("เลือกสายพานที่มีคำสั่งเดิน|Select a belt with a Run block")
                : kind === "fall"
                  ? tr(
                      "ถ่ายเมื่อชิ้นงานพ้นลำแสง|Trigger as each part clears the beam",
                    )
                  : kind === "encoder"
                    ? tr("วัดระยะจากจุดที่เซนเซอร์ ON|Travel from sensor ON")
                    : tr(
                        "ถ่ายทุกครั้งที่บังลำแสง เว้นช่องว่างระหว่างชิ้น|Trigger on each entry. Leave space between parts.",
                      )}
          </small>
        </>
      )}
      {kind === "burst" && (
        <>
          {number("fps", "FPS", 2, 0.1, 500)}
          {number("frames", "จำนวนภาพ|Frames", 5, 1, 500)}
          <small>{tr("ข้ามจังหวะที่กล้องยังไม่พร้อม|Busy frames are skipped")}</small>
        </>
      )}
      {kind === "manual" && (
        <small>
          {tr("กดถ่ายภาพในหน้าต่าง VISION|Press Capture in the VISION panel")}
        </small>
      )}
      {kind === "timeline" && (
        <small>
          {tr("ตั้งเวลาเริ่มที่บล็อกในแผนภูมิ|Set the start time on the timeline")}
        </small>
      )}
    </fieldset>
  );
}
