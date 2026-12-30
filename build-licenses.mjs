import { readFile, unlink, writeFile } from "node:fs/promises";

const read = (path) => readFile(path, "utf8");
const readJson = async (path) => JSON.parse(await read(path));

// Vite reports the main bundle. The CAD worker and generated CSS need
// separate notices. Keep source references tied to the reviewed versions.
export async function writeLicenses() {
  const report = "dist/bundle-licenses.json";
  const entries = await readJson(report);
  const sections = [await read("LICENSE"), await read("THIRD_PARTY.md")];
  for (const entry of entries) {
    if (entry.name === "@react-three/fiber" && entry.version === "9.8.2") {
      entry.text ??= await read("licenses/react-three-fiber.txt");
    }
    if (!entry.text)
      throw Error("Missing third-party notice for " + entry.name);
    sections.push(`## ${entry.name} ${entry.version}\n\n${entry.text}`);
  }
  const cad = "node_modules/occt-import-js";
  if ((await readJson(cad + "/package.json")).version !== "0.0.23") {
    throw Error(
      "Review OCCT source references and licenses for the new STEP reader.",
    );
  }
  sections.push(
    "## Tailwind CSS\n\n" + (await read("node_modules/tailwindcss/LICENSE")),
    "## occt-import-js 0.0.23\n\n" +
      (await read(cad + "/dist/license.occt-import-js.txt")),
    "## Open CASCADE Technology\n\n" +
      (await read(cad + "/dist/license.occt.txt")),
    await read("licenses/OCCT_LGPL_EXCEPTION.txt"),
  );
  await writeFile("dist/licenses.txt", sections.join("\n\n"));
  await unlink(report);
}
