// Prepared cases use the same state transitions as the simulator.
// No activity from a personal backup is used to construct them.
import {
  newState,
  restore,
  conserved,
  inspect,
  receive,
  carry,
  operate,
  operatePH,
  record,
  decide,
  version,
  color,
} from "./model.mjs";
import { solve } from "./bench.mjs";
import { viewpoints, stops, roomAt, blocked, proximity } from "./plan.mjs";
import { scaleLevel, delivered } from "./meter.mjs";
import { b, button as btn, esc, icon, small } from "./ui.mjs";
export const storageKey = "virtulab.panel." + version;
export const cases = [
  [
    "space",
    "STO-N",
    "",
    ["العبور والحركة", "Circulation", "Movement"],
    [
      "هل يناسبك عرض الممر وسلاسة الدوران؟",
      "Passage et rotation confortables ?",
      "Is the aisle wide enough and turning comfortable?",
    ],
  ],
  [
    "balance",
    "BAL-S",
    "",
    ["ميزان الاستقبال", "Balance de réception", "Intake balance"],
    [
      "هل الوقوف وقراءة الشاشة مريحان؟",
      "Accès et écran lisibles ?",
      "Can you stand and read the display comfortably?",
    ],
  ],
  [
    "reach",
    "WST",
    "items",
    ["الأجسام القريبة", "Proximité", "Nearby objects"],
    [
      "هل توافق قائمة Q ما تراه حولك؟",
      "La liste Q est-elle cohérente ?",
      "Does Q match the objects around you?",
    ],
  ],
  [
    "wing",
    "MB",
    "",
    ["جناح الأحياء الدقيقة", "Aile de microbiologie", "Microbiology wing"],
    [
      "هل المساحة والتوزيع مقنعان بصريًا؟",
      "Espace et implantation plausibles ?",
      "Is the space and furniture layout convincing?",
    ],
  ],
  [
    "identity",
    "SMP",
    "intake",
    ["قرار الاستلام", "Réception", "Intake decision"],
    [
      "هل تكفي المعلومات لاختيار قرار الاستلام؟",
      "Assez d’indices pour décider ?",
      "Enough evidence for an intake decision?",
    ],
  ],
  [
    "asset",
    "CHM",
    "documents",
    ["وثائق السحاحة", "Dossier de la burette", "Burette records"],
    [
      "هل يظهر أي جهاز تصلح له الوثيقة؟",
      "Peut-on identifier le bon appareil ?",
      "Can you tell which record matches?",
    ],
  ],
  [
    "valve",
    "CHM",
    "lab",
    ["الصنبور واللون", "Robinet et virage", "Flow and colour"],
    [
      "جرّب آخر الإضافات. هل التوقف دقيق؟",
      "Tester les derniers ajouts. Arrêt précis ?",
      "Try the last increments. Is stopping precise?",
    ],
  ],
  [
    "scale",
    "CHM",
    "lab",
    ["القراءة والحساب", "Lecture et calcul", "Reading and calculation"],
    [
      "حاذِ النظر. هل تميّز الهلال وتستطيع حساب الفرق؟",
      "Aligner la vue. Ménisque et calcul lisibles ?",
      "Align the view. Can you read and subtract?",
    ],
  ],
  [
    "transfer",
    "CHM",
    "lab",
    ["تمرين مستقل", "Exercice autonome", "Independent task"],
    [
      "هل تدعم المنضدة الانتقال بين الأنشطة؟",
      "Passage entre les activités clair ?",
      "Is switching tasks on this bench clear?",
    ],
  ],
  [
    "fault",
    "CHM",
    "last",
    ["انحراف الجهاز", "Dérive de l’appareil", "Instrument bias"],
    [
      "هل يفسّر التقييم سبب فشل الضبط بدقة؟",
      "Cause de l’échec expliquée ?",
      "Is the cause of QC failure clear?",
    ],
  ],
  [
    "block",
    "CHM",
    "last",
    ["حجب النتيجة", "Résultat bloqué", "Held result"],
    [
      "هل يتضح سبب حجب قياسين متقاربين؟",
      "Refus malgré l’accord expliqué ?",
      "Does the hold make sense despite agreement?",
    ],
  ],
  [
    "pass",
    "CHM",
    "last",
    ["التقرير والدليل", "Rapport et preuve", "Report and evidence"],
    [
      "هل يمكن تدقيق التقرير من القياسات والأدلة؟",
      "Rapport vérifiable avec les preuves ?",
      "Can you audit this report from the evidence?",
    ],
  ],

  [
    "bracket",
    "PH-01",
    "ph",
    ["اختيار المنظّم", "Choix du tampon", "Buffer choice"],
    [
      "اختر النقطة الثانية. هل يوضح الجهاز المجال المطلوب؟",
      "Choisir le second point. Plage claire ?",
      "Select the second point. Is the range clear?",
    ],
  ],
  [
    "probe",
    "PH-01",
    "ph",
    ["استجابة القطب", "Réponse de la sonde", "Probe response"],
    [
      "هل تكشف المعايرة ضعف الاستجابة بوضوح؟",
      "La pente faible est-elle visible ?",
      "Is the weak response evident?",
    ],
  ],
  [
    "independent",
    "PH-01",
    "ph",
    ["التحقّق المستقل", "Contrôle indépendant", "Independent check"],
    [
      "الميل مقبول والتحقّق فاشل. هل تستطيع تفسير قرارك؟",
      "Pente correcte, contrôle refusé. Décision justifiable ?",
      "Valid slope but failed check. Can you defend your decision?",
    ],
  ],
  [
    "parallel",
    "PH-01",
    "journal",
    ["نتيجتان لعينة واحدة", "Deux résultats", "Paired results"],
    [
      "هل يميّز السجل أدلة الصلابة عن أدلة pH؟",
      "Le journal sépare-t-il TH et pH ?",
      "Does the log separate hardness and pH evidence?",
    ],
  ],
].map(([key, place, pane, name, prompt], index) => ({
  key,
  place,
  pane,
  name,
  prompt,
  index,
}));
const now = () => new Date().toISOString();
const names = ["ok", "revise", "skip"];
export function makeCase(index) {
  const entry = cases[index];
  if (!entry) throw Error("case");
  const { key, place } = entry;
  const s = newState(
    { identity: "T02", fault: "T03", asset: "T06" }[key] || "T01",
    17,
  );
  const move = (to) => {
    const was = roomAt(...s.world.pose);
    s.world.pose = [...(viewpoints[to] || stops[to])];
    record(
      s,
      "travel",
      to,
      { from: was },
      { to: roomAt(...s.world.pose), via: "preset" },
      "system",
    );
  };
  const op = (k, v, calc) => operate(s, k, v, "single", calc);
  function run(kind, volume, mode = "record", manual = false) {
    if (s.lab.flask.kind) op("empty");
    if (!!s.lab.manual !== manual) op("meter", Number(manual));
    op(kind, 50);
    for (const k of ["buffer", "indicator", "mix"]) op(k);
    if (manual) op("initial", scaleLevel(s.lab.flask));
    let left = Math.round(volume * 100);
    for (const step of [500, 100, 50, 10, 5])
      while (left >= step) {
        op("dose", step / 100);
        left -= step;
      }
    if (left) throw Error("volume");
    if (mode === "record")
      op(
        "measure",
        manual ? scaleLevel(s.lab.flask) : undefined,
        manual ? volume : undefined,
      );
  }
  if (place !== "CHM" && place !== "PH-01") {
    move(place);
    if (key === "space") {
      s.world.open["D-STO-N"] = true;
      record(s, "door", "D-STO-N", { open: false }, { open: true }, "system");
    }
    if (key === "identity") inspect(s);
  } else {
    move("SMP");
    inspect(s);
    receive(s, "accept");
    if (!carry(s, "sample", "CHM", true)) throw Error("dispatch");
    move("CHM");
    s.world.ppe = true;
    record(s, "protection", "PPE", { active: false }, { active: true });
    if (place === "PH-01") {
      if (key === "parallel") {
        run("control", 10);
        run("sample", 13.9);
        run("sample", 13.95);
        decide(s, "issue", 75, "");
      }
      move(place);
      const ph = (k) => operatePH(s, k, k === "read" ? 1800 : 0);
      const read = (m) => {
        ph("rinse");
        ph(m);
        ph("read");
      };
      if (key === "probe") ph("weak");
      if (["independent", "parallel"].includes(key)) ph("drift");
      read("b7");
      if (key === "bracket") ph("rinse");
      else read("b10");
      if (["independent", "parallel"].includes(key)) read("check");
      if (key === "parallel") {
        ph("hold");
        ph("replace");
        read("b7");
        read("b10");
        read("check");
        read("sample");
        read("sample");
        ph("issue");
      }
    }
    if (key === "valve" || key === "scale") {
      run("control", 10);
      run("sample", key === "valve" ? 13.75 : 13.9, "open", key === "scale");
      if (key === "scale") op("aim", 1);
    }
    if (key === "fault") {
      run("control", 11.15);
      decide(s, "hold", 80, "");
    }
    if (key === "block" || key === "pass") {
      if (key === "pass") run("control", 10);
      run("sample", 13.9, "record", true);
      run("sample", 13.95, "record", true);
      decide(s, "issue", 75, "");
    }
  }
  // Source remains explicit even if a snapshot is inspected apart from the round.
  for (const e of s.events) e.actor = "preset";
  s.preset = { key, through: s.events.length };
  return s;
}

