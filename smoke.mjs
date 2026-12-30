import { chromium } from "playwright-core";
const b = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await b.newPage();
  p.setDefaultTimeout(6000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (e) => {
    if (e.type() === "error") console.log(e.text().slice(0, 180));
  });
  await p.goto("http://127.0.0.1:5173/");
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  await click("EN");
  await p.waitForTimeout(1600);
  console.log(
    await p.evaluate(
      () =>
        document.querySelector("canvas")?.getContext("webgl2")
          ?.drawingBufferWidth,
    ),
    errors,
  );
  for (const el of await p.locator(".part").all()) await el.click();
  await click("Duplicate");
  await click("Delete");
  await p.getByTitle("Undo").click();
  await p.getByTitle("Redo").click();
  await click("Top");
  await click("Rotate");
  await p.waitForTimeout(500);
  console.log("parts", await p.locator(".row").count(), errors);
  if (errors.length || (await p.locator(".row").count()) !== 20)
    process.exitCode = 1;
} finally {
  await b.close();
}
