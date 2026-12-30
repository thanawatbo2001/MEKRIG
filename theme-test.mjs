import { downloadProject } from "./project-download-helper.mjs";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  p.setDefaultTimeout(8000);
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  await p.goto("http://127.0.0.1:5173/?demo=cell");
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  await click("▶ เล่น");
  await p.waitForTimeout(600);
  await click("Ⅱ พัก");
  await p.locator("footer input[type=range]").evaluate((el) => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    ).set.call(el, 5.85);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await p.mouse.move(2, 2);
  await p.waitForTimeout(500);
  await p.screenshot({ path: "MachineSim-dark.png" });
  console.log(
    await p.evaluate(() => [
      document.documentElement.dataset.theme,
      document.querySelector("header").scrollWidth,
      document.querySelector("header").clientWidth,
    ]),
  );
  await click("EN");
  await click("Flowchart");
  await p.screenshot({ path: "theme-flow.png" });
  await click("■ Stop");
  await click("Engineering");
  await p.getByLabel("Theme", { exact: true }).selectOption("light");
  await click("Presentation");
  await p.goto("http://127.0.0.1:5173/");
  await click("EN");
  const theme = p.getByLabel("Theme", { exact: true });
  assert.equal(await theme.inputValue(), "light");
  const save = async () => JSON.parse(await downloadProject(p, { cad: true }));
  await p
    .locator("input[type=file]")
    .first()
    .setInputFiles(
      "node_modules/occt-import-js/test/testfiles/simple-basic-cube/cube.stp",
    );
  await p.locator("input[type=color]").waitFor();
  const data = await save();
  const a = data.parts.at(-1);
  const test = {
    ...data,
    parts: ["#000000", "#252d39", "#0a3070"].map((color, i) => ({
      ...a,
      id: i + 1,
      name: color,
      pos: [(i - 1) * 320, 100, 0],
      color,
    })),
  };
  const d = await p.evaluate(async (row) => {
    const { parse } = await import("/cad.ts");
    return (await parse(row.data, row.kind)).geo.boundingSphere.radius;
  }, data.assets[0]);
  test.parts.forEach((a) => (a.size = [150 / d, 150 / d, 150 / d]));
  await p
    .locator("input[type=file]")
    .last()
    .setInputFiles({
      name: "color.json",
      buffer: Buffer.from(JSON.stringify(test)),
      mimeType: "application/json",
    });
  await p.locator("#treeTab").click();
  await p.locator(".row").first().filter({ hasText: "#000000" }).waitFor();
  await theme.selectOption("dark");
  await p.locator("canvas").click({ position: { x: 80, y: 100 } });
  await p.waitForTimeout(400);
  await p.locator("canvas").screenshot({ path: "MachineSim-colors.png" });
  await click("Shaded with edges");
  await p.waitForTimeout(200);
  await p.locator("canvas").screenshot({ path: "MachineSim-shaded.png" });
  await theme.selectOption("system");
  for (const colorScheme of ["light", "dark"]) {
    await p.emulateMedia({ colorScheme });
    await p.waitForFunction(
      (expected) => document.documentElement.dataset.theme === expected,
      colorScheme,
    );
  }
  assert.deepEqual(
    (await save()).parts.map((a) => a.color),
    test.parts.map((a) => a.color),
  );
  assert.deepEqual(errors, []);
  console.log("theme PASS");
} finally {
  await browser.close();
}
