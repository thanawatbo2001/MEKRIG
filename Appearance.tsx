import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import * as T from "three";
import { useThree, type ThreeEvent } from "@react-three/fiber";
import { Blend, Box, BoxSelect, Moon, Sun, Monitor } from "lucide-react";

export const ghostPercent = 30;
export const xrayPercent = 15;

export function OpacityControl({
  xray,
  value,
  preview,
  apply,
  tr,
  hidden,
}: {
  xray: boolean;
  value: number;
  preview: (n: number | null) => void;
  apply: (n: number) => void;
  tr: (s: string) => string;
  hidden: boolean;
}) {
  const dragging = useRef(false);
  const label = tr(xray ? "ความทึบปกติ|Base opacity" : "ความทึบ|Opacity");
  // A drag previews every frame, but writes just one history entry.
  function cancel() {
    if (!dragging.current) return;
    dragging.current = false;
    preview(null);
  }
  useEffect(() => () => preview(null), [preview]);
  return (
    <div className="opacityControl">
      <div>
        <label htmlFor="partOpacity">
          <Blend size={16} />
          {label}
        </label>
        <output htmlFor="partOpacity">{value}%</output>
      </div>
      <input
        id="partOpacity"
        type="range"
        min={0}
        max={100}
        step={1}
        value={value}
        disabled={hidden}
        aria-valuetext={value + "%"}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          dragging.current = true;
        }}
        onChange={(e) => {
          const n = e.target.valueAsNumber;
          if (dragging.current) preview(n);
          else apply(n);
        }}
        onPointerUp={(e) => {
          if (!dragging.current || !e.isPrimary) return;
          dragging.current = false;
          apply(e.currentTarget.valueAsNumber);
        }}
        onLostPointerCapture={cancel}
        onPointerCancel={cancel}
      />
      <div className="opacityScale">
        {hidden ? (
          tr("เปิดรูปตาเพื่อปรับความทึบ|Show the part to change opacity")
        ) : (
          <>
            <small>{tr("ใส|Clear")}</small>
            <small>{tr("ทึบ|Solid")}</small>
          </>
        )}
      </div>
    </div>
  );
}

const pref = (key: string, fallback: string) => {
  try {
    return localStorage.getItem("machinesim." + key) ?? fallback;
  } catch {
    return fallback;
  }
};
const system = window.matchMedia("(prefers-color-scheme: dark)");
export function useTheme(tr: (s: string) => string) {
  const [choice, pick] = useState(() => pref("theme", "dark"));
  const [os, update] = useState(system.matches);
  const [edges, toggle] = useState(() => pref("edges", "on") !== "off");
  useEffect(() => {
    const change = () => update(system.matches);
    system.addEventListener("change", change);
    return () => system.removeEventListener("change", change);
  }, []);
  const dark = choice === "system" ? os : choice !== "light";
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    try {
      localStorage.setItem("machinesim.theme", choice);
      localStorage.setItem("machinesim.edges", edges ? "on" : "off");
    } catch {}
  }, [dark, choice, edges]);
  const label = tr("ธีม|Theme");
  const toolbar = (
    <div className="appearance">
      <label title={label}>
        {choice === "system" ? <Monitor /> : dark ? <Moon /> : <Sun />}
        <select
          value={choice}
          aria-label={label}
          onChange={(e) => pick(e.target.value)}
        >
          <option value="dark">{tr("มืด|Dark")}</option>
          <option value="light">{tr("สว่าง|Light")}</option>
          <option value="system">{tr("ตามระบบ|System")}</option>
        </select>
      </label>
    </div>
  );
  const outline = tr("แสดงเส้นขอบชิ้นงาน|Shaded with edges");
  const edgeButton = (
    <button
      title={outline}
      aria-label={outline}
      aria-pressed={edges}
      className={edges ? "active" : ""}
      onClick={() => toggle(!edges)}
    >
      {edges ? <Box /> : <BoxSelect />}
      {tr("ขอบ|Edges")}
    </button>
  );
  return { dark, edges, toolbar, edgeButton };
}

