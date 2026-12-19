import test from "node:test";
import assert from "node:assert/strict";
import {
  newState,
  operate,
  denied,
  professional,
  restore,
  decide,
  carry,
  review,
  record,
} from "../src/model.mjs";
import {
  trace,
  traceLimit,
  traceOK,
  summarize,
  atDecision,
  validateActivity,
  sequence,
} from "../src/audit.mjs";
import { exercise } from "../src/bench.mjs";
import { stops } from "../src/plan.mjs";
const bench = () => {
  const s = newState("T01", 33);
  s.world.pose = [...stops.CHM];
  s.world.ppe = true;
  carry(s, "sample", "CHM", true);
  return s;
};
test("A refusal is evidence without a fluid transfer or a measurement", () => {
  const s = bench(),
    before = structuredClone(s.lab);
  assert.throws(() => operate(s, "measure"), /needAliquot/);
  const id = denied(s, "measure", "needAliquot");
  assert.deepEqual(s.lab, before);
  assert.deepEqual(professional(s).summary.attempts, [
    { id, action: "measure", reason: "needAliquot" },
  ]);
  assert.equal(s.events.at(-1).after.applied, false);
});
test("An unfinished control and one observation are distinct findings, linked to their evidence", () => {
  const s = bench();
  operate(s, "sample", 25);
  operate(s, "dose", 1);
  const first = operate(s, "measure");
  operate(s, "empty");
  const start = operate(s, "control", 50);
  operate(s, "mix");
  const end = operate(s, "empty");
  const d = decide(s, "issue", 50, "");
  assert.equal(d.issued, false);
  const refs = (key) => d.messages.find((m) => m.rule === key).refs;
  assert.deepEqual(refs("unfinishedQC"), [start, end]);
  assert.deepEqual(refs("oneSample"), [first]);
  assert.deepEqual(summarize(s.events).interrupted, [
    { from: start, id: end, kind: "control" },
  ]);
  const snapshot = {
    qc: null,
    samples: [first],
    afterQC: 0,
    discarded: end,
    discardedStart: start,
  };
  assert.deepEqual(atDecision(s.events, d), snapshot);
  operate(s, "control", 50);
  for (const k of ["buffer", "indicator", "mix"]) operate(s, k);
  for (let i = 0; i < 2; i++) operate(s, "dose", 5);
  const qc = operate(s, "measure");
  assert.deepEqual(atDecision(s.events, d), snapshot);
  assert.equal(
    review(s).messages.some((m) => m.rule === "unfinishedQC"),
    false,
  );
  const now = decide(s, "hold", 80, "");
  assert.deepEqual(atDecision(s.events, now), {
    ...snapshot,
    qc,
    discarded: null,
    discardedStart: null,
  });
});
test("Rig replacement starts a new evidence window, even after discarding a control", () => {
  const s = bench();
  operate(s, "control", 25);
  operate(s, "empty");
  operate(s, "replace");
  const d = decide(s, "hold", 40, "");
  assert.equal(
    d.messages.some((m) => m.rule === "unfinishedQC"),
    false,
  );
  assert.equal(atDecision(s.events, d).discarded, null);
});
test("Corrections compare the prediction on the same dilution inputs", () => {
  const s = bench();
  exercise(s, "DIL-01", [50, 20, 100, 1]);
  exercise(s, "DIL-01", [80, 20, 100, 16]);
  assert.deepEqual(summarize(s.events).corrections, []);
  exercise(s, "DIL-01", [80, 20, 100, 20]);
  exercise(s, "DIL-01", [80, 20, 100, 16]);
  assert.deepEqual(professional(s).summary.corrections, [[5, 6]]);
});
test("All increments count separately independent of pointer mode", () => {
  const s = bench();
  operate(s, "control", 50);
  for (const k of ["buffer", "indicator", "mix"]) operate(s, k);
  for (const v of [5, 1, 1, 1, 1, 0.5, 0.5]) operate(s, "dose", v);
  for (let i = 0; i < 3; i++) operate(s, "dose", 0.05, "hold");
  const data = professional(s);
  assert.equal(data.summary.indicatedTotalMl, 10.15);
  assert.equal(data.summary.doses["0.05"], 3);
  assert.equal(data.summary.tally.dose, 10);
  assert.equal(data.events.filter((e) => e.after.input === "hold").length, 3);
  assert.ok(data.summary.changes.some((e) => e.colour === "blue"));
  assert.doesNotMatch(
    JSON.stringify(data),
    /"(hidden|actual|factor|settings)"\s*:/,
  );
  assert.deepEqual(restore(JSON.stringify(s)).lab, s.lab);
});
test("No arbitrary text, unlisted keys, or unsampled motion is logged", () => {
  const s = bench();
  trace(s, "typing", "secret", 1);
  trace(s, "view", "secret text", 2);
  assert.equal(s.trace, undefined);
  trace(s, "walk", "", 500);
  s.world.pose[0] += 0.4;
  trace(s, "walk", "", 600);
  trace(s, "walk", "", 1000);
  trace(s, "turn", "", 1600);
  assert.equal(s.trace.rows.length, 2);
  trace(s, "barrier", "", 1800);
  trace(s, "barrier", "", 2600);
  assert.equal(s.trace.rows.length, 3);
  assert.ok(traceOK(s.trace, s.events.length));
});
test("Dropping the oldest trace preserves the professional log and row IDs", () => {
  const s = bench();
  for (let i = 0; i < traceLimit + 5; i++) trace(s, "view", "map", i);
  record(s, "help", "TH-01");
  trace(s, "leave", "guide", 3400);
  const seq = sequence(validateActivity(professional(s)));
  assert.equal(s.trace.dropped, 6);
  assert.equal(seq.length, traceLimit + 3);
  assert.equal(seq[2].seq, 7);
  assert.equal(seq.at(-2).id, 3);
  assert.equal(seq.at(-1).linked, 3);
  assert.equal(seq.at(-1).seq, traceLimit + 6);
  assert.equal(restore(JSON.stringify(s)).trace.dropped, 6);
});
test("Inconsistent evidence and malformed trace rows are refused", () => {
  const s = bench();
  trace(s, "view", "map");
  const p = professional(s);
  for (const mutate of [
    (x) => (x.schema = 8),
    (x) => (x.events[0].session = "different"),
    (x) => (x.events[1].refs = [2]),
    (x) => (x.events[0].seq = 1),
    (x) => x.trace.rows[0].pose.pop(),
    (x) => (x.trace.rows[0].kind = "other"),
    (x) => (x.trace.rows[0].after = 999),
    (x) => (x.trace.rows[0].at = -1),
    (x) => (x.decisions = [{ id: 1, messages: [] }]),
  ]) {
    const q = structuredClone(p);
    mutate(q);
    assert.throws(() => validateActivity(q));
  }
  assert.throws(() =>
    validateActivity({ events: s.events.map((e) => e.type) }),
  );
});
test("Read-only review of old activity or backup needs neither hidden answers nor a state change", () => {
  for (const v of ["0.1.0", "0.2.0", "0.3.0", "0.4.0", "0.5.0"]) {
    const s = bench();
    s.version = v;
    for (const e of s.events) delete e.pose;
    const saved = JSON.stringify(s);
    const read = validateActivity(validateActivity(s));
    assert.equal(read.version, v);
    assert.equal(read.hidden, undefined);
    assert.deepEqual(sequence(read), s.events);
    assert.equal(JSON.stringify(s), saved);
    const loaded = restore(saved);
    assert.equal(loaded.version, "0.6.0");
    assert.equal(loaded.session, s.session);
  }
});
