import { headers } from "./pages-headers-test-helper.mjs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright-core";
import { preview } from "vite";
import { downloadProject } from "./project-download-helper.mjs";

const server = await preview({ preview: { headers, host: "127.0.0.1", port: 4193 } });
const url = server.resolvedUrls.local[0];
const context = await chromium.launchPersistentContext("", {
  ...(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: "chrome" }),
  args: ["--enable-unsafe-swiftshader"],
  viewport: { width: 1366, height: 768 },
});
context.setDefaultTimeout(60000);
const errors = [];
context.on("weberror", (e) => errors.push(e.error().message));

async function open(query) {
  const page = await context.newPage();
  page.on("console", (message) => {
    if (/content security policy/i.test(message.text())) errors.push(message.text());
  });
  const response = await page.goto(url + query);
  assert.equal(
    response.headers()["content-security-policy"],
    headers["Content-Security-Policy"],
  );
  await page.locator(".draftBadge").waitFor();
  return { page, cached: response.fromServiceWorker() };
}
async function offlineStatus(page) {
  await page.getByRole("button", { name: "ไฟล์", exact: true }).click();
  await page.getByText("ติดตั้งและใช้ออฟไลน์", { exact: true }).click();
  await page
    .locator(".offlineDialog [role=status]")
    .filter({ hasText: "พร้อมใช้ออฟไลน์" })
    .waitFor();
  await page.keyboard.press("Escape");
}
async function cachePaths(page) {
  return page.evaluate(async () => {
    const keys = (await caches.keys()).filter((name) =>
      name.startsWith("mekrig-app-"),
    );
    const cache = await caches.open(keys[0]);
    return (await cache.keys()).map((r) => r.url).sort();
  });
}

try {
  const { page } = await open("");
  await offlineStatus(page);
  const cdp = await context.newCDPSession(page);
  const { errors: manifestErrors, data } = await cdp.send(
    "Page.getAppManifest",
  );
  assert.deepEqual(manifestErrors, []);
  assert.equal(JSON.parse(data).display, "standalone");
  assert.deepEqual(
    (await cdp.send("Page.getInstallabilityErrors")).installabilityErrors,
    [],
  );
  const initial = await cachePaths(page);
  assert(initial.some((path) => path.endsWith(".wasm")));
  assert(
    initial.every((path) =>
      /^\/(manifest\.webmanifest|licenses\.txt|assets\/[^/]+\.(js|css|wasm|svg|png|webp|woff2?))?$/.test(
        path.slice(url.length - 1),
      ),
    ),
  );
  console.log(
    "PASS Chromium installability, offline status and public asset list",
    initial.length,
  );
  await page.close();
  await server.close();
  await context.setOffline(true);
  const demo = await open("?demo=vision-cad");
  assert(demo.cached);
  await demo.page.close();
  const offline = await open("?new");
  assert(offline.cached);
  const p = offline.page;
  await offlineStatus(p);
  const notices = await p.evaluate(async () =>
    (await fetch("/licenses.txt")).text(),
  );
  for (const label of [
    "ISC License",
    "occt-import-js 0.0.23",
    "Open CASCADE exception",
    "@react-three/fiber",
    "lucide-react",
  ])
    assert(notices.includes(label), label);
  assert.equal(await p.evaluate(() => navigator.onLine), false);
  await p.locator('input[accept^=".stl"]').setInputFiles({
    name: "offline.step",
    buffer: await readFile(
      "node_modules/occt-import-js/test/testfiles/simple-basic-cube/cube.stp",
    ),
    mimeType: "application/octet-stream",
  });
  await p.locator(".draftBadge").filter({ hasText: "พักบันทึกอัตโนมัติ" }).waitFor();
  const file = await downloadProject(p, { cad: true });
  assert.equal(JSON.parse(file).parts[0].name, "offline.step");
  console.log("PASS offline STEP export");
  await p.close();
  const reopened = await open("?new");
  await reopened.page.locator('input[accept=".json"]').setInputFiles({
    name: "offline.json",
    mimeType: "application/json",
    buffer: file,
  });
  await reopened.page
    .locator(".draftBadge")
    .filter({ hasText: "พักบันทึกอัตโนมัติ" })
    .waitFor();
  const restored = await downloadProject(reopened.page, { cad: true });
  assert.deepEqual(JSON.parse(restored).assets, JSON.parse(file).assets);
  assert.deepEqual(await cachePaths(reopened.page), initial);
  assert.deepEqual(errors, []);
  console.log(
    "PASS server stopped, offline demo, STEP, JSON export/reopen, app cache unchanged",
  );
} finally {
  await context.close();
  if (server.httpServer.listening) await server.close();
}