type Entry = {
  source: T.BufferGeometry;
  line: T.LineSegments<T.EdgesGeometry, T.LineBasicMaterial>;
};
function remove(entry: Entry) {
  entry.line.removeFromParent();
  entry.line.geometry.dispose();
  entry.line.material.dispose();
}
// Keep overlays local to each mesh so they follow joints without updating
// vertex buffers. Exclude the overlays from CAD picking.
export function Surface({
  children,
  xray,
  hidden,
  alpha: baseAlpha,
  dark,
  edges,
  selected,
  interactive,
  onClick,
  onPointerDown,
}: {
  children: React.ReactNode;
  xray: boolean;
  hidden: boolean;
  alpha: number;
  dark: boolean;
  edges: boolean;
  selected: boolean;
  interactive: boolean;
  onClick: (e: ThreeEvent<MouseEvent>) => void;
  onPointerDown: (e: ThreeEvent<PointerEvent>) => void;
}) {
  const group = useRef<T.Group>(null);
  const alpha = xray ? Math.min(baseAlpha, xrayPercent / 100) : baseAlpha;
  const passThrough = hidden || xray;
  const cache = useRef(new Map<T.Mesh, Entry>());
  const [hover, setHover] = useState(false);
  // Material and edge edits below happen outside React Three Fiber's props.
  const invalidate = useThree((s) => s.invalidate);
  useLayoutEffect(() => {
    invalidate();
  }, [
    invalidate,
    alpha,
    dark,
    edges,
    hover,
    interactive,
    passThrough,
    selected,
    xray,
  ]);
  useLayoutEffect(
    () => () => {
      cache.current.forEach(remove);
      cache.current.clear();
    },
    [],
  );
  useLayoutEffect(() => {
    const live = new Set<T.Mesh>();
    const emphasis = !passThrough && interactive && (selected || hover);
    group.current?.traverse((o) => {
      if (
        !(o instanceof T.Mesh) ||
        !(o.material instanceof T.MeshStandardMaterial)
      )
        return;
      live.add(o);
      const m = o.material,
        c = m.color;
      const translucent = alpha < 1;
      if (m.transparent !== translucent) {
        m.transparent = translucent;
        m.depthWrite = !translucent;
        m.needsUpdate = true;
      }
      m.opacity = alpha;
      const lum = c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
      const boost = dark ? Math.max(0, 1 - lum / 0.14) : 0;
      m.emissive.setRGB(0.039 * boost, 0.052 * boost, 0.073 * boost);
      if (emphasis) m.emissive.add(new T.Color(selected ? 0x063a57 : 0x1a3041));
      m.polygonOffset = edges || emphasis;
      m.polygonOffsetFactor = 1;
      m.polygonOffsetUnits = 1;
      let entry = cache.current.get(o);
      if (entry && entry.source !== o.geometry) {
        remove(entry);
        cache.current.delete(o);
        entry = undefined;
      }
      if (!edges && !emphasis && !xray) {
        if (entry) entry.line.visible = false;
        return;
      }
      if (!entry) {
        const geom = new T.EdgesGeometry(o.geometry, 27);
        const line = new T.LineSegments(
          geom,
          new T.LineBasicMaterial({
            transparent: true,
            depthWrite: false,
            toneMapped: false,
          }),
        );
        line.raycast = () => {};
        line.renderOrder = 2;
        o.add(line);
        entry = { source: o.geometry, line };
        cache.current.set(o, entry);
      }
      const line = entry.line;
      line.visible = true;
      const material = line.material;
      if (xray) {
        material.color.set(dark ? "#66dbff" : "#006497");
        material.opacity = Math.min(0.68, alpha * 5);
        return;
      }
      material.color.set(
        emphasis
          ? selected
            ? dark
              ? "#51dcff"
              : "#0064ee"
            : dark
              ? "#ffdd8c"
              : "#b65100"
          : dark
            ? lum > 0.36
              ? "#223b56"
              : "#bdd7ec"
            : "#223d5d",
      );
      material.opacity =
        alpha * (emphasis ? 1 : dark ? (lum < 0.11 ? 0.68 : 0.46) : 0.48);
    });
    cache.current.forEach((entry, o) => {
      if (!live.has(o)) {
        remove(entry);
        cache.current.delete(o);
      }
    });
  });
  return (
    <group
      ref={group}
      visible={!hidden}
      raycast={passThrough ? () => false : T.Group.prototype.raycast}
      onClick={passThrough ? undefined : onClick}
      onPointerDown={passThrough ? undefined : onPointerDown}
      onPointerOver={(e) => {
        if (interactive && !passThrough) {
          e.stopPropagation();
          setHover(true);
        }
      }}
      onPointerOut={() => setHover(false)}
    >
      {children}
    </group>
  );
}

export function tintAxes(o: T.Object3D | null, dark: boolean) {
  o?.traverse((part) => {
    const axis = part.name;
    if (!["X", "Y", "Z"].includes(axis)) return;
    const mat = (part as T.Mesh).material as T.MeshBasicMaterial & {
      tempColor?: T.Color;
    };
    if (!mat?.color) return;
    const color = (
      dark
        ? ["#ff4545", "#67ec89", "#499dff"]
        : ["#ff0000", "#00b73e", "#2065ff"]
    )[["X", "Y", "Z"].indexOf(axis)];
    mat.color.set(color);
    mat.tempColor?.set(color);
  });
}
