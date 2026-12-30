import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";

// Use only with generated fixtures. Accept the CAD prompt only when expected.
export async function downloadProject(
  page,
  { cad = false, verify = true } = {},
) {
  const trigger = page.getByTitle(/^(บันทึกโปรเจกต์|Export Project)$/);
  if (cad) {
    page.once("dialog", async (d) => {
      if (d.type() === "confirm" && d.message().includes("CAD"))
        await d.accept();
      else await d.dismiss();
    });
  }
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    trigger.click(),
  ]);
  const file = await readFile(await download.path());
  assert.equal(JSON.parse(file).assets.length > 0, cad);
  const confirm = page.locator(".downloadNotice .active");
  if (verify && (await confirm.isVisible())) await confirm.click();
  return file;
}
