// Professional records only. Never export input strings, free text or identifiers.
import { validateActivity, summarize } from "./audit.mjs";
// Only recognized method codes are reproduced. Unknown strings never leave the file.
export const causes = {
  "TH-01": {
    missingQC: "غياب ضبط سابق للقياس",
    qcFail: "فشل الضبط",
    oneSample: "قياس واحد للعينة",
    noPair: "غياب قياسَي العينة",
    idMismatch: "اختلاف الهوية",
    badIntake: "قبول رغم اختلاف الهوية",
    unregistered: "قياس دون استلام مستوفٍ",
    noPPE: "نقص دليل الحماية",
    readingError: "خطأ في القراءة",
    eyeLevel: "اختلاف المحاذاة",
    noFile: "غياب وثيقة السحاحة",
    fileLate: "تأخر ربط الوثيقة",
    disagree: "اختلاف القياسين",
    valueMismatch: "اختلاف القيمة المنقولة",
  },
  "PH-01": {
    slope: "كفاءة الميل",
    range: "مجال المعايرة",
    calibration: "معايرة غير مكتملة",
    noCheck: "غياب التحقّق المستقل",
    deviation: "فشل التحقّق",
    duplicate: "غياب جزأين مستقلين",
    identity: "دليل الاستلام",
    outside: "قراءة خارج المجال",
    spread: "اختلاف القراءتين",
  },
};
function blockReasons(d, ph) {
  const stops = [];
  function append(method, code, id, refs) {
    if (!Object.hasOwn(causes[method], code) || typeof code !== "string")
      return;
    stops.push({
      method,
      code,
      id,
      refs: refs
        .filter((v) => Number.isInteger(v) && v > 0 && v < id)
        .slice(-6),
    });
  }
  for (const dec of d.decisions) {
    if (dec.choice !== "issue" || dec.issued) continue;
    for (const m of dec.messages)
      if (m?.level === "stop")
        append("TH-01", m.rule, dec.id, Array.isArray(m.refs) ? m.refs : []);
  }
  for (const dec of ph.decisions)
    if (dec.choice === "issue" && !dec.issued)
      append("PH-01", dec.reason, dec.id, dec.refs);
  return stops.sort((a, b) => a.id - b.id);
}
const repairs = new Set([
  "document",
  "subtraction",
  "reissued",
  "stabilized",
  "probeChange",
  "newCheck",
]);
const checks = new Set([
  "confidence",
  "blocked",
  "deviation",
  "slope",
  "range",
  "unverified",
  "optics",
]);
const flag = (code) =>
  repairs.has(code) ? "repair" : checks.has(code) ? "attention" : "decision";
const keyOrder = (value) =>
  JSON.stringify(value, (k, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((key) => [key, v[key]]),
        )
      : v,
  );
function isPrefix(left, right) {
  return left.length <= right.length && left.every((s, i) => s === right[i]);
}
function subset(a, b) {
  return isPrefix(a.events, b.events) && isPrefix(a.decisions, b.decisions);
}
const outcome = (d) =>
  !d
    ? null
    : d.issued === true
      ? "issued"
      : d.choice === "issue"
        ? "blocked"
        : d.choice === "hold"
          ? "held"
          : d.choice === "reject"
            ? "rejected"
            : null;
function row(d) {
  const summary = summarize(d.events, d.decisions);
  const notes = summary.observations.map(({ method, code, events }) => ({
    method,
    code,
    events,
    kind: flag(code),
  }));
  const byMethod = (list) => ({
    count: list.length,
    last: outcome(list.at(-1)),
    ref: list.at(-1)?.id || null,
  });
  return {
    version: d.version,
    events: d.events.length,
    attempts: ["0.1.0", "0.2.0"].includes(d.version)
      ? null
      : summary.attempts.length,
    TH: byMethod(d.decisions),
    PH: byMethod(summary.ph.decisions),
    notes,
    stops: blockReasons(d, summary.ph),
  };
}
export function group() {
  const sessions = new Map(),
    invalid = [],
    prepared = [];
  let files = 0;
  function ingest(raw) {
    const slot = ++files;
    try {
      const data = JSON.parse(raw);
      const d = validateActivity(data);
      if (!/^[a-z0-9-]{3,40}$/i.test(d.session) || d.events[0].type !== "start")
        throw Error("session");
      if (
        d.events.some((e) => e.actor === "preset") ||
        data.synthetic === true
      ) {
        prepared.push(slot);
        return;
      }
      const decisions = d.events.filter((e) => e.type === "decision");
      if (
        decisions.length !== d.decisions.length ||
        decisions.some(
          (e, i) =>
            e.id !== d.decisions[i].id ||
            typeof d.decisions[i].issued !== "boolean" ||
            d.decisions[i].choice !== e.after.choice,
        )
      )
        throw Error("decisions");
      const item = {
        events: d.events.map(keyOrder),
        decisions: d.decisions.map(keyOrder),
        row: row(d),
        slot,
      };
      const prev = sessions.get(d.session);
      if (!prev) {
        sessions.set(d.session, { best: item, slots: [slot], conflict: false });
        return;
      }
      prev.slots.push(slot);
      if (prev.conflict || subset(item, prev.best)) return;
      if (subset(prev.best, item)) prev.best = item;
      else prev.conflict = true;
    } catch {
      invalid.push(slot);
    }
  }
  function finish() {
    const rows = [],
      conflicts = [],
      duplicates = [];
    for (const { slots, best, conflict } of sessions.values()) {
      if (conflict) {
        conflicts.push(slots);
        continue;
      }
      duplicates.push(...slots.filter((n) => n !== best.slot));
      rows.push({ file: best.slot, ...best.row });
    }
    const count = (kind) =>
      rows.filter((r) => r.notes.some((n) => n.kind === kind)).length;
    const reasons = new Map();
    for (const row of rows) {
      const counted = new Set();
      for (const { method, code } of row.stops) {
        const key = method + "/" + code;
        if (counted.has(key)) continue;
        counted.add(key);
        if (!reasons.has(key)) reasons.set(key, { method, code, sessions: 0 });
        reasons.get(key).sessions++;
      }
    }
    const totals = {
      files,
      sessions: rows.length,
      attention: count("attention"),
      repairs: count("repair"),
      dual: rows.filter((r) => r.PH.count && r.TH.count).length,
    };
    return {
      format: "virtulab-study-v1",
      totals,
      reasons: [...reasons.values()].sort((a, b) => b.sessions - a.sessions),
      excluded: {
        invalid: [...invalid],
        duplicates,
        conflicts,
        prepared: [...prepared],
      },
      rows,
    };
  }
  return { ingest, finish };
}
