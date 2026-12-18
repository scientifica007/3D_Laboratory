import test from "node:test";
import assert from "node:assert/strict";
import {
  newState,
  inspect,
  receive,
  carry,
  operate,
  decide,
  restore,
  review,
  conserved,
  professional,
  version,
} from "../src/model.mjs";
import {
  parseLevel,
  compareReadings,
  origin,
  progress,
  delivered,
  scaleLevel,
  pairStats,
} from "../src/meter.mjs";
import { validateActivity } from "../src/audit.mjs";
import { lens } from "../src/burette.mjs";
import { stops } from "../src/plan.mjs";
function ready(scenario = "T01") {
  const s = newState(scenario);
  inspect(s);
  receive(s, "accept");
  carry(s, "sample", "CHM", true);
  s.world.pose = [...stops.CHM];
  s.world.ppe = true;
  operate(s, "meter", 1);
  return s;
}
function prepare(s, kind = "control", v = 50) {
  if (s.lab.flask.kind) operate(s, "empty");
  operate(s, kind, v);
  for (const op of ["indicator", "buffer", "mix"]) operate(s, op);
  return s.lab.flask.optical.start;
}
const round = (n) => Number(n.toFixed(2));
function trial(s, kind, steps, offset = 0, lastOffset = 0) {
  const z = prepare(s, kind);
  operate(s, "initial", round(z + offset));
  for (const d of steps) operate(s, "dose", d);
  operate(s, "measure", round(scaleLevel(s.lab.flask) + lastOffset));
  return s.lab.results.at(-1);
}
const water = [5, 5, 1, 1, 1, 0.5, 0.1, 0.1, 0.1, 0.1];
const rules = (s) => review(s).messages.map((m) => m.rule);
test("Numeric input accommodates Arabic digits and comma decimals, rejects invalid precision and range", () => {
  for (const [a, v] of [
    ["۱۲٫۵", 12.5],
    [" ٤٩٫٩٩ ", 49.99],
    ["0", 0],
    ["0,04", 0.04],
    ["50.00", 50],
  ])
    assert.equal(parseLevel(a), v);
  for (const a of [
    "",
    "0.123",
    "-1",
    "50.01",
    "0x10",
    "1e1",
    "1,2.3",
    "NaN",
    null,
    Infinity,
  ])
    assert.equal(parseLevel(a), null);
});
test("The scale increases downwards and the projection depends on angle", () => {
  const render = (e) => lens(3.61, e, (a) => a);
  assert.ok(render(0).indexOf(">3.4<") < render(0).indexOf(">3.8<"));
  assert.notEqual(render(1), render(-1));
  for (const v of [0, 0.02, 0.6, 49.99, 50]) {
    const svg = lens(v, 0, (a) => a);
    assert.doesNotMatch(svg, /NaN|Infinity/);
  }
});
test("A fixed start is required before dosing, mode cannot change mid-aliquot", () => {
  const s = ready(),
    z = prepare(s);
  assert.equal(z, origin(s.seed, s.lab.flask.history[0]));
  assert.throws(() => operate(s, "meter", 0), /clearFirst/);
  const before = structuredClone(s.lab);
  assert.throws(() => operate(s, "dose", 1), /startMissing/);
  assert.throws(() => operate(s, "initial", 50), /scale/);
  assert.deepEqual(s.lab, before);
  operate(s, "initial", z);
  assert.throws(() => operate(s, "initial", z), /done/);
  assert.throws(() => operate(s, "measure", z), /zero/);
  operate(s, "dose", 1);
  for (const x of [0, z, null, 52, 1.333])
    assert.throws(() => operate(s, "measure", x), /scale/);
  assert.equal(s.lab.results.length, 0);
});
test("Absolute scale capacity accounts for nonzero start. Exceeding capacity consumes nothing", () => {
  const s = ready(),
    z = prepare(s);
  operate(s, "initial", z);
  for (let i = 0; i < 9; i++) operate(s, "dose", 5);
  const stock = s.lab.stock.edta;
  assert.throws(() => operate(s, "dose", 5), /range/);
  assert.equal(s.lab.stock.edta, stock);
  assert.equal(scaleLevel(s.lab.flask), round(z + 45));
  assert.ok(conserved(s));
});
test("Manual release uses final minus initial and two observations after QC", () => {
  const s = ready();
  assert.equal(progress(s).status, "needed");
  const c = trial(s, "control", [5, 5]);
  assert.equal(delivered(c), 10);
  assert.equal(c.result, 200.18);
  assert.equal(progress(s).status, "samples");
  const a = trial(s, "sample", water);
  assert.equal(progress(s).count, 1);
  const b = trial(s, "sample", water);
  assert.equal(progress(s).status, "review");
  const d = decide(s, "issue", 85, "");
  assert.equal(d.mean, 278.25);
  assert.equal(d.rpd, 0);
  assert.equal(d.issued, true);
  assert.deepEqual(d.messages.find((m) => m.rule === "readingOK").refs, [
    c.id,
    a.id,
    b.id,
  ]);
  assert.equal(professional(s).summary.manualReadings.length, 3);
  assert.ok(conserved(s));
  assert.deepEqual(restore(JSON.stringify(s)), s);
});
test("Equal offset on both manual levels cancels in volume but blocks a procedurally incorrect result", () => {
  const s = ready();
  trial(s, "control", [5, 5]);
  const a = trial(s, "sample", water, 0.06, 0.06);
  trial(s, "sample", water);
  assert.equal(a.optics.differenceError, 0);
  assert.equal(a.optics.ok, false);
  const d = decide(s, "issue", 90, "");
  assert.equal(d.rpd, 0);
  assert.equal(d.issued, false);
  assert.ok(rules(s).includes("readingError"));
  assert.ok(!rules(s).includes("rigFault"));
  assert.ok(!rules(s).includes("endpointError"));
});
test("Eye height is evaluated separately even when a number happens to match", () => {
  const s = ready();
  operate(s, "aim", -1);
  const c = trial(s, "control", [5, 5]);
  assert.equal(c.optics.accurate, true);
  assert.equal(c.optics.aligned, false);
  assert.ok(rules(s).includes("eyeLevel"));
  assert.equal(progress(s).status, "repeatQC");
});
test("Tolerance is inclusive for each level and the difference independently", () => {
  assert.ok(compareReadings(1, 5.02, 1, 5, 0, 0).ok);
  assert.equal(compareReadings(0.98, 5.02, 1, 5, 0, 0).ok, false);
  assert.equal(compareReadings(1, 5.03, 1, 5, 0, 0).ok, false);
  assert.throws(() => compareReadings(2, 2, 2, 2, 0, 0));
});
test("Meter bias and reading error can mask each other. Do not attribute the bias from a bad reading", () => {
  const s = ready("T03");
  const c = trial(s, "control", [5, 5, 1, 0.1, 0.05], 0, -1.15);
  assert.equal(c.result, 200.18);
  assert.equal(c.end, true);
  assert.equal(progress(s).ok, false);
  assert.ok(rules(s).includes("readingError"));
  assert.ok(!rules(s).includes("rigFault"));
  trial(s, "control", [5, 5, 1, 0.1, 0.05]);
  assert.ok(rules(s).includes("rigFault"));
  operate(s, "empty");
  operate(s, "replace");
  assert.equal(progress(s).status, "needed");
  trial(s, "control", [5, 5]);
  assert.equal(progress(s).ok, true);
});
test("Overrun is an endpoint issue even with accurately transcribed levels", () => {
  const s = ready();
  const c = trial(s, "control", [5, 5, 0.5]);
  assert.equal(c.optics.ok, true);
  assert.equal(c.end, false);
  assert.ok(rules(s).includes("endpointError"));
  assert.ok(!rules(s).includes("readingError"));
});
test("Samples preceding a new QC or a replacement do not satisfy the required pair", () => {
  const s = ready();
  trial(s, "sample", water);
  trial(s, "sample", water);
  assert.equal(progress(s).count, 0);
  trial(s, "control", [5, 5]);
  assert.equal(progress(s).count, 0);
  assert.ok(!review(s).release);
  trial(s, "sample", water);
  assert.equal(progress(s).count, 1);
  trial(s, "sample", water);
  assert.ok(review(s).release);
  operate(s, "empty");
  operate(s, "replace");
  assert.equal(progress(s).ok, false);
  assert.equal(progress(s).count, 0);
});
test("The choice of valve increment is recorded. Stock and nominal total include discarded attempts", () => {
  const s = ready();
  const z = prepare(s);
  operate(s, "initial", z);
  for (const step of [0.5, 0.1, 0.05]) {
    operate(s, "valve", step);
    operate(s, "dose", s.lab.step, "hold");
  }
  assert.throws(() => operate(s, "valve", 2), /range/);
  operate(s, "empty");
  assert.ok(conserved(s));
  assert.equal(professional(s).summary.heldIncrements, 3);
  assert.equal(professional(s).summary.indicatedTotalMl, 0.65);
  assert.equal(s.lab.stock.edta, 249.35);
});
test("Mid-run restoration keeps the original scale. Altered references or results fail verification", () => {
  const s = ready(),
    z = prepare(s);
  assert.deepEqual(restore(JSON.stringify(s)), s);
  operate(s, "initial", z);
  operate(s, "dose", 5);
  const r = restore(JSON.stringify(s));
  assert.equal(scaleLevel(r.lab.flask), round(z + 5));
  operate(r, "dose", 5);
  operate(r, "measure", round(z + 10));
  for (const alter of [
    (x) => (x.lab.flask.optical.start += 0.1),
    (x) => (x.lab.results[0].optics.ok = false),
    (x) => (x.lab.results[0].final = 1),
    (x) => (x.lab.results[0].result = 0),
    (x) => (x.lab.eye = 9),
  ]) {
    const x = structuredClone(r);
    alter(x);
    assert.throws(() => restore(JSON.stringify(x)));
  }
});
test("Legacy automatic measurement imports without changing existing evidence", () => {
  const s = ready();
  operate(s, "meter", 0);
  operate(s, "control", 50);
  operate(s, "dose", 5);
  operate(s, "measure");
  s.version = "0.3.0";
  delete s.lab.manual;
  delete s.lab.eye;
  const next = restore(JSON.stringify(s));
  assert.equal(next.version, version);
  assert.equal(next.events.at(-1).type, "upgrade");
  assert.deepEqual(next.events.slice(0, -1), s.events);
  assert.equal(validateActivity(s).events.length, s.events.length);
  assert.equal(next.lab.results[0].initial, 0);
});
test("The relative difference is tied to the particular pair and unavailable for one result", () => {
  assert.equal(pairStats([{ result: 30 }]).rpd, null);
  assert.equal(pairStats([{ result: 99 }, { result: 101 }]).agree, true);
  assert.equal(pairStats([{ result: 98.9 }, { result: 101.1 }]).agree, false);
});
