import { useState } from "react";

export function TimelineClock({
  time,
  duration,
  pause,
  jump,
  tr,
}: {
  time: number;
  duration: number;
  pause: () => void;
  jump: (time: number) => void;
  tr: (s: string) => string;
}) {
  const [editing, edit] = useState(false);
  const label = tr("ไปที่เวลา (วินาที)|Go to time (seconds)");
  if (!editing)
    return (
      <button
        className="timelineClock"
        disabled={!duration}
        title={label + tr(" · คลิกเพื่อพิมพ์เวลา| · Click to enter time")}
        onClick={() => {
          pause();
          edit(true);
        }}
      >
        <strong>
          {time.toFixed(2)} / {duration.toFixed(2)} s
        </strong>
      </button>
    );
  return (
    <input
      className="timeEntry"
      type="number"
      inputMode="decimal"
      autoFocus
      aria-label={label}
      title={tr(
        "Enter เพื่อไปที่เวลา · Esc เพื่อยกเลิก|Enter to seek · Esc to cancel",
      )}
      defaultValue={time.toFixed(2)}
      min={0}
      max={duration}
      step={0.01}
      onFocus={(e) => e.currentTarget.select()}
      onBlur={() => edit(false)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") edit(false);
        if (e.key !== "Enter") return;
        e.preventDefault();
        const value = e.currentTarget.valueAsNumber;
        if (!Number.isFinite(value)) return;
        edit(false);
        jump(Math.max(0, Math.min(value, duration)));
      }}
    />
  );
}
