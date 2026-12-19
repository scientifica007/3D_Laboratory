import { b, esc, field, card, small, h } from "./ui.mjs";
import { btnPHCode } from "./phwords.mjs";
const labels = {
  document: [
    "وُثّق ربط مطابق بعد محاولة غير مطابقة.",
    "Association corrigée.",
    "A matching document followed a mismatch.",
  ],
  subtraction: [
    "صُحّح الطرح على الجزء نفسه قبل تسجيل القياس.",
    "Soustraction corrigée sur la même prise.",
    "Subtraction corrected on the same portion.",
  ],
  optics: [
    "الفرق صحيح مع ملاحظة على القراءة أو المحاذاة.",
    "Écart correct malgré un défaut de lecture.",
    "Correct difference with a reading or alignment issue.",
  ],
  reissued: [
    "صدر تقرير لاحقًا بعد تعليق أو حجب سابق.",
    "Résultat émis après suspension ou refus.",
    "A later report followed a hold or block.",
  ],
  reported: [
    "صدرت نتيجة تدريبية مدعومة بالأدلة.",
    "Résultat simulé émis.",
    "Training result issued with evidence.",
  ],
  blocked: [
    "طُلب الإصدار دون استيفاء الشروط. راجع أدلة القرار.",
    "Publication demandée sans preuves suffisantes.",
    "Release requested with missing evidence.",
  ],
  confidence: [
    "حُجب الإصدار مع ثقة مُعلنة لا تقل عن 80٪. راجع الدليل الناقص.",
    "Refus avec confiance déclarée ≥ 80 %. Revoir les preuves.",
    "Release blocked at self-rated confidence ≥ 80%. Review the missing evidence.",
  ],
  withheld: [
    "عُلّقت النتيجة عند عدم اكتمال الشروط.",
    "Décision de suspendre face à des critères non remplis.",
    "Result held when criteria were not met.",
  ],
  rejected: [
    "رُفضت العينة بعد التحقق من اختلاف الهوية.",
    "Refus après constat de discordance.",
    "Rejected after an identity discrepancy was found.",
  ],
  stabilized: [
    "أُعيدت القراءة بعد الاستقرار على الجزء نفسه.",
    "Même prise relue à stabilité.",
    "Same portion read again after stabilisation.",
  ],
  probeChange: [
    "بعد تغيير القطب نجح تحقّق جديد عقب تحقّق فاشل.",
    "Contrôle réussi après changement de sonde.",
    "A new check passed after a probe change.",
  ],
  newCheck: [
    "نجح تحقّق لاحق على القطب نفسه.",
    "Nouveau contrôle accepté sur la même sonde.",
    "A later check passed on the same probe.",
  ],
  unverified: [
    "سُجّلت قراءة قبل إجراء التحقّق المستقل.",
    "Mesure antérieure au contrôle.",
    "Reading recorded before the independent check.",
  ],
};
export function learningView(summary, t) {
  const all = summary.observations;
  if (!all.length) return "";
  return (
    '<details class="learning"><summary>' +
    t(
      "تغذية راجعة مرتبطة بالدليل",
      "Retour et preuves",
      "Evidence and feedback",
    ) +
    " · " +
    b(all.length) +
    "</summary>" +
    small(
      t(
        "اختر رقم الواقعة لمراجعتها. تعرض اللوحة آخر 12 ملاحظة مسجّلة دون تقدير عام للكفاءة.",
        "Cliquer sur une preuve. Les 12 dernières observations sont affichées.",
        "Select an event number. Latest 12 observations, no competency score.",
      ),
    ) +
    all
      .slice(-12)
      .reverse()
      .map(
        (o) =>
          "<div><bdi>" +
          esc(o.method) +
          "</bdi><span>" +
          (Object.hasOwn(labels, o.code)
            ? t(...labels[o.code])
            : btnPHCode(o.code, t)) +
          "</span><span>" +
          o.events
            .map(
              (i) =>
                '<button type="button" data-eid="' +
                i +
                '">E' +
                i +
                "</button>",
            )
            .join(" ") +
          "</span></div>",
      )
      .join("") +
    "</details>"
  );
}
export function eventPH(e, t) {
  const a = e.after;
  return (
    "<strong>" +
    btnPHCode(a.code, t) +
    "</strong>" +
    field(
      t("الأمر", "Commande", "Action"),
      b(e.before.action + " · P" + a.probe),
    ) +
    (Number.isFinite(a.mv)
      ? field(t("الجهد", "Potentiel", "Potential"), b(a.mv + " mV"))
      : "") +
    (Number.isFinite(a.result)
      ? field(
          t("القراءة", "Lecture", "Reading"),
          b("pH " + a.result.toFixed(2)),
        )
      : "") +
    (Number.isFinite(a.error)
      ? field(t("الانحراف", "Écart", "Deviation"), b(a.error.toFixed(2)))
      : "") +
    (a.reason ? small(btnPHCode(a.reason, t)) : "")
  );
}
export function pairedReport(s, t) {
  const th = s.decisions.at(-1),
    p = s.ph.report;
  const fmt = (x, unit) => (Number.isFinite(x) ? b(x.toFixed(2) + unit) : "—");
  const state = (d) =>
    !d
      ? t("دون قرار", "Sans décision", "No decision")
      : d.issued
        ? t("صادرة للتدريب", "Émis", "Issued")
        : d.choice === "hold"
          ? t("معلّقة", "Suspendu", "Held")
          : d.choice === "reject"
            ? t("مرفوضة", "Rejeté", "Rejected")
            : t("محجوبة", "Bloqué", "Blocked");
  const header = (name, d) =>
    h(name + " · " + state(d) + (d ? " · " + b("E" + d.id) : ""));
  const refs = (items) =>
    items.length ? b([...new Set(items)].map((x) => "E" + x).join("　")) : "—";
  const when = (d) => (d ? small(b(s.events[d.id - 1].time)) : "");
  return (
    '<article class="dual"><div class="dualHead"><strong>VIRTULAB 3D</strong>' +
    b(s.sampleId) +
    "</div>" +
    h(t("بيان نتائج العينة", "Bilan de l’échantillon", "Sample results")) +
    small(
      t(
        "محاكاة تعليمية. يعرض البيان آخر قرار مسجل لكل تحليل في سلسلته. لا يقرر صلاحية الماء للشرب.",
        "Simulation. Dernières décisions par série, sans avis de potabilité.",
        "Training only. Latest decisions in each series. No potability assessment.",
      ),
    ) +
    card(
      header("TH-01", th) +
        when(th) +
        field(
          t("صلابة الماء", "Dureté", "Hardness"),
          th?.issued ? fmt(th.mean, " mg/L CaCO₃") : "—",
        ) +
        field(t("السحاحة", "Burette", "Burette"), th ? b("B" + th.rig) : "—") +
        field(t("أدلة القرار", "Preuves", "Evidence"), refs(th?.refs || [])),
    ) +
    card(
      header("PH-01", p) +
        when(p) +
        field("pH", p?.issued ? fmt(p.mean, " · 25 °C") : "—") +
        field(t("القطب", "Électrode", "Probe"), p ? b("P" + p.probe) : "—") +
        field(t("أدلة القرار", "Preuves", "Evidence"), refs(p?.refs || [])) +
        (p ? small(btnPHCode(p.reason, t)) : ""),
    ) +
    small(
      t(
        "الشرطة تعني غياب نتيجة صادرة. تظهر المحاولات والقرارات السابقة في مراجعة الجلسة.",
        "Un tiret indique l’absence de résultat émis. Voir le journal pour les décisions antérieures.",
        "A dash indicates no released result. Earlier decisions remain in the timeline.",
      ),
    ) +
    "</article>"
  );
}
