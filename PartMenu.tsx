import React, { useCallback, useLayoutEffect, useRef, useState } from "react";
import type { ThreeEvent } from "@react-three/fiber";
import type { LucideIcon } from "lucide-react";
import "./PartMenu.css";

type Target = { id: number; x: number; y: number; pointer: number };
type Location = Target & { bounds: DOMRect };
type Action = {
  icon: LucideIcon;
  label: string;
  run: () => void;
  disabled?: boolean;
  separator?: boolean;
  danger?: boolean;
  shortcut?: string;
};

// OrbitControls owns right-drag. Wait for release even on platforms where
// the native contextmenu event fires before the first pointer movement.
export function usePartMenu(
  enabled: boolean,
  pick: (id: number, fromTree?: boolean) => void,
) {
  const pending = useRef<Target | null>(null);
  const [at, open] = useState<Location | null>(null);
  const close = useCallback(() => open(null), []);
  function press(id: number, e: ThreeEvent<PointerEvent>) {
    if (!enabled || e.button !== 2) return;
    e.stopPropagation();
    pending.current = { id, x: e.clientX, y: e.clientY, pointer: e.pointerId };
  }
  function moved(e: React.PointerEvent) {
    const start = pending.current;
    if (
      start &&
      (start.pointer !== e.pointerId ||
        Math.hypot(e.clientX - start.x, e.clientY - start.y) > 4)
    )
      pending.current = null;
  }
  const viewport: React.HTMLAttributes<HTMLElement> = {
    onContextMenu(e) {
      if (e.target instanceof HTMLCanvasElement) e.preventDefault();
    },
    onPointerDownCapture() {
      pending.current = null;
    },
    onPointerCancelCapture() {
      pending.current = null;
    },
    onPointerMoveCapture: moved,
    onPointerUpCapture(e) {
      moved(e);
      const start = pending.current;
      pending.current = null;
      if (!enabled || !start || e.button !== 2) return;
      pick(start.id);
      open({ ...start, bounds: e.currentTarget.getBoundingClientRect() });
    },
  };
  function treeMenu(id: number, e: React.MouseEvent) {
    if (!enabled) return;
    e.preventDefault();
    pending.current = null;
    pick(id, true);
    open({
      id,
      pointer: -1,
      x: e.clientX,
      y: e.clientY,
      bounds: new DOMRect(0, 0, window.innerWidth, window.innerHeight),
    });
  }
  return { at: enabled ? at : null, close, press, viewport, treeMenu };
}

export function PartMenu({
  at,
  name,
  icon: Icon,
  actions,
  close,
}: {
  at: Location;
  name: string;
  icon: LucideIcon;
  actions: Action[];
  close: () => void;
}) {
  const panel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const menu = panel.current!;
    const { width, height } = menu.getBoundingClientRect();
    const place = (
      pos: number,
      size: number,
      from: number,
      to: number,
      limit: number,
    ) => {
      const low = Math.max(8, from + 6),
        high = Math.min(limit - 8, to - 6) - size;
      if (high < low) return Math.max(8, Math.min(pos + 10, limit - size - 8));
      const preferred = pos + 10 <= high ? pos + 10 : pos - size - 10;
      return Math.max(low, Math.min(high, preferred));
    };
    menu.style.left =
      place(at.x, width, at.bounds.left, at.bounds.right, window.innerWidth) +
      "px";
    menu.style.top =
      place(at.y, height, at.bounds.top, at.bounds.bottom, window.innerHeight) +
      "px";
    menu.focus({ preventScroll: true });
    const outside = (e: Event) => {
      if (!menu.contains(e.target as Node)) close();
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside);
    document.addEventListener("wheel", outside, true);
    window.addEventListener("resize", close);
    window.addEventListener("blur", close);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("wheel", outside, true);
      window.removeEventListener("resize", close);
      window.removeEventListener("blur", close);
    };
  }, [at, close]);
  return (
    <div
      ref={panel}
      className="partMenu"
      tabIndex={-1}
      role="menu"
      aria-label={name}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (e.key === "Escape" || e.key === "Tab") {
          if (e.key === "Escape") e.preventDefault();
          close();
          return;
        }
        if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
        e.preventDefault();
        const items = Array.from(
          e.currentTarget.querySelectorAll<HTMLButtonElement>("button:enabled"),
        );
        const i = items.findIndex((el) => el === document.activeElement);
        const last = items.length - 1;
        const next =
          e.key === "Home"
            ? 0
            : e.key === "End"
              ? last
              : e.key === "ArrowUp"
                ? i <= 0
                  ? last
                  : i - 1
                : (i + 1) % items.length;
        items[next]?.focus();
      }}
    >
      <div className="partMenuName">
        <Icon />
        <strong title={name}>{name}</strong>
        <small>#{at.id}</small>
      </div>
      {actions.map(
        ({
          icon: Glyph,
          label,
          separator,
          disabled,
          danger,
          shortcut,
          run,
        }) => (
          <React.Fragment key={label}>
            {separator && <hr role="separator" />}
            <button
              role="menuitem"
              tabIndex={-1}
              disabled={disabled}
              className={danger ? "removeItem" : undefined}
              onClick={() => {
                close();
                run();
              }}
            >
              <Glyph />
              {label}
              {shortcut && <kbd aria-hidden="true">{shortcut}</kbd>}
            </button>
          </React.Fragment>
        ),
      )}
    </div>
  );
}
