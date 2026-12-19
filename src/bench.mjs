// The physical bench has one ID. Each learning activity owns its inputs and evidence.
import { dilute, rounded, record } from "./model.mjs";
import {
  badge,
  button as btn,
  b,
  card,
  field,
  flex,
  h,
  note,
  small,
} from "./ui.mjs";
export const methods = {
  "TH-01": ["صلابة الماء", "Dureté", "Hardness"],
  "DIL-01": ["التخفيف", "Dilution", "Dilution"],
  "VOL-01": ["معايرة 1∶1", "Titrage 1∶1", "1∶1 titration"],
};
export const tabs = (local, active, extra = "") =>
  '<div class="methods">' +
  Object.entries(methods)
    .map(([id, tr]) =>
      btn("method:" + id, local(tr), active === id ? "primary" : ""),
    )
    .join("") +
  extra +
  "</div>";
// Separate virtual exercises. All volume inputs in mL, concentration in mg/L or mmol/L.
export function solve(id, values) {
  if (
    !Array.isArray(values) ||
    values.length !== 4 ||
    !values.every((x) => Number.isFinite(x) && x >= 0 && x <= 100000)
  )
    throw RangeError("values");
  const [c, a, x, y] = values;
  if (!c || !a) throw RangeError("values");
  if (id === "DIL-01" && x > a) {
    const expected = rounded(dilute(c, a, x - a), 4);
    return {
      expected,
      entered: y,
      unit: "mg/L",
      correct: Math.abs(expected - y) <= 0.00500001,
      volume: x,
      added: rounded(x - a),
      factor: rounded(x / a),
    };
  }
  if (id === "VOL-01" && x < y && y <= 50)
    return {
      expected: rounded((c * (y - x)) / a, 4),
      unit: "mmol/L",
      delivered: rounded(y - x),
    };
  throw RangeError("range");
}
export function exercise(s, id, values) {
  const result = solve(id, values);
  record(s, "exercise", id, { bench: "CHM-B01", inputs: values }, result);
  return result;
}
export function practice(id, lang, values, result) {
  const dil = id === "DIL-01";
  const names = dil
    ? [
        lang("تركيز الأصل", "Concentration initiale", "Stock concentration") +
          " · mg/L",
        lang("الحجم المنقول", "Volume prélevé", "Transferred") + " · mL",
        lang("الحجم النهائي", "Volume final", "Final volume") + " · mL",
        lang("توقّع التركيز", "Votre prévision", "Your prediction") + " · mg/L",
      ]
    : [
        lang("تركيز المعايِر", "Titrant", "Titrant") + " · mmol/L",
        lang("حجم الجزء المقاس", "Prise d’essai", "Aliquot") + " · mL",
        lang("قراءة البداية", "Lecture initiale", "Initial reading") + " · mL",
        lang("قراءة النهاية", "Lecture finale", "Final reading") + " · mL",
      ];
  const fields = names
    .map(
      (name, i) =>
        "<label>" +
        name +
        '<input dir="ltr" id="v' +
        i +
        '" type="number" step="any" required min="0" max="' +
        (!dil && i >= 2 ? 50 : 100000) +
        '" value="' +
        (values[i] ?? "") +
        '"></label>',
    )
    .join("");
  let output = "";
  if (result) {
    const report = dil
      ? field(
          lang("الحجم المضاف", "Volume ajouté", "Added volume"),
          b(result.added + " mL"),
        ) +
        field(
          lang("معامل التخفيف", "Facteur", "Dilution factor"),
          b(result.factor + " ×"),
        )
      : field(
          lang("الحجم المصروف", "Volume versé", "Delivered volume"),
          b(result.delivered + " mL"),
        );
    output = card(
      report +
        field(
          lang("التركيز المحسوب", "Concentration", "Concentration"),
          b(result.expected + " " + result.unit),
        ) +
        (dil
          ? note(
              result.correct
                ? lang(
                    "توقّع صحيح ضمن هامش التقريب.",
                    "Prévision correcte.",
                    "Correct within rounding tolerance.",
                  )
                : lang(
                    "راجع الفرق بين الحجم النهائي والحجم المضاف.",
                    "Distinguer volume final et volume ajouté.",
                    "Distinguish final and added volumes.",
                  ),
              result.correct ? "" : "warn",
            )
          : ""),
    );
  }
  return (
    badge(id) +
    " " +
    badge("CHM-B01") +
    h(
      dil
        ? lang("تخفيف محلول افتراضي", "Dilution idéale", "Ideal dilution")
        : lang(
            "تعيين تركيز مجهول",
            "Concentration inconnue",
            "Unknown concentration",
          ),
    ) +
    note(
      dil
        ? lang(
            "افترض جمع الحجوم وتوقّع التركيز النهائي إلى منزلتين عشريتين.",
            "Volumes additifs. Prévoir la concentration à deux décimales.",
            "Assume additive volumes. Predict concentration to two decimals.",
          )
        : lang(
            "تفاعل افتراضي بنسبة مولية 1∶1. أدخل قراءتي سحاحة سعتها 50 مل عند البداية والتكافؤ.",
            "Réaction idéale 1∶1. Saisir les lectures initiale et à l’équivalence sur 50 mL.",
            "Ideal 1∶1 reaction. Enter initial and equivalence readings on a 50 mL burette.",
          ),
    ) +
    '<div class="fields">' +
    fields +
    "</div>" +
    flex(
      btn(
        "calculate",
        lang("احسب وسجّل", "Calculer et noter", "Calculate and log"),
        "primary",
      ),
      btn("clearPractice", lang("إعادة", "Réinitialiser", "Reset")),
    ) +
    '<section id="calculation">' +
    output +
    "</section>" +
    card(b(dil ? "C₂ = C₁ × V₁ / V₂" : "Cₓ = Cₜ × (V₂ − V₁) / Vₓ")) +
    small(
      lang(
        "تمرين حسابي مستقل. تبقى عينة الصلابة وتجهيزاتها وحالة الدورق محفوظة.",
        "Exercice indépendant. État du titrage TH conservé.",
        "Independent calculation. The hardness run is preserved.",
      ),
    )
  );
}
export const example = (id) =>
  id === "DIL-01" ? [120, 25, 100, null] : [10, 25, 1.25, 13.75];
