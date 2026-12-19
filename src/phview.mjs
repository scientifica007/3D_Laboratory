import { btnPHCode } from "./phwords.mjs";
import { b, button as btn, flex, field, card, small, h, esc } from "./ui.mjs";
import {
  phStatus,
  acceptance,
  isBuffer,
  expectedRange,
  reference,
  standard,
  media,
  settleMs,
  elapsedPH,
  meterAt,
  phDisposal,
} from "./ph.mjs";

function names(kind, seed, t) {
  if (kind === "sample") return t("العينة", "Échantillon", "Sample");
  if (kind === "check") return t("تحقّق", "Vérif.", "Check");
  if (isBuffer(kind))
    return (
      t("منظّم", "Tampon", "Buffer") + " " + b(reference(seed, kind).toFixed(2))
    );
  return t("القطب مرفوع", "Sonde levée", "Probe raised");
}
const fmt = (x) => (x == null ? "—" : Number(x).toFixed(2));
const tag = (value, label) =>
  "<div><small>" + label + "</small><strong>" + value + "</strong></div>";
export function refreshMeter(s, t) {
  const el = document.getElementById("phMonitor");
  if (!el) return;
  const p = s.ph;
  const ms = elapsedPH(s),
    tick = Math.floor(ms / 60);
  if (el.dataset.tick === String(tick)) return;
  el.dataset.tick = String(tick);
  const m = meterAt(p, s.seed, ms);
  const plotted = [];
  if (m)
    for (let k = 0; k <= tick; k++) {
      const v = meterAt(p, s.seed, k * 60);
      plotted.push([8 + 6 * k, 48 - 0.19 * v.mv]);
    }
  const at = plotted.at(-1);
  el.querySelector("polyline").setAttribute(
    "points",
    plotted.map((v) => v.join(",")).join(" "),
  );
  const target = el.querySelector("circle");
  target.setAttribute("r", at ? 3.7 : 0);
  if (at) {
    target.setAttribute("cx", at[0]);
    target.setAttribute("cy", at[1]);
  }
  const stable = m?.stable;
  el.dataset.status = p.cup?.recorded
    ? "locked"
    : !m
      ? "idle"
      : stable
        ? "stable"
        : "settling";
  el.querySelector(".phState").textContent = !m
    ? t("جاهز للغمر", "En attente", "Standby")
    : p.cup.recorded
      ? t("مسجّل", "Mémorisé", "Recorded")
      : stable
        ? t("مستقر", "Stable", "Stable")
        : t("يستقرّ…", "En cours…", "Settling…");
  el.querySelector(".phValue").textContent = fmt(m?.result);
  el.querySelector(".phMV").textContent = m ? m.mv.toFixed(2) + " mV" : "— mV";
}
export function resultPH(s, t) {
  const p = s.ph,
    r = p.report;
  if (!r) return "";
  return (
    '<section class="phReport ' +
    (r.issued ? "issued" : "") +
    '"><div class="row"><strong>' +
    b("PH-01") +
    " · " +
    btnPHCode(
      r.issued ? "issued" : r.choice === "hold" ? "held" : "blocked",
      t,
    ) +
    "</strong>" +
    b("E" + r.id) +
    "</div>" +
    field(
      t("متوسط القراءتين", "Moyenne", "Mean"),
      b("pH " + fmt(r.mean) + " · 25 °C"),
    ) +
    small(
      btnPHCode(r.reason, t) +
        (r.refs.length
          ? " · " + b(r.refs.map((id) => "E" + id).join("  "))
          : ""),
    ) +
    "</section>"
  );
}
export function phView(s, t, w) {
  const p = s.ph,
    c = p.cup,
    fit = p.fit,
    check = p.check,
    status = phStatus(p, s.seed, acceptance(s)),
    range = expectedRange(s.seed);
  const label = names(c?.kind, s.seed, t);
  const last = p.last;
  const warning =
    last &&
    (!last.accepted ||
      ["deviation", "range", "slope", "blocked", "heldReady"].includes(
        last.code,
      ));
  const message = last
    ? btnPHCode(last.code, t)
    : t(
        "فعّل الحماية واشطف القطب ثم اختر محلولًا.",
        "Activer les EPI, rincer et choisir une solution.",
        "Enable PPE, rinse and select a solution.",
      );
  const point = (ref) => p.points.find((v) => v.ref === ref);
  const choices = media
    .map((kind, i) => {
      const v = kind === "sample" ? "25 mL" : fmt(reference(s.seed, kind));
      const selected = c?.kind === kind,
        done = isBuffer(kind)
          ? point(Number(kind.slice(1)))
          : kind === "check"
            ? check?.valid
            : p.pair.length >= 2;
      const name =
        i < 3 ? t("منظّم", "Tampon", "Buffer") : names(kind, s.seed, t);
      return btn(
        "ph:" + kind,
        "<i></i><span>" +
          name +
          "</span><strong>" +
          b(v) +
          "</strong>" +
          (done ? "<em>✓</em>" : ""),
        "phCup " + kind + (selected ? " current" : ""),
      );
    })
    .join("");
  const meter =
    '<div id="phMonitor"><div><div class="phMeta"><bdi>PH-01　 /　 P' +
    String(p.probe).padStart(2, "0") +
    '</bdi> <span class="phState"></span></div><div dir="ltr" class="phFace"><strong class="phValue"></strong> pH</div><div dir="ltr" class="phFoot"><span class="phMV"></span> <span>25.0 °C</span></div></div><div class="phGraph"><svg viewBox="0 0 196 96" role="img" aria-label="' +
    t(
      "تغيّر الجهد خلال الاستقرار",
      "Stabilisation du potentiel",
      "Settling potential",
    ) +
    '"><path d="M8 8H188 M8 28H188 M8 48H188 M8 68H188 M8 88H188 M8 8V88 M53 8V88 M98 8V88 M143 8V88 M188 8V88" stroke="#95d8d52b" stroke-width="1"/><path d="M8 48H188" stroke="#c5eee765" stroke-dasharray="3 3"/><polyline fill="none" stroke="#86f4d3" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><circle r="0" fill="#efffeb"/></svg><div dir="ltr">mV　 /　 0 – ' +
    settleMs / 1000 +
    " s</div></div></div>";
  const calibration =
    p.points.map((q) => b(fmt(q.ref) + " · E" + q.id)).join(" / ") || "—";
  const unknowns =
    p.pair.map((v) => b(fmt(v.result) + " · E" + v.id)).join("  /  ") || "—";
  const summary =
    '<div class="phSummary">' +
    tag(calibration, t("نقطتا المعايرة", "Étalonnage", "Calibration")) +
    tag(
      fit ? b(fmt(fit.efficiency) + " %") : "—",
      t("كفاءة الميل", "Pente relative", "Relative slope"),
    ) +
    tag(
      check
        ? b(fmt(check.result) + " · E" + check.id) + (check.valid ? " ✓" : " ×")
        : "—",
      t("التحقّق", "Contrôle", "Verification"),
    ) +
    tag(unknowns, t("جزآ العينة", "Prises", "Sample portions")) +
    tag(
      b(fmt(status.spread)),
      t("الفرق المطلق", "Écart absolu", "Absolute gap"),
    ) +
    tag(b(fmt(status.mean)), t("المتوسط", "Moyenne", "Mean")) +
    "</div>";
  const enabled = p.clean && !c;
  const help = t(
    "تبدأ كل قراءة بشطف القطب ثم غمره في جزء جديد. اختر منظّمين يحيطان بالمجال المتوقع، ثم ثبّت قراءة محلول التحقّق المستقل وقراءتين من العينة. الماء المخصّص لقياس pH لا يعود إلى القارورة. شروط التمرين عند 25 °C هي ميل نسبي بين 95 و101٪، وانحراف تحقّق وفرق بين القراءتين لا يتجاوز كل منهما 0.05. إعادة التحقّق تفتح سلسلة قراءات جديدة.",
    "Rincer avant chaque immersion. Choisir deux tampons encadrant la plage prévue, puis mesurer un contrôle indépendant et deux prises. À 25 °C, critères de l’exercice : pente 95–101 %, erreur absolue et écart ≤ 0,05. Une vérification ouvre une nouvelle série.",
    "Rinse before each immersion. Use two buffers bracketing the expected range, then an independent check and two fresh sample portions. At 25 °C this exercise requires a 95–101% slope and a check error and pair difference each within 0.05. A new check starts a new series.",
  );
  return (
    '<div class="phWork"><div class="phOrder">' +
    b(s.sampleId) +
    "<span>" +
    t("المجال المتوقع", "Plage attendue", "Expected range") +
    " " +
    b("pH " + range.map(fmt).join(" – ")) +
    "</span>" +
    b(s.lab.stock.sample + " mL") +
    "</div>" +
    meter +
    '<div class="phContext"><strong>' +
    label +
    "</strong>" +
    b(
      c?.kind === "check"
        ? "QC " + fmt(standard(s.seed))
        : c?.kind === "sample"
          ? s.sampleId
          : enabled
            ? "✓"
            : "",
    ) +
    btn(
      "ppe",
      s.world.ppe ? "✓ " + w.unwear : w.wear,
      s.world.ppe ? "soft" : "",
    ) +
    "</div>" +
    '<div class="phTray">' +
    choices +
    "</div>" +
    '<div class="phKeys">' +
    btn(
      "ph:rinse",
      t("رفع وشطف", "Lever et rincer", "Lift and rinse"),
      enabled ? "soft" : "",
    ) +
    btn(
      "ph:read",
      t("تثبيت القراءة", "Enregistrer", "Record reading"),
      "primary",
    ) +
    "</div>" +
    '<div role="status" id="phMessage" class="' +
    (warning ? "caution" : "") +
    '">' +
    (last ? b("E" + last.id) + " · " : "") +
    message +
    "</div>" +
    summary +
    '<div class="phVerdict ' +
    (status.ready ? "ready" : "") +
    '">' +
    btnPHCode(status.reason, t) +
    "</div>" +
    '<div class="phKeys">' +
    btn("ph:hold", t("تعليق النتيجة", "Suspendre", "Hold result")) +
    btn(
      "ph:issue",
      t("طلب إصدار نتيجة pH", "Demander le résultat", "Request pH release"),
      "primary",
      "report",
    ) +
    "</div>" +
    resultPH(s, t) +
    '<details class="phHelp"><summary>' +
    t("بطاقة الطريقة وسجل الجهاز", "Fiche et dossier", "Method and records") +
    "</summary><p>" +
    help +
    "</p>" +
    card(
      field(
        t("مقدار الميل", "Pente", "Slope magnitude"),
        b((fit ? fit.slope.toFixed(3) : "—") + " mV/pH"),
      ) +
        field(
          t("الانحراف عن المرجع", "Erreur", "Check deviation"),
          b(fmt(check?.error)),
        ) +
        field(
          t("المسحوب من العينة", "Volume prélevé", "Sample drawn"),
          b(p.used + " mL"),
        ) +
        field(
          t("المصروف بعد الرفع", "Volume écarté", "Sample discarded"),
          b(phDisposal(p) + " mL"),
        ),
    ) +
    small(
      t(
        "حدود تعليمية. لا يصدر المحاكي حكمًا على صلاحية الماء للشرب.",
        "Critères pédagogiques, sans avis de potabilité.",
        "Training criteria only. No potability assessment.",
      ),
    ) +
    "</details>" +
    '<details id="phService" class="phHelp"><summary>' +
    t(
      "تغيير القطب وتجارب الخلل",
      "Électrode et incidents",
      "Electrode and faults",
    ) +
    "</summary>" +
    "<p>" +
    t(
      "تبدأ هذه الإجراءات سلسلة جديدة. تبقى القياسات والقرارات السابقة في السجل.",
      "Nouvelle série. Historique conservé.",
      "Starts a new series. Past readings and decisions stay in the log.",
    ) +
    "</p>" +
    flex(
      btn("ph:clear", t("إعادة المعايرة", "Réétalonner", "Recalibrate")),
      btn(
        "ph:replace",
        t("تركيب قطب سليم", "Électrode neuve", "Fit a good probe"),
      ),
    ) +
    flex(
      btn("ph:weak", t("تمرين ضعف الاستجابة", "Pente faible", "Weak response")),
      btn("ph:drift", t("تمرين الانحراف", "Dérive", "Drift exercise")),
    ) +
    "</details>" +
    flex(
      btn("station:CHM", t("المنضدة المشتركة", "Paillasse", "Shared bench")),
      btn("journal", w.journal),
      btn("intake", w.intake),
    ) +
    "</div>"
  );
}
