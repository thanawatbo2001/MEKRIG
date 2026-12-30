// Run only after the shareable Vite build. Never package local-demo or dev files.
import { createHash } from "node:crypto";
import { readFile, readdir, writeFile } from "node:fs/promises";

import { writeLicenses } from "./build-licenses.mjs";

await writeLicenses();
const assets = (await readdir("dist/assets")).sort();
const icons = [192, 512].map((size) => {
  const file = assets.find(
    (name) => name.startsWith(`icon-${size}-`) && name.endsWith(".png"),
  );
  if (!file) throw Error(`Missing ${size}px app icon`);
  return {
    src: "/assets/" + file,
    sizes: `${size}x${size}`,
    type: "image/png",
  };
});
const manifest = {
  name: "MEKRIG · 3D Machine Simulator",
  short_name: "MEKRIG",
  id: "/",
  scope: "/",
  start_url: "/",
  display: "standalone",
  theme_color: "#0950cf",
  background_color: "#1b2430",
  icons,
};
const html = await readFile("dist/index.html", "utf8");
await writeFile(
  "dist/index.html",
  html.replace(
    "<head>",
    `<head>
  <meta name="theme-color" content="${manifest.theme_color}">
  <link rel="license" href="/licenses.txt">
  <link rel="manifest" href="/manifest.webmanifest">`,
  ),
);
await writeFile("dist/manifest.webmanifest", JSON.stringify(manifest, null, 2));

const files = ["index.html", "manifest.webmanifest", "licenses.txt"];
for (const file of assets) {
  if (!/\.(js|css|png|svg|webp|wasm|woff2?)$/.test(file))
    throw Error("Review asset before caching offline: " + file);
  files.push("assets/" + file);
}
const { version } = JSON.parse(await readFile("package.json", "utf8"));
const worker = await readFile("offline-worker.js", "utf8");
const digest = createHash("sha256").update(worker).update(version);
for (const file of files)
  digest.update(file).update(await readFile("dist/" + file));
const revision = digest.digest("hex").slice(0, 20);
const paths = files.map((file) => (file === "index.html" ? "/" : "/" + file));
await writeFile(
  "dist/sw.js",
  `const revision = "${revision}";\nconst version = ${JSON.stringify(version)};\nconst paths = ${JSON.stringify(paths, null, 2)};\n` +
    worker,
);
