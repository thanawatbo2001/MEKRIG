import assert from "node:assert/strict";
import { createServer } from "vite";
const dev = await createServer({
  configFile: false,
  server: { middlewareMode: true, watch: null, hmr: false, ws: false },
  optimizeDeps: { noDiscovery: true },
  appType: "custom",
});
try {
  const { make, library } = await dev.ssrLoadModule("/model.tsx");
  const { buildBom, bomCsv } = await dev.ssrLoadModule("/bom.ts");
  const th = (s) => s.split("|")[0],
    en = (s) => s.split("|")[1] ?? s;
  const part = make(1, 1);
  part.name = "ซ้าย";
  const copy = {
    ...part,
    id: 2,
    parent: 1,
    name: "ขวา",
    pos: [10, 0, 0],
    d: { ...part.d, travel: 99 },
  };
  const parts = [part, copy, make(6, 3)];
  const bom = buildBom(parts, th);
  assert.equal(bom.total, 2);
  assert.equal(bom.rows.length, 1);
  assert.deepEqual(bom.rows[0].slice(4), ["2", "ซ้าย, ขวา"]);
  assert.match(bom.rows[0][3], /ระยะชัก 120 mm/);
  assert.equal(buildBom(parts, en, true).total, 3);
  assert.equal(buildBom([], en).rows.length, 0);
  assert.equal(
    buildBom(
      library.map((_, i) => make(i, i + 1)),
      en,
      true,
    ).rows.length,
    library.length,
  );
  const catalog = { brand: "ABC", model: "X", category: "cylinder" };
  for (const change of [
    { size: [2, 1, 1] },
    { d: { ...part.d, stroke: 80 } },
    { catalog },
  ]) {
    assert.equal(buildBom([part, { ...copy, ...change }], en).rows.length, 2);
  }
  const robot = {
    ...make(11, 5),
    toolCatalog: { ...catalog, category: "gripper" },
  };
  assert.deepEqual(buildBom([robot], en).rows[1].slice(0, 3), [
    "Gripper",
    "ABC",
    "X",
  ]);
  const cad = {
    ...make(7, 6),
    name: "a.step",
    asset: { kind: "step", data: "private-data" },
  };
  const list = buildBom(
    [
      cad,
      { ...cad, id: 7 },
      { ...cad, id: 8, asset: { kind: "step", data: "different" } },
      { ...cad, id: 9, piece: 0 },
      { ...cad, id: 10, piece: 1 },
      { ...cad, id: 11, unit: "m" },
    ],
    th,
  );
  assert.equal(list.rows.length, 5);
  assert.equal(list.rows[0][4], "2");
  assert.doesNotMatch(bomCsv(list), /private-data|different/);
  const csv = bomCsv(bom);
  assert.equal(Buffer.from(csv).subarray(0, 3).toString("hex"), "efbbbf");
  assert.ok(csv.endsWith(',2,"ซ้าย, ขวา"\r\n'));
  const unsafe = {
    ...part,
    name: ' =SUM(1,2)\n"x"',
    catalog: { ...catalog, brand: "@evil" },
  };
  assert.ok(bomCsv(buildBom([unsafe], en)).includes(`,'@evil,X,`));
  assert.ok(bomCsv(buildBom([unsafe], en)).endsWith(`"'=SUM(1,2)\n""x"""\r\n`));
  console.log("BOM grouping, CAD, catalog, translations and CSV passed");
} finally {
  await dev.close();
}
