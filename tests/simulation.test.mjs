import test from "node:test";
import assert from "node:assert/strict";
import {
  newState,
  receive,
  inspect,
  operate,
  hardness,
  dilute,
  review,
  decide,
  carry,
  conserved,
  restore,
  professional,
  record,
  color,
} from "../src/model.mjs";
import {
  rooms,
  surfaces,
  slots,
  stops,
  roomAt,
  blocked,
  move,
  lineOfSight,
  transfer,
  initialObjects,
} from "../src/plan.mjs";

const prep = (scenario = "T01", ppe = true) => {
  const s = newState(scenario, 17);
  s.world.pose = [...stops.SMP];
  inspect(s);
  receive(s, "accept");
  carry(s, "sample", "CHM", true);
  s.world.pose = [...stops.CHM];
  s.world.ppe = ppe;
  record(s, "protection", "PPE", { active: false }, { active: ppe });
  return s;
};
function start(s, kind = "control", volume = 50) {
  if (s.lab.flask.kind) operate(s, "empty");
  operate(s, kind, volume);
  operate(s, "buffer");
  operate(s, "indicator");
  operate(s, "mix");
}
function dose(s, vol) {
  let v = Math.round(vol * 100);
  for (const step of [500, 100, 50, 10, 5])
    while (v >= step) {
      operate(s, "dose", step / 100);
      v -= step;
    }
  assert.equal(v, 0);
}
function run(s, v, k = "control", a = 50) {
  start(s, k, a);
  dose(s, v);
  operate(s, "measure");
  return s.lab.results.at(-1);
}
function pair(s) {
  run(s, 13.9, "sample");
  run(s, 13.9, "sample");
}
test("Open University independent worked example in mg/L as CaCO3", () =>
  assert.equal(hardness(0.0095, 16.8, 50).toFixed(1), "319.5"));
test("control: 10 mL of EDTA with 50 mL of control", () =>
  assert.equal(hardness(0.01, 10, 50), 200.18));
test("zero reading and invalid dimensions", () => {
  assert.equal(hardness(0.01, 0, 25), 0);
  for (const a of [
    [0, 1, 2],
    [1, -1, 3],
    [0.01, 1, 0],
    [0.01, Infinity, 4],
    [NaN, 1, 1],
    ["1", 2, 3],
  ])
    assert.throws(() => hardness(...a));
});
test("ideal dilution conserves equivalent mass", () => {
  assert.equal(dilute(120, 25, 75), 30);
  assert.equal(dilute(120, 25, 75) * 100, 120 * 25);
  assert.throws(() => dilute(3, 1, -1));
});
test("dilution water changes final volume but not aliquot or amount needed", () => {
  const s = prep();
  start(s);
  operate(s, "water");
  assert.equal(color(s), "uncertain");
  operate(s, "mix");
  dose(s, 10);
  assert.equal(color(s), "blue");
  operate(s, "measure");
  assert.equal(s.lab.results[0].result, 200.18);
  assert(conserved(s));
});
test("empty vessel has no measurable trial", () => {
  const s = prep();
  assert.throws(() => operate(s, "dose", 5));
  assert.throws(() => operate(s, "measure"));
  assert(conserved(s));
});
test("sample at reception cannot be dispensed in CHM", () =>
  assert.throws(() => operate(newState(), "sample", 50)));
