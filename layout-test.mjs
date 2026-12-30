import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  p.setDefaultTimeout(5000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto("http://127.0.0.1:5173/");
  async function drag(selector, dx, dy) {
    const target = p.locator(selector);
    const box = await target.boundingBox();
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    await p.mouse.move(x, y);
    await p.mouse.down();
    await p.mouse.move(x + dx, y + dy, { steps: 6 });
    await p.mouse.up();
    await p.waitForTimeout(150);
  }
  await p.locator(".library .grip").waitFor();
  for (const [id, edge, dx, dy] of [
    ["library", "e", 60, 0],
    ["properties", "w", -60, 0],
    ["timeline", "n", 0, -220],
  ]) {
    const sel = "." + id,
      box = () => p.locator(sel).boundingBox();
    const orig = await box();
    await drag(sel + " .handle." + edge, dx, dy);
    const sized = await box();
    console.log(id, orig, sized);
    assert(sized.width > orig.width || sized.height > orig.height);
    await drag(
      sel + " .grip",
      id === "properties" ? -270 : 170,
      id === "timeline" ? -240 : 60,
    );
    await p.locator(sel + ".floating").waitFor();
    const start = await box();
    await drag(sel + " .handle.se", -40, -45);
    const end = await box();
    console.log("float", start, end);
    assert(end.width < start.width && end.height < start.height);
    await p.reload();
    await p.locator(sel + ".floating").waitFor();
    assert.deepEqual(await box(), end);
    await p
      .locator(sel + " .grip button:not(.foldPanel)")
      .first()
      .click();
    assert.equal((await box()).width, 1440);
    await p
      .locator(sel + " .grip button:not(.foldPanel)")
      .first()
      .click();
    await p
      .locator(sel + " .grip button:not(.foldPanel)")
      .last()
      .click();
    await p.locator(".commandBar > div > button").nth(2).click();
    await p.locator(".layoutReset").click();
    assert.deepEqual(await box(), orig);
  }
  const width = async () => (await p.locator("canvas").boundingBox()).width;
  const before = await width();
  for (const id of ["library", "properties"])
    await p.locator("." + id + " .foldPanel").click();
  await p.waitForTimeout(400);
  assert.equal(await p.locator(".folded").count(), 2);
  assert((await width()) > before + 400);
  await p.reload();
  await p.locator(".folded.properties button").click();
  await p.locator(".folded.library button").click();
  await p.locator(".library .grip button").last().click();
  const floating = await p.locator(".library.floating").boundingBox();
  await p.locator(".library .foldPanel").click();
  await p.locator(".library.folded button").click();
  assert.deepEqual(
    await p.locator(".library.floating").boundingBox(),
    floating,
  );
  await p.locator(".properties .foldPanel").click();
  await p.locator(".commandBar > div > button").nth(2).click();
  await p.locator(".layoutReset").click();
  assert.equal(await p.locator(".folded").count(), 0);
  console.log("collapse + restore PASS");
  assert.deepEqual(errors, []);
  console.log("Layout PASS");
} finally {
  await browser.close();
}
