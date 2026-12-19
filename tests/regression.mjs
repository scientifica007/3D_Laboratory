// End-to-end model scenarios. Expected values are computed in integer hundredths
// and fixed ratios, without calling the simulator's endpoint or hardness helpers.
import assert from "node:assert/strict";
import {
  newState,
  version,
  receive,
  inspect,
  carry,
  operate,
  decide,
  conserved,
  restore,
  professional,
} from "../src/model.mjs";
import { validateActivity } from "../src/audit.mjs";
import { stops } from "../src/plan.mjs";
import { clearance } from "../src/clearance.mjs";
import { progress } from "../src/meter.mjs";
const records = {
  version,
  synthetic: true,
  runs: 0,
  authorized: 0,
  blocked: 0,
  checkpoints: 0,
  groups: {},
  uniqueLevels: 0,
  maxErrorMgL: 0,
};
const levels = new Set();
function stage(scenario, seed) {
  const s = newState(scenario, seed);
  s.world.pose = [...stops.SMP];
  inspect(s);
  receive(s, "accept");
  assert(carry(s, "sample", "CHM", true));
  s.world.pose = [...stops.CHM];
  s.world.ppe = true;
  return s;
}
function load(s) {
  const state = restore(JSON.stringify(s));
  assert(conserved(state));
  assert.equal(state.events.length, s.events.length);
  records.checkpoints++;
  return state;
}
function trial(s, kind, size, centi, manual, water = false, off = 0) {
  if (s.lab.flask.kind) operate(s, "empty");
  if (!!s.lab.manual !== manual) operate(s, "meter", +manual);
  operate(s, kind, size);
  if (water) operate(s, "water");
  for (const op of ["buffer", "indicator", "mix"]) operate(s, op);
  const start = manual ? Math.round(s.lab.flask.optical.start * 100) : 0;
  if (manual) operate(s, "initial", (start + off) / 100);
  let remaining = centi;
  for (const step of [500, 100, 50, 10, 5])
    while (remaining >= step) {
      operate(s, "dose", step / 100);
      remaining -= step;
    }
  assert.equal(remaining, 0);
  operate(
    s,
    "measure",
    manual ? (start + centi + off) / 100 : undefined,
    "single",
    manual ? centi / 100 : undefined,
  );
  assert(conserved(s));
  const m = s.lab.results.at(-1);
  assert.equal(Math.round((m.final - m.initial) * 100), centi);
  return m;
}
function oracle(seed, size) {
  return (60 + ((31 * seed + 7) % 91)) * (size === 50 ? 10 : 5);
}
function finish(s, group, expect, reason) {
  const d = decide(s, "issue", 70, "");
  assert.equal(
    d.issued,
    expect,
    [group, s.seed, d.messages.map((e) => e.rule)].join(" / "),
  );
  if (reason)
    assert(
      d.messages.some((e) => e.rule === reason),
      reason,
    );
  const end = load(s);
  assert.deepEqual(end.decisions.at(-1), d);
  assert.equal(
    validateActivity(professional(end)).events.length,
    end.events.length,
  );
  records.groups[group] = (records.groups[group] || 0) + 1;
  records.runs++;
  if (d.issued) records.authorized++;
  else records.blocked++;
}
for (let seed = 0; seed < 91; seed++) {
  for (const size of [25, 50])
    for (const manual of [false, true])
      for (const change of [false, true]) {
        let s = stage("T01", seed);
        if (change) operate(s, "replace");
        const target = oracle(seed, size);
        const expected = oracle(seed, 50) * 0.20018;
        levels.add(expected);
        trial(s, "control", size, size * 20, manual);
        const a = trial(s, "sample", size, target, manual, true);
        s = load(s);
        const other = 75 - size;
        const b = trial(s, "sample", other, oracle(seed, other), manual);
        assert.equal(a.result, b.result);
        const error = Math.abs(a.result - expected);
        assert(error <= 0.000501);
        records.maxErrorMgL = Math.max(records.maxErrorMgL, error);
        assert.equal(progress(s).status, "review");
        finish(s, "validCrossVolume", true);
      }
  for (const scenario of [
    "T02",
    "T03",
    "T05",
    "T06",
    "noQC",
    "ppe",
    "cancel",
    "overshoot",
    "lateFile",
    "qualified",
    "repaired",
  ]) {
    const source =
      { qualified: "T06", lateFile: "T06", repaired: "T03" }[scenario] ||
      (scenario.startsWith("T") ? scenario : "T01");
    let s = stage(source, seed);
    const manual = seed % 2 === 1;
    if (scenario === "ppe") s.world.ppe = false;
    if (source === "T06" && scenario !== "T06") {
      operate(s, "replace");
      if (scenario === "qualified") operate(s, "linkRecord", "EQ-208");
    }
    if (scenario !== "noQC")
      trial(
        s,
        "control",
        50,
        ["T03", "T05"].includes(source) ? 1115 : 1000,
        manual,
      );
    s.world.ppe = true;
    if (scenario === "repaired") {
      operate(s, "empty");
      operate(s, "replace");
      trial(s, "control", 50, 1000, manual);
    }
    if (scenario === "lateFile") {
      operate(s, "empty");
      operate(s, "linkRecord", "EQ-208");
      assert(clearance(s).ok);
    }
    const nominal = oracle(seed, 50);
    const v = ["T03", "T05"].includes(scenario)
      ? Math.ceil(nominal / 4.5) * 5
      : nominal;
    for (let i = 0; i < 2; i++)
      trial(
        s,
        "sample",
        50,
        v + (scenario === "overshoot" ? 15 : 0),
        manual || scenario === "cancel",
        false,
        scenario === "cancel" ? 5 : 0,
      );
    const expected = ["qualified", "repaired"].includes(scenario);
    const reason = {
      T02: "badIntake",
      T03: "rigFault",
      T05: "rigFault",
      T06: "noFile",
      noQC: "missingQC",
      ppe: "noPPE",
      cancel: "readingError",
      overshoot: "endpointError",
      lateFile: "fileLate",
      qualified: "fileOK",
      repaired: "qcPass",
    }[scenario];
    finish(s, scenario, expected, reason);
  }
}
records.uniqueLevels = levels.size;
assert.equal(records.uniqueLevels, 91);
assert.equal(records.runs, 91 * 19);
assert.equal(records.authorized, 910);
assert.equal(records.blocked, 819);
records.maxErrorMgL = Number(records.maxErrorMgL.toFixed(6));
console.log(JSON.stringify(records, null, 2));
