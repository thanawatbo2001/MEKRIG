import { cell } from "./cell";
import { sorter } from "../sorter";
const tour = document.querySelector<HTMLElement>(".tour")!;
const chapters = Array.from(tour.querySelectorAll("article"));
const panel = tour.querySelector<HTMLElement>(".preview")!;
const canvas = panel.querySelector("canvas")!;
const meter = panel.querySelector("output")!;
const buttons = Array.from(
  panel.querySelectorAll<HTMLButtonElement>(".chapters button"),
);
const mobile = matchMedia("(max-width:800px) and (min-height:491px)");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const frameMs = matchMedia("(pointer: coarse)").matches ? 1000 / 30 : 1000 / 60;
const play = document.querySelector<HTMLButtonElement>("#cycle")!;
const scrub = document.querySelector<HTMLInputElement>("#scrub")!;
const result = document.querySelector<HTMLElement>("#result")!;
const counters = document.querySelector<HTMLElement>("#counts")!;
const timer = document.querySelector<HTMLElement>("#timer")!;
const moments = [0, 1.9, 4.3, 5.99, 17.92, 8.11];
let engine: ReturnType<typeof cell> | undefined;
let visible = false,
  lost = false,
  raf = 0,
  prev = 0,
  time = 0,
  paused = reduced.matches,
  step = -1;
function schedule() {
  if (visible && !lost && !raf && !document.hidden)
    raf = requestAnimationFrame(draw);
}
function stop() {
  cancelAnimationFrame(raf);
  raf = prev = 0;
}
function pause(flag: boolean) {
  paused = flag;
  play.textContent = paused ? "▶ Play" : "Ⅱ Pause";
  prev = 0;
  schedule();
}
function draw(now: number) {
  raf = 0;
  if (!visible || lost || !engine || document.hidden) return;
  if (!paused && prev && now - prev < frameMs - 1) {
    schedule();
    return;
  }
  const focus = (innerHeight + (mobile.matches ? panel.offsetHeight : 0)) / 2;
  const centers = chapters.map((c) => {
    const b = c.getBoundingClientRect();
    return b.top + b.height / 2;
  });
  const i = Math.min(
    4,
    Math.max(0, centers.filter((y) => y <= focus).length - 1),
  );
  const t = Math.min(
    5,
    Math.max(0, i + (focus - centers[i]) / (centers[i + 1] - centers[i])),
  );
  const n = Math.round(t);
  if (n !== step) {
    step = n;
    buttons.forEach((b, j) => b.setAttribute("aria-current", String(j === n)));
    if (paused && reduced.matches) time = moments[n];
  }
  const { duration, reports } = engine.plan;
  if (!paused && prev) time = (time + (now - prev) / 1000) % (duration + 1.35);
  prev = now;
  const sec = Math.min(duration, time);
  engine.draw(reduced.matches ? n : t, sec);
  const done = reports.filter((r) => sec >= r.end);
  const ng = done.filter((r) => r.ng).length;
  const latest = reports.filter((r) => sec >= r.capture).at(-1);
  const status = !latest
    ? "WAIT"
    : sec < latest.end
      ? "SCAN"
      : latest.ng
        ? "NG"
        : "OK";
  if (result.textContent !== status) {
    result.textContent = status;
    result.dataset.result = status;
  }
  const text = "OK " + (done.length - ng) + "   /   NG " + ng;
  if (text !== counters.textContent) counters.textContent = text;
  const label = sec.toFixed(2) + " / " + duration.toFixed(2) + " s";
  if (timer.textContent !== label) timer.textContent = label;
  const state = engine.plan.blocks.find(
    (b) => !b.waiting && sec >= b.begin && sec < b.end && b.op !== "Feed",
  );
  const op =
    state?.op === "Transfer"
      ? state.table === 4
        ? "PICK → CAMERA"
        : state.table === 5
          ? "OK → INDEX"
          : "NG → BIN"
      : state?.op === "Inspect"
        ? "BOTTOM VISION"
        : state?.op === "Index"
          ? "INDEX · 60°"
          : sec >= duration
            ? "COMPLETE"
            : sec < 3.55
              ? "BOWL → LINEAR"
              : "READY";
  if (meter.textContent !== op) meter.textContent = op;
  scrub.value = String(sec);
  panel.style.setProperty("--progress", t * 20 + "%");
  if (!paused) schedule();
}
function observe() {
  if (!engine) {
    try {
      engine = cell(canvas);
      scrub.max = String(engine.plan.duration);
    } catch (e) {
      console.warn("Static preview", e);
      return;
    }
  }
  tour.classList.add("live");
  schedule();
}
if ("IntersectionObserver" in window) {
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible && !lost) observe();
    else stop();
  }).observe(tour);
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule);
  document.addEventListener("visibilitychange", () =>
    document.hidden ? stop() : schedule(),
  );
  reduced.addEventListener("change", () => pause(reduced.matches));
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    lost = true;
    stop();
    tour.classList.remove("live");
  });
  canvas.addEventListener("webglcontextrestored", () => {
    lost = false;
    if (visible) observe();
  });
  pause(paused);
  play.onclick = () => pause(!paused);
  scrub.oninput = () => {
    time = +scrub.value;
    pause(true);
  };
  buttons.forEach(
    (b, index) =>
      (b.onclick = () => {
        time = moments[index];
        prev = 0;
        schedule();
        const box = chapters[index].getBoundingClientRect();
        window.scrollBy({
          top:
            box.top +
            box.height / 2 -
            (innerHeight + (mobile.matches ? panel.offsetHeight : 0)) / 2,
          behavior: reduced.matches ? "instant" : "smooth",
        });
      }),
  );
}
const project = document.querySelector<HTMLAnchorElement>("#project")!;
project.href = URL.createObjectURL(
  new Blob(
    [
      JSON.stringify({
        version: 3,
        title: "MEKRIG Delta Sorter",
        parts: sorter(),
        assets: [],
      }),
    ],
    { type: "application/json" },
  ),
);
if (location.protocol === "file:" || location.protocol === "about:") {
  document.querySelectorAll<HTMLAnchorElement>("[data-app]").forEach((a) => {
    a.href = "#start";
    a.textContent = "Getting Started ↓";
  });
  document.querySelectorAll<HTMLAnchorElement>("[data-sorter]").forEach((a) => {
    a.href = project.href;
    a.download = project.download;
    a.textContent = "Download Project ↓";
  });
  document.querySelector("#offline-note")?.removeAttribute("hidden");
}
