import assert from "node:assert/strict";
import test from "node:test";
import {
  newState,
  operate,
  denied,
  review,
  restore,
  conserved,
  professional,
  toggleBarrier,
  decide,
  record,
} from "../src/model.mjs";
import { validateActivity, trace } from "../src/audit.mjs";
import { progress } from "../src/meter.mjs";
import { clearance } from "../src/clearance.mjs";
import {
  cases,
  makeCase,
  preflight,
  remember,
  packet,
  freshRound,
  nextCase,
  readRound,
  totals,
  focusKeys,
} from "../src/round.mjs";
const start = (key) => makeCase(cases.findIndex((c) => c.key === key));
const read = (s) => restore(JSON.stringify(s));
const names = (s) => review(s).messages.map((m) => m.rule);
test("T06 compares against the installed device and cannot link another serial number", () => {
  const s = start("asset");
  assert(!clearance(s).ok);
  for (const code of ["EQ-208", "EQ-314"]) operate(s, "linkRecord", code);
  assert(!clearance(s).ok);
  assert.equal(s.lab.rig, 1);
  assert(names(s).includes("fileMismatch"));
  assert(names(s).includes("noFile"));
  assert.throws(() => operate(s, "linkRecord", "unknown"), /record/);
  assert.equal(professional(s).summary.documentChecks.length, 2);
});
test("T06 needs an empty flask and a true instrument replacement before a match", () => {
  const s = start("asset");
  operate(s, "sample", 25);
  assert.throws(() => operate(s, "linkRecord", "EQ-208"), /clearFirst/);
  operate(s, "empty");
  operate(s, "replace");
  operate(s, "linkRecord", "EQ-314");
  assert(!clearance(s).ok);
  const id = operate(s, "linkRecord", "EQ-208");
  assert.equal(clearance(read(s)).id, id);
  assert.throws(() => operate(s, "linkRecord", "EQ-208"), /done/);
  assert.equal(progress(s).status, "needed");
  assert(!review(s).release);
});
test("Eligibility cannot retroactively validate a control, and judgments stay frozen", () => {
  const s = start("asset");
  operate(s, "replace");
  operate(s, "control", 50);
  for (const k of ["buffer", "indicator", "mix"]) operate(s, k);
  operate(s, "dose", 5);
  operate(s, "dose", 5);
  operate(s, "measure");
  const d = decide(s, "hold", 75, "");
  const frozen = structuredClone(d);
  operate(s, "empty");
  operate(s, "linkRecord", "EQ-208");
  assert(names(s).includes("fileLate"));
  assert(!progress(s).ok);
  assert.deepEqual(read(s).decisions[0], frozen);
});
test("An inconsistent documentary record or instrument history cannot be restored", () => {
  const s = start("asset");
  operate(s, "replace");
  operate(s, "linkRecord", "EQ-208");
  for (const patch of [
    { code: "EQ-314" },
    { match: false },
    { asset: 3 },
    { rig: 1 },
  ]) {
    const copy = structuredClone(s);
    Object.assign(copy.events.at(-1).after, patch);
    assert.throws(() => read(copy));
  }
  s.lab.rig = 1;
  assert.throws(() => read(s));
});
test("Legacy scenarios keep their original blind selection and no document requirement", () => {
  for (let n = 0; n < 24; n++) {
    const old = ["T01", "T02", "T03", "T05"][(17 * n + 3) % 4];
    const s = newState("blind", n);
    assert.deepEqual(s.hidden, newState(old, n).hidden);
    assert(clearance(s).ok);
    assert.throws(() => operate(s, "linkRecord", "EQ-208"), /done/);
  }
});
test("Candidate volume is independent of optics and can be corrected without redosing", () => {
  const s = start("scale");
  operate(s, "aim", 0);
  const before = structuredClone(s.lab);
  for (const v of [13.89, null, NaN, 14, 13.901]) {
    assert.throws(
      () => operate(s, "measure", 15.05, "single", v),
      /volumeError/,
    );
    assert.deepEqual(s.lab, before);
  }
  denied(s, "measure", "volumeError", { entered: 15.05, calculated: 14 });
  operate(s, "measure", 15.05, "single", 13.9);
  assert(names(s).includes("volumeRetry") && names(s).includes("volumeOK"));
  assert(conserved(read(s)));
  assert.equal(professional(s).summary.volumeChecks.at(-1).ml, 13.9);
});
test("Correct subtraction does not excuse a misaligned observation", () => {
  const s = start("scale");
  operate(s, "measure", 15.05, "single", 13.9);
  assert(names(s).includes("eyeLevel"));
  assert(names(s).includes("volumeOK"));
  assert(!review(s).release);
});
test("A sealed arithmetic answer survives import and cannot contradict its measurement", () => {
  const s = start("pass");
  assert.equal(read(s).decisions[0].issued, true);
  s.lab.results.at(-1).calculated = 13.5;
  assert.throws(() => read(s));
});
test("Every preset is reproducible, internally readable, isolated, and labelled", () => {
  assert.equal(cases.length, 16);
  for (const c of cases) {
    const s = read(makeCase(c.index));
    assert.equal(s.events.length, s.preset.through);
    assert(s.events.every((e) => e.actor === "preset"));
    assert.deepEqual(s.lab, makeCase(c.index).lab);
    assert.equal(
      validateActivity(professional(s)).events.length,
      s.events.length,
    );
  }
  assert.throws(() => makeCase(16));
});
test("Two cases with the same pair differ on QC only in release evidence", () => {
  const a = review(start("block")),
    b = review(start("pass"));
  assert.equal(a.mean, b.mean);
  assert.equal(a.rpd, b.rpd);
  assert(!a.release && b.release);
});
test("Local automatic probe reports an obstruction without rating a station", () => {
  const a = freshRound();
  a.preflight = preflight([{ x: 0, z: 0, w: 200, d: 200 }], []);
  assert.equal(a.preflight.passed, 0);
  assert.equal(nextCase(a), -1);
  assert.equal(totals(a).remaining, 16);
  assert.deepEqual(a.entries, {});
});
test("Partial review, skip, correction and short route retain independent counts", () => {
  const a = freshRound();
  for (const k of focusKeys) {
    const i = nextCase(a, -1, true);
    assert.equal(cases[i].key, k);
    remember(
      a,
      { index: i, note: "abc", start: "", previous: 0 },
      makeCase(i),
      1,
      [],
      k === focusKeys[0] ? "skip" : "ok",
    );
  }
  assert.equal(nextCase(a, -1, true), -1);
  assert.equal(nextCase(a), 0);
  assert.deepEqual(totals(a), {
    ok: 3,
    skip: 1,
    revise: 0,
    reviewed: 3,
    remaining: 12,
  });
  remember(
    a,
    { index: 12, note: "abc", start: "", previous: 1 },
    makeCase(12),
    1,
    [],
    "revise",
  );
  assert.equal(totals(readRound(JSON.stringify(a))).revise, 1);
  assert.equal(totals(a).skip, 0);
});
test("Aggregate contains only bounded review interactions after the prepared scene", () => {
  const a = freshRound(),
    s = makeCase(0);
  for (let i = 0; i < 99; i++) {
    record(s, "inspect", "sample");
    trace(s, "target", "inspect");
  }
  decide(s, "hold", 70, "SIMULATED_MEMO");
  remember(
    a,
    { index: 0, note: "a".repeat(600), start: "", previous: 0 },
    s,
    1,
    [],
    "ok",
  );
  const e = packet(a).entries.space;
  assert.equal(e.events.length, 65);
  assert.equal(e.interaction.length, 75);
  assert.equal(e.counts.events, 100);
  assert.equal(e.note.length, 420);
  assert(e.events.every((v) => v.id > e.generatedThrough));
  assert(!JSON.stringify(packet(a)).includes("SIMULATED_MEMO"));
  assert(!JSON.stringify(packet(a)).includes(s.session));
});
test("Invalid round progress and cross-preset assignment are rejected", () => {
  const a = freshRound();
  assert.throws(() => readRound('{"entries":{}}'));
  assert.throws(() => remember(a, { index: 1, note: "" }, makeCase(2), 1, []));
  assert.throws(() =>
    remember(a, { index: 1, note: "" }, makeCase(1), 1, [], "invalid"),
  );
  a.entries.space = { rating: "invalid", note: "" };
  assert.throws(() => readRound(JSON.stringify(a)));
});
test("Door reclosure is refused at the threshold from the same code path as normal interaction", () => {
  const s = newState(),
    walls = [{ x: 0, z: 0, w: 2, d: 0.1, door: "D-N" }];
  assert(toggleBarrier(s, walls, "D-N"));
  s.world.pose = [0, 0, 0, 0];
  assert(!toggleBarrier(s, walls, "D-N"));
  assert(s.world.open["D-N"]);
  s.world.pose[1] = 0.9;
  assert(toggleBarrier(s, walls, "D-N"));
  assert(!s.world.open["D-N"]);
});
