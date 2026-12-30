import { chromium } from "playwright-core";
import { readFile, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
const b = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const snap = process.argv.includes("--screenshots");
  const p = await b.newPage({
    viewport: { width: 1380, height: 900 },
    deviceScaleFactor: snap ? 1.5 : 1,
  });
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  p.setDefaultTimeout(5500);
  await p.goto("http://127.0.0.1:5173/");
  const cm = p.locator("dialog.cm"),
    button = (name, scope = p) =>
      scope.getByRole("button", { name, exact: true }),
    click = async (name) =>
      button(name, (await cm.isVisible()) ? cm : p).click();
  const field = (key) => cm.locator('[data-spec="' + key + '"]');
  const download = async (name) => {
    const event = p.waitForEvent("download");
    await click(name);
    return readFile(await (await event).path());
  };
  const upload = (name, buffer) =>
    cm
      .locator("input[type=file]")
      .setInputFiles({ name, buffer, mimeType: "application/octet-stream" });
  const shot = async (name) => {
    await p.mouse.move(20, 20);
    await cm.screenshot({ path: "review/5b-" + name + ".png", scale: "css" });
  };
  if (snap) {
    await click("คลังสเปก");
    await shot("catalog");
    await writeFile("review/5b-template.csv", await download("CSV"));
    await click("เพิ่มพรีเซ็ต");
    await cm.getByLabel("ยี่ห้อ").fill("โรงงานตัวอย่าง");
    await cm.getByLabel("รุ่น", { exact: true }).fill("CY-40-150");
    await cm
      .getByLabel("Quick Paste Spec")
      .fill("Bore Ø40 mm\nStroke 150 mm\nOperating pressure 0.6 MPa");
    await click("ดึงค่าใส่ฟอร์ม");
    await shot("paste");
    await p.keyboard.press("Escape");
    await p.keyboard.press("Escape");
  }
  await click("EN");
  const units = await p.evaluate(async () => {
    const { extract, fromPart, withPreset, validate, schemas } =
      await import("/catalog.ts");
    const { make } = await import("/model.tsx");
    const { encodeCSV, decodeCatalog } = await import("/catalogIO.ts");
    const { compile } = await import("/motion.ts");
    const presets = schemas.map((s) => {
      const a = make(s.k === -1 ? 11 : s.k, 1);
      const v = validate({
        ...fromPart(a, s.k === -1),
        brand: "@brand",
        model: 'รุ่น, "ทดสอบ"',
      });
      if (s.k !== 7) compile([withPreset(a, v)]);
      return v;
    });
    const imported = decodeCatalog(encodeCSV(presets), true, (s) => s);
    if (
      imported.some(
        (r, i) => r.brand !== presets[i].brand || r.model !== presets[i].model,
      )
    )
      throw Error("CSV escaping");
    return [
      extract(
        "Max speed: 1.25 m/s\nStroke (mm): 1,200\nAcceleration: 2 m/s²\nDeceleration 5,000 mm/s²",
        "slide",
      ),
      extract("รูใน 20 มม.\nระยะชัก 25 mm\nแรงดัน 550 kPa", "cylinder"),
      extract("Pressure 0.1–0.7 MPa", "cylinder"),
      extract("Bore 1/2 inch, Pressure 45 psi", "cylinder"),
      extract("Pressure 0,600 MPa", "cylinder"),
    ];
  });
  assert.deepEqual(units, [
    { speed: 1250, stroke: 1200, acc: 2000, dec: 5000 },
    { bore: 20, stroke: 25, bar: 5.5 },
    {},
    {},
    { bar: 6 },
  ]);
  await click("Insert");
  await button("Catalog Manager", p.locator(".commands")).click();
  await cm.getByLabel("Brand").selectOption("AeroLab");
  await cm.getByLabel("Category").selectOption("cylinder");
  assert.equal(await p.locator(".cmList button").count(), 1);
  await click("Duplicate");
  const model = 'รุ่น, "เอ"';
  await cm.getByLabel("Brand", { exact: true }).fill("Thai Tools");
  await cm.getByLabel("Model", { exact: true }).fill(model);
  await cm.getByLabel("Datasheet URL").fill("https://example.org/data.pdf");
  await cm
    .getByLabel("Quick Paste Spec")
    .fill("Bore: Ø50 mm\nStroke: 180 mm\nPressure: 0.65MPa");
  await click("Fill from text");
  assert.equal(await field("bar").inputValue(), "6.5");
  await click("Save preset");
  await cm.locator(".cmNotice").waitFor();
  assert.equal(
    await cm.locator(".sheetLink").getAttribute("href"),
    "https://example.org/data.pdf",
  );
  const csv = await download("CSV"),
    json = await download("JSON");
  assert.equal(JSON.parse(json).presets.at(-1).model, model);
  await click("Edit");
  await field("stroke").fill("200");
  await click("Save preset");
  await click("Insert new part");
  const project = JSON.parse(await download("Export Project"));
  const added = project.parts.at(-1);
  assert.equal(added.d.stroke, 200);
  assert.equal(added.d.bore, 50);
  assert.equal(added.d.bar, 6.5);
  assert.equal(added.catalog.model, model);
  await click("Save as Preset");
  assert.equal(await field("stroke").inputValue(), "200");
  await cm.getByLabel("Model", { exact: true }).fill("CY200");
  await click("Save preset");
  await cm.locator(".cmNotice").waitFor();
  await p.reload();
  await click("EN");
  await click("Catalog Manager");
  const search = cm.locator("input[type=search]");
  await search.fill("CY200");
  assert.equal(await cm.locator(".cmList button").count(), 1);
  await upload(
    "invalid.json",
    Buffer.from(
      json
        .toString()
        .replace("https://example.org/data.pdf", "javascript:test"),
    ),
  );
  await cm.locator(".cmError").waitFor();
  assert.equal((await download("JSON")).toString().includes("CY200"), true);
  await upload("team.csv", csv);
  await cm.locator(".cmImport").waitFor();
  assert(await button("Confirm import").isDisabled());
  await cm.getByLabel("Replace existing").check();
  await click("Confirm import");
  assert.deepEqual(
    JSON.parse(await download("JSON")).presets.slice(0, -1),
    JSON.parse(json).presets,
  );
  const doc = JSON.parse(json);
  doc.presets[0].brand = "Brand New";
  await upload("team.json", Buffer.from(JSON.stringify(doc)));
  await click("Confirm import");
  await search.fill("Brand New");
  assert.equal(await cm.locator(".cmList button").count(), 1);
  await click("Close");
  await p.locator("#treeTab").click();
  await p.locator('[data-part="4"] .row').first().click();
  await click("Insert");
  await button("Catalog Manager", p.locator(".commands")).click();
  await search.fill("EL-450");
  await cm.locator(".cmApply").click();
  const servo = JSON.parse(await download("Export Project")).parts[3];
  assert.equal(servo.motion.actions.length, 2);
  assert.equal(servo.parent, 3);
  assert.equal(servo.d.speed, 800);
  assert.equal(servo.d.travel, 50);
  await p.getByTitle("Undo").click();
  assert.equal(
    JSON.parse(await download("Export Project")).parts[3].d.speed,
    500,
  );
  await p.setViewportSize({ width: 960, height: 680 });
  await click("Insert");
  await button("Catalog Manager", p.locator(".commands")).click();
  await click("Add preset");
  assert(
    await cm.evaluate(
      (el) =>
        el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight,
    ),
  );
  assert.deepEqual(errors, []);
  console.log(
    "5B catalog, paste, persistence, CSV/JSON, conflict handling, apply and undo PASS",
  );
} finally {
  await b.close();
}
