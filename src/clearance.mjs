// Scenario T06 is a documentary exercise. No certificate is issued by this model.
import { b, button as btn, field, card, h, small, flex } from "./ui.mjs";
export const cards = [
  { id: "EQ-314", asset: 3 },
  { id: "EQ-208", asset: 2 },
];
export function clearance(s) {
  if (s.scenario !== "T06") return { needed: false, ok: true, id: 0 };
  const rig = s.lab.rig;
  const proof = s.events.find(
    (e) => e.type === "linkRecord" && e.after.rig === rig && e.after.match,
  );
  return { needed: true, ok: !!proof, id: proof?.id || 0 };
}
export function checkRecord(s, code) {
  if (!clearance(s).needed || clearance(s).ok) throw Error("done");
  if (s.lab.flask.kind) throw Error("clearFirst");
  const report = cards.find((a) => a.id === code);
  if (!report) throw Error("record");
  return {
    code,
    asset: report.asset,
    rig: s.lab.rig,
    match: report.asset === s.lab.rig,
  };
}
export function validRecords(s) {
  let rig = 1,
    proof = 0,
    occupied = false;
  for (const e of s.events) {
    if (e.type === "sample" || e.type === "control") occupied = true;
    if (e.type === "empty") occupied = false;
    if (e.type === "replace") {
      if (occupied || rig !== 1 || e.before.rig !== 1 || e.after.rig !== 2)
        return false;
      rig = 2;
    }
    if (e.type !== "linkRecord") continue;
    const r = cards.find((c) => c.id === e.after.code);
    if (
      s.scenario !== "T06" ||
      occupied ||
      proof ||
      !r ||
      e.after.rig !== rig ||
      e.after.asset !== r.asset ||
      e.after.match !== (rig === r.asset)
    )
      return false;
    if (e.after.match) proof = e.id;
  }
  return rig === s.lab.rig;
}
export function clearanceView(s, t) {
  const status = clearance(s);
  if (!status.needed) return "";
  const title = t(
    "ملف أهلية السحاحة",
    "Dossier de la burette",
    "Burette records",
  );
  if (status.ok)
    return (
      '<div class="fileOk">✓ ' +
      title +
      " · " +
      b("B2  /  EQ-208  ·  E" + status.id) +
      "</div>"
    );
  return (
    '<div class="fileAlert">' +
    field(title, b("B" + s.lab.rig)) +
    small(
      t(
        "لا وثيقة مرتبطة بالجهاز الحالي. تحقّق من المعرّف قبل الضبط.",
        "Vérifier l’identifiant avant le contrôle.",
        "Check the instrument ID before QC.",
      ),
    ) +
    flex(
      btn(
        "documents",
        t("فحص الوثائق", "Consulter", "Inspect records"),
        "primary",
        "journal",
      ),
      s.lab.rig === 1
        ? btn("op:replace", t("استبدال السحاحة", "Remplacer", "Replace"))
        : "",
    ) +
    "</div>"
  );
}
export function recordsView(s, t) {
  const last = s.events.filter((e) => e.type === "linkRecord").at(-1);
  return (
    field(
      t("السحاحة المركّبة", "Burette en place", "Installed burette"),
      b("B" + s.lab.rig),
    ) +
    "<p>" +
    t(
      "وثيقتان افتراضيتان ساريتان. قارن رمز الأصل قبل الربط. يتطلب هذا التمرين وثيقة مطابقة ثم ضبطًا جديدًا على الجهاز نفسه.",
      "Deux fiches fictives en cours de validité. Vérifier la référence, puis refaire le contrôle sur le même appareil.",
      "Two current simulated records. Match the asset ID, then perform fresh QC on that instrument.",
    ) +
    "</p>" +
    (last
      ? '<div class="note ' +
        (last.after.match ? "ok" : "warn") +
        '">' +
        b("E" + last.id + " · " + last.after.code + " / B" + last.after.rig) +
        " · " +
        (last.after.match
          ? t(
              "تطابق. ابدأ بضبط جديد.",
              "Fiche liée. Refaire le contrôle.",
              "Linked. Run fresh QC.",
            )
          : t(
              "معرّف مختلف. لم تُربط الوثيقة.",
              "Référence différente. Aucun lien.",
              "Different asset. Record not linked.",
            )) +
        "</div>"
      : "") +
    cards
      .map((c) =>
        card(
          h(b(c.id)) +
            field(t("معرّف الأصل", "Référence", "Asset ID"), b("B" + c.asset)) +
            field(t("السعة", "Capacité", "Capacity"), b("50 mL")) +
            (!clearance(s).ok
              ? btn(
                  "link:" + c.id,
                  t("ربط بالجهاز الحالي", "Associer", "Link to instrument"),
                  "soft",
                )
              : ""),
        ),
      )
      .join("") +
    flex(
      s.lab.rig === 1
        ? btn("op:replace", t("استبدال السحاحة", "Remplacer", "Replace"))
        : "",
      btn("lab", t("المنضدة", "Paillasse", "Bench"), "primary", "lab"),
    )
  );
}
