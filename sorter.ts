import { make, batchParts, type Part } from "./model";
import type { Action } from "./motion";

// The landing page and the editable example run the same three inspection cycles.
export function sorter(): Part[] {
  const bowl: Part = make(8, 1, -605, 0, -46),
    rail: Part = make(9, 2, -304, 93, -46);
  const robot: Part = make(13, 3),
    lens: Part = make(16, 4, 0, 149, 0);
  const table: Part = make(4, 5, 231, 0, -46),
    bin: Part = make(15, 6, 26, 0, 151);
  rail.fixed = true;
  rail.d.length = 360;
  bowl.feed = { rail: 2, count: 18, rate: 180, pitch: 36 };
  bowl.motion = {
    actions: [{ id: 1, op: "Feed", start: 0, after: 0, value: 470 }],
  };
  rail.motion = {
    // Let the suction cup clear the gate before advancing one more pitch.
    actions: [
      { id: 2, op: "Feed", start: 0, after: 0, value: 342 },
      { id: 3, op: "Feed", start: 4.15, after: 0, value: 36 },
      { id: 4, op: "Feed", start: 9.35, after: 0, value: 36 },
    ],
  };
  const items = batchParts(bowl, 7, 18);
  items.forEach((p, i) => {
    p.d = { length: 24, height: 24, width: 24, shape: i % 3 === 2 ? 1 : 2 };
    p.color = "#c6d2e2";
  });
  robot.d.reach = 580;
  robot.d.height = 610;
  robot.d.lift = 34;
  robot.setup = { tcp: 45, gripper: 0, j: [12, 12, 12] };
  Object.assign(lens.d, {
    mount: 1,
    wd: 70,
    fovW: 42,
    fovH: 42,
    tolerance: 4,
    requireHole: 1,
    delay: 160,
    processing: 570,
  });
  lens.name = "Vision · Bottom hole";
  table.name = "OK · Index 60°";
  table.d.stations = 6;
  table.d.angle = 60;
  bin.name = "NG · Reject";
  bin.d = { length: 122, width: 105, height: 32, wall: 80 };
  const moves: Action[] = [],
    shots: Action[] = [],
    turns: Action[] = [];
  for (let i = 0; i < 3; i++) {
    const id = 10 + i * 5,
      item = 7 + i;
    const transfer = { op: "Transfer", value: 1.7, item };
    moves.push(
      { ...transfer, id, after: 0, start: 3.55 + i * 5.2, table: 4 },
      {
        ...transfer,
        id: id + 2,
        after: id + 1,
        start: 0,
        when: "ok",
        table: 5,
        station: 3,
        fixedStation:true,
      },
      {
        ...transfer,
        id: id + 3,
        after: id + 1,
        start: 0,
        when: "ng",
        table: 6,
      },
    );
    shots.push({ id: id + 1, op: "Inspect", start: 0, after: id, value: 1 });
    turns.push({
      id: id + 4,
      op: "Index",
      after: id + 2,
      start: 0.08,
      value: 1,
    });
  }
  robot.motion = { actions: moves };
  lens.motion = { actions: shots };
  table.motion = { index: 0.7, actions: turns };
  const frames: Part[] = [];
  function beam(x: number, y: number, z: number, l: number, axis: number) {
    const p: Part = make(0, 25 + frames.length, x, y, z);
    p.fixed = true;
    p.d.length = l;
    p.d.profile = 32;
    if (axis) p.rot[axis] = Math.PI / 2;
    frames.push(p);
  }
  for (const x of [-318, 318]) {
    beam(x + 16, 358.25, -250, 716.5, 2);
    beam(x, 716.5, -125, 282, 1);
  }
  beam(0, 716.5, 0, 604, 0);
  for (const x of [-417, -191]) beam(x + 16, 46.5, -46, 93, 2);
  return [bowl, rail, robot, lens, table, bin, ...items, ...frames];
}
