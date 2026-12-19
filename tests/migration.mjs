// Use local trusted checkouts of older project releases. No personal saves or network.
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { restore, version, conserved, professional } from "../src/model.mjs";
import { validateActivity } from "../src/audit.mjs";
const summary = { version, synthetic: true, checkpoints: 0, sources: {} };
assert(process.argv.length > 2, "Pass trusted older project root directories");
for (const dir of process.argv.slice(2)) {
  const source = (name) =>
    import(pathToFileURL(resolve(dir, "src", name + ".mjs")).href);
  const m = await source("model");
  const { stops } = await source("plan");
  assert(!summary.sources[m.version] && version !== m.version);
  const counts = (summary.sources[m.version] = {
    checks: 0,
    issued: 0,
    held: 0,
  });
  function check(s) {
    const from = JSON.parse(JSON.stringify(s));
    const upgraded = restore(JSON.stringify(from));
    assert.equal(upgraded.version, version);
    assert.equal(upgraded.session, from.session);
    assert.equal(upgraded.events.at(-1).type, "upgrade");
    assert.equal(upgraded.events.length, from.events.length + 1);
    assert.deepEqual(
      upgraded.events.slice(0, -1).map((e) => [e.id, e.type, e.target]),
      from.events.map((e) => [e.id, e.type, e.target]),
    );
    assert.deepEqual(upgraded.decisions, from.decisions);
    assert.deepEqual(
      upgraded.lab.results.map((r) => r.result),
      from.lab.results.map((r) => r.result),
    );
    assert(conserved(upgraded));
    assert.equal(
      restore(JSON.stringify(upgraded)).events.length,
      upgraded.events.length,
    );
    assert.equal(
      validateActivity(professional(upgraded)).events.length,
      upgraded.events.length,
    );
    ++summary.checkpoints;
    ++counts.checks;
  }
  for (const scenario of ["T01", "T02", "T03", "T05"]) {
    const s = m.newState(scenario, 17);
    const op = (name, value) => m.operate(s, name, value);
    check(s);
    s.world.pose = [...stops.SMP];
    m.inspect(s);
    m.receive(s, "accept");
    assert(m.carry(s, "sample", "CHM", true));
    s.world.pose = [...stops.CHM];
    s.world.ppe = true;
    check(s);
    for (const part of ["control", "sample", "sample"]) {
      if (s.lab.flask.kind) op("empty");
      op(part, 50);
      for (const action of ["buffer", "indicator", "mix"]) op(action);
      op("dose", 5);
      check(s);
      op("dose", 5);
      if (part === "sample")
        for (const n of [1, 1, 1, 0.5, 0.1, 0.1, 0.1, 0.1]) op("dose", n);
      op("measure");
      check(s);
    }
    const d = m.decide(s, "issue", 75, "");
    assert.equal(d.issued, scenario === "T01");
    if (d.issued) counts.issued++;
    else counts.held++;
    check(s);
    op("empty");
    op("replace");
    check(s);
    if (["0.4.0", "0.5.0"].includes(m.version)) {
      op("meter", 1);
      op("control", 50);
      op("initial", s.lab.flask.optical.start);
      check(s);
    }
  }
}
console.log(JSON.stringify(summary, null, 2));
