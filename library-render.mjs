// Generate the library atlas directly from the live 3D components. No app,
// project data, development server or network requests are needed.
import { build } from "esbuild";
import { chromium } from "playwright-core";
import { writeFile } from "node:fs/promises";
import assert from "node:assert/strict";

const result = await build({
  entryPoints: ["library-scene.jsx"],
  bundle: true,
  write: false,
  jsx: "automatic",
  minify: true,
  define: { "process.env.NODE_ENV": '"production"' },
});
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: "chrome" }),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage();
  page.on("console", (m) => {
    if (m.type() === "error") console.error(m.text());
  });
  page.on("pageerror", console.error);
  await page.addScriptTag({ content: result.outputFiles[0].text });
  const { stats, atlas, sheet, load } = await Promise.race([
    page.evaluate(() => window.renderLibrary()),
    new Promise((_, reject) => page.once("pageerror", reject)),
  ]);
  assert.equal(new Set(stats.map(([k]) => k)).size, 18);
  assert(
    stats.every(
      ([, calls, triangles]) =>
        calls > 0 && calls <= 24 && triangles > 0 && triangles < 20000,
    ),
  );
  assert.equal(load.parts, 54);
  console.log("Editor load", load);
  const save = (file, url) =>
    writeFile(file, Buffer.from(url.split(",")[1], "base64"));
  if (process.argv.includes("--write")) await save("library-c.webp", atlas);
  if (process.env.LIBRARY_SHEET) await save(process.env.LIBRARY_SHEET, sheet);
  console.log("Series C [k, calls, triangles]", stats);
} finally {
  await browser.close();
}
