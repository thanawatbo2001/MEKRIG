import { chromium } from "playwright-core";
const b = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await b.newPage();
  await p.goto("http://127.0.0.1:5173/");
  await p.locator("header").waitFor();
  for (const lang of ["th", "en"]) {
    if (lang === "en") await p.locator("header>button").last().click();
    for (const width of [
      1440, 1366, 1351, 1280, 1201, 1151, 1100, 1024, 960, 930, 860, 768, 640,
    ]) {
      await p.setViewportSize({ width, height: 850 });
      const r = await p.locator("header").evaluate((el) => {
        const last = el.lastElementChild.getBoundingClientRect();
        return [
          el.scrollWidth - el.clientWidth,
          el.scrollHeight - el.clientHeight,
          Math.round(innerWidth - last.right),
          getComputedStyle(el).overflowY,
        ];
      });
      console.log(lang, width, ...r);
      if (r[0] > 0 || r[1] > 0 || r[2] < 0) process.exitCode = 1;
    }
  }
} finally {
  await b.close();
}
