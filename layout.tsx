import React, { useState, useEffect } from "react";
import {
  GripVertical,
  ChevronLeft,
  ChevronRight,
  PanelsTopLeft,
  PanelLeft,
  PanelBottom,
  PanelRight,
  Maximize2,
  Minimize2,
  SquareArrowOutUpRight,
} from "lucide-react";
type Id = "library" | "properties" | "timeline";
type Box = {
  folded?: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
  float: boolean;
};
const defaults: Record<Id, Box> = {
  library: { x: 0, y: 0, w: 228, h: 520, float: false },
  properties: { x: 0, y: 0, w: 278, h: 540, float: false },
  timeline: { x: 0, y: 0, w: 900, h: 276, float: false },
};
const key = "machinesim.layout.v1";
const clamp = (n: number, min: number, max: number) =>
  Math.max(min, Math.min(max, n));
const viewport = () => ({
  w: Math.max(930, innerWidth),
  h: Math.max(350, innerHeight - 128),
});
export function useLayout(
  open: boolean,
  expand: (v: boolean) => void,
  tr: (s: string) => string,
) {
  const [layout, set] = useState(() => {
    try {
      const value = JSON.parse(localStorage.getItem(key) ?? "null");
      if (
        value &&
        Object.keys(defaults).every((id) =>
          ["x", "y", "w", "h"].every((k) => Number.isFinite(value[id][k])),
        )
      )
        return value as typeof defaults;
    } catch {}
    return defaults;
  });
  const [wide, setWide] = useState(false);
  const [size, resize] = useState(viewport),
    [front, raise] = useState<Id>("timeline"),
    [max, full] = useState<Id>();
  useEffect(() => {
    const update = () => resize(viewport());
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(key, JSON.stringify(layout));
      } catch {}
    }, 100);
    return () => clearTimeout(timer);
  }, [layout]);
  const { w, h } = size;
  const width = (id: Id) =>
    layout[id].folded
      ? 38
      : layout[id].float
        ? 0
        : clamp(layout[id].w, id === "library" ? 205 : 250, w * 0.365);
  const height = layout.timeline.float
    ? 0
    : open
      ? clamp(layout.timeline.h, 190, Math.max(190, h - 215))
      : 83;
  const style = {
    gridTemplateColumns:
      width("library") + "px minmax(0,1fr) " + width("properties") + "px",
    gridTemplateRows: "minmax(0,1fr) " + height + "px",
    height: h,
  };
  function panel(id: Id, children: React.ReactNode, caption?: string) {
    const raw = layout[id],
      time = id === "timeline",
      left = id === "library",
      large = max === id;
    const minW = time ? Math.min(700, w) : left ? 205 : 250,
      minH = time ? 190 : 155;
    const width = clamp(raw.w, minW, w),
      height = time && !open ? 83 : clamp(raw.h, minH, h);
    const rect = {
      x: clamp(raw.x, 0, w - width),
      y: clamp(raw.y, 0, h - height),
      w: width,
      h: height,
    };
    const Icon = time ? PanelBottom : left ? PanelLeft : PanelRight;
    const title =
      caption ??
      tr(
        time
          ? "แผนภูมิเวลา|Timing Chart"
          : left
            ? "คลังชิ้นส่วน|Part library"
            : "คุณสมบัติ|Properties",
      );
    const setBox = (b: Box) => set((prev) => ({ ...prev, [id]: b }));
    const folded = !time && raw.folded;
    const Arrow = left !== !!folded ? ChevronLeft : ChevronRight;
    const toggleLabel =
      tr(folded ? "เปิดแผง|Expand" : "หุบแผง|Collapse") + " " + title;
    const toggle = () => {
      full(undefined);
      raise(id);
      setBox({ ...raw, folded: !folded });
    };
    function detach() {
      full(undefined);
      if (raw.float) setBox({ ...raw, float: false });
      else
        setBox({
          ...raw,
          float: true,
          x: time ? (w - width) / 2 : left ? 24 : w - width - 24,
          y: time ? h - height - 20 : 25,
        });
    }
    function drag(e: React.PointerEvent<HTMLDivElement>, edge: string) {
      if (e.button !== 0 || large) return;
      const target = e.currentTarget,
        el = target.parentElement!,
        box = el.getBoundingClientRect(),
        area = el.parentElement!.getBoundingClientRect();
      const sx = e.clientX,
        sy = e.clientY;
      const initialX = box.left - area.left,
        initialY = box.top - area.top;
      target.setPointerCapture(e.pointerId);
      target.onpointermove = (ev) => {
        const dx = ev.clientX - sx,
          dy = ev.clientY - sy;
        if (Math.abs(dx) + Math.abs(dy) < 3) return;
        if (edge === "move") {
          const fw = raw.float
            ? rect.w
            : time
              ? Math.min(w * 0.85, Math.max(minW, raw.w))
              : box.width;
          const fh = raw.float
            ? rect.h
            : time
              ? box.height
              : Math.min(box.height, h * 0.84);
          setBox({
            float: true,
            x: clamp(
              initialX + dx + (sx - box.left) * (1 - fw / box.width),
              0,
              w - fw,
            ),
            y: clamp(initialY + dy, 0, h - fh),
            w: fw,
            h: time && !open ? raw.h : fh,
          });
        } else if (!raw.float) {
          if (time) {
            if (!open) expand(true);
            setBox({
              ...raw,
              h: clamp(box.height - dy, minH, Math.max(minH, h - 215)),
            });
          } else
            setBox({
              ...raw,
              w: clamp(box.width + (left ? dx : -dx), minW, w * 0.365),
            });
        } else {
          let { x, y, w: bw, h: bh } = rect;
          if (edge.includes("e")) bw = clamp(bw + dx, minW, w - x);
          if (edge.includes("w")) {
            const nx = clamp(x + dx, 0, x + bw - minW);
            bw += x - nx;
            x = nx;
          }
          if (edge.includes("s")) bh = clamp(bh + dy, minH, h - y);
          if (edge.includes("n")) {
            const ny = clamp(y + dy, 0, y + bh - minH);
            bh += y - ny;
            y = ny;
          }
          setBox({ x, y, w: bw, h: time && !open ? raw.h : bh, float: true });
        }
      };
      target.onlostpointercapture = () => {
        target.onpointermove = null;
      };
    }
    const floatStyle: React.CSSProperties = large
      ? { position: "absolute", inset: 0, zIndex: 44 }
      : raw.float
        ? {
            position: "absolute",
            width: rect.w,
            height: rect.h,
            left: rect.x,
            top: rect.y,
            zIndex: front === id ? 35 : 30,
          }
        : { gridColumn: time ? "1 / 4" : left ? 1 : 3, gridRow: time ? 2 : 1 };
    if (folded)
      return (
        <div
          className={"dock folded " + id}
          style={{ gridRow: 1, gridColumn: left ? 1 : 3 }}
        >
          <button
            title={toggleLabel}
            aria-label={toggleLabel}
            aria-expanded={false}
            onClick={toggle}
          >
            <Arrow />
            <strong>{title}</strong>
          </button>
        </div>
      );
    return (
      <div
        className={"dock " + id + (raw.float || large ? " floating" : "")}
        style={floatStyle}
        onPointerDownCapture={() => raise(id)}
      >
        <div
          className="grip"
          onPointerDown={(e) => drag(e, "move")}
          onDoubleClick={detach}
          title={tr(
            "ลากเพื่อย้าย • ดับเบิลคลิกเพื่อแยกหรือคืนแผง|Drag to move · Double-click to float or dock",
          )}
        >
          <GripVertical size={15} />
          <strong>{title}</strong>
          {!time && (
            <button
              className="foldPanel"
              aria-expanded={true}
              title={toggleLabel}
              aria-label={toggleLabel}
              onPointerDown={(e) => e.stopPropagation()}
              onDoubleClick={(e) => e.stopPropagation()}
              onClick={toggle}
            >
              <Arrow />
            </button>
          )}
          <button
            onPointerDown={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
            title={tr(large ? "ย่อกลับ|Restore" : "ขยายเต็มพื้นที่|Maximize")}
            onClick={() => {
              if (time && !large) expand(true);
              full(large ? undefined : id);
            }}
          >
            {large ? <Minimize2 /> : <Maximize2 />}
          </button>
          <button
            onPointerDown={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
            title={tr(
              raw.float ? "คืนแผงเข้าที่|Dock panel" : "แยกเป็นหน้าต่าง|Float panel",
            )}
            onClick={detach}
          >
            {raw.float ? <Icon /> : <SquareArrowOutUpRight />}
          </button>
        </div>
        {children}
        {!large &&
          (raw.float
            ? time && !open
              ? ["e", "w"]
              : ["n", "e", "s", "w", "nw", "ne", "sw", "se"]
            : [time ? "n" : left ? "e" : "w"]
          ).map((edge) => (
            <div
              key={edge}
              className={"handle " + edge}
              title={tr("ลากเพื่อปรับขนาด|Drag to resize")}
              onPointerDown={(e) => drag(e, edge)}
            />
          ))}
      </div>
    );
  }
  const reset = (
    <button
      className="layoutReset"
      title={tr("คืนตำแหน่งและขนาดทุกแผง|Reset panel layout")}
      onClick={() => {
        setWide(false);
        set(defaults);
        full(undefined);
        expand(false);
      }}
    >
      <PanelsTopLeft />
      {tr("คืนผัง|Reset layout")}
    </button>
  );
  function side(id: "library" | "properties", folded = false) {
    setWide(false);
    full(undefined);
    set((prev) => ({ ...prev, [id]: { ...prev[id], folded } }));
  }
  return {
    panel,
    style,
    reset,
    side,
    wide,
    setWide,
    folded: (id: "library" | "properties") => wide || !!layout[id].folded,
  };
}
