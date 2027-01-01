import { preview } from "vite";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const server = await preview({ preview: { host: "127.0.0.1", port: 4197 } });
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: "chrome" }),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  p.setDefaultTimeout(7500);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(server.resolvedUrls.local[0] + "?new");
  const add = async (part) => {
    await p.getByRole("searchbox").fill(part);
    await p.locator(".part").filter({ hasText: part }).first().click();
  };
  const specs = p.locator(".propertyGroup").first();
  const edit = async (label, value) => {
    const input = specs.getByLabel(label);
    await input.fill(String(value));
    await input.press("Enter");
  };
  await add("SCARA");
  await p.getByRole("button", { name: "＋ หยิบ → วาง" }).click();
  await p.getByText("เลือกชิ้นงานและจุดวาง", { exact: true }).waitFor();
  assert.match(await p.getByLabel("Pick item").innerText(), /เพิ่มชิ้นงาน/);
  assert.match(await p.getByLabel("Place table").innerText(), /เพิ่มจุดวาง/);
  await add("กระบอกลม");
  const start = specs.locator(".parameterHint");
  assert.match(await start.innerText(), /30% · 36 mm \/ 120 mm/);
  await edit(/ตำแหน่งเริ่มต้น/, 50);
  assert.match(await start.innerText(), /50% · 60 mm \/ 120 mm/);
  const warning = specs.locator(".specWarning");
  await edit(/ระยะชัก/, -12);
  assert.match(await warning.innerText(), /1–100000.*ยังใช้ค่าเดิม/);
  assert.equal(await specs.getByLabel(/ระยะชัก/).inputValue(), "120");
  await edit(/ระยะชัก/, 150);
  assert.equal(await warning.count(), 0);
  await p.getByText("ตั้งค่าการเคลื่อนที่", { exact: true }).first().click();
  assert.match(await start.innerText(), /50% · 75 mm \/ 150 mm/);
  const factor = p.getByLabel(/ตัวคูณความเร็ว/).first();
  await factor.fill("101");
  await factor.press("Tab");
  assert.equal(await factor.inputValue(), "80");
  await p.getByText(/10–100 .*ยังใช้ค่าเดิม/).waitFor();
  const hint = specs.locator(".parameterHint");
  await add("Linear Feeder");
  await p.getByText(/ใช้ “ปล่อย” เพื่อจ่ายทีละชิ้น/).waitFor();
  await edit(/ความเร็วที่ตั้ง/, 300);
  assert.match(await hint.innerText(), /100 mm\/s.*ความถี่.*4\.4 s/s);
  await p.getByLabel("ความถี่ Hz", { exact: true }).fill("100");
  await p.getByLabel("ความถี่ Hz", { exact: true }).press("Enter");
  assert.match(await hint.innerText(), /108 mm\/s.*อัตราป้อน/s);
  await add("ชิ้นงาน");
  await edit(/กว้าง mm/, 260);
  const shape = specs.getByLabel(/รูปทรง/);
  await shape.selectOption("1");
  assert.equal(await specs.getByLabel(/กว้าง mm/).count(), 0);
  await edit(/เส้นผ่านศูนย์กลาง/, 100);
  await shape.selectOption("2");
  assert.match(await hint.innerText(), /Ø 42 mm.*36 mm/);
  await shape.selectOption("0");
  assert.equal(await specs.getByLabel(/กว้าง mm/).inputValue(), "260");
  await add("โต๊ะหมุน");
  for (const n of [0, 2.5]) {
    await edit(/จำนวนสถานี/, n);
    assert.match(await warning.innerText(), /จำนวนเต็ม 1–64/);
    assert.equal(await specs.getByLabel(/จำนวนสถานี/).inputValue(), "4");
  }
  await edit(/มุมต่อครั้ง/, 60);
  await edit(/จำนวนสถานี/, 8);
  assert.equal(await specs.getByLabel(/มุมต่อครั้ง/).inputValue(), "60");
  await hint.getByRole("button").click();
  assert.equal(await specs.getByLabel(/มุมต่อครั้ง/).inputValue(), "45");
  await add("SCARA");
  await p.locator(".teach summary").first().click();
  for (const label of ["J1 °", "J2 °", "J3 mm", "J4 °"]) {
    for (const suffix of ["", " min", " max"])
      await p.getByLabel(label + suffix, { exact: true }).waitFor();
  }
  const j3 = p.getByLabel("J3 mm", { exact: true });
  await j3.fill("100");
  await j3.press("Enter");
  assert.equal(await j3.inputValue(), "100");
  await j3.fill("990");
  await j3.press("Enter");
  assert.equal(await j3.inputValue(), "100");
  await p.getByRole("button", { name: "EN", exact: true }).click();
  await add("Workpiece");
  await specs.getByLabel(/Shape/).selectOption("1");
  await specs.getByLabel(/Diameter Ø/).waitFor();
  await add("Linear Feeder");
  await edit(/Set speed/, 300);
  assert.match(await hint.innerText(), /Limited by frequency and amplitude/);
  assert.deepEqual(errors, []);
  console.log(
    "PASS TH/EN part inspector, feed speed, cylinder, index and SCARA",
  );
} finally {
  await browser.close();
  await server.close();
}
