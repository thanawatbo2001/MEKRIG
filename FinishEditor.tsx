import { PaintBucket, RotateCcw } from "lucide-react";
import type { Part } from "./model";
import { presetFinish, type Finish, type FinishName } from "./workpieceFinish";
import "./finishEditor.css";

const choices: [FinishName, string][] = [
  ["metal", "โลหะ|Metal"],
  ["plastic", "พลาสติก|Plastic"],
  ["matte", "ผิวด้าน|Matte"],
];
type Props = {
  part: Part;
  tr: (s: string) => string;
  draft?: Finish;
  preview: (finish?: Finish) => void;
  patch: (data: Partial<Part>) => void;
};

export function FinishEditor({ part, tr, draft, preview, patch }: Props) {
  const current = draft ?? part.finish;
  const color = part.color ?? (part.asset ? "#b7c1cb" : "#ff991a");
  const restore = tr("คืนผิวเดิมโดยคงสีไว้|Restore original finish and keep color");
  function commit(finish?: Finish) {
    preview();
    if (
      part.finish?.preset !== finish?.preset ||
      part.finish?.roughness !== finish?.roughness ||
      part.finish?.gloss !== finish?.gloss
    )
      patch({ finish });
  }
  return (
    <div className="finishEditor">
      <div className="finishHeading">
        <PaintBucket size={16} />
        <strong>{tr("ผิวชิ้นงาน|Surface finish")}</strong>
        <button
          type="button"
          title={restore}
          aria-label={restore}
          disabled={!current}
          onClick={() => commit()}
        >
          <RotateCcw />
        </button>
      </div>
      <div className="finishChoices">
        {choices.map(([id, text]) => (
          <button
            key={id}
            type="button"
            aria-pressed={current?.preset === id}
            onClick={() => commit(presetFinish(id))}
          >
            <i className={id} style={{ backgroundColor: color }} />
            {tr(text)}
          </button>
        ))}
      </div>
      <label className="finishColor">
        {tr("สี|Color")}
        <code>{color.toUpperCase()}</code>
        <input
          type="color"
          aria-label={tr("สี|Color")}
          value={color}
          onChange={(e) => patch({ color: e.target.value })}
        />
      </label>
      {current ? (
        (["gloss", "roughness"] as const).map((key) => {
          const title = tr(
            key === "gloss" ? "ความเงา|Gloss" : "ความหยาบ|Roughness",
          );
          return (
            <label key={key} className="finishRange">
              {title}
              <input
                type="range"
                min="0"
                max="100"
                aria-label={title}
                value={current[key]}
                aria-valuetext={current[key] + "%"}
                onChange={(e) =>
                  preview({ ...current, [key]: e.target.valueAsNumber })
                }
                onPointerUp={() => commit(current)}
                onKeyUp={(e) =>
                  e.key === "Escape" ? preview() : commit(current)
                }
                onBlur={() => {
                  if (draft) commit(draft);
                }}
                onPointerCancel={() => preview()}
              />
              <output>{current[key]}%</output>
            </label>
          );
        })
      ) : (
        <small>
          {tr(
            "กำลังใช้ผิวเดิม เลือกวัสดุเพื่อปรับผิว|Original finish. Choose a material to adjust it.",
          )}
        </small>
      )}
      {current && (
        <small>
          {tr(
            "เปลี่ยนการสะท้อนแสง ผล Auto ยังใช้รูปทรงและ WD|Auto still uses geometry and WD.",
          )}
        </small>
      )}
    </div>
  );
}
