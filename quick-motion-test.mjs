import { preview } from "vite";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const server = await preview({ preview: { host: "127.0.0.1", port: 4187 } });
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: "chrome" }),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  p.setDefaultTimeout(17000);
  p.on("pageerror", (e) => console.log(e.message));
  await p.goto(server.resolvedUrls.local[0]);
  const btn = (name) => p.getByRole("button", { name, exact: true });
  await p.getByRole("searchbox").fill("กระบอก");
  await btn("กระบอกลม").click();
  const stroke = p.getByLabel(/ระยะชัก mm/).first();
  await stroke.fill("200");
  await stroke.press("Enter");
  const extend = btn("＋ ยืด");
  assert((await extend.boundingBox()).y < 650);
  await extend.click();
  await p.locator(".block.chosen").filter({ hasText: "ยืด" }).first().waitFor();
  await btn("＋ หด").click();
  await p.locator(".block.chosen").filter({ hasText: "หด" }).first().waitFor();
  const chosen = p.locator(".block.chosen").first();
  const lane = chosen.locator("..");
  await lane.click({ position: { x: 250, y: 16 } });
  assert.equal(await lane.locator(".block").count(), 2);
  await p.locator(".sequenceButton").click();
  await p.locator(".sequenceRow").filter({ hasText: "ยืด" }).last().click();
  assert.equal(
    await p.getByLabel("Action", { exact: true }).inputValue(),
    "Extend",
  );
  await chosen.hover();
  await p.locator(".dragHint:visible").filter({ hasText: "ยืด" }).waitFor();
  const dl = p.waitForEvent("download");
  await p
    .getByTitle(/บันทึกโปรเจกต์/)
    .first()
    .click();
  const last = JSON.parse(
    await readFile(await (await dl).path(), "utf8"),
  ).parts.at(-1);

  assert.equal(last.d.stroke, 200);
  assert.deepEqual(
    last.motion.actions.map((a) => a.op),
    ["Extend", "Retract"],
  );
  assert(last.motion.actions[1].start >= 0.583);
  await btn("EN").click();
  await btn("＋ Retract").waitFor();
  await p.getByText("Appearance", { exact: true }).first().click();
  await p.locator(".coverTag").waitFor();
  console.log("PASS");
} finally {
  await browser.close();
  await server.close();
}
