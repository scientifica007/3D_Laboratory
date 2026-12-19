import test from "node:test";
import assert from "node:assert/strict";
import {
  newState,
  inspect,
  receive,
  carry,
  operate,
  operatePH,
  decide,
  restore,
  professional,
  conserved,
  record,
} from "../src/model.mjs";
import {
  phStatus,
  acceptance,
  elapsedPH,
  reference,
  meterAt,
  standard,
  settleMs,
  phDisposal,
} from "../src/ph.mjs";
import { validateActivity } from "../src/audit.mjs";
import { viewpoints } from "../src/plan.mjs";
import { makeCase } from "../src/round.mjs";

const load = (s) => restore(JSON.stringify(s));
function start(seed = 17, scenario = "T01") {
  const s = newState(scenario, seed);
  inspect(s);
  receive(s, "accept");
  carry(s, "sample", "CHM", true);
  s.world.pose = [...viewpoints["PH-01"]];
  s.world.ppe = true;
  record(s, "protection", "PPE", { active: false }, { active: true });
  return s;
}
function op(s, k, ms = settleMs) {
  const id = operatePH(s, k, ms);
  assert(conserved(s));
  return s.events[id - 1].after;
}
function read(s, kind) {
  op(s, "rinse");
  op(s, kind);
  return op(s, "read");
}
function calibrate(s, point = "b10") {
  read(s, "b7");
  return read(s, point);
}
function full(s) {
  calibrate(s);
  read(s, "check");
  read(s, "sample");
  read(s, "sample");
  return op(s, "issue");
}
test("PH-01 standby, stability and a corrected early read have distinct evidence", () => {
  const s = start();
  assert.equal(meterAt(s.ph, 17), null);
  assert.equal(op(s, "read").code, "empty");
  assert.equal(op(s, "b7").code, "rinseFirst");
  op(s, "rinse");
  op(s, "b7");
  assert.equal(elapsedPH(s, Date.parse(s.events.at(-1).time) + 379), 379);
  assert(!meterAt(s.ph, 17, 1799).stable);
  assert.equal(op(s, "read", 1799).code, "unstable");
  assert.equal(op(s, "read", 1800).code, "first");
  assert.equal(op(s, "read").code, "sealed");
  assert.equal(professional(s).summary.observations[0].code, "stabilized");
  assert.deepEqual(load(s).ph, s.ph);
});
test("Declined commands stay separate from accepted decisions to withhold", () => {
  const s = start();
  op(s, "b7");
  op(s, "rinse");
  op(s, "b7");
  op(s, "read", 0);
  op(s, "issue");
  const { attempts, ph } = professional(s).summary;
  assert.deepEqual(
    attempts.map((entry) => entry.reason),
    ["rinseFirst", "unstable"],
  );
  assert.deepEqual(
    attempts.map((entry) => entry.id),
    ph.refusals.map((entry) => entry.id),
  );
  assert.equal(ph.decisions.length, 1);
});
test("PH-01 a new immersion is refused until PPE and rinse are recorded", () => {
  const s = newState();
  assert.equal(op(s, "rinse").code, "ppe");
  s.world.ppe = true;
  assert.equal(op(s, "rinse").code, "rinsed");
  assert.equal(op(s, "b7").code, "immersed");
  assert.equal(op(s, "b10").code, "rinseFirst");
  assert.equal(s.ph.cup.kind, "b7");
});
test("Distinct reference values are needed, even on different portions", () => {
  const s = start();
  read(s, "b7");
  assert.equal(read(s, "b7").code, "sameBuffer");
  assert.equal(s.ph.points.length, 1);
  assert.equal(read(s, "b10").code, "calibrated");
  assert.equal(read(s, "b4").code, "clearFirst");
});
test("Instrument indicates slope from two observations independent of order", () => {
  const s = start();
  const h = read(s, "b10"),
    l = read(s, "b7");
  assert.equal(s.ph.fit.slope, Number(((l.mv - h.mv) / 3).toFixed(6)));
  assert(s.ph.fit.slopeOK);
  assert.equal(s.ph.fit.efficiency, 99.05);
  assert.equal(standard(s.seed), 8);
  assert.equal(reference(17, "sample"), 8.35);
});
test("A passing QC outside a wrongly selected range cannot release the result", () => {
  const s = start();
  assert.equal(calibrate(s, "b4").code, "range");
  assert(read(s, "check").valid);
  read(s, "sample");
  read(s, "sample");
  assert.equal(op(s, "issue").reason, "range");
});
test("Acid side sample requires an appropriate interval", () => {
  const s = start(18);
  calibrate(s, "b4");
  read(s, "check");
  read(s, "sample");
  read(s, "sample");
  assert.equal(standard(s.seed), 6);
  assert(op(s, "issue").issued);
});
test("Decreased sensitivity is distinct from bias after a good calibration", () => {
  const weak = start(),
    bad = start();
  op(weak, "weak");
  op(bad, "drift");
  assert.equal(full(weak).reason, "slope");
  assert(weak.ph.check.valid && !weak.ph.fit.slopeOK);
  assert.equal(full(bad).reason, "deviation");
  assert.equal(bad.ph.check.error, 0.18);
  assert(bad.ph.fit.slopeOK && !bad.ph.check.valid);
  assert.equal(bad.ph.report.spread, 0.02);
});
test("Fresh probe invalidates prior evidence and previous decisions remain historical", () => {
  const s = start();
  op(s, "drift");
  const failed = full(s);
  op(s, "replace");
  assert.equal(s.ph.check, null);
  assert.equal(s.ph.fit, null);
  assert.equal(op(s, "issue").reason, "calibration");
  assert(full(s).issued);
  assert(!s.events[failed.id - 1].after.issued);
  const summary = professional(load(s)).summary;
  assert.equal(summary.ph.decisions.length, 3);
  assert(summary.observations.some((o) => o.code === "probeChange"));
  assert(summary.observations.some((o) => o.code === "reissued"));
  assert.equal(s.lab.stock.sample, 400);
});
test("Repeating the independent check starts a new sample pair", () => {
  const s = start();
  calibrate(s);
  read(s, "sample");
  read(s, "sample");
  assert.equal(op(s, "issue").reason, "noCheck");
  read(s, "check");
  assert.equal(s.ph.pair.length, 0);
  read(s, "sample");
  assert.equal(op(s, "issue").reason, "duplicate");
  read(s, "sample");
  assert.equal(op(s, "hold").code, "heldReady");
  assert(op(s, "issue").issued);
  read(s, "check");
  assert(!op(s, "issue").issued);
});
test("TH and pH share initial volume but not the flask or evidence window", () => {
  const s = start();
  operate(s, "sample", 50);
  operate(s, "water");
  const f = structuredClone(s.lab.flask);
  assert(full(s).issued);
  assert.deepEqual(s.lab.flask, f);
  assert.equal(s.lab.stock.sample, 400);
  assert.equal(phDisposal(s.ph), 25);
  op(s, "rinse");
  assert.equal(phDisposal(s.ph), 50);
  assert(!decide(s, "issue", 90, "").issued);
  assert(s.ph.report.issued);
  assert.deepEqual(load(s).ph, s.ph);
});
test("A dose taken for PH is never credited twice after a premature attempt or reload", () => {
  let s = start();
  calibrate(s);
  op(s, "rinse");
  op(s, "sample");
  assert.equal(op(s, "read", 0).code, "unstable");
  s = load(s);
  op(s, "read");
  op(s, "read");
  assert.equal(s.lab.stock.sample, 475);
  assert.equal(s.ph.pair.length, 1);
  assert.equal(phDisposal(s.ph), 0);
});
test("Held or mismatched identity and unavailable stock block a withdrawal", () => {
  const other = start(17, "T02");
  calibrate(other);
  op(other, "rinse");
  assert.equal(op(other, "sample").code, "identity");
  const s = start();
  calibrate(s);
  op(s, "rinse");
  carry(s, "sample", "hand");
  assert.equal(op(s, "sample").code, "location");
  carry(s, "sample", "CHM");
  receive(s, "hold");
  assert.equal(op(s, "sample").code, "identity");
  assert.equal(s.lab.stock.sample, 500);
  receive(s, "accept");
  for (let k = 0; k < 20; k++) read(s, "sample");
  op(s, "rinse");
  assert.equal(op(s, "sample").code, "stock");
  assert.equal(s.lab.stock.sample, 0);
  assert(conserved(load(s)));
});
test("Renewed acceptance cannot retrospectively attach measurements to a new intake event", () => {
  const s = start();
  full(s);
  receive(s, "hold");
  assert.equal(op(s, "issue").reason, "identity");
  receive(s, "accept");
  assert.equal(phStatus(s.ph, 17, acceptance(s)).reason, "identity");
  read(s, "sample");
  read(s, "sample");
  assert(op(s, "issue").issued);
});
test("Changing a calibration, a reading, a reference or a stored result invalidates a backup", () => {
  const ok = start();
  full(ok);
  for (const change of [
    (s) => (s.ph.fit.slope = 59),
    (s) => (s.ph.report.mean = 4),
    (s) => (s.events.at(-1).after.mean = 4),
    (s) => (s.events.at(-1).refs = []),
    (s) =>
      (s.events.find((e) => e.after.code === "measured").before.elapsed = 20),
    (s) => (s.ph.used += 25),
  ]) {
    const s = structuredClone(ok);
    change(s);
    assert.throws(() => load(s));
  }
  assert.deepEqual(load(ok).ph, ok.ph);
});
test("An activity omits hidden data and its declared summary is not trusted on import", () => {
  const s = start();
  full(s);
  const a = professional(s);
  assert(!("hidden" in a) && !("ph" in a));
  assert.equal(a.summary.ph.samples.length, 2);
  a.summary.ph.samples = [];
  assert.equal(validateActivity(a).summary, undefined);
  a.events.at(-1).after.code = null;
  assert.throws(() => validateActivity(a));
});
test("Prepared decisions are excluded from learner feedback", () => {
  const s = makeCase(15);
  const a = professional(s);
  assert(s.ph.report.issued && s.decisions.at(-1).issued);
  assert.equal(a.summary.prepared, s.events.length);
  assert.deepEqual(a.summary.observations, []);
  assert.equal(a.summary.ph.samples.length, 0);
});
test("A denied volume is not a correction on another flask", () => {
  const s = start();
  record(s, "denied", "measure", {}, { reason: "volumeError" });
  record(s, "empty", "waste");
  record(s, "measure", "sample", {}, { calculated: 4 });
  assert.equal(professional(s).summary.observations.length, 0);
});