test("reagent and aliquot debits survive disposal", () => {
  const s = prep();
  run(s, 10);
  operate(s, "empty");
  assert.equal(s.lab.stock.edta, 240);
  assert.equal(s.lab.stock.buffer, 38);
  assert.equal(s.lab.waste, 62.05);
  assert(conserved(s));
});
test("no aliquot overdraft or duplicated record", () => {
  const s = prep();
  run(s, 10);
  assert.throws(() => operate(s, "measure"));
  operate(s, "empty");
  s.lab.stock.sample = 24;
  assert.throws(() => operate(s, "sample", 25));
  assert.equal(s.lab.stock.sample, 24);
});
test("burette capacity enforced atomically", () => {
  const s = prep();
  start(s);
  dose(s, 50);
  const b = JSON.stringify(s);
  for (const v of [0.05, 0, -1, NaN])
    assert.throws(() => operate(s, "dose", v));
  assert.equal(JSON.stringify(s), b);
});
test("colours depend on preparation, mixing and true volume", () => {
  const s = prep();
  operate(s, "control", 50);
  assert.equal(color(s), "clear");
  operate(s, "indicator");
  assert.equal(color(s), "uncertain");
  operate(s, "buffer");
  operate(s, "mix");
  assert.equal(color(s), "red");
  dose(s, 9.9);
  assert.equal(color(s), "purple");
  dose(s, 0.1);
  assert.equal(color(s), "blue");
});
test("T01: matched intake, control, pair, supported release", () => {
  const s = prep();
  run(s, 10);
  pair(s);
  const d = decide(s, "issue", 90, "ok");
  assert(d.issued);
  assert.equal(d.mean, 278.25);
  assert(conserved(s));
  assert(!d.messages.some((m) => m.level === "stop"));
});
test("T02: identity disagreement alone blocks a numerically correct result", () => {
  const s = prep("T02");
  run(s, 10);
  pair(s);
  assert(!review(s).release);
  assert(review(s).messages.some((m) => m.rule === "badIntake"));
});
test("T03: faulty rig changes dose and QC result, not learner PPE", () => {
  const s = prep("T03");
  start(s);
  dose(s, 10);
  assert.equal(color(s), "red");
  assert.equal(s.lab.flask.actual, 9);
  dose(s, 1.15);
  operate(s, "measure");
  const r = review(s);
  assert(r.messages.some((m) => m.rule === "qcFail"));
  assert(r.messages.some((m) => m.rule === "rigFault" && m.level === "system"));
  assert(!r.release && r.safe);
  assert(conserved(s));
});
test("T04: overshoot yields blue but a rejected endpoint", () => {
  const s = prep();
  const m = run(s, 10.15);
  assert.equal(m.colour, "blue");
  assert(!m.end);
  assert(review(s).messages.some((m) => m.rule === "endpointError"));
});
test("endpoint tolerance includes 0.10 mL", () =>
  assert(run(prep(), 10.1).end));
