// Usage after build: node index-compat-ui-test.mjs path/to/project-v3.json ...
// Real saved projects stay outside the repository. Projects are never overwritten.
import { chromium } from "playwright-core";
import { preview } from "vite";
import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import assert from "node:assert/strict";

const files = process.argv.slice(2);
assert.ok(files.length, "Provide one or more version 3 JSON projects");
const server = await preview({ preview: { host: "127.0.0.1", port: 4198 } });
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: "chrome" }),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1366, height: 800 },
  });
  page.setDefaultTimeout(45000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => d.accept());
  await page.goto(server.resolvedUrls.local[0] + "?new");
  const input = page.locator('input[accept=".json"]');
  const title = page.getByTitle("ชื่อโครงการ", { exact: true });
  const upload = async (buffer, name) => {
    await title.fill("Import pending");
    await input.setInputFiles({ name, mimeType: "application/json", buffer });
    await page.waitForFunction(
      () =>
        document.querySelector("header input.mr-auto")?.value !==
        "Import pending",
    );
    await page.locator(".importProgress").waitFor({ state: "detached" });
    return page.locator(".controls input[type=range]").getAttribute("max");
  };
  for (const file of files) {
    const original = await readFile(file);
    const expected = JSON.parse(original);
    const name = basename(file);
    const duration = await upload(original, name);
    assert.equal(await title.inputValue(), expected.title, name);
    const download = page.waitForEvent("download");
    await page
      .locator(".quick")
      .getByTitle("บันทึกโปรเจกต์", { exact: true })
      .click();
    const saved = await readFile(await (await download).path());
    assert.deepEqual(JSON.parse(saved), expected, name);
    assert.equal(await upload(saved, name), duration, name);
    assert.equal(await title.inputValue(), expected.title, name);
    assert.deepEqual(errors, []);
    console.log(
      "PASS",
      name,
      expected.parts.length,
      "parts, JSON round trip & reopen",
    );
  }
} finally {
  await browser.close();
  await server.close();
}
