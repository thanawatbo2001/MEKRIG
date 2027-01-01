import { useState, type RefObject } from "react";
import { defaultOutput } from "./illumination";
import { Layers, Power, Unlink } from "lucide-react";
import type { Part } from "./model";
import { detachChild } from "./motion";
import { isVisionLight, RING_LIGHT, VISION } from "./visionLogic";
import {
  bodyDepth,
  housingEnd,
  canMount,
  isMounted,
  lightsOn,
  mountWarnings,
  suggestedDistance,
} from "./lightMount";
import "./lightMounts.css";

type Props = {
  part: Part;
  parts: Part[];
  tr: (text: string) => string;
  name: (p: Part) => string;
  update: (light: Part) => void;
  preview: RefObject<((part?: Part) => void) | null>;
};

const colors = [
  ["#ffffff", "ขาว|White"],
  ["#ffbe70", "อำพัน|Amber"],
  ["#ff3745", "แดง|Red"],
  ["#45ff85", "เขียว|Green"],
  ["#49ceff", "ฟ้า|Cyan"],
  ["#5272ff", "น้ำเงิน|Blue"],
];

function OutputControls({
  part,
  name,
  tr,
  update,
  preview,
}: Omit<Props, "parts">) {
  const output = part.lightOutput ?? defaultOutput;
  const { enabled, power, color } = output;
  const [draft, setDraft] = useState<number>();
  const apply = (patch: Partial<typeof output>) =>
    update({ ...part, lightOutput: { ...output, ...patch } });
  // A single drag is one undo step, even with a long timeline.
  function finish(save: boolean) {
    if (draft === undefined) return;
    preview.current?.();
    setDraft(undefined);
    if (save && draft !== power) apply({ power: draft });
  }
  const label = (key: string) => tr(key) + " · " + name(part);
  return (
    <div className="lampOutput">
      <div>
        <button
          type="button"
          aria-pressed={enabled}
          aria-label={label("เปิดไฟ|Light on")}
          onClick={() => apply({ enabled: !enabled })}
        >
          <Power size={14} />
          {tr(enabled ? "เปิด|On" : "ปิด|Off")}
        </button>
        <i style={{ backgroundColor: color }} />
        <select
          aria-label={label("สีแสง|Light color")}
          value={color}
          onChange={(e) => apply({ color: e.target.value })}
        >
          {!colors.some(([hex]) => hex === color) && (
            <option value={color}>{color}</option>
          )}
          {colors.map(([hex, text]) => (
            <option value={hex} key={hex}>
              {tr(text)}
            </option>
          ))}
        </select>
      </div>
      <label>
        {tr("ความสว่าง|Intensity")}
        <input
          aria-label={label("ความสว่าง|Intensity")}
          type="range"
          min="0"
          max="100"
          value={draft ?? power}
          onChange={(e) => {
            const value = e.target.valueAsNumber;
            setDraft(value);
            preview.current?.({
              ...part,
              lightOutput: { ...output, power: value },
            });
          }}
          onPointerUp={() => finish(true)}
          onKeyUp={() => finish(true)}
          onBlur={() => finish(true)}
          onPointerCancel={() => finish(false)}
        />
        <output>{draft ?? power}%</output>
      </label>
    </div>
  );
}

const mm = (n: number) => +n.toFixed(3);

