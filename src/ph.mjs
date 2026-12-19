// PH-01. Synthetic cell at 25 °C. All thresholds, timings, stock and faults are
// exercise choices. The reference potential never enters an activity export.
export const idealSlope = 59.16,
  settleMs = 1800,
  portion = 25;
export const media = ["b4", "b7", "b10", "check", "sample"];
export const initialPH = () => ({
  probe: 1,
  mode: "normal",
  clean: false,
  rinse: 0,
  cup: null,
  points: [],
  fit: null,
  check: null,
  pair: [],
  used: 0,
  last: null,
  report: null,
});
const round = (x, d = 2) => Number(x.toFixed(d));
const refs = (...all) => [...new Set(all.filter(Boolean))];
export const basic = (seed) => seed % 2 === 1;
export const expectedRange = (seed) => (basic(seed) ? [7.2, 8.8] : [5.2, 6.8]);
export const standard = (seed) => (basic(seed) ? 8 : 6);
export function reference(seed, kind) {
  if (kind === "check") return standard(seed);
  if (kind === "sample")
    return round(expectedRange(seed)[0] + ((seed * 29 + 105) % 161) / 100);
  if (["b4", "b7", "b10"].includes(kind)) return Number(kind.slice(1));
  throw Error("medium");
}
const aliquot = (cup) => (cup?.kind === "sample" ? portion : 0);
export const phDisposal = (p) => p.used - aliquot(p.cup);
const assessment = (p, seed) => {
  const range = expectedRange(seed),
    f = p.fit;
  if (!f) return "calibration";
  if (!f.slopeOK) return "slope";
  if (f.lo > range[0] || f.hi < range[1]) return "range";
  if (!p.check) return "noCheck";
  if (!p.check.valid) return "deviation";
  if (p.pair.length < 2) return "duplicate";
  if (p.pair.some((v) => v.result < f.lo || v.result > f.hi)) return "outside";
  if (
    Math.abs(
      Math.round(p.pair[0].result * 100) - Math.round(p.pair[1].result * 100),
    ) > 5
  )
    return "spread";
  return "ready";
};
export function phStatus(p, seed, intakeId = 0) {
  let reason = assessment(p, seed);
  if (
    reason === "ready" &&
    (!intakeId || p.pair.some((m) => m.intake !== intakeId))
  )
    reason = "identity";
  const pair = p.pair.map((x) => Math.round(x.result * 100));
  return {
    reason,
    ready: reason === "ready",
    mean: pair.length === 2 ? Math.round((pair[0] + pair[1]) / 2) / 100 : null,
    spread: pair.length === 2 ? Math.abs(pair[0] - pair[1]) / 100 : null,
    refs: refs(
      ...p.points.map((x) => x.id),
      p.check?.id,
      ...p.pair.map((x) => x.id),
      intakeId,
    ),
  };
}
// A check is never fitted as a calibration point. Non-ideal probes illustrate two distinct faults.
function potential(p, seed) {
  const cup = p.cup;
  const ref = reference(seed, cup.kind);
  const sample = cup.kind === "sample";
  const offset = (((seed * 13 + p.probe * 11) % 21) - 10) / 4;
  const slope =
    p.mode === "weak" ? 51.4 : 58.48 + ((seed + p.probe) % 8) * 0.06;
  const delta = sample ? ((p.used / portion) % 2 ? -0.01 : 0.01) : 0;
  const drift =
    p.mode === "drift" && (sample || cup.kind === "check") ? 0.18 : 0;
  return round(offset - slope * (ref + delta + drift - 7), 3);
}
export const isBuffer = (kind) => ["b4", "b7", "b10"].includes(kind);
export function meterAt(p, seed, ms = settleMs) {
  if (!p.cup) return null;
  const t = Math.max(0, Math.min(1, ms / settleMs));
  const end = potential(p, seed);
  const from = p.cup.startMV;
  const residual =
    t === 1
      ? 0
      : (from - end) *
          ((Math.exp(-5 * t) - Math.exp(-5)) / (1 - Math.exp(-5))) +
        Math.sin(7 * t) * (1 - t) * 0.4;
  const mv = round(end + residual, 3);
  const result = p.fit
    ? round(p.fit.lo + (p.fit.lowMV - mv) / p.fit.slope)
    : null;
  return { mv, result, stable: t === 1 };
}
export function acceptance(s) {
  const event = s.events[s.intakeEvent - 1],
    check = s.events[event?.refs?.[0] - 1];
  return event?.type === "intake" &&
    event.after.status === "accept" &&
    check?.type === "inspect" &&
    check.after.order === s.sampleId &&
    check.after.label === s.sampleId &&
    !s.hidden.mismatch
    ? event.id
    : 0;
}
export function elapsedPH(s, now = Date.now()) {
  const t = s.events[s.ph.cup?.id - 1]?.time;
  return s.ph.cup?.recorded
    ? settleMs
    : t
      ? Math.max(0, Math.min(settleMs, Math.floor(now - Date.parse(t))))
      : 0;
}
export function phInput(s, action, ms) {
  return {
    action,
    probe: s.ph.probe,
    contact: s.ph.cup?.id || 0,
    elapsed: action === "read" ? (ms ?? elapsedPH(s)) : 0,
    ppe: s.world.ppe,
    intake: acceptance(s),
    atBench: s.world.items.sample[0] === "CHM",
    available: s.lab.stock.sample,
  };
}
const actions = [
  ...media,
  "read",
  "rinse",
  "clear",
  "weak",
  "drift",
  "replace",
  "hold",
  "issue",
];
export function advancePH(current, seed, id, input) {
  const { action, elapsed, intake, ppe, atBench, available } = input;
  if (
    !actions.includes(action) ||
    !Number.isInteger(elapsed) ||
    elapsed < 0 ||
    elapsed > settleMs ||
    (action !== "read" && elapsed !== 0) ||
    current.probe !== input.probe ||
    input.contact !== (current.cup?.id || 0) ||
    typeof ppe !== "boolean" ||
    typeof atBench !== "boolean" ||
    !Number.isInteger(intake) ||
    intake < 0 ||
    intake >= id ||
    !Number.isInteger(available) ||
    available < 0 ||
    available > 500
  )
    throw Error("phInput");
  const p = structuredClone(current),
    c = p.cup;
  function finish(code, data = {}, links = [], accepted = true) {
    const after = {
      code,
      accepted,
      probe: p.probe,
      temperature: 25,
      used: p.used,
      discarded: phDisposal(p),
      ...data,
    };
    p.last = { id, code, accepted };
    return { p, after, refs: refs(...links) };
  }
  const deny = (code) =>
    finish(code, { kind: c?.kind || null }, [c?.id], false);
  if (["issue", "hold"].includes(action)) {
    const { refs: links, ...status } = phStatus(p, seed, intake);
    const issued = action === "issue" && status.ready;
    const code = issued
      ? "issued"
      : action === "issue"
        ? "blocked"
        : status.ready
          ? "heldReady"
          : "held";
    const report = {
      id,
      choice: action,
      issued,
      ...status,
      refs: links,
      probe: p.probe,
    };
    p.report = report;
    return finish(code, report, links);
  }
  if (["weak", "drift", "replace", "clear"].includes(action)) {
    const old = phStatus(p, seed, intake);
    Object.assign(p, initialPH(), {
      probe: current.probe + (action === "clear" ? 0 : 1),
      mode:
        action === "clear"
          ? current.mode
          : action === "replace"
            ? "normal"
            : action,
      used: current.used,
    });
    return finish(
      action === "clear"
        ? "cleared"
        : action === "replace"
          ? "replaced"
          : "challenge",
      {},
      refs(...old.refs, c?.id),
    );
  }
  if (!ppe) return deny("ppe");
  if (action === "rinse") {
    p.cup = null;
    p.clean = true;
    p.rinse = id;
    return finish("rinsed", { unused: !!c && !c.recorded }, [c?.id]);
  }
  if (media.includes(action)) {
    if (c) return deny("rinseFirst");
    if (!p.clean) return deny("rinseFirst");
    if (action === "sample") {
      if (!atBench) return deny("location");
      if (!intake) return deny("identity");
      if (available < portion) return deny("stock");
    }
    if (!isBuffer(action) && !p.fit) return deny("calibration");
    const startMV = 0;
    p.cup = {
      kind: action,
      id,
      recorded: false,
      startMV,
      intake: action === "sample" ? intake : 0,
    };
    p.clean = false;
    if (action === "sample") p.used += portion;
    return finish(
      "immersed",
      {
        kind: action,
        ml: aliquot(p.cup),
        remaining: available - aliquot(p.cup),
      },
      [p.rinse, p.cup.intake],
    );
  }
  if (!c) return deny("empty");
  if (c.recorded) return deny("sealed");
  if (elapsed < settleMs) return deny("unstable");
  if (c.kind === "sample" && (!intake || intake !== c.intake))
    return deny("identity");
  const { mv, result } = meterAt(p, seed);
  if (isBuffer(c.kind)) {
    const ref = reference(seed, c.kind);
    if (p.points.length === 2) return deny("clearFirst");
    if (p.points[0]?.ref === ref) return deny("sameBuffer");
    p.cup.recorded = true;
    p.points.push({ id, ref, mv });
    if (p.points.length === 2) {
      const [low, high] = [...p.points].sort((a, b) => a.ref - b.ref);
      const slope = round((low.mv - high.mv) / (high.ref - low.ref), 6);
      const efficiency = round((100 * slope) / idealSlope, 2);
      p.fit = {
        lo: low.ref,
        hi: high.ref,
        lowMV: low.mv,
        slope,
        efficiency,
        slopeOK: efficiency >= 95 && efficiency <= 101,
      };
    }
    const code = p.fit
      ? !p.fit.slopeOK
        ? "slope"
        : assessment(p, seed) === "range"
          ? "range"
          : "calibrated"
      : "first";
    return finish(code, { kind: c.kind, mv, ref, fit: p.fit }, [
      c.id,
      p.points.length === 2 && p.points[0].id,
    ]);
  }
  p.cup.recorded = true;
  const links = [c.id, ...p.points.map((q) => q.id)];
  if (c.kind === "check") {
    const ref = standard(seed),
      error = round(result - ref),
      valid = Math.abs(error) <= 0.05;
    p.check = { id, result, ref, error, valid };
    p.pair = [];
    return finish(
      valid ? "verified" : "deviation",
      { kind: c.kind, mv, ...p.check },
      links,
    );
  }
  const m = {
    id,
    kind: c.kind,
    mv,
    result,
    check: p.check?.id || 0,
    intake: c.intake,
  };
  p.pair = [...p.pair, m].slice(-2);
  return finish("measured", m, [...links, m.check, c.intake]);
}
export function verifyPH(s) {
  let p = initialPH(),
    intake = 0,
    stock = 500;
  for (const e of s.events) {
    if (e.type === "intake") {
      const ch = s.events[e.refs[0] - 1];
      intake =
        e.after.status === "accept" &&
        ch?.type === "inspect" &&
        ch.after.label === s.sampleId &&
        ch.after.order === s.sampleId &&
        !s.hidden.mismatch
          ? e.id
          : 0;
    }
    if (e.type === "sample") stock -= e.after.flask.aliquot;
    if (e.type !== "potentiometry") continue;
    if (
      e.target !== "PH-01" ||
      e.before.intake !== intake ||
      e.before.available !== stock
    )
      return false;
    const step = advancePH(p, s.seed, e.id, e.before);
    if (
      JSON.stringify(step.after) !== JSON.stringify(e.after) ||
      JSON.stringify(step.refs) !== JSON.stringify(e.refs)
    )
      return false;
    stock -= step.p.used - p.used;
    p = step.p;
  }
  return (
    JSON.stringify(s.ph) === JSON.stringify(p) && stock === s.lab.stock.sample
  );
}
