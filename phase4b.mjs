import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 850 } });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  p.setDefaultTimeout(6000);
  await p.goto("http://127.0.0.1:5173/");
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  const values = () => p.locator(".kpi strong").allTextContents();
  await click("EN");
  const before = await values();
  console.log(before);
  assert.equal(before[1], "1,535");
  assert.equal(before[2], "12,287");
  await click("▶ Play");
  await click("■ Stop");
  const edge = await p.locator(".bottleneck [data-edge=right]").boundingBox();
  await p.mouse.move(edge.x + 4, edge.y + 10);
  await p.mouse.down();
  await p.mouse.move(edge.x + 54, edge.y + 10);
  await p.mouse.up();
  await p.waitForFunction(() =>
    document.querySelector(".kpi strong").textContent.startsWith("2.83"),
  );
  assert.notEqual((await values())[1], before[1]);
  await click("Engineering");
  assert(!(await p.locator(".library").isVisible()));
  assert(!(await p.locator(".tracks").isVisible()));
  await p.getByLabel("Playback speed").selectOption("2");
  async function cycle() {
    await click("▶ Play");
    await p.getByRole("button", { name: "▶ Play", exact: true }).waitFor();
  }
  await cycle();
  assert.deepEqual((await values()).slice(-2), ["1", "0"]);
  await click("Safety");
  await click("NG reject");
  await p.locator(".safetyPanel button").first().click();
  await cycle();
  assert.deepEqual((await values()).slice(-2), ["1", "1"]);
  await click("■ Stop");
  await click("▸| Step");
  assert.deepEqual((await values()).slice(-2), ["1", "1"]);
  await click("Presentation");
  assert(await p.locator(".tracks").isVisible());
  await p.getByTitle("Reset counters").click();
  assert.deepEqual((await values()).slice(-2), ["0", "0"]);
  await click("■ Stop");
  await click("↻ Loop");
  await click("▶ Play");
  await p.waitForFunction(
    () => Number(document.querySelector(".reject strong").textContent) >= 2,
  );
  await click("E-Stop");
  const stopped = await values();
  await p.waitForTimeout(500);
  assert.deepEqual(await values(), stopped);
  await click("Release E-Stop");
  await click("Reset Alarm");
  await p.locator(".safetyPanel button").first().click();
  await click("TH");
  await p.setViewportSize({ width: 1024, height: 768 });
  console.log(await p.locator(".kpi").innerText());
  assert(
    await p.evaluate(
      () =>
        document.body.scrollWidth <= innerWidth &&
        document.querySelector("footer").getBoundingClientRect().bottom <=
          innerHeight + 1,
    ),
  );
  assert.deepEqual(errors, []);
  console.log("4B PASS");
} finally {
  await b.close();
}
