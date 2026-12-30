import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const b = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 850 } });
  p.setDefaultTimeout(5000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto("http://127.0.0.1:5173/");
  const btn = (name) => p.getByRole("button", { name, exact: true }),
    click = (name) => btn(name).first().click();
  await click("EN");
  const state = async (n) =>
    assert.equal(
      await p.locator(".status4").getAttribute("data-state"),
      String(n),
    );
  await click("▶ Play");
  await state(5);
  await click("E-Stop");
  await state(1);
  assert(await btn("Reset Alarm").isDisabled());
  await click("Release E-Stop");
  await click("▶ Play");
  await state(1);
  await click("Reset Alarm");
  await state(3);
  for (const name of ["Door open", "Actuator timeout", "Sensor jam"]) {
    await click(name);
    await state(1);
    await click(name);
    await click("Reset Alarm");
  }
  for (const name of ["Low air", "NG reject"]) {
    await p
      .locator(".safetyPanel")
      .getByRole("button", { name, exact: true })
      .click();
    await state(3);
    await p
      .locator(".safetyPanel")
      .getByRole("button", { name, exact: true })
      .click();
  }
  await click("■ Stop");
  await p.getByLabel("Rule", { exact: true }).selectOption("blocked");
  const delay = p.locator(".safetyPanel input[type=number]");
  await delay.fill("0.1");
  await click("Add rule");
  const dl = p.waitForEvent("download");
  await click("Export Project");
  const bytes = await readFile(await (await dl).path());
  assert.equal(JSON.parse(bytes).parts[0].rules[0].delay, 0.1);
  await p
    .locator("input[type=file]")
    .last()
    .setInputFiles({
      name: "test.json",
      buffer: bytes,
      mimeType: "application/json",
    });
  await p.locator(".veil").waitFor({ state: "hidden" });
  await click("▶ Play");
  await p.locator('.status4[data-state="1"]').waitFor();
  console.log(
    await p.locator(".status4").textContent(),
    await p.locator("footer input[type=range]").inputValue(),
  );
  assert((await p.locator(".safetyPanel tbody tr").count()) >= 12);
  const check = await p.evaluate(async () => {
    const { firstTrip } = await import("/Safety.tsx"),
      { compile } = await import("/motion.ts"),
      { make } = await import("/model.tsx");
    const a = make(1, 1),
      b = make(1, 2);
    b.motion = {
      actions: [{ id: 1, op: "Extend", start: 0.5, after: 0, value: 1 }],
    };
    b.rules = [{ type: "home", source: 1, delay: 0, enabled: true }];
    const trip = () => firstTrip([a, b], compile([a, b]))?.at;
    const t = trip();
    a.d.travel = 0;
    return [t, trip() ?? -1];
  });
  assert.deepEqual(check, [0.5, -1]);
  assert.deepEqual(errors, []);
  console.log("4A PASS");
} finally {
  await b.close();
}
