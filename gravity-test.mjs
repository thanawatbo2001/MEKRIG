import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await b.newPage({ viewport: { width: 1100, height: 750 } });
  await p.goto("http://127.0.0.1:5173/");
  await p.locator("footer .playPrimary").click({ timeout: 5000 });
  await p.locator("footer .playPrimary").click();
  assert.equal(await p.locator("header .playPrimary").count(), 0);
  assert.equal(await p.locator(".addCommand").count(), 2);
  const result = await p.evaluate(async () => {
    const { compile, sample } = await import("/motion.ts"),
      { make } = await import("/model.tsx");
    const belt = make(3, 1),
      work = make(6, 2, 110, 60, 0, 1);
    belt.motion = {
      actions: [{ id: 1, op: "Run", start: 0, value: 336, after: 0 }],
    };
    const test = () => {
      const items = [belt, work],
        c = compile(items);
      const at = (t) => sample(items, c.blocks, t)[1].pos;
      return [at(2), at(335 / 150 + 0.05), at(c.duration), at(2), c.duration];
    };
    const child = test();
    work.parent = 0;
    const free = test();
    work.fixed = true;
    const fixed = test();
    return {
      child,
      free,
      fixed,
      overflow:
        document.querySelector(".controls").scrollWidth >
        document.querySelector(".controls").clientWidth,
    };
  });
  console.log(result);
  assert.equal(result.overflow, false);
  assert.deepEqual(result.child, result.free);
  assert.deepEqual(result.child[0], result.child[3]);
  assert(Math.abs(result.child[1][1] - 47.7375) < 0.001);
  assert(Math.abs(result.child[2][1]) < 0.00001);
  assert(result.child[4] > 336 / 150);
  assert.equal(result.fixed[2][1], 60);
  await p.locator(".addCommand").first().click();
  await p.getByLabel("Action", { exact: true }).waitFor({ timeout: 4000 });
  console.log("gravity + toolbar PASS");
} finally {
  await b.close();
}
