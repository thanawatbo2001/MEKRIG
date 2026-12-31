import { preview } from "vite";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const server = await preview({ preview: { host: "127.0.0.1", port: 4199 } });
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: "chrome" }),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(server.resolvedUrls.local[0] + "?new");
  const button = (name) => p.getByRole("button", { name, exact: true });
  await p.getByRole("searchbox").fill("โต๊ะหมุน");
  await button("โต๊ะหมุน").click();
  const dir = p.getByLabel(/ทิศหมุนเมื่อมองจากบน/);
  assert.equal(await dir.inputValue(), "ccw");
  await dir.selectOption("cw");
  await p.getByLabel("แสดงเลขสถานี").uncheck();
  await p.getByLabel("แสดงลูกศรทิศหมุน").uncheck();
  await button("EN").click();
  assert.equal(await p.getByLabel("Show direction arrow").isChecked(), false);
  await p.getByLabel("Show station numbers").check();
  await p.getByLabel("Show direction arrow").check();
  await button("TH").click();
  await button("บน").click();
  await p.keyboard.press("f");
  await p.waitForTimeout(700);
  if (process.argv.includes("--capture"))
    await p.screenshot({ path: "/workspace/output/MEKRIG-9K1.png" });
  assert.equal(await p.getByLabel(/ทิศหมุนเมื่อมองจากบน/).inputValue(), "cw");
  assert.deepEqual(errors, []);
  console.log("PASS TH/EN direction and guides");
} finally {
  await browser.close();
  await server.close();
}