test("T05: simultaneous causes retained", () => {
  const s = prep("T05");
  run(s, 11.15);
  const rules = review(s).messages.map((m) => m.rule);
  assert(rules.includes("rigFault") && rules.includes("badIntake"));
});
test("T07: a correct number never cancels an unsafe action", () => {
  const s = prep("T01", false);
  run(s, 10);
  pair(s);
  const d = decide(s, "issue", 95, "");
  assert(d.valid && !d.safe && !d.issued);
  assert.equal(d.verdict, "unsupported");
});
test("T08: decision to hold failed QC is supported", () => {
  const s = prep("T03");
  run(s, 11.15);
  const d = decide(s, "hold", 80, "");
  assert.equal(d.verdict, "precaution");
  assert(!d.issued);
});
test("T09: inspected mismatch followed by rejection is sound", () => {
  const s = newState("T02");
  inspect(s);
  receive(s, "reject");
  assert.equal(decide(s, "reject", 98, "ID").verdict, "sound");
});
test("T10: spare rig with new QC and pair; previous incident kept", () => {
  const s = prep("T03");
  run(s, 11.15);
  operate(s, "empty");
  operate(s, "replace");
  assert(!review(s).release);
  run(s, 10);
  pair(s);
  assert(review(s).release);
  assert(review(s).messages.some((m) => m.rule === "rigFault"));
  assert.equal(s.lab.rig, 2);
  assert(conserved(s));
});
test("new QC after earlier sample pair invalidates the pair", () => {
  const s = prep();
  pair(s);
  run(s, 10);
  assert(!review(s).release);
});
test("single result cannot be released", () => {
  const s = prep();
  run(s, 10);
  run(s, 13.9, "sample");
  assert(!review(s).release);
});
test("no evidence implies no blame or fault attribution", () => {
  const r = review(newState("T05"));
  assert.deepEqual(r.messages, []);
  assert(!r.release);
});
test("no inspection before intake is explicitly identified", () => {
  const s = newState();
  receive(s, "accept");
  assert(review(s).messages.some((m) => m.rule === "notChecked"));
});
test("every assessment finding references recorded evidence", () => {
  const s = prep("T05", false);
  run(s, 11.15);
  pair(s);
  const d = decide(s, "hold", 80, "");
  for (const m of d.messages) {
    assert(m.refs.length);
    for (const i of m.refs) assert.equal(s.events[i - 1].id, i);
  }
  for (const e of s.events) for (const r of e.refs) assert(r < e.id && r > 0);
});
test("professional export excludes direct hidden state and browser metadata", () => {
  const s = prep();
  run(s, 10);
  const z = professional(s);
  assert(!("hidden" in z));
  assert(!("browser" in z));
  assert.equal(z.events.at(-1).type, "measure");
});
test("same seed and actions reproduce numerical outcomes", () => {
  const a = prep(),
    b = prep();
  assert.deepEqual(a.hidden, b.hidden);
  assert.notEqual(a.session, b.session);
  assert.deepEqual(run(a, 13.9, "sample"), run(b, 13.9, "sample"));
});
test("blind seed fixed, invalid case rejected", () => {
  assert.deepEqual(newState("blind", 83).hidden, newState("blind", 83).hidden);
  assert.throws(() => newState("T06"));
  assert.throws(() => newState("T01", -1));
});
test("round-trip after partial dose and in-hand item", () => {
  const s = prep();
  start(s);
  operate(s, "dose", 5);
  carry(s, "vial", "hand");
  const r = restore(JSON.stringify(s));
  assert.deepEqual(s, r);
  dose(r, 5);
  assert.equal(color(r), "blue");
});
test("reject malformed JSON, incompatible schema, broken volume and event history", () => {
  assert.throws(() => restore("{"));
  for (const bad of [
    (s) => (s.schema = 77),
    (s) => (s.lab.waste = 4),
    (s) => (s.events[1].id = 9),
    (s) => (s.world.items.vial = s.world.items.beaker),
    (s) => (s.hidden.sample = 0),
  ]) {
    const s = prep();
    bad(s);
    assert.throws(() => restore(JSON.stringify(s)));
  }
});
test("closed cabinet and drawer restrict access; only one hand", () => {
  let w = prep().world;
  assert(!transfer(w, "flask", "hand"));
  w.open.cabinet = true;
  assert(transfer(w, "flask", "hand"));
  assert(!transfer(w, "beaker", "hand"));
  assert(transfer(w, "flask", "shelf"));
  assert(!transfer(w, "pipette", "hand"));
  w.open.drawer = true;
  assert(transfer(w, "pipette", "hand"));
  assert(transfer(w, "pipette", "tray"));
  assert.equal(w.hand, null);
});
test("carry between benches, no two objects in one slot", () => {
  let w = newState().world;
  for (let id of ["sample", "beaker"]) {
    assert(transfer(w, id, "hand"));
    assert(transfer(w, id, "CHM"));
  }
  assert.notDeepEqual(w.items.sample, w.items.beaker);
  assert.equal(slots("CHM").length, surfaces.CHM.n);
});
test("walls stop large steps, opening only the correct door permits passage", () => {
  let p = [0, 4],
    walls = [{ x: 0, z: 0, w: 2, d: 0.17, door: "D", partition: true }];
  move(p, 0, -9, walls, {});
  assert(p[1] > 0.3);
  assert(!lineOfSight(p, 0, -2, walls, {}));
  move(p, 0, -6, walls, { D: true });
  assert(p[1] < -4);
  assert(!blocked(0, 0, walls, { D: true }));
});
test("all designated stops, room boundaries and envelope", () => {
  assert.equal(rooms.length, 20);
  for (const r of rooms) {
    assert.equal(roomAt(r.x, r.z), r.id);
    for (const u of rooms)
      if (u !== r)
        assert(r.x2 <= u.x1 || r.x1 >= u.x2 || r.z2 <= u.z1 || r.z1 >= u.z2);
  }
  for (const [k, p] of Object.entries(stops))
    assert.equal(roomAt(...p), k === "EXIT" ? "EXT" : k);
  assert(blocked(42, 0, [], {}));
});

test("wrong manually entered mean blocks issue without changing measured values", () => {
  let s = prep();
  run(s, 10);
  pair(s);
  const d = decide(s, "issue", 85, "", 27.8);
  assert(!d.issued && d.valid);
  assert.equal(d.mean, 278.25);
  assert(d.messages.some((m) => m.rule === "valueMismatch"));
  assert(restore(JSON.stringify(s)));
});
test("reasonable transcription rounding permits release after repeated identity check", () => {
  let s = prep();
  inspect(s);
  run(s, 10);
  pair(s);
  const d = decide(s, "issue", 85, "", 278.3);
  assert(d.issued);
  assert.equal(d.transcription, true);
});
test("impossible recorded result, unauthorized access or malformed reference is rejected", () => {
  let s = prep();
  run(s, 10);
  s.lab.results[0].result = 42;
  assert.throws(() => restore(JSON.stringify(s)));
  s = prep();
  s.world.open["D-MB"] = true;
  assert.throws(() => restore(JSON.stringify(s)));
  s = prep();
  s.events.at(-1).refs = [86];
  assert.throws(() => restore(JSON.stringify(s)));
});
