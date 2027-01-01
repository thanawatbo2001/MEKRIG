import { useState } from "react";
import { labels } from "./motion";
import type { Report } from "./visionLogic";
import type { Part } from "./model";
import type { SequenceRow } from "./sequenceStatus";

export function SequenceList({
  rows,
  reports,
  parts,
  ended,
  missed,
  progress,
  choose,
  tr,
  name,
}: {
  rows: SequenceRow[];
  reports: Report[];
  parts: Part[];
  ended: boolean;
  missed: number;
  progress?: { checked: number; sorted: number };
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
  const totals =
    progress &&
    tr("ตรวจแล้ว|Inspected") +
      " " +
      progress.checked +
      " · " +
      tr("คัดแล้ว|Sorted") +
      " " +
      progress.sorted;
  const blocked = waiting.find(
    ({ block }) =>
      block.indexVerdict === "unchecked" || block.indexVerdict === "processing",
  );
  // If no inspection saw this part, show the observed targets instead
  // of suggesting an arbitrary camera as the cause of the missed pick.
  const targets = new Map<number, Set<number>>();
  if (visible && blocked && choose) {
    for (const r of reports) {
      const item = r.source ?? r.shot?.item;
      if (item === undefined) continue;
      const ids = targets.get(r.action) ?? new Set<number>();
      ids.add(item);
      targets.set(r.action, ids);
    }
  }
  const inspections =
    visible && blocked && choose
      ? rows.filter(({ block }) => block.op === "Inspect")
      : [];
  const matching = inspections.filter(({ block }) =>
    targets.get(block.id)?.has(blocked!.block.item!),
  );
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
        <span className={waiting.length ? "waitingLabel" : undefined}>
          {waiting.length
            ? pending
            : ended
              ? missed
                ? "⚠ " + tr("พลาด|Missed") + " " + missed
                : tr("สรุปรอบ|Summary")
              : tr("คำสั่ง|Actions") + " " + rows.length}{" "}
          ▾
        </span>
        {totals && <span className="sortProgress">{totals}</span>}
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
        {totals && (
          <p>
            <b>
              {tr("รอบนี้|This cycle")} · {totals}
            </b>
            <br />
            {tr(
              "นับชิ้นละหนึ่งครั้งเมื่อตรวจได้ผล และเมื่อปล่อยลงปลายทางตามผลตรวจ|Each part counts once at its first result and once when released to a destination based on that result.",
            )}
          </p>
        )}
        {blocked && (
          <div className="blockedSort">
            <b>
              #{blocked.block.id} {tr("รอ|Waiting for")} {blocked.reason}
            </b>
            {inspections.length > 0 && (
              <div>
                {tr("ไปที่บล็อกตรวจ|Go to inspection")}
                {(matching.length ? matching : inspections).map(({ block }) => (
                  <button
                    key={block.id}
                    title={devices?.get(block.part)}
                    popoverTarget="sequenceList"
                    popoverTargetAction="hide"
                    onClick={() => choose?.(block.id)}
                  >
                    #{block.id}
                    {targets.get(block.id)?.size === 1 &&
                      " · " + devices?.get([...targets.get(block.id)!][0])}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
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
