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
// The CAD worker's Emscripten bindings generate JS at runtime. Keep the
// restrictive script policy on HTML documents, out of the worker response.
// Hash only the inline theme bootstrap, normalizing browser line endings.
const theme = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
if (!theme?.includes("machinesim.theme"))
  throw Error("Check theme bootstrap CSP");
const themeHash = createHash("sha256")
  .update(theme.replace(/\r\n?/g, "\n"))
  .digest("base64");
await writeFile(
  "dist/index.html",
  html.replace(
    "<head>",
    `<head>
  <meta http-equiv="Content-Security-Policy" content="script-src 'self' 'sha256-${themeHash}'">
  <meta name="theme-color" content="${manifest.theme_color}">
  <link rel="license" href="/licenses.txt">
  <link rel="manifest" href="/manifest.webmanifest">`,
  ),
);
await writeFile("dist/manifest.webmanifest", JSON.stringify(manifest, null, 2));

// Pages sends this policy for every path, including the CAD and offline
// workers. Do not set default-src here: it also acts as script-src in workers.
const policy = [
  "base-uri 'none'",
  "frame-ancestors 'none'",
  "frame-src 'none'",
  "object-src 'none'",
  "media-src 'none'",
  "form-action 'none'",
  "connect-src 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "script-src-attr 'none'",
  `script-src-elem 'self' 'sha256-${themeHash}'`,
].join("; ");
const headers = `/*
  Content-Security-Policy: ${policy}
  X-Frame-Options: DENY
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  Permissions-Policy: camera=(), microphone=(), geolocation=()
`;
await writeFile("dist/_headers", headers);

const files = ["index.html", "manifest.webmanifest", "licenses.txt"];
for (const file of assets) {
  if (!/\.(js|css|png|svg|webp|wasm|woff2?)$/.test(file))
    throw Error("Review asset before caching offline: " + file);
  files.push("assets/" + file);
}
const { version } = JSON.parse(await readFile("package.json", "utf8"));
const worker = await readFile("offline-worker.js", "utf8");
// Cache Storage keeps response headers. Refresh even on a policy-only change.
const digest = createHash("sha256")
  .update(worker)
  .update(version)
  .update(headers);
for (const file of files)
  digest.update(file).update(await readFile("dist/" + file));
const revision = digest.digest("hex").slice(0, 20);
const paths = files.map((file) => (file === "index.html" ? "/" : "/" + file));
await writeFile(
  "dist/sw.js",
  `const revision = "${revision}";\nconst version = ${JSON.stringify(version)};\nconst paths = ${JSON.stringify(paths, null, 2)};\n` +
    worker,
);
