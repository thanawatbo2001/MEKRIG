import * as T from "three";
import { createDelta } from "./delta";
import { brand, release } from "../brand";

document.getElementById("siteVersion")!.textContent = brand + " · " + release;

const stage = document.querySelector<HTMLElement>(".machine")!;
const canvas = stage.querySelector("canvas")!;
const controls = document.querySelector<HTMLElement>(".controls")!;
const pause = controls.querySelector("button")!;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const coarse = matchMedia("(pointer: coarse)");

function start() {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: "low-power",
  });
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(28, 1.6, 1, 5000);
  // Keep the V2 camera, allowing extra room for the joints during a turn.
  camera.setViewOffset(1600, 1000, 258, 117, 1084, 759);
  camera.position.set(0, 499, 1170);
  camera.lookAt(0, 454, 0);
  const robot = createDelta();
  scene.add(robot.root, new T.HemisphereLight(0xe3edff, 0x7c9ccf, 1.25));
  function light(
    x: number,
    y: number,
    z: number,
    color: number,
    intensity: number,
  ) {
    const source = new T.DirectionalLight(color, intensity);
    source.position.set(x, y, z);
    scene.add(source);
    return source;
  }
  const key = light(400, 850, 480, 0xfffaff, 2.25);
  key.castShadow = renderer.shadowMap.enabled = !coarse.matches;
  Object.assign(key.shadow.camera, {
    left: -370,
    right: 370,
    top: 700,
    bottom: -120,
    far: 2200,
  });
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.normalBias = 0.6;
  light(200, 320, -600, 0x82caff, 1.15);
  light(740, 140, 400, 0x92b4ff, 1.1);
  light(-470, 40, -180, 0x5b96ff, 2.7);

  let visible = false,
    lost = false,
    paused = reduced.matches,
    frame = 0,
    last = 0,
    time = 0;
  let pointer: number | null = null,
    origin = 0,
    angle = 0,
    tilt = 0,
    hover = 0,
    targetTilt = 0,
    hold = 0;
  function schedule() {
    if (!frame && visible && !lost && !document.hidden)
      frame = requestAnimationFrame(draw);
  }
  function stop() {
    cancelAnimationFrame(frame);
    frame = last = 0;
  }
  function draw(now: number) {
    frame = 0;
    if (
      !paused &&
      pointer === null &&
      last &&
      now - last < 1000 / (coarse.matches ? 30 : 60) - 1
    ) {
      schedule();
      return;
    }
    const elapsed = last ? (now - last) / 1000 : 0;
    last = now;
    const moving = !paused && pointer === null;
    if (moving) time += Math.min(elapsed, 0.1);
    const blend = reduced.matches ? 1 : 1 - Math.exp(-elapsed * 6);
    if (pointer === null && now >= hold) {
      const dest = moving ? hover : 0;
      // Return on wall-clock time even when the device drops frames.
      const step = reduced.matches
        ? 1
        : 1 - Math.exp(-Math.min(elapsed, (now - hold) / 1000) * 6);
      angle += (dest - angle) * step;
      if (Math.abs(dest - angle) < 0.001) angle = dest;
    }
    tilt += ((moving ? targetTilt : 0) - tilt) * blend;
    if (Math.abs(tilt) < 0.01 && !moving) tilt = 0;
    robot.root.rotation.y = angle - Math.PI / 6;
    camera.position.y = 499 + tilt;
    camera.lookAt(0, 454, 0);
    robot.pose(time * 0.92, Math.min(1, time) * 12);
    renderer.render(scene, camera);
    stage.classList.add("ready");
    controls.hidden = false;
    canvas.tabIndex = 0;
    if (
      pointer === null &&
      (moving || Math.abs(angle) > 0.001 || Math.abs(tilt) > 0.01)
    )
      schedule();
  }
  function resize() {
    const scale = Math.min(
      devicePixelRatio,
      coarse.matches ? 1.35 : 1.8,
      1450 / canvas.clientWidth,
    );
    renderer.setSize(
      Math.round(
        Math.min(canvas.clientWidth, (canvas.clientHeight * 1084) / 759) *
          scale,
      ),
      Math.round(
        Math.min(canvas.clientHeight, (canvas.clientWidth * 759) / 1084) *
          scale,
      ),
      false,
    );
    schedule();
  }
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) schedule();
    else stop();
  }).observe(stage);
  document.addEventListener("visibilitychange", () =>
    document.hidden ? stop() : schedule(),
  );
  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    lost = true;
    stop();
    stage.classList.remove("ready");
    controls.hidden = true;
    canvas.tabIndex = -1;
  });
  canvas.addEventListener("webglcontextrestored", () => {
    lost = false;
    resize();
  });
  function setPaused(value: boolean) {
    paused = value;
    pause.textContent = paused ? "Play" : "Pause";
    if (paused) {
      tilt = 0;
      hover = targetTilt = 0;
    }
    schedule();
  }
  setPaused(paused);
  pause.onclick = () => setPaused(!paused);
  reduced.onchange = () => setPaused(reduced.matches);
  canvas.onpointerdown = (e) => {
    if (e.button !== 0 || pointer !== null) return;
    pointer = e.pointerId;
    canvas.setPointerCapture(pointer);
    origin = e.clientX;
    hover = targetTilt = 0;
    stage.classList.add("dragging");
  };
  canvas.onpointermove = (e) => {
    if (pointer !== e.pointerId) return;
    angle += ((e.clientX - origin) * 2 * Math.PI) / stage.clientWidth;
    origin = e.clientX;
    schedule();
  };
  canvas.onlostpointercapture = (e) => {
    if (pointer !== e.pointerId) return;
    pointer = null;
    stage.classList.remove("dragging");
    angle = Math.atan2(Math.sin(angle), Math.cos(angle));
    hold = performance.now() + 450;
    if (reduced.matches) hold = performance.now() + 1200;
    schedule();
  };
  canvas.onkeydown = (e) => {
    if (!["ArrowLeft", "ArrowRight", "Home"].includes(e.key)) return;
    e.preventDefault();
    angle =
      e.key === "Home"
        ? 0
        : angle + ((e.key === "ArrowLeft" ? -1 : 1) * Math.PI) / 6;
    hold = performance.now() + 1200;
    schedule();
  };
  const hero = document.querySelector<HTMLElement>(".hero")!;
  hero.onpointermove = (e) => {
    if (
      pointer !== null ||
      paused ||
      e.pointerType !== "mouse" ||
      performance.now() < hold
    )
      return;
    const box = hero.getBoundingClientRect();
    hover = (e.clientX / box.width - 0.5) * 0.28;
    targetTilt = ((e.clientY - box.top) / box.height - 0.5) * 64;
  };
  hero.onpointerleave = () => {
    hover = targetTilt = 0;
  };
}
try {
  start();
} catch (error) {
  console.warn("Delta preview unavailable", error);
}
import "./tour";
