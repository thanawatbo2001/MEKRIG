import React, { useMemo, useEffect, useRef, useState } from "react";
import {
  Boxes,
  ChevronRight,
  FolderTree,
  Search,
  FileBox,
  ChevronsDownUp,
  ChevronsUpDown,
  LockKeyhole,
  Eye,
  EyeOff,
  Blend,
  Shield,
} from "lucide-react";
import { ghostPercent } from "./Appearance";
import type { Part } from "./model";
import "./PartBrowser.css";

type Props = {
  parts: Part[];
  covers: ReadonlySet<number>;
  xray: boolean;
  concealed: ReadonlySet<number>;
  solo: boolean;
  visibilityTools: React.ReactNode;
  togglePart: (id: number) => void;
  opacityFor: (id: number) => number;
  setOpacity: (id: number, value: number) => void;
  selected: number;
  selection: ReadonlySet<number>;
  scenePick: number;
  title: string;
  name: (a: Part) => string;
  tr: (s: string) => string;
  showTree: boolean;
  switchTab: (tree: boolean) => void;
  icons: React.ElementType[];
  onMenu: (id: number, event: React.MouseEvent) => void;
  onPick: (id: number, additive: boolean) => void;
  children: React.ReactNode;
};

export function PartBrowser({
  parts,
  covers,
  xray,
  concealed,
  solo,
  visibilityTools,
  togglePart,
  opacityFor,
  setOpacity,
  selected,
  selection,
  scenePick,
  title,
  name,
  tr,
  showTree,
  switchTab,
  icons,
  onMenu,
  onPick,
  children,
}: Props) {
  const [closed, fold] = useState(new Set<number>());
  const [query, search] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const { byId, groups } = useMemo(() => {
    const byId = new Map<number, Part>(),
      groups = new Map<number, Part[]>();
    for (const part of parts) {
      byId.set(part.id, part);
      if (!groups.has(part.parent)) groups.set(part.parent, []);
      groups.get(part.parent)!.push(part);
    }
    return { byId, groups };
  }, [parts]);
  const filter = query.trim().toLowerCase();
  const matches = new Set<number>();
  if (filter) {
    for (const part of parts) {
      if (!name(part).toLowerCase().includes(filter)) continue;
      let a: Part | undefined = part;
      while (a && !matches.has(a.id)) {
        matches.add(a.id);
        a = byId.get(a.parent);
      }
    }
  }
  useEffect(() => search(""), [scenePick]);
  // Reveal the selected part after a viewport pick or a change of parent.
  useEffect(() => {
    if (!showTree || !selected) return;
    const chain: number[] = [];
    let part = byId.get(selected);
    while (part?.parent) {
      chain.push(part.parent);
      part = byId.get(part.parent);
    }
    fold((prev) => {
      if (!chain.some((id) => prev.has(id))) return prev;
      const next = new Set(prev);
      chain.forEach((id) => next.delete(id));
      return next;
    });
    const frame = requestAnimationFrame(() =>
      list.current
        ?.querySelector('[data-part="' + selected + '"] > .partLine .row')
        ?.scrollIntoView({ block: "nearest", inline: "nearest" }),
    );
    return () => cancelAnimationFrame(frame);
  }, [selected, showTree, byId, scenePick]);
  function toggle(id: number) {
    fold((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }
  const branches = [...groups.keys()].filter((id) => id !== 0);
  const collapsed = branches.every((id) => closed.has(id));
  const visibleCount = parts.filter(
    (a) => !concealed.has(a.id) && opacityFor(a.id) > 0,
  ).length;
  function rows(parent: number): React.ReactNode {
    return groups.get(parent)?.map((part) => {
      const id = part.id;
      if (filter && !matches.has(id)) return null;
      const label = name(part),
        active = selection.has(id);
      const hidden = concealed.has(id),
        inherited = concealed.has(part.parent);
      const level = opacityFor(id);
      const opacityLabel =
        solo && hidden
          ? tr("เลือกชื่อเพื่อแยกดูชิ้นนี้|Select the name to isolate this part")
          : hidden
            ? tr("เปิดรูปตาเพื่อปรับความทึบ|Show the part to change opacity")
            : level < 100
              ? tr("กลับเป็นทึบ 100%|Make opaque (100%)")
              : tr("ทำให้โปร่งใส|Make transparent") + " (" + ghostPercent + "%)";
      const visibilityLabel = solo
        ? tr("ออกจากแยกดูก่อนซ่อนหรือแสดง|Exit isolate to change visibility")
        : inherited
          ? tr("ซ่อนตามชุดประกอบ เปิดชิ้นแม่ก่อน|Hidden by parent. Show parent first")
          : hidden
            ? tr(groups.has(id) ? "แสดงชุด|Show group" : "แสดง|Show") +
              " " +
              label
            : tr(groups.has(id) ? "ซ่อนชุด|Hide group" : "ซ่อน|Hide") +
              " " +
              label;
      const branch =
        groups.has(id) &&
        (!filter || groups.get(id)!.some((p) => matches.has(p.id)));
      const expanded = !!filter || !closed.has(id);
      const Icon = covers.has(id)
        ? Shield
        : part.asset
          ? FileBox
          : (icons[part.k] ?? Boxes);
      return (
        <li key={id} data-part={id}>
          <div
            onContextMenu={(e) => onMenu(id, e)}
            className={
              "partLine" +
              (active ? " picked" : "") +
              (hidden ? " concealed" : "")
            }
          >
            {branch ? (
              <button
                className="branch"
                disabled={!!filter}
                aria-expanded={expanded}
                title={
                  tr(expanded ? "ยุบ|Collapse" : "ขยาย|Expand") + " " + label
                }
                onClick={() => toggle(id)}
              >
                <ChevronRight />
              </button>
            ) : (
              <div className="branch" />
            )}
            <button
              className={active ? "active row" : "row"}
              title={
                label +
                " · #" +
                id +
                (covers.has(id) ? tr(" · ฝาครอบ X-Ray| · X-Ray cover") : "")
              }
              aria-pressed={active}
              onClick={(e) => onPick(id, e.ctrlKey || e.metaKey)}
            >
              <Icon
                className={covers.has(id) && xray ? "scannedCover" : undefined}
              />
              <span>{label}</span>
              {part.fixed && (
                <LockKeyhole
                  className="fixedPart"
                  aria-label={tr("ยึดกับที่|Fixed")}
                />
              )}
            </button>
            <button
              className="visibility"
              disabled={solo || inherited}
              title={visibilityLabel}
              aria-label={
                solo || inherited
                  ? label + " · " + visibilityLabel
                  : visibilityLabel
              }
              onClick={() => togglePart(id)}
            >
              {hidden ? <EyeOff /> : <Eye />}
            </button>
            <button
              className="ghostToggle"
              title={opacityLabel + " · " + label}
              aria-label={opacityLabel + " · " + label}
              disabled={hidden}
              aria-pressed={level < 100}
              onClick={() => setOpacity(id, level === 100 ? ghostPercent : 100)}
            >
              {level === 100 ? <Blend /> : level + "%"}
            </button>
          </div>
          {branch && expanded && <ul>{rows(id)}</ul>}
        </li>
      );
    });
  }
  return (
    <aside className="partBrowser">
      <div
        className="browserTabs"
        role="tablist"
        aria-label={tr("ชิ้นส่วน|Parts")}
        onKeyDown={(e) => {
          if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
            e.preventDefault();
            const next = e.key === "ArrowRight";
            switchTab(next);
            e.currentTarget.querySelectorAll("button")[+next].focus();
          }
        }}
      >
        <button
          role="tab"
          id="libTab"
          aria-controls="catalog"
          aria-selected={!showTree}
          tabIndex={showTree ? -1 : 0}
          onClick={() => switchTab(false)}
        >
          <Boxes />
          {tr("คลังพาร์ท|Library")}
        </button>
        <button
          role="tab"
          id="treeTab"
          aria-controls="hierarchy"
          aria-selected={showTree}
          tabIndex={showTree ? 0 : -1}
          title={tr("โครงสร้าง|Structure")}
          onClick={() => switchTab(true)}
        >
          <FolderTree />
          {tr("โครงสร้าง|Structure")}
        </button>
      </div>
      <div
        role="tabpanel"
        id="catalog"
        aria-labelledby="libTab"
        hidden={showTree}
      >
        {children}
      </div>
      <div
        role="tabpanel"
        id="hierarchy"
        aria-labelledby="treeTab"
        hidden={!showTree}
      >
        <div className="treeSearch">
          <Search />
          <input
            type="search"
            placeholder={tr("ค้นหาในชุดประกอบ|Find in assembly")}
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </div>
        <div className="treeActions">{visibilityTools}</div>
        <small className="pickHint">
          {tr("Ctrl + คลิก เลือกหลายชิ้น · คลิกขวาดูคำสั่ง|Ctrl + click to select multiple · Right-click for actions")}
        </small>
        <div className="treeRoot">
          <Boxes />
          <strong title={title}>{title || tr("ชุดประกอบ|Assembly")}</strong>
          <small title={tr("แสดงอยู่ / ทั้งหมด|Visible / Total")}>
            {visibleCount !== parts.length ? visibleCount + " / " : ""}
            {parts.length}
          </small>
          {!!branches.length && (
            <button
              disabled={!!filter}
              title={tr(
                collapsed ? "ขยายทั้งหมด|Expand all" : "ยุบทั้งหมด|Collapse all",
              )}
              onClick={() => fold(new Set(collapsed ? [] : branches))}
            >
              {collapsed ? <ChevronsUpDown /> : <ChevronsDownUp />}
            </button>
          )}
        </div>
        <div className="treeScroll" ref={list}>
          {!parts.length ? (
            <p>{tr("เพิ่มชิ้นส่วนจากแท็บคลังพาร์ท|Add a part from the Library tab")}</p>
          ) : filter && !matches.size ? (
            <p>{tr("ไม่พบชิ้นส่วน|No matching parts")}</p>
          ) : (
            <ul>{rows(0)}</ul>
          )}
        </div>
      </div>
    </aside>
  );
}
