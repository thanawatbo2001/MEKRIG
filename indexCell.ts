import { batchParts, make, type Part } from "./model";
import type { Action } from "./motion";

export const indexCellTitle = "SCARA · Index Vision";

// An editable timeline using ordinary parts. ST1 loads on the left, ST2
// inspects at the back and ST3 sorts on the right. ST4 returns empty.
export function indexCell(): Part[] {
  const bowl: Part = make(8, 1, -621),
    table: Part = make(4, 2),
    input: Part = make(9, 3, -350, 93),
    loader: Part = make(11, 4, -300, 0, -225),
    camera: Part = make(16, 5, 0, 236.5, -108),
    sorter: Part = make(11, 6, 275, 0, -210),
    output: Part = make(9, 7, 390),
    bin: Part = make(15, 8, 208, 0, 166);
  const pitch = 38,
    outputPitch = 94,
    grip = 0.06;
  bowl.feed = { rail: input.id, count: 3, pitch };
  input.fixed = true;
  input.d.length = 300;
  input.feed = { pitch, gate: true };
  input.name = "IN · Linear";
  output.name = "OK · Linear";
  output.d.length = 380;
  output.feed = { pitch: outputPitch, gate: true };
  bin.name = "NG · Reject";
  bin.d = { length: 128, width: 108, height: 16, wall: 124 };
  table.name = "Index · 4 × 90°";
  table.rot[1] = Math.PI / 2;
  table.indexTable = { clockwise: true, numbers: true, arrow: true };
  loader.name = "ST1 · SCARA";
  loader.d.reach = 390;
  loader.d.lift = 45;
  loader.setup = { gripper: 0, j: [68, 118, 65, 0], grip };
  sorter.name = "ST3 · SCARA";
  sorter.d.reach = 480;
  sorter.d.lift = 45;
  sorter.setup = { gripper: 0, j: [12, 115, 65, 0], grip };
  camera.name = "ST2 · Vision";
  Object.assign(camera.d, {
    wd: 130,
    fovW: 64,
    fovH: 64,
    tolerance: 6,
    delay: 120,
    processing: 350,
  });
  // A and C are in focus. B is 16 mm taller, outside the simulated focus band.
  const items = batchParts(bowl, 9, 3);
  items.forEach((p, i) => {
    p.name = "Part " + "ABC"[i];
    p.d = { shape: 1, length: 28, width: 28, height: i === 1 ? 40 : 24 };
    p.color = ["#38b7cc", "#edaa48", "#9181e8"][i];
  });

  const loads: Action[] = [],
    turns: Action[] = [],
    shots: Action[] = [],
    sorts: Action[] = [],
    feeds: Action[] = [],
    advances: Action[] = [];
  bowl.motion = {
    actions: [{ id: 1, op: "Feed", after: 0, start: 0, value: 2 * pitch }],
  };
  feeds.push({
    id: 2,
    op: "Feed",
    after: 0,
    start: 0,
    value: input.d.length - pitch / 2,
  });
  // Refill the gate during indexing. On each dwell the two arms operate in
  // parallel. A fourth turn clears the last part without another load.
  const move = { op: "Transfer", value: 1.68, start: 0.1 };
  const dwell = move.start + move.value + 2 * grip + 0.12;
  items.forEach(({ id: item }, i) => {
    const id = 3 + i * 7;
    const previousTurn = id - 6;
    loads.push({
      ...move,
      id,
      item,
      after: i ? previousTurn : 2,
      table: table.id,
      station: 1,
      fixedStation: true,
    });
    turns.push({ id: id + 1, op: "Index", after: id, start: 0.12, value: 1 });
    if (i < items.length - 1)
      feeds.push({
        id: id + 2,
        op: "Feed",
        after: id,
        start: 0.03,
        value: pitch,
      });
    shots.push({
      id: id + 3,
      op: "Inspect",
      after: id + 1,
      start: 0.06,
      value: 1,
    });
    const nextTurn = i === items.length - 1 ? id + 2 : id + 8;
    if (i === items.length - 1)
      turns.push({
        id: nextTurn,
        op: "Index",
        after: id + 1,
        start: dwell,
        value: 1,
      });
    sorts.push(
      {
        ...move,
        id: id + 4,
        item,
        after: nextTurn,
        when: "ok",
        table: output.id,
      },
      { ...move, id: id + 5, item, after: nextTurn, when: "ng", table: bin.id },
    );
    advances.push({
      id: id + 6,
      op: "Feed",
      after: id + 4,
      start: 0.04,
      value: outputPitch,
    });
  });
  input.motion = { actions: feeds };
  loader.motion = { actions: loads };
  table.motion = { index: 0.65, actions: turns };
  camera.motion = { actions: shots };
  sorter.motion = { actions: sorts };
  output.motion = { actions: advances };

  const frame: Part[] = [];
  function support(x: number, z: number, height: number) {
    const post: Part = make(0, 12 + frame.length, x + 15, height / 2, z);
    post.fixed = true;
    post.d = { length: height, profile: 30 };
    post.rot[2] = Math.PI / 2;
    frame.push(post);
  }
  support(-444, 0, 93);
  support(-256, 0, 93);
  support(0, -225, 321);
  const bracket: Part = make(0, 15, 0, 291, -175);
  bracket.fixed = true;
  bracket.d = { length: 70, profile: 30 };
  bracket.rot[1] = Math.PI / 2;
  return [
    bowl,
    table,
    input,
    loader,
    camera,
    sorter,
    output,
    bin,
    ...items,
    ...frame,
    bracket,
  ];
}
