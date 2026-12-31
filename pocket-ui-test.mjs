// Run pocket-test.mjs and this test with the same POCKET_FILE environment variable.
import { preview } from "vite";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const server = await preview({ preview: { host: "127.0.0.1", port: 4191 } });
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: "chrome" }),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const vision = process.env.VISION_POCKET_FILE;
  assert(
    vision || process.env.POCKET_FILE,
    "Set POCKET_FILE to the JSON created by pocket-test.mjs",
  );
  const page = await browser.newPage({
    viewport: { width: 1440, height: 920 },
  });
  page.setDefaultTimeout(25000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => d.accept());
  const l = (s) => page.locator(s);
  await page.goto(server.resolvedUrls.local[0] + "?new");
  await l('input[accept=".json"]').setInputFiles(
    vision || process.env.POCKET_FILE,
  );
  await page.getByText("0.00 / 6.50 s", { exact: true }).waitFor();
  await l("#treeTab").click();
  await l('[data-part="1"] > .partLine .row').click();
  await l(".indexContents").waitFor();
  await page.getByRole("button", { name: "บน", exact: true }).click();
  await page.keyboard.press("f");
  const seek = async (t) => {
    await l("footer input[type=range]").evaluate((e, t) => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      ).set.call(e, t);
      e.dispatchEvent(new Event("input", { bubbles: true }));
    }, String(t));
    await page.getByText(t.toFixed(2) + " / 6.50 s", { exact: true }).waitFor();
  };
  await seek(5.5);
  assert.deepEqual(
    await l(".indexContents tbody td:nth-child(3)").allTextContents(),
    ["#5 Part D", "#4 Part C", "#3 Part B", "#2 Part A"],
  );
  if (vision) {
    const results = () => l(".indexContents tbody td:nth-child(4)").allTextContents();
    assert.deepEqual(await results(), ["—", "OK", "NG", "OK"]);
    await seek(3.2);
    assert.deepEqual(await results(), ["", "…", "OK", ""]);
    await seek(3);
    assert.deepEqual(await results(), ["", "—", "OK", ""]);
    await seek(5.5);
  }
  if (process.env.POCKET_SHOT) {
    await page.waitForTimeout(900);
    await page.screenshot({ path: process.env.POCKET_SHOT });
  }
  await seek(6.5);
  assert.equal(
    await l('.indexContents [data-pocket="4"] td').nth(2).innerText(),
    "ว่าง",
  );
  await seek(1.25);
  await page.getByText("เบ้าอยู่ระหว่างสถานี").waitFor();
  await page.getByRole("button", { name: "EN", exact: true }).click();
  await seek(5.5);
  assert.equal(
    await l('.indexContents [data-pocket="4"] td').nth(2).innerText(),
    "#3 Part B",
  );
  await page.getByRole("button", { name: "■ Stop" }).click();
  assert.equal(await l(".indexContents strong").count(), 0);
  if (vision) {
    const toggle = l('footer button[title="Edit action sequence"]');
    if ((await toggle.getAttribute("aria-expanded")) === "false")
      await toggle.click();
    await l('.block[data-action="9"]').click();
    const result = page.getByLabel("Inspection result", { exact: true });
    assert.equal(await result.inputValue(), "ng");
    await result.selectOption("ok");
    await l('.block.waiting[data-action="9"]').waitFor();
    await result.selectOption("ng");
    await l('.block:not(.waiting)[data-action="9"]').waitFor();
    console.log(
      "PASS item verdicts, processing, rewind and changing the after-index condition",
    );
  }
  assert.deepEqual(errors, []);
  console.log(
    "PASS station occupancy on seek, unload, mid-turn, reset, English & Thai",
  );
} finally {
  await browser.close();
  await server.close();
}