export function LightMounts({ part, parts, tr, name, update, preview }: Props) {
  const onCamera = part.k === VISION;
  const camera = onCamera
    ? part
    : isMounted(part)
      ? parts.find((p) => p.id === part.parent)
      : undefined;
  const lights = camera ? lightsOn(parts, camera) : [];
  const choices = onCamera
    ? parts.filter(
        (a) => isVisionLight(a.k) && !isMounted(a) && canMount(parts, a, part),
      )
    : parts.filter((a) => a.k === VISION && canMount(parts, part, a));
  const visible = lights.filter((a) => onCamera || a.id === part.id);
  if (onCamera && !lights.length && !choices.length) return null;

  function mount(id: number) {
    const item = choices.find((a) => a.id === id);
    if (!item) return;
    const cam = onCamera ? part : item;
    const light = onCamera ? item : part;
    update({
      ...light,
      parent: cam.id,
      moving: false,
      lightDistance: suggestedDistance(parts, light, cam),
    });
  }
  const length = Math.max(
    camera?.d.wd ?? 0,
    ...lights.map((a) => Math.max(housingEnd(a), a.lightDistance)),
  );
  const detach = (light: Part) => update(detachChild(parts, light));
  const menu = tr(
    onCamera ? "ติดตั้งไฟเพิ่ม|Mount another light" : "ติดตั้งกับกล้อง|Mount on camera",
  );
  return (
    <div className="lightMounts">
      <strong>
        <Layers size={16} />
        {tr("ไฟบนแกนเลนส์|Lens-axis lights")}
      </strong>
      {!onCamera && !choices.length ? (
        <small>
          {tr(
            part.fixed || part.mates?.some((m) => !m.off)
              ? "ปลดล็อกหรือพัก Mate ของไฟก่อนติดตั้ง|Float the light or suppress its mates before mounting."
              : "เพิ่มกล้องตรวจสอบแยกจากชุดไฟนี้ แล้วเลือกกล้องเพื่อติดตั้งไฟ|Add a separate inspection camera, then select it to mount this light.",
          )}
        </small>
      ) : (
        choices.length > 0 && (
          <select
            aria-label={menu}
            value={onCamera ? 0 : (camera?.id ?? 0)}
            onChange={(e) => mount(+e.target.value)}
          >
            <option disabled value={0}>
              {menu}…
            </option>
            {choices.map((a) => (
              <option key={a.id} value={a.id}>
                {name(a)}
              </option>
            ))}
          </select>
        )
      )}
      {camera && visible.length > 0 && (
        <>
          <div className="axisEnds">
            <span>{tr("หน้าเลนส์|Lens face")}</span>
            <span>WD {mm(camera.d.wd)} mm</span>
          </div>
          <div className="axisTrack" aria-hidden="true">
            {lights.map((light) => {
              const end = Math.max(0, housingEnd(light));
              const start = Math.max(0, end - bodyDepth(light));
              return (
                <i
                  key={light.id}
                  className={light.k === RING_LIGHT ? "ringBand" : "coaxBand"}
                  style={{
                    left: (start / length) * 100 + "%",
                    width: ((end - start) / length) * 100 + "%",
                    opacity: !onCamera && light.id !== part.id ? 0.25 : 1,
                  }}
                />
              );
            })}
            <b style={{ left: (camera.d.wd / length) * 100 + "%" }} />
          </div>
          <small>
            {tr("หน้าเลนส์ → ช่องออกไฟ (mm)|Lens face → light exit (mm)")}
          </small>
          {visible.map((light) => {
            const d = light.lightDistance;
            const gap = camera.d.wd - d;
            const label = name(light);
            const remove = tr("ถอดไฟ|Detach") + " " + label;
            return (
              <div className="mountRow" key={light.id}>
                <div className="mountControls">
                  <i
                    className={light.k === RING_LIGHT ? "ringBand" : "coaxBand"}
                  />
                  <span title={label}>{label}</span>
                  <input
                    type="number"
                    min={0}
                    max={100000}
                    step="any"
                    key={d}
                    aria-label={tr("ระยะจากเลนส์|Lens distance") + " · " + label}
                    defaultValue={mm(d)}
                    onKeyDown={(e) => {
                      if (e.key === "Escape")
                        e.currentTarget.value = String(mm(d));
                      if (e.key === "Escape" || e.key === "Enter")
                        e.currentTarget.blur();
                    }}
                    onBlur={(e) => {
                      const n = e.target.valueAsNumber;
                      if (n >= 0 && n <= 100000 && n !== mm(d))
                        update({ ...light, lightDistance: n });
                      else e.target.value = String(mm(d));
                    }}
                  />
                  <button
                    aria-label={remove}
                    title={remove}
                    onClick={() => detach(light)}
                  >
                    <Unlink size={15} />
                  </button>
                </div>
                <small>
                  {tr(gap >= 0 ? "เหลือถึง WD|Gap to WD" : "เลย WD|Beyond WD")}{" "}
                  {mm(Math.abs(gap))} mm
                </small>
                <OutputControls
                  preview={preview}
                  part={light}
                  name={name}
                  tr={tr}
                  update={update}
                />
                {mountWarnings(camera, light, lights).map((warning) => (
                  <small className="mountWarning" key={warning}>
                    ⚠ {tr(warning)}
                  </small>
                ))}
              </div>
            );
          })}
          <small className="lampNote">
            {tr(
              "แสงมีผลเฉพาะภาพกล้อง ผล Auto ยังใช้รูปทรงและ WD|Lighting affects the feed. Auto uses geometry and WD.",
            )}
          </small>
        </>
      )}
    </div>
  );
}
