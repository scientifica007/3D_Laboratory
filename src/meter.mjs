import { clearance } from "./clearance.mjs";
// Dimensions and tolerances of the training instrument, not a calibration certificate.
export const tolerance = 0.02;
export const steps = [0.05, 0.1, 0.5];
export const eyeOK = (x) => Number.isInteger(x) && Math.abs(x) <= 2;
const ml = (v) => Number(v.toFixed(2));
export const origin = (seed, startId) =>
  (55 + ((seed * 23 + startId * 17) % 124)) / 100;
export const scaleLevel = (f) => ml((f.optical?.start || 0) + f.reading);
export const delivered = (m) => ml(m.final - m.initial);
export const onScale = (n) =>
  Number.isFinite(n) && n >= 0 && n <= 50 && ml(n) === n;
export function parseLevel(value) {
  const v = String(value)
    .trim()
    .replace(/[٠-٩]/g, (k) => String(k.charCodeAt(0) - 1632))
    .replace(/[۰-۹]/g, (k) => String(k.charCodeAt(0) - 1776))
    .replace(/[٫,]/, ".");
  return /^\d{1,2}(?:\.\d{1,2})?$/.test(v) && onScale(Number(v))
    ? Number(v)
    : null;
}
export function compareReadings(
  first,
  final,
  start,
  end,
  initialEye,
  finalEye,
) {
  if (
    ![first, final, start, end].every(onScale) ||
    final <= first ||
    end <= start ||
    !eyeOK(initialEye) ||
    !eyeOK(finalEye)
  )
    throw Error("scale");
  const initialError = ml(first - start),
    finalError = ml(final - end),
    differenceError = ml(finalError - initialError);
  const aligned = initialEye === 0 && finalEye === 0;
  const accurate = [initialError, finalError, differenceError].every(
    (v) => Math.abs(v) <= tolerance,
  );
  return {
    referenceStart: start,
    referenceEnd: end,
    initialEye,
    finalEye,
    initialError,
    finalError,
    differenceError,
    aligned,
    accurate,
    ok: aligned && accurate,
  };
}
export function validOptics(m, events, seed) {
  if (!m.optics) return m.initial === 0 && !events[m.id - 1]?.after?.optics;
  const ev = events[m.id - 1];
  if (!ev || !Array.isArray(ev.refs)) return false;
  const history = ev.refs.map((id) => events[id - 1]);
  const first = history.find((e) => e.type === "initial");
  const last = history.filter((e) => e.type === "dose").at(-1);
  if (
    !first ||
    !last ||
    first.after.entered !== m.initial ||
    first.id >= last.id ||
    m.final !== ev.after.final ||
    m.initial !== ev.after.initial ||
    m.result !== ev.after.result ||
    m.rig !== ev.after.rig ||
    m.kind !== ev.after.kind ||
    m.aliquot !== ev.after.aliquot
  )
    return false;
  const z = origin(seed, history[0].id);
  const check = compareReadings(
    m.initial,
    m.final,
    z,
    ml(z + last.after.flask.reading),
    first.after.eye,
    ev.after.optics?.finalEye,
  );
  return Object.entries(check).every(
    ([key, v]) => m.optics[key] === v && ev.after.optics?.[key] === v,
  );
}
export const readable = (m) => !m.optics || m.optics.ok;
export const passedQC = (m) =>
  !!m && m.end && readable(m) && Math.abs(m.result / 200.18 - 1) <= 0.03;
export function pairStats(samples) {
  const mean =
    samples.length === 2 ? (samples[0].result + samples[1].result) / 2 : null;
  const rpd =
    mean > 0
      ? (100 * Math.abs(samples[0].result - samples[1].result)) / mean
      : null;
  return { mean, rpd, agree: rpd != null && rpd <= 2 };
}
// Bench guidance reports what has already been observed. The evaluator stays authoritative.
export function progress(s) {
  const { results, rig } = s.lab,
    series = results.filter((m) => m.rig === rig),
    qc = series.filter((m) => m.kind === "control").at(-1);
  const pair = series
    .filter((m) => m.kind === "sample" && qc && m.id > qc.id)
    .slice(-2);
  const ready =
    s.intake === "accept" && !!s.events[s.intakeEvent - 1]?.refs.length;
  const file = clearance(s);
  const ok =
    passedQC(qc) &&
    (!file.needed || (file.ok && s.events[qc.id - 1].refs[0] > file.id));
  const count = ok ? pair.length : 0;
  const status = !ready
    ? "intake"
    : !file.ok
      ? "file"
      : !qc
        ? "needed"
        : !ok
          ? "repeatQC"
          : count < 2
            ? "samples"
            : !pair.every((m) => m.end && m.accepted && readable(m)) ||
                !pairStats(pair).agree
              ? "retry"
              : "review";
  return { ready, ok, count, status, qc: qc?.id || null, rig };
}
