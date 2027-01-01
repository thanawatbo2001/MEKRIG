import { useId, useState } from "react";

export function SpecNumber({
  value,
  change,
  min,
  max,
  tr,
  integer,
  label,
  exact,
}: {
  value: number;
  change: (n: number) => void;
  min: number;
  max: number;
  tr: (s: string) => string;
  integer?: boolean;
  label?: string;
  exact?: boolean;
}) {
  const [invalid, warn] = useState(false);
  const id = useId();
  const shown = exact ? value : +value.toFixed(3);
  return (
    <>
      <input
        type="number"
        aria-label={label}
        min={min}
        max={max}
        step={integer ? 1 : "any"}
        defaultValue={shown}
        aria-describedby={invalid ? id : undefined}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
        onBlur={(e) => {
          const n = e.currentTarget.valueAsNumber;
          const ok =
            Number.isFinite(n) &&
            n >= min &&
            n <= max &&
            (!integer || Number.isInteger(n));
          warn(!ok);
          // A rejected edit must never leave a simulated position in the input.
          e.currentTarget.value = String(shown);
          if (ok && n !== shown) change(n);
        }}
      />
      {invalid && (
        <small className="specWarning" id={id} role="alert">
          {tr(
            integer
              ? "กรอกจำนวนเต็ม|Enter a whole number"
              : "กรอกค่า|Enter a value",
          )}{" "}
          {min}–{max} · {tr("ยังใช้ค่าเดิม|Previous value retained")}
        </small>
      )}
    </>
  );
}
