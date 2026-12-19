import { learning } from "./learning.mjs";
// Session evidence. Only in-app commands are accepted. Never record free typing or screen content.
import { compareReadings, onScale } from "./meter.mjs";
import { roomAt } from "./plan.mjs";
export const traceLimit = 2400;
const coord = (p) => p.map((v) => Number(v.toFixed(3)));
const codes = [
  "view",
  "target",
  "leave",
  "walk",
  "turn",
  "barrier",
  "option",
  "layer",
  "jump",
  "export",
  "print",
  "visibility",
  "hold",
  "release",
  "look",
  "unfocused",
  "return",
];
export function trace(s, kind, detail = "", now = Date.now()) {
  if (!codes.includes(kind) || !/^[a-zA-Z0-9_.:-]{0,65}$/.test(detail)) return;
  const t = (s.trace ??= { rows: [], dropped: 0 });
  const p = s.world.pose;
  const last = t.rows.at(-1);
  if (kind === "walk" || kind === "turn" || kind === "barrier") {
    if (
      last &&
      (now - last.at < 460 ||
        (kind === "barrier" && last.kind === kind && now - last.at < 1800))
    )
      return;
    if (
      last &&
      kind !== "barrier" &&
      Math.hypot(last.pose[0] - p[0], last.pose[1] - p[1]) < 0.28 &&
      Math.abs(last.pose[2] - p[2]) + Math.abs(last.pose[3] - p[3]) < 0.13
    )
      return;
  }
  t.rows.push({
    at: now,
    after: s.events.length,
    kind,
    detail,
    zone: roomAt(...p),
    pose: coord(p),
  });
  if (t.rows.length > traceLimit) {
    t.rows.shift();
    t.dropped++;
  }
}
export function traceOK(t, len) {
  if (t === undefined) return true;
  return (
    !!t &&
    Array.isArray(t.rows) &&
    t.rows.length <= traceLimit &&
    Number.isSafeInteger(t.dropped) &&
    t.dropped >= 0 &&
    t.rows.every(
      (e, i) =>
        e &&
        Number.isSafeInteger(e.at) &&
        e.at >= 0 &&
        e.at <= 8640000000000000 &&
        Number.isInteger(e.after) &&
        e.after >= 1 &&
        e.after <= len &&
        (!i || e.after >= t.rows[i - 1].after) &&
        codes.includes(e.kind) &&
        typeof e.detail === "string" &&
        /^[a-zA-Z0-9_.:-]{0,65}$/.test(e.detail) &&
        Array.isArray(e.pose) &&
        e.pose.length === 4 &&
        e.pose.every(Number.isFinite) &&
        typeof e.zone === "string" &&
        /^[A-Z]{2,3}$/.test(e.zone),
    )
  );
}
export function summarize(events, decisions = []) {
  const tally = {},
    doses = {},
    zones = [],
    interrupted = [],
    corrections = [],
    changes = [],
    attempts = [];
  let lastColour,
    previous = null,
    dispensed = 0;
  for (const e of events) {
    tally[e.type] = (Object.hasOwn(tally, e.type) ? tally[e.type] : 0) + 1;
    if (zones.at(-1) !== e.location) zones.push(e.location);
    if (e.type === "sample" || e.type === "control") lastColour = null;
    if (e.type === "dose") {
      const v = e.after.amount;
      if (Number.isFinite(v)) {
        doses[v] = (doses[v] || 0) + 1;
        dispensed += v;
      }
      if (e.after.colour !== lastColour) {
        lastColour = e.after.colour;
        changes.push({
          id: e.id,
          colour: lastColour,
          reading: e.after.flask?.reading,
        });
      }
    }
    if (e.type === "empty" && e.before.flask?.recorded === false) {
      interrupted.push({
        id: e.id,
        kind: e.before.flask.kind,
        from: e.refs[0] || null,
      });
    }
    if (e.type === "exercise" && e.target === "DIL-01") {
      if (
        previous?.after.correct === false &&
        e.after.correct === true &&
        JSON.stringify(previous.before.inputs?.slice(0, 3)) ===
          JSON.stringify(e.before.inputs?.slice(0, 3))
      )
        corrections.push([previous.id, e.id]);
      previous = e;
    }
    if (e.type === "denied")
      attempts.push({ id: e.id, action: e.target, reason: e.after.reason });
  }
  const review = learning(events, decisions);
  for (const entry of review.ph.refusals)
    attempts.push({ ...entry, method: "PH-01" });
  attempts.sort((a, b) => a.id - b.id);
  return {
    first: events[0]?.time,
    last: events.at(-1)?.time,
    events: events.length,
    ...review,
    tally,
    zones,
    doses,
    manualReadings: events
      .filter((e) => e.type === "measure" && e.after.optics)
      .map((e) => ({
        id: e.id,
        initial: e.after.initial,
        final: e.after.final,
        ...e.after.optics,
      })),
    volumeChecks: events
      .filter((e) => e.type === "measure" && e.after.calculated !== undefined)
      .map((e) => ({ id: e.id, ml: e.after.calculated })),
    documentChecks: events
      .filter((e) => e.type === "linkRecord")
      .map((e) => ({ id: e.id, ...e.after })),
    heldIncrements: events.filter(
      (e) => e.type === "dose" && e.after.input === "hold",
    ).length,
    indicatedTotalMl: Number(dispensed.toFixed(3)),
    changes,
    interrupted,
    corrections,
    attempts,
  };
}
// These inferences use only recorded facts and can also be computed from v0.2.0 exports.
export function atDecision(events, d) {
  const prior = events.slice(0, d.id - 1);
  const boundary = prior.filter((e) => e.type === "replace").at(-1)?.id || 0;
  const series = prior.filter(
    (e) => e.type === "measure" && e.id > boundary && e.after.rig === d.rig,
  );
  const qc = series.filter((e) => e.target === "control").at(-1);
  const samples = series.filter((e) => e.target === "sample");
  const abandoned = prior
    .filter(
      (e) =>
        e.type === "empty" &&
        e.before.flask?.kind === "control" &&
        e.before.flask.recorded === false &&
        e.id > (qc?.id || boundary),
    )
    .at(-1);
  return {
    qc: qc?.id ?? null,
    samples: samples.map((m) => m.id),
    afterQC: qc ? samples.filter((m) => m.id > qc.id).length : 0,
    discarded: abandoned?.id ?? null,
    discardedStart: abandoned?.refs?.[0] ?? null,
  };
}
function recordedLevels(m) {
  if (!m.optics) return m.initial === 0 && onScale(m.final);
  const a = m.optics;
  try {
    const actual = compareReadings(
      m.initial,
      m.final,
      a.referenceStart,
      a.referenceEnd,
      a.initialEye,
      a.finalEye,
    );
    return Object.entries(actual).every(([k, v]) => a[k] === v);
  } catch {
    return false;
  }
}
export function validateActivity(d) {
  if (
    !d ||
    d.schema !== 1 ||
    !["0.1.0", "0.2.0", "0.3.0", "0.4.0", "0.5.0", "0.6.0"].includes(
      d.version,
    ) ||
    !Array.isArray(d.events) ||
    !d.events.length ||
    d.events.length > 50000 ||
    !Array.isArray(d.decisions) ||
    d.decisions.length > d.events.length ||
    typeof d.session !== "string" ||
    !traceOK(d.trace, d.events.length)
  )
    throw Error("format");
  // Validate imported JSON before showing it, including nested before/after fields.
  const clean = (value, depth = 0) => {
    if (depth > 20) return false;
    if (!value || typeof value !== "object")
      return typeof value !== "number" || Number.isFinite(value);
    if (Array.isArray(value)) return value.every((v) => clean(v, depth + 1));
    return Object.entries(value).every(
      ([k, v]) =>
        ![
          "__proto__",
          "prototype",
          "constructor",
          "toString",
          "valueOf",
        ].includes(k) && clean(v, depth + 1),
    );
  };
  if (!clean(d.events) || !clean(d.decisions)) throw Error("content");
  const ok = d.events.every(
    (e, i) =>
      e &&
      e.id === i + 1 &&
      !Object.hasOwn(e, "seq") &&
      e.type !== "ui" &&
      e.session === d.session &&
      typeof e.time === "string" &&
      Number.isFinite(Date.parse(e.time)) &&
      typeof e.type === "string" &&
      /^[A-Za-z][A-Za-z0-9-]{0,40}$/.test(e.type) &&
      typeof e.target === "string" &&
      e.target.length < 80 &&
      typeof e.location === "string" &&
      /^[A-Z]{2,3}$/.test(e.location) &&
      Array.isArray(e.refs) &&
      e.refs.every((j) => Number.isInteger(j) && j >= 1 && j < e.id) &&
      (!e.pose ||
        (Array.isArray(e.pose) &&
          e.pose.length === 4 &&
          e.pose.every(Number.isFinite))) &&
      e.after &&
      typeof e.after === "object" &&
      e.before &&
      typeof e.before === "object" &&
      (e.type !== "potentiometry" ||
        (e.target === "PH-01" &&
          typeof e.before.action === "string" &&
          typeof e.after.code === "string" &&
          typeof e.after.accepted === "boolean" &&
          Number.isInteger(e.after.probe) &&
          Number.isFinite(e.after.used) &&
          Number.isFinite(e.after.discarded))) &&
      (e.type !== "measure" ||
        (Number.isFinite(e.after.result) && recordedLevels(e.after))) &&
      (e.type !== "dose" ||
        (Number.isFinite(e.after.amount) &&
          Number.isFinite(e.after.flask?.reading) &&
          typeof e.after.colour === "string")) &&
      (e.type !== "exercise" ||
        (Array.isArray(e.before.inputs) &&
          e.before.inputs.length === 4 &&
          e.before.inputs.every(Number.isFinite))),
  );
  if (
    !ok ||
    d.decisions.some(
      (m) =>
        !Number.isInteger(m?.id) ||
        d.events[m.id - 1]?.type !== "decision" ||
        !Array.isArray(m.messages),
    )
  )
    throw Error("sequence");
  return {
    schema: d.schema,
    version: d.version,
    session: d.session,
    events: d.events,
    decisions: d.decisions,
    trace: d.trace,
  };
}
export function sequence(d) {
  const rows = [],
    traceRows = d.trace?.rows || [];
  let j = 0;
  for (const e of d.events) {
    rows.push(e);
    while (traceRows[j]?.after === e.id) {
      const t = traceRows[j++];
      rows.push({
        time: new Date(t.at).toISOString(),
        type: "ui",
        target: t.kind,
        location: t.zone,
        pose: t.pose,
        after: { code: t.detail },
        before: {},
        refs: [],
        seq: j + (d.trace?.dropped || 0),
        linked: e.id,
      });
    }
  }
  return rows;
}

// Limit current-session detail to observations available at the bench.
export function observed(v) {
  if (!v) return v;
  if (!v.stock) {
    if (Object.hasOwn(v, "waste")) return { disposed: true };
    return v;
  }
  let { edta, ...other } = v.stock;
  let { waste, ...remaining } = v;
  return { ...remaining, stock: other };
}
