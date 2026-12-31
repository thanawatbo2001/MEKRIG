import { headers } from "./pages-headers-test-helper.mjs";
import { preview } from "vite";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { downloadProject } from "./project-download-helper.mjs";
const server = await preview({ preview: { headers, host: "127.0.0.1", port: 4187 } });
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: "chrome" }),
  args: ["--enable-unsafe-swiftshader"],
});
const context = await browser.newContext({
  viewport: { width: 1366, height: 768 },
});
context.setDefaultTimeout(35000);
const errors = [];
const start = async () => {
  const p = await context.newPage();
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(server.resolvedUrls.local[0] + "?new");
  await p.locator(".draftBadge").waitFor();
  return p;
};
const badge = (p) => p.locator(".draftBadge");
const status = (p, text) => badge(p).filter({ hasText: text }).waitFor();
const title = (p) => p.getByTitle("ชื่อโครงการ", { exact: true });
const open = (p) => badge(p).click();
const close = (p) => p.locator(".draftBar button").click();
const rows = (p) => p.locator(".draftRow");
const download = async (p, options) =>
  JSON.parse(await downloadProject(p, options));
const dirty = async (p) => (await badge(p).locator("i").count()) > 0;
try {
  const p = await start();
  await title(p).fill("Test");
  await p.getByRole("button", { name: "กระบอกลม", exact: true }).click();
  await p
    .getByLabel(/ระยะชัก mm/)
    .first()
    .fill("200");
  await p.keyboard.press("Enter");
  await p.getByRole("button", { name: "＋ ยืด" }).click();
  await status(p, "บันทึกในเครื่องแล้ว");
  const unload = p.waitForEvent("dialog");
  const nav = p.reload().catch(() => {});
  const warning = await unload;
  assert.equal(warning.type(), "beforeunload");
  await warning.accept();
  await nav;
  await open(p);
  await rows(p)
    .filter({ hasText: "Test" })
    .getByText("กู้คืน", { exact: true })
    .click();
  await status(p, "กู้คืนแล้ว");
  const doc = await download(p, { verify: false });
  assert(await dirty(p));
  await p.getByText("ยังไม่ได้ไฟล์", { exact: true }).click();
  assert(await dirty(p));
  await download(p, { verify: false });
  // A restored project has its own draft key. Let autosave commit the edit
  // before reverting the title so the expected draft count is independent of CPU speed.
  await title(p).fill("Edited");
  await status(p, "บันทึกในเครื่องแล้ว");
  assert(await p.locator(".downloadNotice").isHidden());
  assert(await dirty(p));
  await title(p).fill("Test");
  await status(p, "บันทึกในเครื่องแล้ว");
  await download(p);

  assert.equal(doc.title, "Test");
  assert.equal(doc.parts[0].d.stroke, 200);
  assert.equal(doc.parts[0].motion.actions[0].op, "Extend");
  assert.equal(await badge(p).locator("i").count(), 0);
  console.log("PASS reload, warning, restore, export");
  const q = await start();
  const stl = Buffer.from(
    "solid sample\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 10 0 0\nvertex 0 10 0\nendloop\nendfacet\nendsolid sample\n",
  );
  await q
    .locator('input[accept^=".stl"]')
    .setInputFiles({ name: "demo.stl", mimeType: "model/stl", buffer: stl });
  await status(q, "พักบันทึกอัตโนมัติ");
  await title(q).fill("Test");
  await open(q);
  assert.match(await q.locator(".cadHint").innerText(), /ทั้งโปรเจกต์.*JSON ก่อนปิด/);
  await q.waitForTimeout(1100);
  assert.equal(await rows(q).count(), 2);
  assert.equal(await rows(q).filter({ hasText: "CAD" }).count(), 0);
  await q.getByRole("checkbox", { name: /อนุญาตให้เก็บ CAD/ }).check();
  await status(q, "บันทึกในเครื่องแล้ว");
  await rows(q).nth(2).waitFor();
  assert.equal(await rows(q).filter({ hasText: "CAD" }).count(), 1);
  await close(q);
  await open(p);
  await rows(p)
    .filter({ hasText: "CAD" })
    .getByText("กู้คืน", { exact: true })
    .click();
  await status(p, "พักบันทึกอัตโนมัติ");
  let requests = 0;
  p.on("download", () => requests++);
  const prompt = p.waitForEvent("dialog");
  const click = p.getByTitle("บันทึกโปรเจกต์", { exact: true }).click();
  const warningCAD = await prompt;
  assert.match(warningCAD.message(), /CAD ต้นฉบับ.*ซ่อนพาร์ท.*บริษัท/s);
  assert.match(warningCAD.message(), /จำนวนไฟล์ 1/);
  await warningCAD.dismiss();
  await click;
  assert(await dirty(p));
  assert(await p.locator(".downloadNotice").isHidden());
  const restored = await download(p, { cad: true });
  assert.equal(requests, 1);
  assert(!(await dirty(p)));
  assert.equal(restored.assets[0].data, stl.toString("base64"));
  assert.equal(restored.parts[0].name, "demo.stl");
  console.log("PASS same title in two tabs, CAD opt-in, preserved STL");
  await open(p);
  p.once("dialog", (d) => d.accept());
  await rows(p)
    .filter({ hasText: "CAD" })
    .getByRole("button", { name: /ลบสำเนา/ })
    .click();
  await status(q, "ปิดบันทึกอัตโนมัติ");
  assert.equal(await rows(p).count(), 2);
  await close(p);
  await p.evaluate(() => {
    IDBObjectStore.prototype.put = function () {
      throw new DOMException("quota", "QuotaExceededError");
    };
  });
  await p.locator('input[accept=".json"]').setInputFiles({
    name: "old.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ ...doc, version: 2 })),
  });
  await status(p, "งานล่าสุด");
  await title(p).fill("No space");
  await status(p, "ตรวจพื้นที่จัดเก็บ");
  assert.equal((await download(p)).title, "No space");
  await open(p);
  assert.equal(await rows(p).count(), 2);
  await close(p);
  for (const width of [1366, 1241, 1180, 1024, 930]) {
    await p.setViewportSize({ width, height: 768 });
    const overflow = await p
      .locator("header")
      .evaluate((el) => el.scrollWidth - el.clientWidth);
    assert.equal(overflow, 0, "Header overflow at " + width);
  }
  await p.setViewportSize({ width: 1366, height: 768 });
  await title(p).fill("Write test");
  await p.evaluate(() => {
    window.prompt = () => "Write test";
    window.showSaveFilePicker = async () => {
      if (window.outcome === "cancel")
        throw new DOMException("Cancelled", "AbortError");
      if (window.outcome === "blocked")
        throw new DOMException("Picker blocked", "NotAllowedError");
      return {
        createWritable: async () => ({
          write: async (blob) => {
            window.payload = JSON.parse(await blob.text());
          },
          close: async () => {
            if (window.outcome === "fail") throw new Error("No space");
            await new Promise((resolve) => {
              window.finishWrite = resolve;
            });
          },
          abort: async () => {
            window.aborted = true;
          },
        }),
      };
    };
  });
  const saveAs = async (outcome) => {
    await p.evaluate((value) => (window.outcome = value), outcome);
    await p.locator(".commandBar").getByText("ไฟล์", { exact: true }).click();
    await p.getByText("บันทึกเป็น…", { exact: true }).click();
  };
  await saveAs("cancel");
  assert(await dirty(p));
  assert(await p.locator("[role=alert].error").isHidden());
  const fallbackPrompt = p.waitForEvent("dialog");
  const failedSave = saveAs("fail");
  const question = await fallbackPrompt;
  assert.match(question.message(), /ดาวน์โหลดสำเนา.*Write test\.json/s);
  await question.dismiss();
  await failedSave;
  assert.equal(requests, 2);
  assert(await p.evaluate(() => window.aborted));
  assert(await dirty(p));
  const fallback = p.waitForEvent("download");
  p.once("dialog", (d) => d.accept());
  await saveAs("blocked");
  const copy = await fallback;
  assert.equal(copy.suggestedFilename(), "Write test.json");
  assert.equal(await copy.failure(), null);
  await p.locator(".downloadNotice").waitFor();
  assert(await dirty(p));
  await p.getByText("ยังไม่ได้ไฟล์", { exact: true }).click();
  await saveAs("save");
  await p.waitForFunction(() => !!window.finishWrite);
  assert(await dirty(p));
  assert.equal(await p.evaluate(() => window.payload.title), "Write test");
  await p.evaluate(() => window.finishWrite());
  await badge(p).locator("i").waitFor({ state: "hidden" });
  assert.equal(requests, 3);
  console.log(
    "PASS CAD warning, picker cancel, declined write fallback, blocked picker download and delayed close",
  );
  assert.equal(errors.length, 0, errors.join("\n"));
  console.log(
    "PASS deletion, v2 import, quota failure preserves previous draft and JSON export",
  );
} finally {
  await browser.close();
  await server.close();
}
