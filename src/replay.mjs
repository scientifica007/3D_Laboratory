import { learningView, eventPH } from "./learningview.mjs";
import { readingNote } from "./burette.mjs";
import { delivered } from "./meter.mjs";
import {
  observed,
  atDecision,
  sequence,
  summarize,
  validateActivity,
} from "./audit.mjs";
import { esc, b, field, planSvg, rules } from "./ui.mjs";
import { zones } from "./plan.mjs";
const names = {
  potentiometry: ["قياس الأسّ الهيدروجيني", "Potentiométrie", "pH measurement"],
  meter: ["نمط قراءة السحاحة", "Mode de lecture", "Reading mode"],
  linkRecord: ["مطابقة الوثائق", "Vérification du dossier", "Record check"],
  initial: ["قراءة البداية", "Lecture initiale", "Initial reading"],
  aim: ["ضبط مستوى النظر", "Hauteur de l’œil", "Eye position"],
  valve: ["خطوة الصنبور", "Pas du robinet", "Valve increment"],
  start: ["بدء الجلسة", "Début", "Session start"],
  help: ["فتح الدليل", "Guide", "Guide"],
  replace: [
    "استبدال السحاحة",
    "Remplacement de burette",
    "Burette replacement",
  ],
  upgrade: ["ترقية الجلسة", "Migration", "Session upgrade"],
  resume: ["استئناف", "Reprise", "Resumed"],
  relocate: ["تعديل موضع الوقوف", "Repositionnement", "Relocated"],
  walk: ["عبور", "Passage", "Crossing"],
  open: ["فتح", "Ouverture", "Open"],
  close: ["إغلاق", "Fermeture", "Close"],
  travel: ["انتقال مباشر", "Déplacement direct", "Jump"],
  dose: ["إضافة المعايِر", "Ajout", "Dose"],
  measure: ["تسجيل قراءة", "Mesure", "Measurement"],
  control: ["أخذ جزء للضبط", "Contrôle", "Control aliquot"],
  sample: ["أخذ جزء للعينة", "Échantillon", "Sample aliquot"],
  empty: ["تفريغ الدورق", "Vidange", "Empty flask"],
  exercise: ["تمرين حسابي", "Exercice", "Exercise"],
  proximity: ["الأجسام القريبة", "Proximité", "Proximity"],
  inspect: ["فحص الهوية", "Identité", "Identity check"],
  decision: ["اتخاذ القرار", "Décision", "Decision"],
  protection: ["الحماية", "Protection", "PPE"],
  denied: ["محاولة لم تُنفّذ", "Action refusée", "Attempt blocked"],
  ui: ["تفصيل التفاعل", "Interaction", "Interaction"],
  intake: ["استلام العينة", "Réception", "Intake"],
  dispatch: ["إرسال العينة", "Transfert", "Dispatch"],
  indicator: ["إضافة المشعر", "Indicateur", "Indicator"],
  buffer: ["إضافة المنظّم", "Tampon", "Buffer"],
  water: ["إضافة الماء", "Eau", "Water"],
  mix: ["تحريك", "Agitation", "Mix"],
  select: ["اختيار نشاط", "Activité", "Activity"],
  observation: ["ملاحظة", "Observation", "Observation"],
  take: ["إمساك", "Prise", "Take"],
  place: ["وضع", "Dépôt", "Place"],
  lighting: ["الإضاءة", "Éclairage", "Lighting"],
  identify: ["تعريف تجهيز", "Appareil", "Identify"],
};
export function refusalMessages(lang) {
  const map = {
    volumeError: lang(
      "راجع فرق الحجم. اطرح البداية من النهاية إلى منزلتين، أو اترك خانة الفرق فارغة للحساب الآلي.",
      "Vérifier le volume. Fin moins début, ou laisser vide pour le calcul automatique.",
      "Check volume. Subtract start from end, or leave blank for auto.",
    ),
    startMissing: lang(
      "ثبّت قراءة البداية قبل الصب.",
      "Valider la lecture initiale avant le dosage.",
      "Record the initial reading before dosing.",
    ),
    scale: lang(
      "أدخل قراءة من 0 إلى 50 مل بمنزلتين عشريتين كحد أقصى. يجب أن تتجاوز النهاية البداية.",
      "Saisir 0 à 50 mL (deux décimales max). Fin supérieure au départ.",
      "Enter 0–50 mL with up to two decimals. End must exceed start.",
    ),
    needSample: lang(
      "انقل العينة إلى طاولة CHM أولًا.",
      "Déposer le flacon sur CHM.",
      "Place sample at CHM first.",
    ),
    needAliquot: lang(
      "اختر جزءًا من العينة أو الضبط.",
      "Choisir un prélèvement.",
      "Select a sample or control aliquot.",
    ),
    clearFirst: lang(
      "أفرغ الدورق قبل بدء تجربة جديدة.",
      "Vider avant tout nouvel essai.",
      "Empty the flask before a new trial.",
    ),
    empty: lang("الدورق فارغ.", "Fiole vide.", "Flask empty."),
    stock: lang(
      "الكمية المتبقية غير كافية.",
      "Stock insuffisant.",
      "Insufficient stock.",
    ),
    range: lang(
      "تجاوزت سعة السحاحة.",
      "Capacité dépassée.",
      "Burette capacity exceeded.",
    ),
    zero: lang(
      "لم يُضف المعايِر بعد.",
      "Aucun titrant ajouté.",
      "No titrant added yet.",
    ),
    done: lang("تمت الإضافة مسبقًا.", "Déjà ajouté.", "Already added."),
    noSpare: lang(
      "لا تتوفر سحاحة بديلة أخرى.",
      "Aucune autre burette.",
      "No further spare.",
    ),
    noSlot: lang(
      "لا يوجد موضع شاغر.",
      "Place indisponible.",
      "No slot available.",
    ),
    unavailable: lang(
      "اليد أو الموضع مشغول أو الحاوية مغلقة.",
      "Main ou emplacement indisponible.",
      "Hand or slot unavailable.",
    ),
    threshold: lang(
      "الوقوف عند العتبة يمنع غلق الباب.",
      "Seuil occupé.",
      "Doorway occupied.",
    ),
    field: lang(
      "قيمة غير صالحة في أحد الحقول.",
      "Valeur de champ invalide.",
      "Invalid field value.",
    ),
    reported: lang(
      "القيمة المنقولة غير صالحة.",
      "Valeur transcrite invalide.",
      "Invalid reported value.",
    ),
    values: lang(
      "راجع القيم وترتيب الحجمين أو القراءتين.",
      "Vérifier les valeurs et leur ordre.",
      "Check values and their order.",
    ),
  };
  return map;
}
const palette = {
  red: "#c42c54",
  blue: "#2065de",
  purple: "#9157cb",
  uncertain: "#ab7953",
  clear: "#238693",
};
function elapsed(a, z) {
  const sec = Math.max(0, Math.round((Date.parse(z) - Date.parse(a)) / 1000));
  return [Math.floor(sec / 60), sec % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}
export function decisionEvidence(d, events, lang) {
  const q = atDecision(events, d);
  const row = (a, b) =>
    '<div class="case-row"><span>' +
    a +
    "</span><bdi>" +
    esc(b) +
    "</bdi></div>";
  return (
    '<div class="proof">' +
    row(
      lang("ضبط مسجّل", "Contrôle mesuré", "Recorded QC"),
      q.qc ? "E" + q.qc : "—",
    ) +
    row(
      lang(
        "قراءات العينة على السحاحة",
        "Essais sur cette burette",
        "Sample readings on rig",
      ),
      q.samples.length,
    ) +
    row(
      lang(
        "القراءات بعد آخر قياس ضبط",
        "Essais après contrôle",
        "Readings after last QC",
      ),
      q.afterQC,
    ) +
    (q.discarded
      ? row(
          lang(
            "ضبط أُفرغ دون قياس",
            "Contrôle vidé sans mesure",
            "Control discarded unmeasured",
          ),
          (q.discardedStart ? "E" + q.discardedStart + " → " : "") +
            "E" +
            q.discarded,
        )
      : "") +
    "</div>"
  );
}
function mapAt(rows, index, n) {
  const current = rows[index],
    p = current.pose;
  if (!p) return "";
  const svg = planSvg(p, n, [], false);
  const co = ([x, z]) => [
    Math.max(9, Math.min(693, x * 10 + 310)),
    Math.max(8, Math.min(537, z * 10 + 235)),
  ];
  let points = [],
    marks = [];
  for (let j = index; j >= 0 && points.length < 60; j--) {
    const r = rows[j];
    if (r.pose) {
      const xy = co(r.pose).join(",");
      if (points.at(-1) !== xy) points.push(xy);
    }
    if (["travel", "relocate", "resume"].includes(r.type)) break;
  }
  const [x, y] = co(p);
  for (const xy of points.slice(1))
    marks.push(
      '<circle cx="' +
        xy.split(",")[0] +
        '" cy="' +
        xy.split(",")[1] +
        '" r="3.5" fill="#288d85" opacity=".54"/>',
    );
  return svg.replace(
    "</svg>",
    marks.join("") +
      '<g transform="translate(' +
      x +
      " " +
      y +
      ") rotate(" +
      (-p[2] * 180) / Math.PI +
      ')"><circle r="11" fill="#003847" stroke="white" stroke-width="2"/><path d="M0 -8 L6 6 L0 3 L-6 6Z" fill="#73f3d0"/></g></svg>',
  );
}
export function mountReplay(host, source, n = 0, external = false) {
  const d = validateActivity(source),
    all = sequence(d),
    sum = summarize(d.events, d.decisions);
  const lang = (a, f, e) => [a, f, e][n] || a;
  const L = (o) => (Array.isArray(o) ? o[n] : "");
  const details = {
    target: ["هدف التفاعل", "Cible", "Interaction target"],
    view: ["عرض لوحة", "Ouverture", "Panel opened"],
    leave: ["إغلاق لوحة", "Fermeture", "Panel closed"],
    walk: ["حركة", "Déplacement", "Movement"],
    turn: ["دوران", "Rotation", "Turn"],
    barrier: ["حركة معاقة", "Mouvement bloqué", "Movement blocked"],
    look: ["تغيير اتجاه النظر", "Orientation", "View rotation"],
    jump: ["طلب انتقال", "Saut demandé", "Travel requested"],
    option: ["تغيير خيار", "Option", "Option"],
    layer: ["طبقة الخريطة", "Calque", "Map layer"],
    print: ["طلب طباعة", "Impression demandée", "Print requested"],
    export: ["طلب تصدير", "Export demandé", "Export requested"],
    hold: ["بدء الضغط المستمر", "Appui maintenu", "Hold started"],
    release: ["توقف الإضافة", "Fin d’appui", "Hold ended"],
    visibility: ["ظهور الصفحة", "Visibilité", "Page visibility"],
    unfocused: ["مغادرة النافذة", "Perte du focus", "Window unfocused"],
    return: ["عودة إلى النافذة", "Retour", "Window focused"],
  };
  const title = (r) =>
    (r.seq && L(details[r.target])) || L(names[r.type]) || r.type;
  const id = (r) => (r.seq ? "T" + r.seq : "E" + r.id);
  const tab = (k, label) => '<option value="' + k + '">' + label + "</option>";
  const kpi = (v, caption) =>
    "<div><bdi>" + esc(v) + "</bdi><span>" + caption + "</span></div>";
  const move = (a, l) =>
    '<button type="button" data-step="' + a + '">' + l + "</button>";
  const label = lang("الخط الزمني", "Chronologie", "Timeline");
  const info = external
    ? lang("ملف للقراءة فقط", "Fichier en lecture seule", "Read-only file")
    : lang("الجلسة الحالية", "Session en cours", "Current session");
  const refused = new Set(sum.attempts.map((a) => a.id));
  const doses = d.events.filter((e) => e.type === "dose");
  const counts = [...new Set(doses.map((e) => e.after.amount))]
    .filter((v) => typeof v === "number")
    .map((v) => b(sum.doses[v] + " × " + v + " mL"))
    .join(" · ");
  const q = lang("تقييم", "Évaluation", "Review");
  const batch = lang("مجموعة الإضافات", "Série des ajouts", "Dose sequence");
  host.innerHTML =
    '<div class="rp-top"><strong>' +
    info +
    "  " +
    b("v" + d.version) +
    '</strong><label class="rp-load">' +
    lang(
      "قراءة ملف نشاط أو نسخة احتياطية",
      "Ouvrir activité ou sauvegarde",
      "Open activity or backup",
    ) +
    '<input type="file" accept=".json" data-read></label></div><div class="rp-error" role="alert"></div>' +
    '<div class="rp-kpis">' +
    kpi(
      elapsed(sum.first, sum.last),
      lang("المدة بين أول وآخر حدث", "Durée écoulée", "Elapsed span"),
    ) +
    kpi(sum.events, lang("أحداث", "Événements", "Events")) +
    kpi(doses.length, lang("إضافات", "Ajouts", "Doses")) +
    kpi(
      (sum.tally.measure || 0) + sum.ph.samples.length,
      lang("قراءات", "Mesures", "Readings"),
    ) +
    kpi(
      ["0.3.0", "0.4.0", "0.5.0", "0.6.0"].includes(d.version)
        ? sum.attempts.length
        : "—",
      lang(
        "محاولات مرفوضة مسجّلة",
        "Refus enregistrés",
        "Blocked attempts logged",
      ),
    ) +
    "</div>" +
    learningView(sum, lang) +
    '<div class="rp-tools"><strong>' +
    label +
    '</strong><select aria-label="' +
    label +
    '" data-filter>' +
    tab("all", lang("كل الوقائع", "Tout", "All entries")) +
    tab("key", lang("المحطات الأساسية", "Étapes clés", "Highlights")) +
    tab("dose", batch) +
    tab("potentiometry", "PH-01") +
    tab("review", q) +
    tab("denied", lang("المحاولات المرفوضة", "Refus", "Rejected attempts")) +
    tab(
      "ui",
      lang("التفاعل والحركة", "Interactions", "Interaction and motion"),
    ) +
    "</select><div>" +
    move("-1", lang("السابق", "Préc.", "Previous")) +
    move("0", lang("تشغيل", "Lecture", "Play")) +
    move("1", lang("التالي", "Suiv.", "Next")) +
    "</div></div>" +
    '<input type="range" data-scrub min="0" dir="ltr" step="1" aria-label="' +
    label +
    '"><div class="rp-now"></div>' +
    '<div class="rp-body"><div class="rp-focus"></div><aside class="rp-events"></aside></div>' +
    (counts
      ? '<div class="rp-batch"><strong>' +
        batch +
        "</strong> " +
        counts +
        (doses.length > 400
          ? lang(
              " · يعرض الشريط آخر 400 إضافة",
              " · 400 derniers ajouts affichés",
              " · Bar shows last 400 doses",
            )
          : "") +
        '<div class="rp-track" dir="ltr"></div></div>'
      : "") +
    '<div class="rp-bottom">' +
    lang(
      "النقاط مواضع مرصودة. زمن الجلسة يشمل الانتظار. لا تُستنتج نية المتكوّن من هذا السجل.",
      "Positions observées. La durée inclut les pauses. Aucune intention déduite.",
      "Observed positions only. Pauses are included. No intent is inferred.",
    ) +
    (d.trace && ["0.3.0", "0.4.0", "0.5.0", "0.6.0"].includes(d.version)
      ? " · " +
        b(d.trace.rows.length + " T") +
        (d.trace.dropped
          ? " · " +
            lang(
              "تفاصيل قديمة تجاوزت السعة",
              "Traces retirées",
              "Older details dropped",
            ) +
            " " +
            d.trace.dropped
          : "")
      : lang(
          " • هذا الإصدار السابق لا يوثّق كل المحاولات.",
          " • Ancienne version, tentatives incomplètes.",
          " • Earlier version, incomplete attempts.",
        )) +
    "</div>";
  const el = (q) => host.querySelector(q);
  const filter = el("[data-filter]"),
    scrub = el("[data-scrub]"),
    play = el('[data-step="0"]');
  let pool = all,
    idx = 0,
    timer = null,
    disposed = false;
  const stop = () => {
    clearInterval(timer);
    timer = null;
    play.textContent = lang("تشغيل", "Lecture", "Play");
  };
  const render = () => {
    scrub.value = idx;
    const e = pool[idx];
    el(".rp-now").innerHTML = e
      ? b(id(e) + "  ·  " + elapsed(sum.first, e.time) + "  ·  " + e.location) +
        " " +
        esc(L(zones[e.location])) +
        "  " +
        b(idx + 1 + " / " + pool.length)
      : lang("لا توجد أحداث مطابقة", "Aucun événement", "No matching entries");
    el(".rp-events").innerHTML = "";
    el(".rp-focus").innerHTML = "";
    if (!e) return;
    const st = Math.max(0, Math.min(pool.length - 7, idx - 3));
    el(".rp-events").innerHTML = pool
      .slice(st, st + 7)
      .map(
        (r, i) =>
          '<button type="button" data-index="' +
          (st + i) +
          '" class="' +
          (st + i === idx ? "selected" : "") +
          '">' +
          b(id(r)) +
          "<span>" +
          esc(title(r)) +
          "<small>" +
          esc(r.target) +
          "</small></span>" +
          b(elapsed(sum.first, r.time)) +
          "</button>",
      )
      .join("");
    const delta = e.after,
      dec = d.decisions.find((z) => z.id === e.id);
    let detail = "";
    if (e.type === "dose")
      detail =
        field(lang("الجرعة", "Ajout", "Dose"), b("+" + delta.amount + " mL")) +
        field(
          lang("القراءة", "Lecture", "Reading"),
          b(delta.flask?.reading + " mL"),
        ) +
        '<span class="rp-color" style="background:' +
        (Object.hasOwn(palette, delta.colour)
          ? palette[delta.colour]
          : "#608081") +
        '"></span>' +
        b(delta.colour);
    if (e.type === "measure")
      detail =
        field(
          b("ΔV " + delivered(delta).toFixed(2) + " mL"),
          b(delta.result + " mg/L"),
        ) + readingNote(delta, lang);
    if (e.type === "linkRecord")
      detail = field(
        b(delta.code),
        b("B" + delta.rig + " · " + (delta.match ? "✓" : "×")),
      );
    if (e.type === "measure" && delta.calculated !== undefined)
      detail += field(
        lang("حساب مستقل", "Calcul autonome", "Own calculation"),
        b(delta.calculated + " mL"),
      );
    if (e.type === "initial") detail = field("V₁", b(delta.entered + " mL"));
    if (e.type === "valve") detail = field("Δ", b(delta.step + " mL"));
    if (e.type === "meter")
      detail = delta.manual
        ? lang("يدوية", "Manuelle", "Manual")
        : lang("آلية", "Auto", "Auto");
    if (e.type === "aim")
      detail = field(lang("المستوى", "Niveau", "Level"), b(delta.eye));
    if (e.type === "potentiometry") detail = eventPH(e, lang);
    if (e.type === "exercise")
      detail =
        field(b(e.target), b(delta.expected + " " + delta.unit)) +
        (delta.entered != null
          ? field(
              lang("التوقع", "Prévision", "Prediction"),
              b(delta.entered) + (delta.correct ? " ✓" : " ×"),
            )
          : "");
    if (e.type === "empty" && e.before.flask?.recorded === false)
      detail = lang(
        "أُفرغ الوعاء قبل تسجيل قراءة.",
        "Vidange avant mesure.",
        "Vessel emptied before measurement.",
      );
    if (e.type === "denied") {
      const reasons = refusalMessages(lang);
      const key =
        delta.reason === "range" && Array.isArray(e.before.inputs)
          ? "values"
          : delta.reason;
      detail =
        field(lang("سبب الرفض", "Motif", "Reason"), b(delta.reason)) +
        (Object.hasOwn(reasons, key) ? esc(reasons[key]) : "");
    }
    if (e.type === "ui") detail = b(delta.code);
    if (dec) {
      detail =
        field(
          lang("الثقة", "Confiance", "Confidence"),
          b(dec.confidence + " %"),
        ) +
        (Number.isFinite(dec.rpd)
          ? field(
              lang("الفرق النسبي", "Écart relatif", "Relative difference"),
              b(dec.rpd.toFixed(2) + " %"),
            )
          : "") +
        decisionEvidence(dec, d.events, lang) +
        '<div class="rp-verdict">' +
        esc(L(rules[dec.verdict]) || dec.verdict) +
        "</div>";
    }
    const raw = {
      at: e.time,
      pose: e.pose,
      before: external ? e.before : observed(e.before),
      after: external ? e.after : observed(e.after),
      refs: e.refs,
    };
    el(".rp-focus").innerHTML =
      '<div class="rp-col"><div><h3>' +
      esc(title(e)) +
      " · " +
      b(e.target) +
      "</h3>" +
      detail +
      '<div class="rp-refs">' +
      e.refs
        .slice(-8)
        .map(
          (i) =>
            '<button type="button" data-eid="' + i + '">E' + i + "</button>",
        )
        .join("") +
      "</div></div><div>" +
      mapAt(all, all.indexOf(e), n) +
      "</div></div>" +
      "<details><summary>" +
      lang(
        "البيانات قبل الحدث وبعده",
        "Données avant et après",
        "Before and after",
      ) +
      '</summary><pre dir="ltr">' +
      esc(JSON.stringify(raw, null, 2)) +
      "</pre></details>";
    const bars = el(".rp-track");
    if (bars)
      bars
        .querySelectorAll("button")
        .forEach((a) =>
          a.classList.toggle("current", a.dataset.eid === String(e.id)),
        );
  };
  if (doses.length)
    el(".rp-track").innerHTML = doses
      .slice(-400)
      .map(
        (e) =>
          '<button type="button" title="E' +
          e.id +
          " · " +
          esc(e.after.amount) +
          ' mL" data-eid="' +
          e.id +
          '" style="background:' +
          (Object.hasOwn(palette, e.after.colour)
            ? palette[e.after.colour]
            : "#63888a") +
          '"></button>',
      )
      .join("");
  const set = (arr, index) => {
    pool = arr;
    idx = Math.max(0, index);
    scrub.max = Math.max(0, arr.length - 1);
    scrub.disabled = !arr.length;
    render();
  };
  const onChange = async (ev) => {
    stop();
    if (ev.target === filter) {
      const f = filter.value;
      set(
        all.filter(
          (r) =>
            f === "all" ||
            (f === "key"
              ? !["dose", "ui"].includes(r.type)
              : f === "review"
                ? [
                    "decision",
                    "potentiometry",
                    "measure",
                    "initial",
                    "exercise",
                    "control",
                    "empty",
                  ].includes(r.type)
                : f === "denied"
                  ? !r.seq && refused.has(r.id)
                  : r.type === f),
        ),
        0,
      );
    }
    if (ev.target.matches("[data-read]") && ev.target.files[0]) {
      try {
        const f = ev.target.files[0];
        if (f.size > 12000000) throw Error("size");
        const input = validateActivity(JSON.parse(await f.text()));
        if (disposed) return;
        host.disposeReplay();
        mountReplay(host, input, n, true);
      } catch {
        if (!disposed) {
          el(".rp-error").textContent = lang(
            "تعذرت قراءة الملف. اختر activity أو backup صالحًا. لم تتغير الجلسة.",
            "Fichier incompatible. Session inchangée.",
            "Incompatible file. Live session unchanged.",
          );
          ev.target.value = "";
        }
      }
    }
  };
  const input = () => {
    stop();
    idx = Number(scrub.value);
    render();
  };
  const click = (ev) => {
    const a = ev.target.closest("button");
    if (!a || (!pool.length && !a.dataset.eid)) return;
    const k = a.dataset;
    if (k.step === "0") {
      if (timer) return stop();
      if (idx === pool.length - 1) idx = 0;
      play.textContent = lang("إيقاف", "Pause", "Pause");
      timer = setInterval(() => {
        if (!host.isConnected || document.hidden || idx >= pool.length - 1)
          return stop();
        idx++;
        render();
      }, 560);
      render();
      return;
    }
    stop();
    if (k.eid) {
      filter.value = "all";
      const expanded = a.closest(".learning");
      if (expanded) expanded.open = false;
      return set(
        all,
        all.findIndex((r) => r.id === Number(k.eid)),
      );
    }
    if (k.index !== undefined) idx = +k.index;
    if (k.step)
      idx = Math.max(0, Math.min(pool.length - 1, idx + Number(k.step)));
    render();
  };
  host.addEventListener("change", onChange);
  host.addEventListener("click", click);
  scrub.addEventListener("input", input);
  host.disposeReplay = () => {
    stop();
    disposed = true;
    host.removeEventListener("change", onChange);
    host.removeEventListener("click", click);
    scrub.removeEventListener("input", input);
  };
  const lastDecision = Math.max(
    d.decisions.at(-1)?.id || 0,
    d.events.findLast((e) => e.type === "potentiometry" && e.after.choice)
      ?.id || 0,
  );
  set(
    all,
    lastDecision ? all.findIndex((e) => e.id === lastDecision) : all.length - 1,
  );
}
