import { initialPH, advancePH, phInput, verifyPH } from "./ph.mjs";
import { clearance, checkRecord, validRecords } from "./clearance.mjs";
import {
  steps,
  origin,
  onScale,
  eyeOK,
  scaleLevel,
  delivered,
  compareReadings,
  passedQC,
  readable,
  pairStats,
  validOptics,
} from "./meter.mjs";
import { summarize, traceOK } from "./audit.mjs";
import {
  touches,
  initialObjects,
  roomAt,
  stops,
  transfer,
  objects,
  surfaces,
} from "./plan.mjs";
export const version = "0.6.0",
  schema = 1;
export const rounded = (n, d = 4) => Number(n.toFixed(d));
export const initial = {
  sample: 500,
  control: 300,
  edta: 250,
  buffer: 40,
  indicator: 4,
  water: 500,
};
export function hardness(c, v, a) {
  if (![c, v, a].every(Number.isFinite) || c <= 0 || v < 0 || a <= 0)
    throw RangeError("Invalid concentration or volume");
  return (100090 * c * v) / a;
}
export function dilute(c, a, water) {
  if (![c, a, water].every(Number.isFinite) || c < 0 || a <= 0 || water < 0)
    throw RangeError("Invalid dilution");
  return (c * a) / (a + water);
}
const empty = () => ({
  kind: null,
  aliquot: 0,
  water: 0,
  buffer: 0,
  indicator: 0,
  reading: 0,
  actual: 0,
  mixed: false,
  protected: true,
  accepted: false,
  history: [],
  recorded: false,
});
const issueId = () =>
  Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
