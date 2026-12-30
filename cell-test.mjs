import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await b.newPage({ viewport: { width: 1400, height: 880 } });
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  p.setDefaultTimeout(8000);
  await p.goto("http://127.0.0.1:5173/?demo=cell");
  await p.locator(".playPrimary").waitFor();
  const data = await p.evaluate(async () => {
    const { cellDemo } = await import("/model.tsx"),
      { compile, sample } = await import("/motion.ts"),
      { inverse } = await import("/robot.ts");
    const parts = cellDemo(),
      c = compile(parts);
    const path = [],
      invalid = [];
    for (let i = 0; i <= 320; i++) {
      const t = (c.duration * i) / 320,
        s = sample(parts, c.blocks, t, c.paths),
        r = s.find((a) => a.id === 10),
        item = s.find((a) => a.id === 4);
      if (r.tool && !inverse(r, r.tool))
        invalid.push([+t.toFixed(2), r.tool.map(Math.round)]);
      if (i % 40 === 0) path.push([item.parent, item.pos.map(Math.round)]);
    }
    return {
      path,
      invalid,
      duration: c.duration,
      blocks: c.blocks.map((b) => [b.id, b.begin, b.end, b.waiting]),
    };
  });
  console.log(JSON.stringify(data));
  await p.locator(".playPrimary").click();
  await p.waitForTimeout(600);
  await p.locator(".playPrimary").click();
  await p.screenshot({ path: "cell-check.png" });
  assert(!data.blocks.some((x) => x[3]));
  assert.deepEqual(errors, []);
  assert.deepEqual(data.invalid, []);
  assert.deepEqual(data.path.at(-1), [1, [630, 12, 185]]);
} finally {
  await b.close();
}
