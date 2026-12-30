import type { Part } from "./model";

export const finishes = {
  metal: { gloss: 85, roughness: 32 },
  plastic: { gloss: 70, roughness: 30 },
  matte: { gloss: 10, roughness: 90 },
};
export type FinishName = keyof typeof finishes;
export type Finish = { preset: FinishName; gloss: number; roughness: number };

export function presetFinish(preset: FinishName): Finish {
  return { preset, ...finishes[preset] };
}

export function validFinish(part: Part) {
  const f = part.finish;
  if (f === undefined) return true;
  const percent = (n: number) => Number.isInteger(n) && n >= 0 && n <= 100;
  return (
    (part.k === 6 || part.k === 7) &&
    f !== null &&
    typeof f.preset === "string" &&
    Object.hasOwn(finishes, f.preset) &&
    percent(f.gloss) &&
    percent(f.roughness)
  );
}

// Relative studio controls. Gloss controls reflection strength, roughness
// controls highlight width. Three's specularIntensity affects dielectric
// surfaces only, so fade the metallic contribution as gloss decreases too.
export function finishProps(f: Finish) {
  const strength = f.gloss / 100;
  return {
    specularIntensity: strength,
    metalness: f.preset === "metal" ? strength * 0.9 : 0,
    roughness: f.roughness / 100,
  };
}
