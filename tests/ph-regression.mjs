// Compare the reported pH with a separate integer reference over every distinct
// simulated value, including the boundaries of each anticipated sample range.
import assert from "node:assert/strict";
import {
  newState,
  record,
  inspect,
  receive,
  carry,
  operatePH,
  professional,
  restore,
  conserved,
  version,
} from "../src/model.mjs";
import { viewpoints } from "../src/plan.mjs";
const modes = [
  "normal",
  "reverse",
  "wide",
  "wrongInterval",
  "weak",
  "drift",
  "missing",
  "single",
  "late",
  "repair",
];
const report = {
  version,
  synthetic: true,
  levels: 0,
  runs: 0,
  issued: 0,
  blocked: 0,
  restored: 0,
  maxError: 0,
  groups: {},
};
const levels = new Set();
for (let seed = 0; seed < 322; seed++) {
  const base = seed % 2 === 1 ? 720 : 520;
  const real = base + ((29 * seed + 105) % 161);
  levels.add(real);
  const side = base === 720 ? "b10" : "b4";
  for (const mode of modes) {
    const s = newState("T01", seed);
    inspect(s);
    receive(s, "accept");
    assert(carry(s, "sample", "CHM", true));
    s.world.pose = [...viewpoints["PH-01"]];
    s.world.ppe = true;
    record(s, "protection", "PPE", { active: false }, { active: true });
    const op = (k) => s.events[operatePH(s, k, 1800) - 1].after;
    function read(k) {
      op("rinse");
      assert(op(k).accepted);
      const result = op("read");
      assert(result.accepted);
      return result;
    }
    if (["weak", "drift", "repair"].includes(mode))
      op(mode === "repair" ? "drift" : mode);
    if (mode === "reverse") {
      read(side);
      read("b7");
    } else if (mode === "wide") {
      read("b4");
      read("b10");
    } else {
      read("b7");
      read(mode === "wrongInterval" ? (side === "b4" ? "b10" : "b4") : side);
    }
    if (mode === "repair") {
      assert(!read("check").valid);
      assert.equal(op("hold").reason, "deviation");
      op("replace");
      read("b7");
      read(side);
    }
    if (!["missing", "late"].includes(mode)) read("check");
    const v1 = read("sample");
    if (mode !== "single") {
      const v2 = read("sample");
      const bias = mode === "drift" ? 18 : 0;
      assert.equal(Math.round(v1.result * 100), real + bias - 1);
      assert.equal(Math.round(v2.result * 100), real + bias + 1);
    }
    if (mode === "late") read("check");
    const d = op("issue");
    const reason =
      {
        wrongInterval: "range",
        weak: "slope",
        drift: "deviation",
        missing: "noCheck",
        single: "duplicate",
        late: "duplicate",
      }[mode] || "ready";
    assert.equal(d.reason, reason);
    assert.equal(d.issued, reason === "ready");
    if (d.issued) {
      const diff = Math.abs(d.mean - real / 100);
      report.maxError = Math.max(report.maxError, diff);
      assert(diff < 0.000001);
      report.issued++;
    } else report.blocked++;
    assert.equal(s.lab.stock.sample, mode === "single" ? 475 : 450);
    assert(conserved(s));
    const resumed = restore(JSON.stringify(s));
    assert.deepEqual(resumed.ph, s.ph);
    assert.equal(
      professional(resumed).summary.ph.decisions.at(-1).issued,
      d.issued,
    );
    report.restored++;
    report.runs++;
    report.groups[mode] = (report.groups[mode] || 0) + 1;
  }
}
report.levels = levels.size;
assert.equal(report.levels, 322);
assert.equal(report.runs, 3220);
assert.equal(report.issued, 1288);
console.log(JSON.stringify(report, null, 2));
