import { downloadProject } from "./project-download-helper.mjs";
import { chromium } from "playwright-core";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const b = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const snap = process.argv.includes("--screenshots");
  const p = await b.newPage({
    viewport: { width: 1390, height: 960 },
    deviceScaleFactor: snap ? 1.5 : 1,
  });
  p.setDefaultTimeout(6000);
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await p.goto("http://127.0.0.1:5173/?new");
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  const upload = async (name, buffer, json = false) => {
    await p
      .locator("input[type=file]")
      .nth(+json)
      .setInputFiles({ name, buffer, mimeType: "application/octet-stream" });
    await p.locator(".veil").waitFor({ state: "hidden" });
    if (await p.locator(".error").count())
      throw Error(await p.locator(".error").innerText());
  };
  const save = () => downloadProject(p, { cad: true });
  const mode = p.getByLabel("Motion Profile", { exact: true }),
    axis = p.getByLabel("CAD axis");
  const stl = Buffer.from(
    "solid t\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 100 0 0\nvertex 0 100 0\nendloop\nendfacet\nendsolid t",
  );
  await upload("Slide.stl", stl);
  await mode.selectOption("1");
  await click("EN");
  assert.equal(JSON.parse(await save()).parts[0].fixed, true);
  await mode.selectOption("2");
  await axis.selectOption("1");
  if (snap) {
    await click("TH");
    await p.locator(".driveCard").screenshot({ path: "review/5b-drive.png" });
    await click("EN");
  }
  await p.getByTitle("Edit action sequence").click();
  await p.getByTitle("Add action · Slide.stl").click();
  assert(await mode.isDisabled());
  assert.equal(
    await p.getByLabel("Action", { exact: true }).inputValue(),
    "Move",
  );
  await click("Save as Preset");
  const cm = p.locator(".cm");
  await cm.getByLabel("Brand", { exact: true }).fill("Custom");
  await cm.getByRole("button", { name: "Save preset", exact: true }).click();
  await cm.locator(".cmNotice").waitFor();
  await cm.getByRole("button", { name: "Close", exact: true }).click();
  const cube = await readFile(
    "node_modules/occt-import-js/test/testfiles/simple-basic-cube/cube.stp",
  );
  await upload("Turn.step", cube);
  await click("Catalog Manager");
  await cm.locator("input[type=search]").fill("Slide.stl");
  await cm.locator(".cmApply").click();
  assert.equal(await mode.inputValue(), "2");
  assert.equal(await axis.inputValue(), "1");
  await mode.selectOption("3");
  await axis.selectOption("2");
  await p.getByTitle("Add action · Turn.step").click();
  const json = await save();
  const doc = JSON.parse(json);
  assert.equal(doc.parts[1].motion.actions[0].op, "Rotate");
  assert.equal(doc.parts[0].motion.actions[0].op, "Move");
  const result = await p.evaluate(async (doc) => {
    const { readProject } = await import("/cad.ts");
    const { sample, compile } = await import("/motion.ts");
    const { parts } = await readProject(
      new File([JSON.stringify(doc)], "test.json"),
    );
    const chart = compile(parts);
    const pose = (t) => sample(parts, chart.blocks, t, chart.paths);
    return [
      chart.blocks.map((b) => b.end),
      pose(0.35)[0].pos[1],
      pose(0.5)[1].rot[2],
      pose(1)[0].pos[1],
      pose(1)[1].rot[2],
      pose(0)[0].pos[1],
    ];
  }, doc);
  const baseY = doc.parts[0].pos[1];
  assert.deepEqual(result[0], [0.7, 1]);
  for (const [i, n] of [
    baseY + 125,
    Math.PI / 4,
    baseY + 250,
    Math.PI / 2,
    baseY,
  ].entries())
    assert(Math.abs(result[i + 1] - n) < 1e-6);
  await upload("again.json", json, true);
  assert.deepEqual(JSON.parse(await save()), doc);
  await upload("Follower.stl", stl);
  await p.getByLabel("Attach to").selectOption(String(doc.parts[0].id));
  await mode.selectOption("4");
  const follower = JSON.parse(await save()).parts.at(-1);
  assert.equal(follower.moving, true);
  assert.equal(follower.parent, doc.parts[0].id);
  assert.deepEqual(errors, []);
  console.log(
    "STL, STEP, CAD presets, fixed, local linear, rotation, child, seeking, project JSON PASS",
  );
} finally {
  await b.close();
}
