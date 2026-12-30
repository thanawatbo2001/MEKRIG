import { chromium } from "playwright-core";
import { preview, createServer } from "vite";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
let dev, prod;
try {
  try {
    await fetch("http://127.0.0.1:5173/");
  } catch {
    dev = await createServer({ server: { host: "127.0.0.1" } });
    await dev.listen();
  }
  prod = await preview({ preview: { host: "127.0.0.1" } });
  for (const url of ["http://127.0.0.1:5173/", prod.resolvedUrls.local[0]]) {
    console.log(url);
    const p = await browser.newPage();
    p.setDefaultTimeout(10000);
    p.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 350));
    });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto(url);
    const click = (name) =>
      p.getByRole("button", { name, exact: true }).click();
    await click("EN");
    const upload = async (name, buffer, json = false) => {
      await p
        .locator("input[type=file]")
        .nth(+json)
        .setInputFiles({ name, buffer, mimeType: "application/octet-stream" });
      await p.locator(".veil").waitFor({ state: "hidden" });
      if (await p.locator(".error").count())
        throw Error(await p.locator(".error").innerText());
    };
    const stl = Buffer.from(
      "solid t\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 100 0 0\nvertex 0 100 0\nendloop\nendfacet\nendsolid t",
    );
    await upload("test.stl", stl);
    const cube = await readFile(
      "node_modules/occt-import-js/test/testfiles/simple-basic-cube/cube.stp",
    );
    await upload("cube.step", cube);
    await upload("cube.stp", cube);
    await p.locator("aside select").first().selectOption("4");
    await p.locator("input[type=checkbox]").check();
    await p.getByLabel("Model unit").selectOption("m");
    await p.locator("input[type=color]").fill("#ff9900");
    async function save() {
      const event = p.waitForEvent("download");
      await click("Export Project");
      return readFile(await (await event).path());
    }
    const bytes = await save(),
      doc = JSON.parse(bytes);
    assert.equal(doc.parts.length, 8);
    const a = doc.parts.at(-1);
    assert.equal(a.color, "#ff9900");
    assert.equal(a.unit, "m");
    assert.equal(a.parent, 4);
    assert.equal(a.moving, true);
    await click("Delete");
    await upload("again.json", bytes, true);
    assert.deepEqual(JSON.parse(await save()), doc);
    await p
      .locator("input[type=file]")
      .first()
      .setInputFiles({
        name: "bad.stl",
        buffer: Buffer.from("bad"),
        mimeType: "application/octet-stream",
      });
    await p.locator(".error").waitFor();
    assert.deepEqual(errors, []);
    console.log("PASS");
    await p.close();
  }
} finally {
  await browser.close();
  await prod?.httpServer.close();
  await dev?.close();
}



