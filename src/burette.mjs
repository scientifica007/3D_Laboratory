import { steps, scaleLevel, progress, delivered } from "./meter.mjs";
import { b, button as btn, small, field } from "./ui.mjs";

export function benchStatus(s, t) {
  const p = progress(s),
    f = s.lab.flask;
  const messages = {
    file: t(
      "طابق وثيقة الجهاز قبل الضبط.",
      "Vérifier la fiche avant le contrôle.",
      "Link the record before QC.",
    ),
    intake: t(
      "افحص الهوية وسجّل القبول في الاستقبال.",
      "Vérifier et accepter la réception.",
      "Inspect and accept the sample at intake.",
    ),
    needed: t(
      "ابدأ بمحلول الضبط على هذه السحاحة.",
      "Commencer par le contrôle sur cette burette.",
      "Start with a control on this burette.",
    ),
    repeatQC: t(
      "راجع الضبط ثم أعد قياسه قبل العينة.",
      "Vérifier et refaire le contrôle.",
      "Review and repeat the control before samples.",
    ),
    samples: t(
      "أكمل قياسَي العينة بعد الضبط.",
      "Compléter le doublon après contrôle.",
      "Complete two samples after QC.",
    ),
    retry: t(
      "راجع أسباب الاختلاف في السجل.",
      "Consulter le journal des mesures.",
      "Review the last pair in the log.",
    ),
    review: t(
      "اكتمل التسلسل. راجع الأدلة قبل القرار.",
      "Série terminée. Vérifier les preuves.",
      "Series complete. Review evidence before deciding.",
    ),
  };
  const stage = (ok, label) =>
    '<span class="' +
    (ok ? "good" : "wait") +
    '">' +
    (ok ? "✓ " : "○ ") +
    label +
    "</span>";
  return (
    '<div class="qcLine"><div>' +
    stage(p.ready, t("القبول", "Réception", "Intake")) +
    stage(p.ok, t("الضبط", "Contrôle", "QC") + " " + b("B" + p.rig)) +
    stage(
      p.count === 2 && p.status === "review",
      t("العينة", "Essais", "Sample") + " " + b(p.count + " / 2"),
    ) +
    "</div><p>" +
    (f.recorded
      ? t(
          "ثُبّت القياس. أفرغ الدورق قبل أي إضافة جديدة.",
          "Mesure enregistrée. Vider avant tout ajout.",
          "Reading saved. Empty the flask before adding more.",
        )
      : f.kind === "control"
        ? t(
            "الضبط قيد التنفيذ. أكمل القياس قبل تفريغ الدورق.",
            "Contrôle en cours. Mesurer avant la vidange.",
            "Control in progress. Record before emptying.",
          )
        : f.kind === "sample" && !p.ok
          ? t(
              "هذه العيّنة تسبق ضبطًا مقبولًا. لن تُحتسب ضمن التكرار المطلوب.",
              "Essai avant contrôle valide. Il ne comptera pas dans le doublon.",
              "This sample precedes valid QC and will not count toward the required pair.",
            )
          : messages[p.status]) +
    "</p></div>"
  );
}
export function modeBar(s, t) {
  const l = s.lab;
  return (
    '<div class="meterBar"><strong>' +
    t("قراءة السحاحة", "Lecture de burette", "Burette reading") +
    "</strong>" +
    (l.flask.kind
      ? "<span>" +
        t(
          "يتاح التبديل بعد التفريغ",
          "Changer après vidange",
          "Switch after emptying",
        ) +
        "</span>"
      : "") +
    "<div>" +
    [t("آلية", "Auto", "Auto"), t("يدوية", "Manuelle", "Manual")]
      .map(
        (label, i) =>
          '<button type="button" data-act="op:meter:' +
          i +
          '" aria-pressed="' +
          (!!l.manual === !!i) +
          '" ' +
          (l.flask.kind ? "disabled" : "") +
          ">" +
          label +
          "</button>",
      )
      .join("") +
    "</div></div>"
  );
}
export function valveButtons(s, t) {
  const step = s.lab.step || 0.05;
  return (
    '<div class="valve"><div class="valveRate"><span>' +
    t("خطوة الصنبور", "Pas du robinet", "Valve step") +
    "</span><div dir=ltr>" +
    steps
      .map((n) =>
        btn("op:valve:" + n, n.toFixed(2), n === step ? "active" : ""),
      )
      .join("") +
    "</div></div>" +
    '<button type="button" id="holdflow" class="holdflow"><svg width="25" height="24" viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M11 0v8m4-8v8m-4 7v3m4-3v3"/><path fill="#68f0d0" stroke="none" d="M13 18Q7 26 13 26Q19 26 13 18"/><circle cx="13" cy="11.5" r="5"/><path class="handle" d="M3 11.5h20" stroke-linecap="round" stroke-width="4"/></svg>' +
    t("اضغط باستمرار للصب", "Maintenir pour doser", "Hold to dispense") +
    " · " +
    b(step.toFixed(2) + " mL") +
    "</button></div>" +
    small(
      t(
        "حرّر الزر للإيقاف. تغيّر اللون لا يوقف الصب.",
        "Relâcher pour arrêter. Le virage ne coupe pas le débit.",
        "Release to stop. Colour changes do not stop dispensing.",
      ),
    )
  );
}
// Enlarged section, 0.1 mL subdivisions. The apparent displacement illustrates parallax.
export function lens(level, eye, t) {
  const center = Math.min(49.6, Math.max(0.4, Math.round(level * 2) / 2));
  const pos = (v) => Number((125 + (v - center) * 214).toFixed(2));
  const y = pos(level - eye * 0.04);
  const ticks = [];
  for (
    let j = Math.max(0, Math.floor(center * 10) - 5);
    j <= Math.min(500, Math.floor(center * 10) + 5);
    j++
  ) {
    const py = pos(j / 10);
    const major = j % 5 === 0;
    ticks.push(
      '<path stroke="#214154" stroke-width="' +
        (major ? 1.9 : 1.05) +
        '" d="M38 ' +
        py +
        "h" +
        (major ? 41 : 24) +
        "M148 " +
        py +
        'h-18"/><text x="153" y="' +
        (py + 4) +
        '" font-size="' +
        (major ? 13 : 11) +
        '" font-weight="' +
        (major ? 700 : 500) +
        '">' +
        (j / 10).toFixed(1) +
        "</text>",
    );
  }
  return (
    '<svg data-lens direction="ltr" style="direction:ltr" viewBox="0 0 192 250" role="img" aria-label="' +
    t(
      "تدريج السحاحة المكبّر بالملليلتر",
      "Échelle agrandie en mL",
      "Enlarged scale in mL",
    ) +
    '" xmlns="http://www.w3.org/2000/svg">' +
    '<defs><linearGradient id="gl"><stop stop-color="#89a7af"/><stop offset=".04" stop-color="#ecf8fa"/><stop offset=".12" stop-color="#c4dcdf"/><stop offset=".27" stop-color="#ffffff"/><stop offset=".76" stop-color="#fff"/><stop offset=".94" stop-color="#b4d4db"/><stop offset="1" stop-color="#6f98ab"/></linearGradient>' +
    '<linearGradient id="aq"><stop stop-color="#4996ac"/><stop offset=".13" stop-color="#b5e9f2"/><stop offset=".5" stop-color="#e6fbff"/><stop offset=".87" stop-color="#a2ddec"/><stop offset="1" stop-color="#4488a1"/></linearGradient></defs>' +
    '<rect width="192" height="250" rx="9" fill="#eff6f6"/><path fill="url(#gl)" d="M33 0H149V250H33z"/>' +
    '<path fill="url(#aq)" d="M40 ' +
    (y - 15) +
    " Q91 " +
    (y + 15) +
    " 142 " +
    (y - 15) +
    ' V250H40Z"/>' +
    '<path fill="none" stroke="#103947" stroke-width="2.2" d="M40 ' +
    (y - 15) +
    " Q91 " +
    (y + 15) +
    " 142 " +
    (y - 15) +
    '"/>' +
    '<path fill="none" stroke="#46899a" stroke-width=".9" d="M40 ' +
    (y - 15) +
    " Q91 " +
    (y + 5) +
    " 142 " +
    (y - 15) +
    '"/>' +
    '<path stroke="#fff" stroke-opacity=".66" stroke-width="3.3" d="M49 0V250 M134 0V250"/>' +
    '<g font-family="Arial,sans-serif" fill="#163747">' +
    ticks.join("") +
    '</g><text x="9" y="19" font-family="Arial" font-weight="bold" fill="#43616b" font-size="12">mL</text><path d="M17 30v27m-4-5 4 5 4-5" fill="none" stroke="#43616b" stroke-width="1.5"/></svg>'
  );
}
const signed = (v) => (v > 0 ? "+" : "") + Number(v).toFixed(2);
export function readingNote(m, t) {
  const a = m.optics;
  if (!a) return "";
  return (
    '<div class="readingNote ' +
    (a.ok ? "valid" : "check") +
    '"><strong>' +
    t("مراجعة القراءة", "Relecture", "Reading review") +
    " · " +
    b("mL") +
    "</strong>" +
    "<table><thead><tr><th></th><th>" +
    t("إدخالك", "Saisie", "Yours") +
    "</th><th>" +
    t("التدريج", "Échelle", "Scale") +
    "</th><th>" +
    t("الفرق", "Écart", "Error") +
    "</th></tr></thead><tbody>" +
    [
      [
        t("البداية", "Début", "Start"),
        m.initial,
        a.referenceStart,
        a.initialError,
      ],
      [t("النهاية", "Fin", "End"), m.final, a.referenceEnd, a.finalError],
      [
        "ΔV",
        delivered(m),
        Number(a.referenceEnd) - Number(a.referenceStart),
        a.differenceError,
      ],
    ]
      .map(
        ([name, v, ref, err]) =>
          "<tr><td>" +
          name +
          "</td><td>" +
          b(Number(v).toFixed(2)) +
          "</td><td>" +
          b(Number(ref).toFixed(2)) +
          "</td><td>" +
          b(signed(err)) +
          "</td></tr>",
      )
      .join("") +
    "</tbody></table>" +
    (!a.aligned
      ? small(t("مستوى النظر غير محاذٍ.", "Œil non aligné.", "Eye misaligned."))
      : "") +
    small(
      a.accurate
        ? t(
            "ضمن حدّ التمرين ±0.02 مل.",
            "Dans la tolérance de ±0,02 mL.",
            "Within the ±0.02 mL limit.",
          )
        : t(
            "تجاوز حد التمرين ±0.02 مل. افحص القراءتين ولو صحّ الفرق.",
            "Écart > 0,02 mL. Contrôler les deux lectures.",
            "Outside ±0.02 mL. Check both readings even if errors cancel.",
          ),
    ) +
    "</div>"
  );
}
export function instrument(s, t) {
  const l = s.lab,
    f = l.flask,
    z = f.optical;
  if (!z)
    return (
      '<aside class="scope standby"><span>V₁</span><strong>' +
      t("اختر جزءًا للبدء", "Choisir une prise", "Select an aliquot") +
      "</strong><p>" +
      t(
        "بعد الاختيار، اقرأ أسفل الهلال قبل أي إضافة للمعايِر. سجّل القراءة النهائية عند التوقف.",
        "Lire le bas du ménisque avant et après le dosage.",
        "Read the bottom of the meniscus before and after dosing.",
      ) +
      "</p><span>V₂ − V₁</span></aside>"
    );
  if (f.recorded) {
    const m = l.results.at(-1);
    return (
      '<aside class="scope">' +
      readingNote(m, t) +
      (m.calculated === undefined
        ? ""
        : field(
            t("حسابي", "Mon calcul", "Mine"),
            b(m.calculated.toFixed(2) + " mL ✓"),
          )) +
      "<p>" +
      field("TH", b(m.result.toFixed(2) + " mg/L")) +
      "</p>" +
      btn("journal", t("فتح السجل", "Journal", "Log"), "soft") +
      "</aside>"
    );
  }
  const eye = l.eye,
    first = z.first == null;
  const name = first
    ? t("قراءة البداية", "Lecture initiale", "Initial reading")
    : t("قراءة النهاية", "Lecture finale", "Final reading");
  return (
    '<aside class="scope"><div class="scopeTitle">' +
    name +
    " " +
    b(first ? "V₁" : "V₂") +
    "</div>" +
    lens(scaleLevel(f), eye, t) +
    '<div class="aim"><button type="button" aria-label="' +
    t("رفع النظر", "Monter", "Raise") +
    '" data-act="op:aim:' +
    Math.min(2, eye + 1) +
    '" ' +
    (eye === 2 ? "disabled" : "") +
    ">↑</button>" +
    btn(
      "op:aim:0",
      eye === 0
        ? t("محاذٍ", "Aligné", "Level")
        : eye > 0
          ? t("أعلى", "Au-dessus", "Above")
          : t("أسفل", "En dessous", "Below"),
      eye ? "" : "active",
    ) +
    '<button type="button" aria-label="' +
    t("خفض النظر", "Baisser", "Lower") +
    '" data-act="op:aim:' +
    Math.max(-2, eye - 1) +
    '" ' +
    (eye === -2 ? "disabled" : "") +
    ">↓</button></div>" +
    small(
      t(
        "حاذِ النظر مع أسفل الهلال. كل تدريجة 0.1 مل. قدّر إلى 0.01 مل.",
        "Œil au bas du ménisque. Pas de 0,1 mL. Estimer à 0,01 mL.",
        "Align eye with the bottom. Marks every 0.1 mL. Estimate to 0.01 mL.",
      ),
    ) +
    (first ? "" : field("V₁", b(z.first.toFixed(2) + " mL"))) +
    '<label for="scaleInput">' +
    name +
    " · " +
    b("mL") +
    '</label><input id="scaleInput" dir="ltr" inputmode="decimal" autocomplete="off" placeholder="0.00" maxlength="6">' +
    (first
      ? ""
      : '<label for="volumeInput">' +
        t(
          "حسابي للفرق (اختياري)",
          "Mon calcul (facultatif)",
          "My difference (optional)",
        ) +
        '</label><input id="volumeInput" dir="ltr" inputmode="decimal" autocomplete="off" placeholder="V₂ − V₁ · mL" maxlength="6">') +
    btn(
      first ? "op:initial" : "op:measure",
      first
        ? t("تثبيت البداية", "Valider le départ", "Set start")
        : t("تسجيل القياس", "Mesurer", "Record result"),
      "primary",
    ) +
    "</aside>"
  );
}
