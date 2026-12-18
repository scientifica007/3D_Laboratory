import { test } from "node:test";
import assert from "node:assert/strict";
import {
  rooms,
  byId,
  viewpoints,
  stops,
  roomAt,
  reach,
  proximity,
} from "../src/plan.mjs";
import {
  newState,
  professional,
  restore,
  record,
  version,
} from "../src/model.mjs";
import { exercise, solve } from "../src/bench.mjs";
import { planSvg } from "../src/ui.mjs";

test("east extension increases only MB; old door centre still connects to corridor", () => {
  const r = byId.MB;
  assert.equal(r.area, 130.5);
  assert.equal(
    rooms.reduce((a, b) => a + b.area, 0),
    1585,
  );
  assert.equal(roomAt(34.99, -19.99), "MB");
  assert.equal(roomAt(35.01, -19.99), "EXT");
  assert.equal(roomAt(34.99, -10.99), "EXT");
  assert.equal(roomAt(r.doorX, -10.95), "COR");
  assert.equal(roomAt(r.doorX, -11.05), "MB");
  assert.equal(roomAt(...viewpoints["MB-OPT1"]), "MB");
  assert.equal(roomAt(...viewpoints["BAL-S"]), "SMP");
});
test("all 20 rooms have map controls with no inaccessible MB", () => {
  const svg = planSvg(stops.MB);
  assert.equal((svg.match(/data-act="go:/g) || []).length, 20);
  assert(svg.includes('data-act="go:MB"'));
  assert(!svg.includes("locked"));
});
test("a nearby target in an adjacent room is excluded even across an open partition", () => {
  const p = [20.45, -14, 0, 0];
  for (const type of ["info", "locker", "item", "lab", "surface", "ppe"]) {
    assert.equal(proximity(p, { type, x: 20.6, z: -14 }, [], {}), null);
  }
  assert(proximity(p, { type: "door", x: 20.5, z: -14 }, [], {}) < 0.1);
});
test("Q rejects a disabled target, an opaque partition and a distant same-room target", () => {
  const p = [27, -15, 0, 0],
    t = { x: 29, z: -15, type: "info" },
    barrier = { x: 28, z: -15, w: 0.16, d: 3, partition: true };
  assert.equal(proximity(p, t, [barrier], {}), null);
  assert.equal(proximity(p, { ...t, disabled: true }, [], {}), null);
  assert.equal(proximity(p, { ...t, x: p[0] + reach + 0.001 }, [], {}), null);
  assert.equal(proximity(p, t, [], {}), 2);
});
test("a closed door occludes targets without blocking access to its own control", () => {
  const p = [27, -15, 0, 0],
    d = { x: 28, z: -15, w: 0.16, d: 3, partition: true, door: "D" },
    t = { x: 29, z: -15, type: "info" };
  assert.equal(proximity(p, t, [d], {}), null);
  assert.equal(proximity(p, t, [d], { D: true }), 2);
  assert.equal(
    proximity(p, { type: "door", id: "D", x: 28, z: -15 }, [d], {}),
    1,
  );
});
test("upgrade retains v0.1.0 event IDs, makes no retroactive pose claim and is idempotent", () => {
  const s = newState();
  s.version = "0.1.0";
  delete s.events[0].pose;
  const t = restore(JSON.stringify(s));
  assert.equal(t.version, version);
  assert.deepEqual(t.events[0], s.events[0]);
  assert.equal(t.events[1].type, "upgrade");
  assert.deepEqual(restore(JSON.stringify(t)), t);
});
test("the open MB door and positions persist; activity is distinct from a backup", () => {
  const s = newState();
  s.world.open["D-MB"] = true;
  s.world.pose = stops.MB.slice();
  record(s, "walk", "MB");
  const t = restore(JSON.stringify(s));
  assert(t.world.open["D-MB"]);
  assert.equal(t.events.at(-1).location, "MB");
  assert.equal(t.events.at(-1).pose.length, 4);
  assert.throws(() => restore(JSON.stringify(professional(t))));
  t.events[0].pose = ["", 0, 0, 0];
  assert.throws(() => restore(JSON.stringify(t)));
});
test("DIL-01 uses final volume and independently checks the prediction", () => {
  const a = solve("DIL-01", [120, 25, 100, 30]);
  assert.equal(a.expected, 30);
  assert.equal(a.added, 75);
  assert.equal(a.factor, 4);
  assert(a.correct);
  assert.equal(solve("DIL-01", [120, 25, 100, 40]).correct, false);
});
test("VOL-01 subtracts both readings before applying the 1:1 model", () => {
  const a = solve("VOL-01", [10, 25, 1.25, 13.75]);
  assert.equal(a.expected, 5);
  assert.equal(a.delivered, 12.5);
});
test("invalid exercise inputs cannot generate a result", () => {
  for (const values of [
    [0, 25, 1, 2],
    [10, 25, 5, 4],
    [10, 0, 1, 2],
    [10, 25, 1, 51],
    [10, 25, 1, Infinity],
    [10, NaN, 1, 2],
    [10, 2, -1, 2],
  ]) {
    assert.throws(() => solve("VOL-01", values));
  }
  assert.throws(() => solve("DIL-01", [25, 100, 25, 12]));
  assert.throws(() => solve("TH-01", [10, 10, 1, 10]));
});
test("separate activities preserve hardness inventory, decisions and analytical evidence", () => {
  const s = newState();
  s.world.pose = stops.CHM.slice();
  const before = structuredClone(s.lab);
  exercise(s, "VOL-01", [10, 25, 1.25, 13.75]);
  exercise(s, "DIL-01", [120, 25, 100, 30]);
  assert.deepEqual(s.lab, before);
  assert.equal(s.decisions.length, 0);
  assert.equal(s.events.at(-1).before.bench, "CHM-B01");
  assert.deepEqual(restore(JSON.stringify(s)), s);
});