// Small, side-effect-free local smoke test. Kept separate from staff ratings.
export function preflight(walls, targets) {
  const checked = cases.map((c) => {
    try {
      const s = restore(JSON.stringify(makeCase(c.index)));
      const p = s.world.pose;
      const near = targets
        .filter((t) => proximity(p, t, walls, s.world.open) !== null)
        .map((t) => t.id);
      if (blocked(p[0], p[1], walls, s.world.open) || !conserved(s))
        throw Error("position");
      const validation = {
        bracket: () =>
          near.includes("PH-01") && s.ph.clean && s.ph.points.length === 1,
        probe: () => near.includes("PH-01") && s.ph.fit && !s.ph.fit.slopeOK,
        independent: () =>
          near.includes("PH-01") && s.ph.fit?.slopeOK && !s.ph.check.valid,
        parallel: () =>
          near.includes("PH-01") &&
          s.ph.report?.issued &&
          s.decisions[0].issued &&
          s.lab.stock.sample === 350,
        space: () => s.world.open["D-STO-N"] && near.includes("D-STO-N"),
        balance: () => near.includes("BAL-S"),
        reach: () =>
          ["W-01", "W-02", "W-03"].every((k) => near.includes(k)) &&
          !near.includes("CHM-B01"),
        wing: () => roomAt(...p) === "MB",
        identity: () => s.events[s.checked - 1].after.label !== s.sampleId,
        asset: () => {
          operate(s, "linkRecord", "EQ-208");
          const before = s.events.at(-1).after.match;
          operate(s, "replace");
          operate(s, "linkRecord", "EQ-208");
          return !before && s.events.at(-1).after.match;
        },
        valve: () => {
          if (color(s) !== "purple") return false;
          operate(s, "dose", 0.1);
          operate(s, "dose", 0.05);
          return color(s) === "blue";
        },
        scale: () => {
          operate(s, "aim", 0);
          operate(s, "measure", 15.05, "single", 13.9);
          return s.lab.results.at(-1).optics.ok;
        },
        transfer: () => solve("DIL-01", [120, 25, 100, 30]).expected === 30,
        fault: () => s.decisions[0].messages.some((m) => m.rule === "rigFault"),
        block: () =>
          !s.decisions[0].issued &&
          s.decisions[0].messages.some((m) => m.rule === "missingQC"),
        pass: () => s.decisions[0].issued && s.decisions[0].rpd < 2,
      };
      const ok =
        (c.place !== "CHM" || near.includes("CHM-B01")) &&
        validation[c.key]() &&
        conserved(s);
      return { key: c.key, ok: !!ok };
    } catch {
      return { key: c.key, ok: false };
    }
  });
  return {
    checkedAt: now(),
    checks: checked,
    passed: checked.filter((c) => c.ok).length,
  };
}
// The compact path does not silently skip or rate unvisited stations.
export const focusKeys = ["bracket", "probe", "independent", "parallel"];