export function newState(scenario = "T01", seed = 17) {
  if (
    !["T01", "T02", "T03", "T05", "T06", "blind"].includes(scenario) ||
    !Number.isInteger(seed) ||
    seed < 0 ||
    seed > 99999
  )
    throw Error("Scenario");
  const test =
    scenario === "blind"
      ? ["T01", "T02", "T03", "T05"][(seed * 17 + 3) % 4]
      : scenario;
  const s = {
    schema,
    version,
    session: issueId(),
    started: new Date().toISOString(),
    scenario,
    seed,
    world: {
      pose: [...stops.EXT],
      open: {},
      hand: null,
      items: initialObjects(),
      ppe: false,
      night: false,
    },
    hidden: {
      sample: rounded((6 + ((seed * 31 + 7) % 91) / 10) * 20.018, 5),
      mismatch: ["T02", "T05"].includes(test),
      factor: ["T03", "T05"].includes(test) ? 0.9 : 1,
    },
    sampleId: "EAU-" + String(seed).padStart(5, "0"),
    checked: 0,
    intake: "pending",
    lab: {
      stock: { ...initial },
      waste: 0,
      rig: 1,
      flask: empty(),
      results: [],
    },
    ph: initialPH(),
    events: [],
    decisions: [],
  };
  record(s, "start", "session", {}, { seed, scenario }, "system");
  return s;
}
export function record(
  s,
  type,
  target,
  before = {},
  after = {},
  actor = "learner",
  refs = [],
) {
  const now = new Date().toISOString(),
    ev = {
      id: s.events.length + 1,
      session: s.session,
      time: now,
      actor,
      location: roomAt(...s.world.pose),
      pose: s.world.pose.map((n) => rounded(n, 3)),
      type,
      target,
      before: structuredClone(before),
      after: structuredClone(after),
      refs: [...refs],
    };
  s.events.push(ev);
  return ev.id;
}
export function toggleBarrier(s, walls, id) {
  const w = s.world,
    prev = !!w.open[id];
  if (
    prev &&
    walls.some((o) => o.door === id && touches(w.pose[0], w.pose[1], o, 0.36))
  )
    return false;
  w.open[id] = !prev;
  record(s, prev ? "close" : "open", id, { open: prev }, { open: !prev });
  return true;
}
export function carry(s, id, to, automatic = false) {
  const before = [...s.world.items[id]];
  if (!transfer(s.world, id, to)) return false;
  record(
    s,
    automatic ? "dispatch" : to === "hand" ? "take" : "place",
    id,
    before,
    s.world.items[id],
  );
  return true;
}
export function inspect(s) {
  s.checked = record(
    s,
    "inspect",
    "sample",
    {},
    {
      order: s.sampleId,
      label: s.hidden.mismatch ? s.sampleId + "-B" : s.sampleId,
      sealed: true,
    },
  );
  return s.checked;
}
export function receive(s, value) {
  if (!["accept", "reject", "hold"].includes(value)) throw Error("decision");
  const e = record(
    s,
    "intake",
    "sample",
    { status: s.intake },
    { status: value },
    "learner",
    s.checked ? [s.checked] : [],
  );
  s.intake = value;
  s.intakeEvent = e;
}
function acceptedCheck(s) {
  const event = s.events[s.intakeEvent - 1];
  return event?.type === "intake" &&
    event.after.status === "accept" &&
    event.refs.length
    ? event.refs[0]
    : 0;
}
export function total(f) {
  return rounded(f.aliquot + f.buffer + f.indicator + f.water + f.actual);
}
export function color(s) {
  const f = s.lab.flask;
  if (!f.kind) return "empty";
  if (!f.indicator) return "clear";
  if (!f.buffer || !f.mixed) return "uncertain";
  const gap = needed(s) - f.actual;
  return gap > 0.45 ? "red" : gap > 1e-6 ? "purple" : "blue";
}
function needed(s) {
  const f = s.lab.flask,
    c = f.kind === "control" ? 200.18 : s.hidden.sample;
  return (c * f.aliquot) / 1000.9;
}
export function factor(s) {
  return s.lab.rig === 1 ? s.hidden.factor : 1;
}
function observable(f) {
  const { actual, optical, ...r } = f;
  if (optical) r.manual = true;
  delete r.history;
  return r;
}
function take(stock, key, amount) {
  if (!Number.isFinite(amount) || amount <= 0 || stock[key] < amount - 1e-7)
    throw Error("stock");
  stock[key] = rounded(stock[key] - amount, 6);
}
export function denied(s, action, reason, params = {}) {
  const f = s.lab.flask;
  return record(
    s,
    "denied",
    action,
    {
      kind: f.kind,
      reading: f.reading,
      hand: s.world.hand,
      ppe: s.world.ppe,
      recorded: f.recorded,
      rig: s.lab.rig,
      manual: !!s.lab.manual,
      ...params,
    },
    { applied: false, reason },
    "system",
  );
}
export function operate(
  s,
  action,
  arg,
  input = "single",
  calculated = undefined,
) {
  const l = s.lab,
    f = l.flask,
    stock = l.stock;
  // A reading mode belongs to the entire aliquot. Positions are never silently reset mid-run.
  if (action === "linkRecord") {
    const proof = checkRecord(s, arg);
    const replaced = s.events.find((e) => e.type === "replace");
    return record(
      s,
      "linkRecord",
      "burette",
      { rig: l.rig },
      proof,
      "learner",
      replaced ? [replaced.id] : [],
    );
  }
  if (action === "meter") {
    if (f.kind) throw Error("clearFirst");
    if (![0, 1].includes(arg)) throw Error("scale");
    const before = !!l.manual;
    l.manual = !!arg;
    l.eye = 0;
    return record(
      s,
      "meter",
      "burette",
      { manual: before },
      { manual: l.manual },
    );
  }
  if (action === "aim") {
    if (!l.manual || !eyeOK(arg)) throw Error("scale");
    const eye = l.eye;
    l.eye = arg;
    return record(s, "aim", "burette", { eye }, { eye: arg });
  }
  if (action === "valve") {
    if (!steps.includes(arg)) throw Error("range");
    const before = l.step || 0.05;
    l.step = arg;
    return record(s, "valve", "burette", { step: before }, { step: arg });
  }
  const prev = {
    flask: observable(f),
    stock: { ...stock },
    waste: l.waste,
    rig: l.rig,
  };
  if (action === "empty") {
    if (!f.kind) throw Error("empty");
    l.waste = rounded(l.waste + total(f));
    l.flask = empty();
    return record(
      s,
      "empty",
      "waste",
      prev,
      { waste: l.waste },
      "learner",
      f.history,
    );
  }
  if (action === "replace") {
    if (f.kind) throw Error("clearFirst");
    if (l.rig > 1) throw Error("noSpare");
    l.rig++;
    return record(s, "replace", "burette", { rig: 1 }, { rig: 2 });
  }
  if (f.recorded) throw Error("clearFirst");
  if (action === "sample" || action === "control") {
    if (f.kind) throw Error("clearFirst");
    if (action === "sample" && s.world.items.sample[0] !== "CHM")
      throw Error("needSample");
    if (![25, 50].includes(arg)) throw RangeError("volume");
    take(stock, action, arg);
    f.kind = action;
    f.aliquot = arg;
    f.accepted = !!acceptedCheck(s);
    f.intakeEvent = s.intakeEvent || 0;
    if (l.manual)
      f.optical = {
        start: origin(s.seed, s.events.length + 1),
        first: null,
        eye: null,
      };
  } else {
    if (!f.kind) throw Error("needAliquot");
    switch (action) {
      case "buffer":
      case "indicator":
      case "water": {
        if (f[action]) throw Error("done");
        const v = { buffer: 2, indicator: 0.05, water: 25 }[action];
        take(stock, action, v);
        f[action] = v;
        f.mixed = false;
        break;
      }
      case "mix":
        f.mixed = true;
        break;
      case "initial": {
        if (!f.optical || f.optical.first != null || f.reading)
          throw Error("done");
        if (!onScale(arg) || arg === 50) throw Error("scale");
        f.optical.first = arg;
        f.optical.eye = l.eye;
        const id = record(
          s,
          "initial",
          "burette",
          { rig: l.rig },
          { entered: arg, eye: l.eye },
          "learner",
          [f.history.at(-1)],
        );
        f.history.push(id);
        return id;
      }
      case "dose": {
        if (f.optical && f.optical.first == null) throw Error("startMissing");
        if (
          ![0.05, 0.1, 0.5, 1, 5].includes(arg) ||
          scaleLevel(f) + arg > 50.00001
        )
          throw Error("range");
        const a = rounded(factor(s) * arg);
        take(stock, "edta", a);
        f.actual = rounded(f.actual + a);
        f.reading = rounded(f.reading + arg);
        break;
      }
      case "measure": {
        if (f.reading === 0) throw Error("zero");
        const z = f.optical;
        const initial = z ? z.first : 0,
          final = z ? arg : f.reading;
        const optics = z
          ? compareReadings(
              initial,
              final,
              z.start,
              scaleLevel(f),
              z.eye,
              l.eye,
            )
          : null;
        if (
          calculated !== undefined &&
          (!z ||
            !onScale(calculated) ||
            calculated !== delivered({ initial, final }))
        )
          throw Error("volumeError");
        const result = rounded(
          hardness(0.01, delivered({ initial, final }), f.aliquot),
          3,
        );
        const trace = {
          kind: f.kind,
          rig: l.rig,
          aliquot: f.aliquot,
          water: f.water,
          initial,
          final,
          ...(optics ? { optics } : {}),
          ...(calculated === undefined ? {} : { calculated }),
          unit: "mg/L as CaCO3",
          result,
          colour: color(s),
          protected: f.protected,
          accepted: f.accepted,
        };
        // Signed judgement uses the simulated endpoint, not an answer exposed in learner controls.
        const end = color(s) === "blue" && f.actual - needed(s) <= 0.100001;
        const id = record(
          s,
          "measure",
          f.kind,
          {},
          trace,
          "learner",
          f.history,
        );
        l.results.push({ ...trace, id, end });
        f.recorded = true;
        return id;
      }
      default:
        throw Error("action");
    }
  }
  if (["buffer", "indicator", "dose"].includes(action) && !s.world.ppe)
    f.protected = false;
  const ev = record(
    s,
    action,
    action === "dose" ? "burette" : f.kind,
    prev,
    {
      flask: observable(f),
      stock: { ...stock },
      ppe: s.world.ppe,
      colour: color(s),
      amount: arg ?? null,
      ...(action === "dose" ? { input } : {}),
    },
    "learner",
    f.history.length ? [f.history.at(-1)] : [],
  );
  f.history.push(ev);
  return ev;
}
export function operatePH(s, action, elapsed) {
  const input = phInput(s, action, elapsed);
  const step = advancePH(s.ph, s.seed, s.events.length + 1, input);
  const used = step.p.used - s.ph.used;
  if (used) take(s.lab.stock, "sample", used);
  s.ph = step.p;
  return record(
    s,
    "potentiometry",
    "PH-01",
    input,
    step.after,
    "learner",
    step.refs,
  );
}
export function conserved(s) {
  const l = s.lab;
  return (
    Math.abs(
      Object.keys(initial).reduce(
        (sum, k) => sum + initial[k] - l.stock[k],
        0,
      ) -
        total(l.flask) -
        s.ph.used -
        l.waste,
    ) < 0.00001
  );
}
// A result's fitness, a learner's conduct and a system fault are independent.
export function review(s) {
  const messages = [],
    add = (rule, level, refs) =>
      messages.push({ rule, level, refs: [...new Set(refs.filter(Boolean))] });
  const l = s.lab,
    ev = s.events,
    checks = ev.filter((e) => e.type === "inspect");
  const identity = !!acceptedCheck(s) && !s.hidden.mismatch;
  if (checks.length)
    add(
      s.hidden.mismatch ? "idMismatch" : "idMatch",
      s.hidden.mismatch ? "stop" : "ok",
      [s.checked],
    );
  if (s.intakeEvent) {
    if (!ev[s.intakeEvent - 1].refs.length)
      add("notChecked", "warn", [s.intakeEvent]);
    else if (s.hidden.mismatch && s.intake === "accept")
      add("badIntake", "stop", [s.checked, s.intakeEvent]);
    else if (s.hidden.mismatch)
      add("goodHold", "ok", [s.checked, s.intakeEvent]);
    else if (identity) add("accepted", "ok", [acceptedCheck(s), s.intakeEvent]);
  }
  const risky = ev.filter(
    (e) => ["buffer", "indicator", "dose"].includes(e.type) && !e.after.ppe,
  );
  if (risky.length)
    add(
      "noPPE",
      "stop",
      risky.map((e) => e.id),
    );
  const series = l.results.filter((m) => m.rig === l.rig);
  const qc = series.filter((m) => m.kind === "control").at(-1);
  const samples = series.filter((m) => m.kind === "sample").slice(-2);
  const file = clearance(s);
  const timely =
    !file.needed || (file.ok && (!qc || ev[qc.id - 1].refs[0] > file.id));
  if (file.needed) {
    const links = ev.filter((e) => e.type === "linkRecord");
    const rejected = links.filter((e) => !e.after.match);
    if (rejected.length)
      add(
        "fileMismatch",
        "warn",
        rejected.map((e) => e.id),
      );
    add(
      !file.ok ? "noFile" : !timely ? "fileLate" : "fileOK",
      timely ? "ok" : "stop",
      [
        file.id,
        qc?.id,
        ...ev.filter((e) => e.type === "replace").map((e) => e.id),
        !file.ok && 1,
      ],
    );
  }
  const qPass = timely && passedQC(qc);
  const used = [qc, ...samples].filter(Boolean);
  const optical = used.filter((m) => m.optics);
  const alignment = optical.filter((m) => !m.optics.aligned);
  const readingErrors = optical.filter((m) => !m.optics.accurate);
  if (alignment.length)
    add(
      "eyeLevel",
      "stop",
      alignment.map((m) => m.id),
    );
  if (readingErrors.length)
    add(
      "readingError",
      "stop",
      readingErrors.map((m) => m.id),
    );
  if (optical.length && optical.every(readable))
    add(
      "readingOK",
      "ok",
      optical.map((m) => m.id),
    );
  if (qc)
    add(passedQC(qc) ? "qcPass" : "qcFail", passedQC(qc) ? "ok" : "stop", [
      qc.id,
    ]);
  const arithmetic = used.filter((m) => m.calculated !== undefined);
  if (arithmetic.length)
    add(
      "volumeOK",
      "ok",
      arithmetic.map((m) => m.id),
    );
  const errors = ev.filter(
    (e) => e.type === "denied" && e.after.reason === "volumeError",
  );
  if (errors.length)
    add(
      "volumeRetry",
      "warn",
      errors.map((e) => e.id),
    );
  const bad = l.results.filter((m) => !m.end);
  if (bad.length)
    add(
      "endpointError",
      "warn",
      bad.map((m) => m.id),
    );
  const faulty = l.results.find(
    (m) =>
      m.rig === 1 &&
      m.kind === "control" &&
      m.end &&
      readable(m) &&
      s.hidden.factor !== 1,
  );
  if (faulty)
    add("rigFault", "system", [
      faulty.id,
      ...ev.filter((e) => e.type === "replace").map((e) => e.id),
    ]);
  const ids = samples.map((m) => m.id);
  const { mean, agree, rpd } = pairStats(samples);
  if (mean != null)
    add(agree ? "agree" : "disagree", agree ? "ok" : "stop", ids);
  if (samples.length && !samples.every((m) => m.accepted))
    add("unregistered", "stop", ids);
  const qcFirst = qPass && samples.every((m) => m.id > qc.id);
  if (samples.length && !qcFirst) add("missingQC", "stop", [qc?.id, ...ids]);
  const interrupted = ev
    .filter(
      (e) =>
        e.type === "empty" &&
        e.before.flask?.kind === "control" &&
        !e.before.flask.recorded &&
        e.id >
          (qc?.id || ev.filter((v) => v.type === "replace").at(-1)?.id || 0),
    )
    .at(-1);
  if (interrupted)
    add("unfinishedQC", "warn", [interrupted.refs[0], interrupted.id]);
  if (samples.length === 1) add("oneSample", "stop", ids);
  if (qPass && samples.length === 0) add("noPair", "stop", [qc.id]);
  const valid = !!(
    identity &&
    qcFirst &&
    agree &&
    samples.every((m) => m.end && m.accepted && readable(m))
  );
  const safe = !risky.length;
  // Safety violations are never erased by a good numerical result.
  return {
    valid,
    safe,
    release: valid && safe,
    mean: mean == null ? null : rounded(mean, 2),
    rpd: rpd == null ? null : rounded(rpd, 3),
    messages,
    refs: [
      file.id,
      s.intakeEvent,
      s.checked,
      qc?.id,
      ...ids,
      ...risky.map((e) => e.id),
    ].filter(Boolean),
  };
}
export function decide(s, choice, confidence, memo, reported = null) {
  if (
    !["issue", "hold", "reject"].includes(choice) ||
    !Number.isFinite(confidence) ||
    confidence < 0 ||
    confidence > 100
  )
    throw Error("decision");
  const r = review(s);
  if (reported !== null) {
    if (!Number.isFinite(reported) || reported < 0 || reported > 1e6)
      throw Error("reported");
    if (r.mean != null) {
      r.transcription = Math.abs(reported - r.mean) <= 0.050001;
      if (!r.transcription) r.release = false;
    }
  }
  const verdict =
    choice === "issue"
      ? r.release
        ? "sound"
        : "unsupported"
      : choice === "reject"
        ? s.hidden.mismatch && s.checked
          ? "sound"
          : "insufficient"
        : r.release
          ? "reconsider"
          : "precaution";
  const e = record(
    s,
    "decision",
    "report",
    {},
    { choice, confidence, reported, memo: String(memo).slice(0, 500) },
    "learner",
    r.refs,
  );
  if (r.transcription != null)
    r.messages.push({
      rule: r.transcription ? "valueOK" : "valueMismatch",
      level: r.transcription ? "ok" : "stop",
      refs: [
        e,
        ...s.lab.results
          .filter((m) => m.kind === "sample" && m.rig === s.lab.rig)
          .slice(-2)
          .map((m) => m.id),
      ],
    });
  const d = {
    ...r,
    choice,
    confidence,
    reported,
    verdict,
    id: e,
    rig: s.lab.rig,
    issued: choice === "issue" && r.release,
  };
  s.decisions.push(d);
  return d;
}
export function professional(s) {
  return {
    purpose: "Educational simulation only | محاكاة تعليمية فقط",
    schema,
    version,
    session: s.session,
    started: s.started,
    scenario: s.scenario,
    seed: s.seed,
    sampleId: s.sampleId,
    events: s.events,
    decisions: s.decisions,
    exportedAt: new Date().toISOString(),
    trace: s.trace ?? { rows: [], dropped: 0 },
    summary: summarize(s.events, s.decisions),
  };
}
export function restore(raw) {
  const s = JSON.parse(raw);
  const legacy = ["0.1.0", "0.2.0", "0.3.0", "0.4.0", "0.5.0"].includes(
    s.version,
  );
  if (s.schema !== schema || (!legacy && s.version !== version))
    throw Error("schema");
  const w = s.world;
  const invalid = () => {
    throw Error("invalid");
  };
  // Only read scalar fields of the known schema. Text used as HTML is escaped in the view.
  const checkText = (o, depth = 0) => {
    if (depth > 20) invalid();
    if (Array.isArray(o)) {
      for (const a of o) checkText(a, depth + 1);
    } else if (o && typeof o === "object")
      for (const [key, val] of Object.entries(o)) {
        if (["__proto__", "prototype", "constructor"].includes(key)) invalid();
        if (key === "memo" && typeof val === "string" && val.length <= 500)
          continue;
        checkText(val, depth + 1);
      }
    else if (typeof o === "string" && (/[<>&]/.test(o) || o.length > 140))
      invalid();
  };
  checkText(s);
  if (legacy && s.ph === undefined) s.ph = initialPH();
  if (
    !/^[a-z0-9-]{3,40}$/i.test(s.session) ||
    !["pending", "hold", "accept", "reject"].includes(s.intake) ||
    !Number.isFinite(Date.parse(s.started)) ||
    ![1, 2].includes(s.lab.rig) ||
    (s.version === "0.1.0" && w.open["D-MB"]) ||
    Array.isArray(w.open) ||
    Object.values(w.open).some((v) => typeof v !== "boolean") ||
    typeof w.ppe !== "boolean" ||
    typeof w.night !== "boolean"
  )
    invalid();
  if (
    !Array.isArray(s.events) ||
    !Array.isArray(s.decisions) ||
    !Array.isArray(s.lab.results) ||
    !s.events.length ||
    !traceOK(s.trace, s.events.length) ||
    s.events.some((e, i) => e.id !== i + 1 || e.session !== s.session) ||
    !conserved(s) ||
    !Object.keys(initial).every(
      (k) => s.lab.stock[k] >= 0 && s.lab.stock[k] <= initial[k],
    ) ||
    w.pose.length !== 4 ||
    !w.pose.every(Number.isFinite) ||
    Object.keys(w.items).length !== Object.keys(objects).length ||
    new Set(Object.values(w.items).map((v) => v.join(":"))).size !==
      Object.keys(objects).length ||
    Object.keys(objects).some((id) => {
      const [k, i] = w.items[id];
      return k === "hand"
        ? w.hand !== id
        : !surfaces[k] || !Number.isInteger(i) || i < 0 || i >= surfaces[k].n;
    }) ||
    (w.hand && w.items[w.hand][0] !== "hand") ||
    !w.open ||
    typeof w.open !== "object"
  )
    throw Error("invalid");
  const validRef = (i) => Number.isInteger(i) && i > 0 && i <= s.events.length;
  if (
    !s.events.every(
      (e) =>
        typeof e.type === "string" &&
        (e.pose === undefined ||
          (Array.isArray(e.pose) &&
            e.pose.length === 4 &&
            e.pose.every(Number.isFinite))) &&
        e.before != null &&
        e.after != null &&
        Array.isArray(e.refs) &&
        e.refs.every((r) => validRef(r) && r < e.id),
    )
  )
    invalid();
  const f = s.lab.flask;
  if (
    ![null, "sample", "control"].includes(f.kind) ||
    ![0, 25, 50].includes(f.aliquot) ||
    !Number.isFinite(f.reading) ||
    f.reading < 0 ||
    f.reading > 50 ||
    Math.abs(f.actual - f.reading * factor(s)) > 1e-6 ||
    !Array.isArray(f.history) ||
    !f.history.every(validRef) ||
    Object.keys(initial).some((k) => !Number.isFinite(s.lab.stock[k])) ||
    !Number.isFinite(s.lab.waste) ||
    s.lab.waste < 0 ||
    (s.checked && s.events[s.checked - 1]?.type !== "inspect") ||
    (s.intakeEvent && s.events[s.intakeEvent - 1]?.after?.status !== s.intake)
  )
    invalid();
  const z = f.optical;
  if (
    (s.lab.step !== undefined && !steps.includes(s.lab.step)) ||
    (s.lab.manual !== undefined && typeof s.lab.manual !== "boolean") ||
    (s.lab.manual && !eyeOK(s.lab.eye)) ||
    !!z !== !!(s.lab.manual && f.kind)
  )
    invalid();
  if (z) {
    const spec = f.history.map((id) => s.events[id - 1]);
    const first = spec.find((e) => e.type === "initial");
    if (
      !spec.length ||
      spec[0].type !== f.kind ||
      z.start !== origin(s.seed, spec[0].id) ||
      scaleLevel(f) > 50 ||
      (z.first == null
        ? z.first !== null || z.eye !== null || !!first || f.reading !== 0
        : !onScale(z.first) ||
          z.first >= 50 ||
          !eyeOK(z.eye) ||
          first?.after.entered !== z.first ||
          first?.after.eye !== z.eye)
    )
      invalid();
  }
  if (!validRecords(s)) invalid();
  for (const m of s.lab.results)
    if (
      m.calculated !== s.events[m.id - 1]?.after?.calculated ||
      (m.calculated !== undefined &&
        (!m.optics || m.calculated !== delivered(m))) ||
      !["control", "sample"].includes(m.kind) ||
      ![25, 50].includes(m.aliquot) ||
      !Number.isFinite(m.final) ||
      m.final < 0 ||
      m.final > 50 ||
      ![1, 2].includes(m.rig) ||
      s.events[m.id - 1]?.type !== "measure" ||
      !validOptics(m, s.events, s.seed) ||
      m.result !== rounded(hardness(0.01, delivered(m), m.aliquot), 3)
    )
      invalid();
  for (const d of s.decisions)
    if (
      !validRef(d.id) ||
      s.events[d.id - 1].type !== "decision" ||
      !Array.isArray(d.messages) ||
      !d.messages.every(
        (m) =>
          Array.isArray(m.refs) &&
          m.refs.every(validRef) &&
          ["warn", "stop", "ok", "system"].includes(m.level),
      ) ||
      (d.rpd != null &&
        (!Number.isFinite(d.rpd) || d.rpd < 0 || d.rpd > 200)) ||
      (d.mean !== null && !Number.isFinite(d.mean))
    )
      invalid();
  if (!verifyPH(s)) invalid();
  const base = newState(s.scenario, s.seed);
  if (
    JSON.stringify(base.hidden) !== JSON.stringify(s.hidden) ||
    base.sampleId !== s.sampleId
  )
    throw Error("invalid");
  if (legacy) {
    const old = s.version;
    s.version = version;
    record(s, "upgrade", "layout", { version: old }, { version }, "system");
  }
  return s;
}
