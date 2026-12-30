import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, readdir } from "node:fs/promises";
import { chromium } from "playwright-core";
import { downloadProject } from "./project-download-helper.mjs";

// Serve actual built files on one origin while switching releases in memory.
async function bundle(dir) {
  const files = new Map();
  for (const path of [
    "index.html",
    "sw.js",
    "manifest.webmanifest",
    ...((await readdir(dir)).includes("licenses.txt") ? ["licenses.txt"] : []),
    ...(await readdir(dir + "/assets")).map((name) => "assets/" + name),
  ]) {
    files.set(
      path === "index.html" ? "/" : "/" + path,
      await readFile(dir + "/" + path),
    );
  }
  return files;
}
const current = await bundle("dist");
let files = process.env.PREVIOUS_DIST
  ? await bundle(process.env.PREVIOUS_DIST)
  : current;
const mime = {
  txt: "text/plain",
  js: "text/javascript",
  css: "text/css",
  wasm: "application/wasm",
  png: "image/png",
  svg: "image/svg+xml",
  webp: "image/webp",
  webmanifest: "application/manifest+json",
};
const server = createServer((req, res) => {
  const path = req.url.split("?")[0];
  const file = files.get(path);
  res.writeHead(file ? 200 : 404, {
    "cache-control": "no-store",
    "content-type": mime[path.split(".").pop()] ?? "text/html",
  });
  res.end(file);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const url = "http://127.0.0.1:" + server.address().port + "/";
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: "chrome" }),
  args: ["--enable-unsafe-swiftshader"],
});
const context = await browser.newContext({
  viewport: { width: 1366, height: 768 },
});
context.setDefaultTimeout(75000);
const errors = [];
context.on("weberror", (e) => errors.push(e.error().message));
const title = (p) => p.getByTitle("ชื่อโครงการ", { exact: true });
const click = (p, name) => p.getByRole("button", { name, exact: true }).click();
async function open() {
  const p = await context.newPage();
  await p.goto(url + "?new");
  await p.locator(".draftBadge").waitFor();
  await p.waitForFunction(() => !!navigator.serviceWorker.controller);
  console.log("Opened", await p.locator(".productBrand small").innerText());
  return p;
}
async function settings(p) {
  await click(p, "ไฟล์");
  await click(p, "ติดตั้งและใช้ออฟไลน์");
  await p
    .locator(".offlineDialog [role=status]")
    .filter({ hasText: "พร้อมใช้ออฟไลน์" })
    .waitFor();
}
// A closed page can still be detaching from its worker when close() returns.
// Observe activation in the waiting worker without opening another client.
async function closeLastWindow(page) {
  const worker = context.serviceWorkers().at(-1);
  const oldCache = await worker.evaluate(async () =>
    (await caches.keys()).find((key) => key.startsWith("mekrig-app-")),
  );
  await page.close();
  // Wait for the activate handler to retire the previous cache.
  const deadline = Date.now() + 30000;
  while (await worker.evaluate((key) => caches.has(key), oldCache)) {
    if (Date.now() > deadline) throw Error("Update did not retire " + oldCache);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}
const check = (p) => click(p, "ตรวจสอบการอัปเดต");
const notice = (p) => p.locator(".updateNotice");
try {
  let saved;
  if (process.env.PREVIOUS_DIST) {
    const old = await open();
    await title(old).fill("Previous");
    await click(old, "กระบอกลม");
    saved = await downloadProject(old);
    files = current;
    await old.evaluate(async () =>
      (await navigator.serviceWorker.ready).update().then(() => true),
    );
    await old.waitForFunction(
      async () => !!(await navigator.serviceWorker.ready).waiting,
    );
    assert.equal(await title(old).inputValue(), "Previous");
    await closeLastWindow(old);
    console.log("PASS previous release still usable while new build waits");
  }
  const a = await open();
  await settings(a);
  await check(a);
  await a.getByText("ใช้รุ่นล่าสุดแล้ว").waitFor();
  await a.keyboard.press("Escape");
  if (saved) {
    await a.locator('input[accept=".json"]').setInputFiles({
      name: "previous.json",
      mimeType: "application/json",
      buffer: saved,
    });
    await a.waitForFunction(
      () =>
        document.querySelector('input[title="ชื่อโครงการ"]').value === "Previous",
    );
    assert.deepEqual(
      JSON.parse(await downloadProject(a)).parts,
      JSON.parse(saved).parts,
    );
    console.log("PASS open and export project from previous version");
  }
  const b = await open();
  await title(a).fill("First");
  await title(b).fill("Second");
  const worker = current.get("/sw.js").toString();
  files = new Map(current);
  files.set(
    "/sw.js",
    worker.replace(/const revision = .*;/, 'const revision = "broken";'),
  );
  files.delete([...files.keys()].find((path) => path.endsWith(".wasm")));
  await settings(a);
  await check(a);
  await a.getByText(/ตรวจสอบหรือดาวน์โหลดไม่สำเร็จ/).waitFor();
  assert.equal(await notice(a).count(), 0);
  console.log("PASS missing STEP reader rejected, no update offered");
  files = new Map(current);
  files.set(
    "/sw.js",
    worker
      .replace(/const revision = .*;/, 'const revision = "next";')
      .replace(/const version = .*;/, 'const version = "1.2.3-beta";'),
  );
  files.set(
    "/",
    current.get("/").toString().replace("<title>", "<title>Next "),
  );
  await check(a);
  await a.locator(".updateCheck").filter({ hasText: "v1.2.3 Beta" }).waitFor();
  await a.keyboard.press("Escape");
  for (const p of [a, b])
    await notice(p).filter({ hasText: "v1.2.3 Beta" }).waitFor();
  await click(b, "ไว้ภายหลัง");
  assert.equal(await notice(b).count(), 0);
  await settings(b);
  await b.locator(".updateCheck").filter({ hasText: "v1.2.3 Beta" }).waitFor();
  await b.keyboard.press("Escape");
  const download = a.waitForEvent("download");
  await notice(a).locator(".active").click();
  assert.equal(
    JSON.parse(await readFile(await (await download).path())).title,
    "First",
  );
  await click(a, "ยังไม่ได้ไฟล์");
  await notice(a).locator(".active").waitFor();
  await downloadProject(a);
  await notice(a).locator(".active").waitFor({ state: "detached" });
  await a.close();
  assert.equal(await title(b).inputValue(), "Second");
  assert(
    await b.evaluate(
      async () => !!(await navigator.serviceWorker.ready).waiting,
    ),
  );
  assert.equal(JSON.parse(await downloadProject(b)).title, "Second");
  await closeLastWindow(b);
  console.log(
    "PASS two windows, defer, save, unconfirmed download and deferred activation",
  );
  await context.setOffline(true);
  const next = await open();
  assert.match(await next.title(), /^Next /);
  assert.equal(await notice(next).count(), 0);
  assert.deepEqual(
    await next.evaluate(async () =>
      (await caches.keys()).filter((k) => k.startsWith("mekrig-app-")),
    ),
    ["mekrig-app-next"],
  );
  assert.deepEqual(errors, []);
  console.log("PASS new version launches offline after last window closes");
} finally {
  await browser.close();
  server.close();
}