export const freshRound = () => ({
  format: "virtulab-review-v1",
  version,
  started: now(),
  entries: {},
});
export function readRound(raw) {
  if (!raw) return freshRound();
  const a = JSON.parse(raw);
  if (
    !a ||
    a.version !== version ||
    a.format !== "virtulab-review-v1" ||
    !a.entries ||
    typeof a.entries !== "object" ||
    Array.isArray(a.entries) ||
    Object.keys(a.entries).some(
      (k) =>
        !cases.some((c) => c.key === k) ||
        typeof a.entries[k]?.note !== "string" ||
        a.entries[k].note.length > 420 ||
        ![null, ...names].includes(a.entries[k].rating),
    )
  )
    throw Error("format");
  return a;
}
export function totals(a) {
  const every = cases.map((c) => a.entries[c.key]?.rating);
  const counts = Object.fromEntries(
    names.map((k) => [k, every.filter((r) => r === k).length]),
  );
  return {
    ...counts,
    reviewed: counts.ok + counts.revise,
    remaining: every.filter((v) => !v).length,
  };
}
export function nextCase(a, after = -1, compact = false) {
  for (let n = 1; n <= cases.length; n++) {
    const i = (after + n) % cases.length;
    if (compact && !focusKeys.includes(cases[i].key)) continue;
    if (a.preflight?.checks?.some((v) => v.key === cases[i].key && !v.ok))
      continue;
    if (!a.entries[cases[i].key]?.rating) return i;
  }
  return -1;
}
// Keep the latest visit per station. Store no other session or device identity.
export function remember(a, visit, s, quality, frames, rating = null) {
  if (!visit) return;
  if (rating !== null && !names.includes(rating)) throw Error("rating");
  const key = cases[visit.index].key;
  if (s.preset?.key !== key) throw Error("preset");
  const rows = s.trace?.rows || [];
  const events = s.events.slice(s.preset.through);
  const old = a.entries[key];
  a.entries[key] = {
    note: visit.note.slice(0, 420),
    rating: rating ?? old?.rating ?? null,
    reviewedAt: rating ? now() : (old?.reviewedAt ?? null),
    visitAt: visit.start,
    previousVisits: visit.previous,
    sinceRating: !rating && !!old?.rating,
    generatedThrough: s.preset.through,
    scenario: s.scenario,
    seed: s.seed,
    station: cases[visit.index].place,
    quality,
    pose: s.world.pose.map((n) => +n.toFixed(3)),
    colour: color(s),
    renderWindows: frames
      .slice(-10)
      .map(({ event, zone, mode, fps, reduced, resolution }) => ({
        event,
        zone,
        mode,
        fps,
        reduced,
        resolution,
      })),
    counts: {
      events: events.length,
      trace: rows.length + (s.trace?.dropped || 0),
    },
    events: events.slice(-65).map((e) => ({
      id: e.id,
      at: e.time,
      type: e.type,
      target: e.target,
      pose: e.pose,
      location: e.location,
      refs: e.refs.slice(-16),
      actor: e.actor,
      ...(e.type === "decision"
        ? {
            choice: e.after.choice,
            issued: s.decisions.find((d) => d.id === e.id)?.issued,
            confidence: e.after.confidence,
          }
        : {}),
      ...(e.type === "denied"
        ? {
            reason: e.after.reason,
            entered: e.before.entered,
            calculated: e.before.calculated,
          }
        : {}),
      ...(e.type === "measure"
        ? {
            initial: e.after.initial,
            final: e.after.final,
            delta: delivered(e.after),
            calculated: e.after.calculated,
            result: e.after.result,
            optics: e.after.optics,
          }
        : {}),
      ...(e.type === "dose"
        ? {
            amount: e.after.amount,
            input: e.after.input,
            colour: e.after.colour,
          }
        : {}),
      ...([
        "potentiometry",
        "linkRecord",
        "valve",
        "initial",
        "aim",
        "proximity",
        "exercise",
        "intake",
        "observation",
        "select",
        "meter",
      ].includes(e.type)
        ? {
            details: e.after,
            ...(e.type === "potentiometry"
              ? { action: e.before.action, elapsed: e.before.elapsed }
              : {}),
          }
        : {}),
    })),
    interaction: rows.slice(-75),
  };
}
export function packet(a) {
  return {
    ...a,
    exportedAt: now(),
    totals: totals(a),
    scope:
      "Synthetic review cases. Latest visit per station. Last 65 events after preset and last 75 interactions. No primary training session.",
    stations: cases.map(({ key, name }) => ({ key, name: name[0] })),
  };
}

