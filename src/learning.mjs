// Observations are derived from completed actions, never from the hidden answers.
// Prepared cases remain visible as training context but do not count as learner evidence.
export function learning(events, decisions = []) {
  const byId = new Map(decisions.map((d) => [d.id, d])),
    observations = [];
  const ph = {
    calibrations: [],
    checks: [],
    samples: [],
    decisions: [],
    refusals: [],
    withdrawn: 0,
    discarded: 0,
  };
  let arithmetic,
    early,
    drift,
    thHold,
    phHold,
    prepared = 0,
    previousFile;
  const add = (method, code, ids) =>
    observations.push({ method, code, events: ids });
  for (const e of events) {
    if (e.actor === "preset") {
      prepared++;
      continue;
    }
    const a = e.after,
      id = e.id;
    if (e.type === "linkRecord") {
      if (!a.match) previousFile = id;
      else if (previousFile) {
        add("TH-01", "document", [previousFile, id]);
        previousFile = null;
      }
    }
    if (e.type === "denied" && a.reason === "volumeError") arithmetic = id;
    if (e.type === "empty" || e.type === "control" || e.type === "sample")
      arithmetic = null;
    if (e.type === "measure") {
      if (arithmetic && Number.isFinite(a.calculated))
        add("TH-01", "subtraction", [arithmetic, id]);
      arithmetic = null;
      if (a.optics && !a.optics.ok && a.optics.differenceError === 0)
        add("TH-01", "optics", [id]);
    }
    if (e.type === "decision") {
      const d = byId.get(id);
      if (!d) continue;
      if (d.issued) {
        add(
          "TH-01",
          thHold ? "reissued" : "reported",
          thHold ? [thHold, id] : [id],
        );
        thHold = null;
      } else if (d.choice === "issue") {
        thHold = id;
        add("TH-01", d.confidence >= 80 ? "confidence" : "blocked", [id]);
      } else if (d.choice === "hold" && d.release === false) {
        thHold = id;
        add("TH-01", "withheld", [id]);
      } else if (d.choice === "reject" && d.verdict === "sound")
        add("TH-01", "rejected", [id]);
    }
    if (e.type !== "potentiometry") continue;
    const { code, probe } = a;
    ph.withdrawn = a.used;
    ph.discarded = a.discarded;
    if (!a.accepted)
      ph.refusals.push({ id, reason: code, action: e.before.action });
    if (code === "unstable") early = { id, contact: e.before.contact };
    if (e.before.action === "read" && a.accepted) {
      if (early && early.contact === e.before.contact)
        add("PH-01", "stabilized", [early.id, id]);
      early = null;
    }
    if (a.fit) {
      ph.calibrations.push({
        id,
        probe,
        lo: a.fit.lo,
        hi: a.fit.hi,
        slope: a.fit.slope,
        efficiency: a.fit.efficiency,
        status: code,
      });
      if (code === "slope" || code === "range") add("PH-01", code, [id]);
    }
    if (code === "verified" || code === "deviation") {
      ph.checks.push({
        id,
        probe,
        reference: a.ref,
        result: a.result,
        deviation: a.error,
        passed: a.valid,
      });
      if (!a.valid) {
        drift = { id, probe };
        add("PH-01", "deviation", [id]);
      } else if (drift) {
        add("PH-01", probe !== drift.probe ? "probeChange" : "newCheck", [
          drift.id,
          id,
        ]);
        drift = null;
      }
    }
    if (code === "measured") {
      ph.samples.push({
        id,
        probe,
        result: a.result,
        check: a.check,
        portion: e.before.contact,
      });
      if (!a.check) add("PH-01", "unverified", [id]);
    }
    if (e.before.action === "issue" || e.before.action === "hold") {
      ph.decisions.push({
        id,
        probe,
        choice: a.choice,
        issued: a.issued,
        reason: a.reason,
        mean: a.mean,
        spread: a.spread,
        refs: e.refs.slice(),
      });
      if (a.issued) {
        add(
          "PH-01",
          phHold ? "reissued" : "reported",
          phHold ? [phHold, id] : [id],
        );
        phHold = null;
      } else if (!a.ready) {
        phHold = id;
        add("PH-01", a.choice === "hold" ? "withheld" : "blocked", [id]);
      } else add("PH-01", "heldReady", [id]);
    }
  }
  return { ph, observations, prepared };
}
