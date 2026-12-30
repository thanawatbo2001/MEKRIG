import React, { useState } from "react";
import type { Part } from "./model";
import { labels, type Block } from "./motion";
type Props = {
  blocks: Block[];
  parts: Part[];
  name: (p: Part) => string;
  choose: (n: number) => void;
  selected: number;
  change: (id: number, x: { after: number; start: number }) => void;
  time: number;
  tr: (s: string) => string;
};
export function Flow({
  blocks,
  parts,
  name,
  choose,
  selected,
  change,
  time,
  tr,
}: Props) {
  const [source, set] = useState(0);
  const nodes = [
    ...parts
      .filter((a) => a.k === 5)
      .map((a) => ({
        id: -a.id,
        label:
          name(a) +
          (blocks.some((b) => b.after === -a.id && b.trigger?.kind === "fall")
            ? " ON / OFF"
            : " ON"),
        after: 0,
        live: !!a.d.on,
      })),
    ...blocks
      .slice()
      .sort((a, b) => a.begin - b.begin)
      .map((b) => ({
        id: b.id,
        label:
          "#" +
          b.id +
          " " +
          (b.when ? b.when.toUpperCase() + " · " : "") +
          name(parts.find((a) => a.id === b.part)!) +
          " · " +
          tr(labels[b.op]) +
          (b.trigger?.kind === "fall" ? " OFF" : ""),
        after: b.after,
        live: !b.waiting && b.begin <= time && time < b.end,
      })),
  ];
  const x = (i: number) => 16 + 226 * Math.floor(i / 2),
    y = (i: number) => 10 + 52 * (i % 2);
  function connect(id: number, from: number) {
    if (!from || id <= 0 || id === from) return;
    const seen = new Set([id]);
    for (let n = from; n > 0; n = nodes.find((a) => a.id === n)?.after ?? 0) {
      if (seen.has(n)) return;
      seen.add(n);
    }
    change(id, { after: from, start: 0 });
    set(0);
    choose(id);
  }
  return (
    <div className="tracks graph">
      <div
        style={{
          position: "relative",
          minWidth: x(nodes.length) + 230,
          height: 118,
        }}
      >
        <svg width="100%" height="118" style={{ position: "absolute" }}>
          <defs>
            <marker
              id="arrow"
              markerWidth="6"
              markerHeight="6"
              refX="5"
              refY="3"
              orient="auto"
            >
              <path d="M0 0L6 3L0 6Z" fill="#2261bb" />
            </marker>
          </defs>
          {nodes.map((n, i) => {
            const k = nodes.findIndex((a) => a.id === n.after);
            if (k < 0) return null;
            const a = x(k) + 188,
              b = y(k) + 20,
              c = x(i),
              d = y(i) + 20;
            return (
              <path
                key={n.id}
                d={`M${a} ${b} H${a + 14} V${y(i) + 45} H${c - 10} V${d} H${c}`}
                stroke="#2261bb"
                fill="none"
                strokeWidth="2"
                markerEnd="url(#arrow)"
              />
            );
          })}
        </svg>
        {nodes.map((n, i) => (
          <button
            key={n.id}
            draggable
            title={n.label}
            className={n.id === selected || n.id === source ? "active" : ""}
            style={{
              position: "absolute",
              left: x(i),
              top: y(i),
              width: 188,
              height: 40,
              borderColor: n.live ? "#00ae75" : undefined,
            }}
            onDragStart={(e) => {
              e.dataTransfer.setData("text/plain", String(n.id));
              set(n.id);
            }}
            onDragOver={(e) => e.preventDefault()}
            onDragEnd={() => set(0)}
            onDrop={(e) => {
              e.preventDefault();
              connect(n.id, +e.dataTransfer.getData("text/plain"));
            }}
            onClick={() =>
              source
                ? connect(n.id, source)
                : n.id > 0
                  ? choose(n.id)
                  : set(n.id)
            }
          >
            <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
              {n.label}
            </span>
            <strong
              className="ml-auto"
              onClick={(e) => {
                e.stopPropagation();
                set(source === n.id ? 0 : n.id);
              }}
            >
              ●
            </strong>
          </button>
        ))}
      </div>
    </div>
  );
}
