import { useState } from "react";
import { labels } from "./motion";
import type { Part } from "./model";
import type { SequenceRow } from "./sequenceStatus";

export function SequenceList({
  rows,
  parts,
  ended,
  missed,
  choose,
  tr,
  name,
}: {
  rows: SequenceRow[];
  parts: Part[];
  ended: boolean;
  missed: number;
  choose?: (id: number) => void;
  tr: (s: string) => string;
  name: (p: Part) => string;
}) {
  const [visible, show] = useState(false);
  const waiting = rows.filter((r) => r.state === "waiting");
  const skipped = rows.filter((r) => r.state === "skipped");
  const done = rows.length - waiting.length - skipped.length;
  const warning = waiting.length > 0 || (ended && missed > 0);
  const heading = ended
    ? tr("สรุปเมื่อสิ้นเวลา|Timeline summary")
    : tr("รายการคำสั่ง|Action list");
  const devices = visible
    ? new Map(parts.map((p) => [p.id, name(p)]))
    : undefined;
  const pending = tr("ยังรอ|Waiting") + " " + waiting.length;
  return (
    <>
      <button
        className="sequenceButton"
        data-warning={warning}
        popoverTarget="sequenceList"
        title={
          heading +
          (waiting.length
            ? " · #" + waiting[0].block.id + " " + waiting[0].reason
            : "")
        }
      >
        {waiting.length
          ? "⚠ " + pending
          : ended
            ? missed
              ? "⚠ " + tr("พลาด|Missed") + " " + missed
              : tr("สรุปรอบ|Summary")
            : tr("คำสั่ง|Actions") + " " + rows.length}{" "}
        ▾
      </button>
      <div
        popover="auto"
        id="sequenceList"
        aria-label={heading}
        onToggle={(e) => show(e.currentTarget.matches(":popover-open"))}
      >
        <div className="sequenceHead">
          <strong>{heading}</strong>
          <button popoverTarget="sequenceList" popoverTargetAction="hide">
            {tr("ปิด|Close")}
          </button>
        </div>
        <p>
          {ended && (
            <>
              {tr("ทำแล้ว|Completed")} {done} · {tr("ข้าม|Skipped")}{" "}
              {skipped.length} ·{" "}
            </>
          )}
          {pending}
          {ended && missed > 0 && (
            <>
              {" "}
              · {tr("พลาดการถ่าย|Missed captures")} {missed}
            </>
          )}
        </p>
        {devices &&
          rows.map(({ block: b, state, reason, count }) => {
            const label =
              state === "waiting"
                ? tr("ยังรอ|Waiting")
                : ended
                  ? state === "skipped"
                    ? tr("ข้าม|Skipped")
                    : tr("ทำแล้ว|Completed")
                  : b.when
                    ? b.when.toUpperCase()
                    : state === "skipped"
                      ? tr("ตามเงื่อนไข|Conditional")
                      : b.begin.toFixed(3) + " s";
            return (
              <button
                key={b.id}
                className="sequenceRow"
                data-state={state}
                disabled={!choose}
                onClick={(e) => {
                  e.currentTarget
                    .closest<HTMLElement>("[popover]")
                    ?.hidePopover();
                  choose?.(b.id);
                }}
              >
                <strong>#{b.id}</strong>
                <div>
                  {devices.get(b.part)} · {tr(labels[b.op])}
                  {count > 1 && " ×" + count}
                  {reason && (ended || state === "waiting") && (
                    <small>{reason}</small>
                  )}
                </div>
                <em>{label}</em>
              </button>
            );
          })}
      </div>
    </>
  );
}