const count = (n) => String(n).padStart(2, "0");
const rateLabels = (t) => [
  t("مناسب", "Bon", "Good"),
  t("يحتاج تعديلًا", "À revoir", "Revise"),
  t("تخطٍّ", "Passer", "Skip"),
];
export function overview(a, t, lang, canStore) {
  const v = totals(a),
    next = nextCase(a),
    left = focusKeys.filter(
      (k) =>
        !a.entries[k]?.rating &&
        a.preflight?.checks?.find((e) => e.key === k)?.ok,
    ).length,
    ready = a.preflight?.passed ?? 0,
    labels = rateLabels(t);
  const stat = (k, n) =>
    "<div><b>" + b(count(n)) + "</b><span>" + k + "</span></div>";
  return (
    '<section class="tourHome"><div class="tourHead"><div><span class="eyebrow">VIRTULAB　/　' +
    b(version) +
    "</span><h3>" +
    t(
      "جولة واحدة لمراجعة المخبر",
      "Une visite pour évaluer le laboratoire",
      "Review the lab in one visit",
    ) +
    "</h3><p>" +
    t(
      "اختر أي موقف مجهّز. قيّم ما تراه أو تخطّه. تنقلك الإجابة مباشرة إلى الموقف التالي. تبقى جلسة التدريب منفصلة.",
      "Choisir une scène préparée. La réponse ouvre la suivante. Votre séance reste séparée.",
      "Pick any prepared scene. Rating it advances to the next. Training stays separate.",
    ) +
    '</p></div><div class="tourStats">' +
    stat(t("مُقيَّم", "Évalués", "Rated"), v.reviewed) +
    stat(t("للتعديل", "À revoir", "Revise"), v.revise) +
    stat(t("متخطّى", "Passés", "Skipped"), v.skip) +
    stat(t("متبقٍّ", "Restants", "Pending"), v.remaining) +
    "</div></div>" +
    '<div class="tourActions">' +
    (next >= 0
      ? btn(
          "pilot:" + next,
          (next === 0 && v.remaining === cases.length
            ? t("ابدأ الجولة", "Commencer", "Start")
            : t("متابعة الجولة", "Continuer", "Continue")) +
            "  ·  " +
            b(count(next + 1)),
          "primary",
          "go",
        )
      : "") +
    (left
      ? btn(
          "shortTour",
          t("الجديد فقط", "Nouveautés", "New only") + " · " + b(left),
          "",
          "clock",
        )
      : "") +
    btn(
      "tourExport",
      t("ملف المراجعة", "Bilan", "Review") + " · JSON",
      next >= 0 ? "soft" : "primary",
      "save",
    ) +
    btn("tourExit", t("العودة إلى جلستي", "Ma séance", "Return to session")) +
    '<span id="preflight" class="' +
    (ready === cases.length ? "ok" : "warn") +
    '">' +
    t("الفحص الآلي", "Contrôle automatique", "Auto-check") +
    " " +
    b(ready + " / " + cases.length) +
    "</span></div>" +
    '<div class="tourGrid">' +
    cases
      .map((c) => {
        const r = a.entries[c.key],
          k = r?.rating,
          failed = a.preflight?.checks?.some((v) => v.key === c.key && !v.ok);
        return (
          '<button data-act="pilot:' +
          c.index +
          '" ' +
          (failed ? "disabled " : "") +
          'type="button" class="tourCell ' +
          (k || "pending") +
          '"><span>' +
          b(count(c.index + 1)) +
          "</span><div><strong>" +
          c.name[lang] +
          "</strong><small>" +
          b(c.place) +
          " · " +
          (failed
            ? t("تعذّر التجهيز", "Non disponible", "Not ready")
            : k
              ? labels[names.indexOf(k)]
              : t("لم يُقيَّم", "En attente", "Pending")) +
          "</small></div>" +
          icon(k === "ok" ? "ppe" : k === "revise" ? "settings" : "go") +
          "</button>"
        );
      })
      .join("") +
    '</div><div class="tourFoot">' +
    small(
      t(
        "يضم الملف تقييماتك وملاحظاتك وآخر تفاعلاتك وأداء المشهد في الجولة فقط. لا إرسال تلقائي. تبدأ كل محطة من جديد عند العودة إليها.",
        "Avis, notes, dernières interactions et performances de cette visite uniquement. Aucun envoi. Chaque scène repart du début.",
        "The file covers only this round’s ratings, notes, recent interactions and performance. No upload. Each scene restarts on return.",
      ),
    ) +
    (canStore
      ? ""
      : '<div class="note warn">' +
        t(
          "التخزين غير متاح. صدّر تقييمك قبل إغلاق الصفحة.",
          "Stockage indisponible. Exporter avant de quitter.",
          "Storage unavailable. Export before leaving.",
        ) +
        "</div>") +
    (Object.keys(a.entries).length
      ? btn(
          "tourReset",
          t("جولة جديدة", "Nouvelle visite", "New round"),
          "plain",
        )
      : "") +
    "</div></section>"
  );
}
export function dock(visit, t, lang) {
  const c = cases[visit.index];
  return (
    '<div class="tourDock">' +
    btn(
      "tour",
      b(count(c.index + 1) + " / " + cases.length),
      "",
      "journal",
      t("الفهرس", "Sommaire", "Overview"),
    ) +
    '<div class="tourAsk"><strong>' +
    c.name[lang] +
    "</strong><span>" +
    c.prompt[lang] +
    '</span></div><div class="tourVotes">' +
    btn("tourNote", t("ملاحظة", "Note", "Note")) +
    names.map((v, i) => btn("rate:" + v, rateLabels(t)[i], v)).join("") +
    btn("tourExit", "", "", "x", t("إنهاء والعودة", "Quitter", "Leave")) +
    "</div></div>" +
    '<div id="tourNotes" hidden><label for="tourText">' +
    t(
      "ملاحظة اختيارية لهذه المحطة",
      "Remarque facultative",
      "Optional note for this scene",
    ) +
    '</label><textarea id="tourText" maxlength="420" rows="3">' +
    esc(visit.note) +
    "</textarea>" +
    btn("tourNote", t("تم", "Fermer", "Done"), "primary") +
    "</div>"
  );
}
