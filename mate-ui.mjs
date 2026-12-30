import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const b = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 980 } });
  p.setDefaultTimeout(4500);
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  await p.goto("http://127.0.0.1:5173/");
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  await click("EN");
  await click("＋ Mate");
  const target = p.getByLabel("Part reference");
  await target.selectOption("2");
  await click("-Y");
  await target.selectOption("1");
  await click("+Y");
  await click("Apply");
  await click("Suppress");
  await click("Resume");
  await click("Edit");
  await p.getByLabel("Mate type").selectOption("Distance");
  await p.locator(".mates input[type=number]").fill("15");
  await click("Apply");
  const save = async () => {
    const wait = p.waitForEvent("download");
    await click("Export Project");
    return readFile(await (await wait).path());
  };
  const bytes = await save(),
    data = JSON.parse(bytes);
  const a = data.parts[1];
  console.log(a.pos, a.mates[0].kind);
  assert.equal(a.mates[0].kind, "Distance");
  assert(a.pos[1] >= 75);
  await click("Remove");
  await p
    .locator("input[type=file]")
    .last()
    .setInputFiles({
      name: "test.json",
      mimeType: "application/json",
      buffer: bytes,
    });
  await p.getByText("Distance", { exact: true }).waitFor();
  assert.deepEqual(JSON.parse(await save()), data);
  await click("＋ Mate");
  await p.locator("canvas").click();
  await p.locator(".target").first().filter({ hasText: "Face" }).waitFor();
  await click("Cancel");
await click("Remove")
await click("Workpiece")
await click("Top")
await click("＋ Mate")
await p.getByLabel("Mate type").selectOption("Profile Center")
await p.waitForTimeout(600)
const canvas=p.locator('canvas'),rect=await canvas.boundingBox()
const scale=rect.height/(2*Math.tan(21*Math.PI/180)*(1450-60))
const face=async(x,z)=>canvas.click({position:{x:rect.width/2+x*scale,y:rect.height/2+z*scale}})
await face(0,320)
await face(-150,20)
console.log(await p.locator('.target').allTextContents())
await click("Apply")
const after=JSON.parse(await save()).parts.at(-1)
assert.equal(after.mates[0].b.id,1)
assert(Math.abs(after.pos[1]-120)<.01)
assert(Math.abs(after.pos[2])<.01)
await p.locator("#treeTab").click();
await p.locator(".row").first().click()
const y=p.locator("aside input[type=number]").nth(1)
await y.fill('35');await y.press('Enter')
const updated=JSON.parse(await save()).parts.at(-1)
assert(Math.abs(updated.pos[1]-155)<.01)
console.log('face to face + base move PASS')
assert.deepEqual(errors, []);
  console.log("browser PASS");
} finally {
  await b.close();
}
