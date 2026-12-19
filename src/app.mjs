import { pairedReport } from "./learningview.mjs";
import { phView, refreshMeter, resultPH } from "./phview.mjs";
import { phDisposal } from "./ph.mjs";
import {
  storageKey,
  cases,
  makeCase,
  freshRound,
  readRound,
  packet,
  preflight,
  nextCase,
  remember,
  overview,
  dock,
} from "./round.mjs";
import { clearanceView, recordsView } from "./clearance.mjs";
import {
  modeBar,
  benchStatus,
  instrument,
  valveButtons,
  readingNote,
} from "./burette.mjs";
import { delivered, parseLevel } from "./meter.mjs";
import { trace, observed } from "./audit.mjs";
import { decisionEvidence, mountReplay, refusalMessages } from "./replay.mjs";
import { methods, tabs, exercise, practice, example } from "./bench.mjs";
import { createScene } from "./render.mjs";
import {
  rooms,
  viewpoints,
  reach,
  zones,
  roomAt,
  stops,
  surfaces,
  objects,
  routes,
  blocked,
  move,
} from "./plan.mjs";
import {
  toggleBarrier,
  newState,
  record,
  carry,
  inspect,
  receive,
  color,
  operate,
  operatePH,
  denied,
  decide,
  professional,
  restore,
  conserved,
  version,
  rounded,
} from "./model.mjs";
import {
  icon,
  button as btn,
  field,
  badge,
  b,
  kbd,
  flex,
  note,
  card,
  h,
  small,
  rowButton,
  list,
  esc,
  planSvg,
  rules,
} from "./ui.mjs";
const $ = (id) => document.getElementById(id),
  canvas = $("scene"),
  panel = $("panel"),
  errors = [],
  features = new Set(),
  notes = [];
const defaults = {
  lang: 0,
  speed: 2.45,
  mouse: 0.003,
  fov: 64,
  quality: 1,
  motionScale: true,
  step: false,
  static: false,
  fps: false,
  keys: {
    forward: "KeyW",
    left: "KeyA",
    back: "KeyS",
    right: "KeyD",
    use: "KeyE",
    grab: "KeyG",
  },
};
const prefs = "virtulab.settings.v1",
  key = "virtulab.session.v1";
let s = newState(),
  cfg = structuredClone(defaults),
  stored = true,
  recovered = false;
try {
  const saved = localStorage.getItem(key),
    options = JSON.parse(localStorage.getItem(prefs));
  if (options && [0, 1, 2].includes(options.lang)) cfg = { ...cfg, ...options };
  if (saved) {
    s = restore(saved);
    recovered = true;
  }
} catch {
  stored = false;
}
let g,
  near = [],
  focus = null,
  pane = "",
  method = "TH-01",
  practiceInputs = [],
  practiceResult = null,
  item = "",
  lastLocation = "",
  frameCount = 0,
  lastFPS = performance.now(),
  fps = 0,
  loadTime = null,
  frameLog = [],
  frameWindows = [],
  notifyTimer,
  look = null,
  remap = "",
  dirty = true,
  profile = 0,
  held = new Set(),
  last = 0,
  layers = [],
  lastSave = 0,
  wasMoving = false,
  lastDrag = -Infinity,
  fastView = false,
  initial,
  backupError = false;
const lang = (ar, fr, en) => [ar, fr, en][cfg.lang] || ar;
const local = (a) => a?.[cfg.lang] || "";
const codeOf = (k) => cfg.keys[k].replace("Key", "");
const where = () => roomAt(...s.world.pose);
const zone = (id) => local(zones[id]) || id;
const hand = () => local(objects[s.world.hand]);
const post = (m, bad = false) => {
  let t = $("toast");
  t.textContent = m;
  t.className = bad ? "error" : "";
  t.hidden = false;
  clearTimeout(notifyTimer);
  notifyTimer = setTimeout(() => (t.hidden = true), 3100);
};
function fail(e) {
  errors.push({
    time: new Date().toISOString(),
    message: String(e?.message || e).slice(0, 400),
  });
  console.error(e);
}
window.addEventListener("error", (e) => fail(e.error || e.message));
window.addEventListener("unhandledrejection", (e) => fail(e.reason));
function save() {
  if (home) {
    lastSave = performance.now();
    return;
  }
  if (!stored) return;
  try {
    localStorage.setItem(key, JSON.stringify(s));
    localStorage.setItem(prefs, JSON.stringify(cfg));
    lastSave = performance.now();
  } catch {
    stored = false;
    backupError = true;
    post(
      lang(
        "الحفظ المحلي متعذر. صدّر نسخة احتياطية.",
        "Sauvegarde indisponible. Exportez une copie.",
        "Save unavailable. Export a backup.",
      ),
      true,
    );
  }
}
function download(tag, data) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  a.download = "VIRTULAB-" + tag + "-v" + version + "-" + s.session + ".json";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function diagnostics() {
  const c = g.renderer.getContext(),
    mem = performance.memory;
  return {
    type: "diagnostic",
    version,
    started: initial,
    date: new Date().toISOString(),
    browser: navigator.userAgent,
    viewport: [innerWidth, innerHeight],
    screen: [screen.width, screen.height],
    pixelRatio: devicePixelRatio,
    webgl: c.getParameter(c.VERSION),
    maxTexture: c.getParameter(c.MAX_TEXTURE_SIZE),
    settings: cfg,
    loadMs: loadTime,
    frames: frameCount,
    activeFPS: frameLog.slice(-100),
    renderWindows: frameWindows.slice(-100),
    eventLink: { session: s.session, lastId: s.events.length },
    captureCounts: {
      details: s.trace?.rows.length || 0,
      dropped: s.trace?.dropped || 0,
    },
    drawCalls: g.renderer.info.render.calls,
    triangles: g.renderer.info.render.triangles,
    memory: {
      ...g.renderer.info.memory,
      heapBytes: mem?.usedJSHeapSize ?? null,
    },
    features: [...features],
    technicalEvents: s.events.map((e) => ({
      id: e.id,
      at: e.time,
      feature: e.type,
      zone: e.location,
    })),
    errors,
    notes,
    checks: {
      webgl2: !!c && !c.isContextLost(),
      rendered: g.renderer.info.render.calls > 0,
      storage: stored,
      inventory: conserved(s),
      schema: restore(JSON.stringify(s)).session === s.session,
      position: !blocked(
        s.world.pose[0],
        s.world.pose[1],
        g.walls,
        s.world.open,
      ),
      eventSequence: s.events.every((e, i) => i + 1 === e.id),
    },
  };
}
function words() {
  return {
    map: lang("الخريطة", "Plan", "Map"),
    paired: lang(
      "النتائج والقرارات",
      "Résultats et décisions",
      "Results and decisions",
    ),
    ph: lang(
      "القياس الجهدي · PH-01",
      "Potentiométrie · PH-01",
      "Potentiometry · PH-01",
    ),
    potentiometry: lang("القياس الجهدي", "Potentiométrie", "Potentiometry"),
    lab: lang("منضدة التحاليل", "Paillasse", "Analysis bench"),
    intake: lang("طلب التحليل", "Demande", "Request"),
    replay: lang("مراجعة الجلسة", "Relecture de séance", "Session review"),
    journal: lang("السجل", "Journal", "Log"),
    report: lang("التقييم", "Bilan", "Review"),
    settings: lang("الإعدادات", "Réglages", "Settings"),
    help: lang("دليل الاستخدام", "Aide", "Help"),
    items: lang("الأجسام القريبة", "À proximité", "Nearby"),
    close: lang("إغلاق", "Fermer", "Close"),
    scenario: lang("جلسة جديدة", "Nouvelle session", "New session"),
    diagnostics: lang("التشخيص التقني", "Diagnostic", "Diagnostics"),
    door: lang("باب", "Porte", "Door"),
    cabinet: lang("خزانة الزجاجيات", "Armoire", "Cabinet"),
    drawer: lang("درج الماصات", "Tiroir", "Drawer"),
    tray: lang("داخل الدرج", "Dans le tiroir", "Drawer slot"),
    shelf: lang("رف الخزانة", "Étagère", "Shelf"),
    surface: lang("سطح العمل", "Paillasse", "Bench"),
    ppe: lang("الحماية الفردية", "EPI", "PPE"),
    wear: lang("ارتداء وسائل الحماية", "Mettre les EPI", "Wear PPE"),
    unwear: lang("نزع وسائل الحماية", "Retirer les EPI", "Remove PPE"),
    take: lang("إمساك", "Prendre", "Pick up"),
    place: lang("وضع", "Poser", "Place"),
    open: lang("فتح", "Ouvrir", "Open"),
    shut: lang("غلق", "Fermer", "Close"),
    pending: lang("في الانتظار", "En attente", "Pending"),
    inspect: lang("فحص القارورة", "Vérifier le flacon", "Check bottle"),
    accept: lang("قبول وتسجيل", "Accepter", "Accept & register"),
    reject: lang("رفض العينة", "Rejeter", "Reject sample"),
    hold: lang("تعليق", "Suspendre", "Hold"),
    issue: lang("إصدار التقرير", "Émettre", "Issue report"),
    sample: lang("العينة", "Échantillon", "Sample"),
    control: lang("الضبط", "Contrôle", "Control"),
    buffer: lang("محلول منظم", "Tampon", "Buffer"),
    indicator: lang("المشعر", "Indicateur", "Indicator"),
    mix: lang("تشغيل التحريك", "Agitation", "Start stirring"),
    empty: lang("تفريغ وغسل", "Vider et rincer", "Empty & rinse"),
    measure: lang("تسجيل القراءة", "Enregistrer", "Record result"),
    replace: lang(
      "تركيب سحاحة بديلة",
      "Remplacer la burette",
      "Replace burette",
    ),
    water: lang("ماء نقي", "Eau pure", "Pure water"),
    edta: "EDTA",
    hand: lang("في اليد", "En main", "In hand"),
    locked: lang("وصول مقيّد", "Accès limité", "Restricted"),
    exit: lang("عودة آمنة", "Retour sûr", "Safe return"),
    session: lang("جلسة", "Session", "Session"),
    results: lang("القراءات", "Mesures", "Measurements"),
    backup: lang("نسخة احتياطية", "Sauvegarde", "Backup"),
    intro: lang(
      "محاكاة تعليمية • نتائج افتراضية غير معتمدة",
      "Simulation pédagogique • résultats non accrédités",
      "Training simulation • unaccredited virtual results",
    ),
    day: lang("نهار", "Jour", "Day"),
    night: lang("ليل", "Nuit", "Night"),
  };
}
const devInfo = {
  "MB-REG": ["سجل الملاحظات", "Registre d’observation", "Observation log"],
  "MB-REV": ["مراجعة الصور", "Revue d’images", "Image review"],
  ...Object.fromEntries(
    [1, 2, 3, 4].map((n) => [
      "MB-OPT" + n,
      ["مجهر تعليمي " + n, "Microscope " + n, "Microscope " + n],
    ]),
  ),
  ...Object.fromEntries(
    [1, 2, 3].map((n) => [
      "W-0" + n,
      ["حاوية W-0" + n, "Bac W-0" + n, "Bin W-0" + n],
    ]),
  ),
  "PH-01": ["مقياس الأس الهيدروجيني", "pH-mètre", "pH meter"],
  "BAL-01": ["ميزان تحليلي", "Balance analytique", "Analytical balance"],
  "BAL-S": ["ميزان الاستقبال", "Balance de réception", "Intake balance"],
  "H-01": ["خزانة شفط كيميائية", "Sorbonne chimique", "Chemical fume hood"],
  "WS-01": ["مغسلة", "Évier", "Sink"],
};
function name(t) {
  const w = words(),
    id = t.id;
  if (t.type === "door") return w.door + " · " + zone(t.room.split("-")[0]);
  if (t.type === "item") return local(objects[id]);
  if (t.type === "info") return local(devInfo[id]);
  if (t.type === "surface") return w[id] || w.surface + " " + b(id);
  return w[id] || w[t.type] || id;
}
function verb(t) {
  const w = words();
  switch (t.type) {
    case "door":
    case "locker":
      return s.world.open[t.id] ? w.shut : w.open;
    case "item":
      return w.take;
    case "surface":
      return s.world.hand ? w.place : "";
    case "ppe":
      return s.world.ppe ? w.unwear : w.wear;
    default:
      return "";
  }
}
function top() {
  const w = words(),
    loc = where();
  $("location").innerHTML =
    icon("pin") +
    "<div><strong>" +
    zone(loc) +
    '</strong><small dir="ltr">' +
    loc +
    " &nbsp; / &nbsp; " +
    s.scenario +
    " &nbsp; • &nbsp; v" +
    version +
    "</small></div>";
  $("stats").innerHTML = [
    s.world.hand ? "✦ " + w.hand + " · " + hand() : "",
    s.world.ppe ? "✓ " + w.ppe : "",
    !stored
      ? lang("الحفظ التلقائي متوقف", "Sauvegarde désactivée", "Autosave off")
      : "",
    cfg.fps ? "FPS · " + fps : "",
  ]
    .filter(Boolean)
    .map((t) => "<span>" + t + "</span>")
    .join("");
}
function menu() {
  $("tourStart").innerHTML = home
    ? ""
    : btn(
        "tour",
        lang("جولة المراجعة", "Visite d’évaluation", "Review round"),
        "",
        "journal",
      );
  if (visit) $("roundDock").innerHTML = dock(visit, lang, cfg.lang);
  const w = words();
  document.documentElement.lang = ["ar", "fr", "en"][cfg.lang];
  document.documentElement.dir = cfg.lang ? "ltr" : "rtl";
  $("bar").innerHTML =
    btn("intake", w.intake, "action", "report") +
    btn("map", w.map + kbd("M"), "", "map") +
    btn("items", lang("تفاعل", "Objets", "Interact") + kbd("Q"), "", "items") +
    btn("lab", lang("المنضدة", "Paillasse", "Bench"), "", "lab") +
    btn("journal", w.journal, "", "journal") +
    '<span class="separator"></span>' +
    btn("settings", "", "", "settings", w.settings) +
    btn("help", "", "", "help", w.help);
  $("tips").innerHTML =
    "<div>" +
    kbd("W A S D") +
    lang("حركة", "Déplacement", "Move") +
    "</div><div>" +
    kbd("↔") +
    lang("اسحب للنظر", "Glisser pour voir", "Drag to look") +
    "</div>";
  top();
  context();
}
function context() {
  const w = words(),
    id = where();
  let content = "";
  if (focus) {
    content = btn("use", kbd(codeOf("use")) + verb(focus) + " " + name(focus));
  } else if (id === "EXT" && s.world.pose[1] > 22)
    content = btn(
      "go:ADM",
      lang("دخول البهو", "Hall d’entrée", "Enter lobby"),
      "",
      "door",
    );
  else if (id === "ADM")
    content =
      btn("go:SMP", zone("SMP"), "", "report") +
      btn("go:STO", zone("STO"), "", "items");
  else if (near.length) content = btn("items", kbd("Q") + w.items);
  else content = btn("map", kbd("M") + w.map);
  if ($("hot").dataset.cache !== content) {
    $("hot").innerHTML = content;
    $("hot").dataset.cache = content;
  }
  $("aim").classList.toggle("on", !!focus);
}
function update(saveNow = true) {
  g.sync();
  dirty = true;
  near = g.nearby(s.world.pose);
  focus = g.hit(near);
  top();
  context();
  if (saveNow) save();
}
function resolvePosition(state, importing = false) {
  const p = state.world.pose;
  if (!blocked(p[0], p[1], g.walls, state.world.open)) return;
  if (importing && state.events.at(-1)?.type !== "upgrade")
    throw Error("blocked");
  const dest = stops[roomAt(...p)] || stops.EXT;
  state.world.pose = [...dest];
  record(state, "relocate", "layout", { pose: p }, { pose: dest }, "system");
}
function jump(id) {
  const p = stops[id] || viewpoints[id];
  if (!p || blocked(p[0], p[1], g.walls, s.world.open))
    return post(words().locked, true);
  trace(s, "jump", id);
  const before = where();
  s.world.pose = [...p];
  lastLocation = where();
  record(s, "travel", id, { from: before }, { to: lastLocation, via: "map" });
  close();
  update();
}
function close() {
  if (home && !visit) return leaveRound();
  if (flow) stopFlow(false);
  $("reviewRoot")?.disposeReplay?.();
  if (pane && pane !== "replay") trace(s, "leave", pane);
  $("toast").hidden = true;
  pane = "";
  remap = "";
  panel.hidden = $("veil").hidden = true;
  panel.innerHTML = "";
  dirty = true;
  held.clear();
  canvas.focus({ preventScroll: true });
  save();
}
function display(title, body, ico = "items", wide = false, keep = false) {
  const off = keep ? $("content")?.scrollTop || 0 : 0;
  held.clear();
  look = null;
  panel.hidden = $("veil").hidden = false;
  panel.className =
    pane === "ph"
      ? "phPanel"
      : wide
        ? "wide"
        : body.includes('class="scope')
          ? "opticalPanel"
          : "";
  $("veil").className =
    pane === "ph" || (pane === "lab" && atBench() && method === "TH-01")
      ? "macro"
      : "";
  panel.innerHTML =
    "<header>" +
    icon(ico) +
    "<h2>" +
    title +
    "</h2>" +
    btn("close", "", "", "x", words().close + " · Esc") +
    '</header><div id="content">' +
    body +
    "</div>";
  $("content").scrollTop = off;
  dirty = true;
}
function locate(id) {
  const [p] = s.world.items[id];
  return p === "hand" ? where() : surfaces[p].room;
}
const atPH = () => where() === "CHM" && near.some((t) => t.id === "PH-01");
const phButton = () =>
  btn(
    "station:PH-01",
    b("pH") + " · " + lang("القياس", "Mesurer", "Measure"),
    "soft",
    "lab",
  );
function atBench() {
  return where() === "CHM" && near.some((t) => t.type === "lab");
}
const mapButtons = () =>
  flex(
    ...["SMP", "STO", "CHM"].map((k) =>
      btn("go:" + k, b(k) + " " + zone(k).split(" ")[0], "soft"),
    ),
  );
function devicePoint(id) {
  const t = g.targets.find((o) => o.type === "info" && o.id === id);
  return [t.x, t.z];
}
function routeView() {
  const w = words();
  const controls = routes
    .map(
      (r, i) =>
        `<label><input type="checkbox" data-layer="${i}" ${layers.includes(i) ? "checked" : ""}><i style="background:${r[0]}"></i>${r[cfg.lang + 1]}</label>`,
    )
    .join("");
  return `<div class="mapgrid"><div><div id="plan">${planSvg(s.world.pose, cfg.lang, layers)}</div>
 ${h(lang("مسارات تخطيطية", "Tracés indicatifs", "Conceptual routes"))}<div class="layers">${controls}</div>
 ${small(lang("رسم تعليمي. الدوائر تمثل نهاية المسار، والمؤشر يبيّن موضعك أو أقرب حافة.", "Schéma pédagogique. Les points marquent les destinations.", "Teaching diagram. Dots mark destinations. The marker is clamped at the edge."))}</div>
 <div>${flex(btn("go:EXT", w.exit, "soft", "pin"), btn("go:COR", zone("COR")))}
 ${h(lang("انتقال مباشر", "Accès direct", "Jump to a location"))}
 <input id="filter" type="search" placeholder="${lang("ابحث عن قاعة أو أداة", "Salle ou objet", "Room or object")}">
 <div class="list roomlist" style="margin-top:9px">${rooms.map((r) => rowButton("go:" + r.id, zone(r.id), r.id)).join("")}
 ${rowButton("go:STO-N", lang("المدخل الشمالي للمخزن", "Entrée nord du magasin", "North supply entrance"), "STO-N")}
 ${rowButton("go:MB-ENTRY", lang("مدخل مخبر الأحياء الدقيقة", "Entrée microbiologie", "Microbiology entrance"), "MB")}
 ${Object.keys(objects)
   .map((k) => rowButton("go:" + locate(k), local(objects[k]), locate(k)))
   .join("")}
 ${Object.keys(devInfo)
   .map((id) =>
     rowButton(
       "go:" + (viewpoints[id] ? id : roomAt(...devicePoint(id))),
       local(devInfo[id]),
       id,
     ),
   )
   .join("")}</div>
 ${small(lang("الأخضر لغرف ذات تفاعل محلي والرمادي للمعاينة.", "Vert pour les interactions locales, gris pour les aperçus.", "Green for local interactions, grey for previews."))}</div></div>`;
}
// Synthetic optical fields for practising observation and record keeping.
function opticalView() {
  const picks = s.events.filter(
    (e) =>
      e.type === "observation" &&
      e.location === "MB" &&
      /^MB-OPT[1-4]$/.test(e.target),
  );
  const intro = badge(item) + h(local(devInfo[item]));
  if (item === "MB-REG" || item === "MB-REV") {
    return (
      intro +
      note(
        lang(
          "قارن تدويناتك في المجاهر الأربعة. يبيّن السجل آخر المحاولات في هذه الجلسة.",
          "Comparer les relevés des quatre microscopes de cette session.",
          "Review observations from the four microscopes in this session.",
        ),
      ) +
      (picks.length
        ? card(
            picks
              .slice(-12)
              .reverse()
              .map((e) =>
                field(
                  b(e.target + " · E" + e.id),
                  b(e.after.count + " / " + e.after.expected),
                ),
              )
              .join(""),
          )
        : small(
            lang(
              "انتقل إلى إحدى منضدتي الملاحظة، واقترب من المجهر واضغط Q.",
              "Approchez-vous du microscope puis appuyez sur Q.",
              "Move near a microscope and press Q.",
            ),
          ))
    );
  }
  const n = Number(item.at(-1)),
    expected = [0, 4, 6, 3, 5][n];
  const points = [
    [42, 74],
    [108, 122],
    [64, 105],
    [125, 59],
    [53, 46],
    [78, 138],
    [116, 86],
    [87, 34],
    [81, 79],
    [40, 115],
    [137, 98],
    [88, 110],
  ];
  const fieldView =
    '<svg viewBox="0 0 180 180" style="width:100%;max-height:240px" aria-label="MB ' +
    n +
    '"><circle cx="90" cy="90" r="85" fill="#0e3e50"/><circle cx="90" cy="90" r="76" fill="#e1f6f5" stroke="#94b6ba" stroke-width="2"/><g transform="rotate(' +
    n * 37 +
    ' 90 90)">' +
    points
      .map(([x, y], i) =>
        i < expected
          ? '<circle cx="' +
            x +
            '" cy="' +
            y +
            '" r="6.4" stroke="#1466a1" stroke-width="3" fill="none"/>'
          : '<rect x="' +
            (x - 4) +
            '" y="' +
            (y - 4) +
            '" width="8" height="8" fill="#ce6f38"/>',
      )
      .join("") +
    "</g></svg>";
  const last = picks.findLast((e) => e.target === item);
  return (
    intro +
    small(
      lang(
        "مجال بصري اصطناعي بأشكال هندسية. كم حلقة زرقاء ترى؟",
        "Champ géométrique fictif. Combien d’anneaux bleus voyez-vous ?",
        "Synthetic geometric field. How many blue rings do you see?",
      ),
    ) +
    fieldView +
    flex(...[2, 3, 4, 5, 6, 7].map((j) => btn("observe:" + j, String(j)))) +
    (last
      ? note(
          b("E" + last.id + " · " + last.after.count) +
            "  " +
            (last.after.count === expected
              ? lang("ملاحظة صحيحة", "Correct", "Correct")
              : lang(
                  "أعد النظر في الحلقات وحدها.",
                  "Recompter les anneaux.",
                  "Count the rings again.",
                )),
        )
      : "")
  );
}
function itemsView() {
  const w = words(),
    nearbyItems = near.filter((t) => t.type === "item"),
    rows = near.map((t) =>
      rowButton(
        "interact:" + t.id,
        verb(t) + " " + name(t),
        t.d.toFixed(1) + " m",
        {
          locker: "items",
          intake: "report",
          lab: "lab",
          door: "door",
          ppe: "ppe",
        }[t.type] || "items",
      ),
    );
  return (
    field(zone(where()), b("≤ " + reach + " m")) +
    (s.world.hand
      ? note(w.hand + " · " + hand() + " " + b(objects[s.world.hand][5]))
      : "") +
    (rows.length
      ? list(...rows)
      : note(
          lang(
            "لا توجد أهداف تفاعلية في متناولك. اقترب أكثر ثم اضغط Q.",
            "Rapprochez-vous d’une porte ou paillasse.",
            "Move closer to a door or bench.",
          ),
        )) +
    (nearbyItems.length
      ? "<details><summary>" +
        lang(
          "بطاقات الأدوات القريبة",
          "Fiches à proximité",
          "Nearby item cards",
        ) +
        "</summary>" +
        list(
          ...nearbyItems.map((t) =>
            rowButton("object:" + t.id, name(t), objects[t.id][5]),
          ),
        ) +
        "</details>"
      : "") +
    flex(
      btn(
        "map",
        kbd("M") +
          " " +
          lang(
            "دليل الغرف والأدوات",
            "Répertoire du laboratoire",
            "Lab directory",
          ),
        "soft",
        "map",
      ),
    )
  );
}
function objectView() {
  const w = words(),
    data = objects[item],
    k = s.world.items[item][0];
  return (
    card(
      h(local(data)) +
        field("ID", b(item)) +
        field(lang("الوصف", "Détails", "Details"), b(data[5])) +
        field(w.map, b(locate(item)) + " · " + (w[k] || zone(k))) +
        (item === "sample"
          ? field(w.sample, b(s.lab.stock.sample + " mL"))
          : "") +
        field(
          lang("الجاهزية", "Niveau", "Level"),
          badge(item === "sample" ? "L3" : "L2"),
        ),
    ) +
    (near.some((t) => t.id === item && t.type === "item")
      ? btn("interact:" + item, w.take, "primary")
      : btn("go:" + locate(item), zone(locate(item)), "soft", "map")) +
    " " +
    btn("items", w.items)
  );
}
function takeOrPlace(id, to) {
  const success = carry(s, id, to);
  if (!success) {
    rejected("transfer", "unavailable", { object: id, to });
    post(
      lang(
        "اليد أو الموضع مشغول. افتح الحاوية أو اختر سطحًا آخر.",
        "Main ou emplacement indisponible.",
        "Hand or slot unavailable.",
      ),
      true,
    );
    return;
  }
  update();
  post(
    (to === "hand" ? words().take : words().place) + " · " + local(objects[id]),
  );
  if (pane) open("items", true);
}
function interact(t, source = "use") {
  trace(s, "target", source + "." + (t?.id || "none"));
  if (!t) return open("items", false, source + ".none");
  const { id, type } = t,
    w = s.world;
  if (type === "door" || type === "locker") {
    if (!toggleBarrier(s, g.walls, id)) {
      rejected("close", "threshold", { door: id });
      return post(
        lang(
          "ابتعد عن عتبة الباب قبل غلقه.",
          "Écartez-vous de la porte.",
          "Step out of the doorway.",
        ),
        true,
      );
    }
    update();
    if (pane) open("items", true);
    return;
  }
  if (type === "item") return takeOrPlace(id, "hand");
  if (type === "surface") {
    if (w.hand) return takeOrPlace(w.hand, id);
    return open("items", false, source + ".surface");
  }
  if (type === "info") {
    item = id;
    record(s, "identify", id);
    save();
    return open(id === "PH-01" ? "ph" : "info");
  }
  if (type === "ppe") return togglePPE();
  open(type);
}
function togglePPE() {
  s.world.ppe = !s.world.ppe;
  record(
    s,
    "protection",
    "PPE",
    { active: !s.world.ppe },
    { active: s.world.ppe },
  );
  update();
  if (pane) open(pane, true);
}

function intakeView() {
  const w = words(),
    id = s.sampleId,
    room = locate("sample"),
    here = where() === "SMP" && near.some((t) => t.type === "intake"),
    access = here && room === "SMP",
    checked = s.checked ? s.events[s.checked - 1].after : null;
  return (
    card(
      badge("TH–01") +
        " " +
        badge("PH-01") +
        " " +
        badge(s.scenario) +
        h(
          lang(
            "صلابة الماء والأسّ الهيدروجيني",
            "Dureté et pH de l’eau",
            "Water hardness and pH",
          ),
        ) +
        field(
          lang("صاحب الطلب", "Client", "Client"),
          lang(
            "محطة الواحة الافتراضية",
            "Station fictive Oasis",
            "Virtual Oasis plant",
          ),
        ) +
        field(lang("رقم الطلب", "Dossier", "Order"), b(id)) +
        field(w.sample, b(s.lab.stock.sample + " mL · " + room)) +
        field(lang("الحالة", "Statut", "Status"), w[s.intake]) +
        small(
          lang(
            "لكل تحليل قرار مستقل. تُعرض الصلابة بمكافئ كربونات الكالسيوم وpH عند 25 °C. لا حكم على صلاحية الشرب.",
            "Dureté en équivalent CaCO₃ et pH à 25 °C. Décisions séparées, sans avis de potabilité.",
            "Report hardness as CaCO₃ and pH at 25 °C independently. No potability assessment.",
          ),
        ),
    ) +
    (checked
      ? note(
          field(lang("وسم القارورة", "Étiquette", "Label"), b(checked.label)) +
            field(
              lang("الختم", "Scellé", "Seal"),
              lang("سليم", "Intact", "Intact"),
            ) +
            small("E" + s.checked),
        )
      : "") +
    (access
      ? flex(
          btn("inspect", w.inspect, "primary"),
          btn("receive:accept", w.accept, "soft"),
        ) +
        flex(
          btn("receive:hold", w.hold),
          btn("receive:reject", w.reject, "danger"),
        )
      : here
        ? note(
            lang(
              "الفحص يستلزم وجود العينة عند الاستقبال.",
              "Flacon requis à la réception.",
              "Bring the bottle to intake to inspect.",
            ),
          )
        : flex(
            btn(
              "station:SMP",
              lang(
                "الانتقال إلى مكتب الاستلام",
                "Aller à la réception",
                "Go to sample intake",
              ),
              "primary",
              "pin",
            ),
          )) +
    (access && s.intake === "accept"
      ? card(
          h(lang("توزيع العينة", "Distribution", "Dispatch")) +
            flex(
              btn(
                "dispatch",
                lang("إرسال إلى طاولة CHM", "Envoyer à CHM", "Dispatch to CHM"),
                "primary",
              ),
              btn("interact:sample", w.take, "", "items"),
            ),
        )
      : "") +
    (room === "CHM" || s.world.hand === "sample"
      ? flex(btn("station:CHM", "TH–01", "primary", "lab"), phButton())
      : "") +
    h(lang("القرار والتوثيق", "Décision", "Decision & records")) +
    flex(
      btn("report", w.report + " · TH", "", "report"),
      btn("journal", w.journal),
      btn("scenario", w.scenario),
    ) +
    "<p>" +
    w.intro +
    "</p>"
  );
}
function results() {
  const l = s.lab,
    w = words();
  if (!l.results.length)
    return small(
      lang(
        "لا توجد قراءات مسجّلة.",
        "Aucune mesure.",
        "No measurements recorded.",
      ),
    );
  return `<table><thead><tr><th>ID</th><th>${w.sample}</th><th>V₀ mL</th><th>ΔV mL</th><th>mg/L</th></tr></thead><tbody>${l.results
    .slice()
    .reverse()
    .map(
      (m) =>
        `<tr><td>${b("E" + m.id)}</td><td>${esc(w[m.kind] || m.kind)} ${b("B" + m.rig)}</td><td>${m.aliquot}</td><td>${delivered(m).toFixed(2)}</td><td>${m.result.toFixed(2)}</td></tr>`,
    )
    .join("")}</tbody></table>`;
}
function guide() {
  return (
    "<ol><li>" +
    lang(
      "راجع الطلب في SMP. افحص الوسم قبل القبول. عند التعارض علّق أو ارفض وبرّر قرارك.",
      "Examiner la demande et vérifier le flacon à SMP. En cas de conflit, suspendre ou rejeter.",
      "Check the order and label at SMP. Hold or reject a mismatch.",
    ) +
    "</li><li>" +
    lang(
      "أرسل العينة المقبولة إلى CHM أو احملها وضعها على الطاولة. فعّل الحماية قبل الكواشف.",
      "Envoyer ou déposer le flacon accepté à CHM. Mettre les EPI avant les réactifs.",
      "Dispatch or place the accepted bottle on CHM. Wear PPE before reagents.",
    ) +
    "</li><li>" +
    lang(
      "ابدأ بجزء من محلول الضبط، أضف المنظّم والمشعر وشغّل التحريك. أضف EDTA تدريجيًا إلى أول أزرق صافٍ. صغّر الخطوة قرب البنفسجي، وسجّل القراءة.",
      "Prélever le contrôle, ajouter tampon et indicateur, agiter. Doser à l’EDTA jusqu’au premier bleu pur, par petites étapes près du violet. Enregistrer.",
      "Start with a control aliquot, add buffer and indicator, then stir. Dose EDTA to the first pure blue. Use small steps near violet. Record.",
    ) +
    "</li><li>" +
    lang(
      "تحقق من الضبط عند 200.18 ± 3٪ بوحدة mg/L. أفرغ الدورق وكرّر بعينة الماء مرتين على السحاحة نفسها. فرق القياسين النسبي لا يتجاوز 2٪.",
      "Vérifier le contrôle à 200,18 mg/L ± 3 %. Vider, puis réaliser deux essais sur la même burette. Écart relatif maximal de 2 %.",
      "Check QC at 200.18 mg/L ± 3%. Empty and run two samples on the same burette. Maximum relative difference 2%.",
    ) +
    "</li><li>" +
    lang(
      "عند فشل الضبط راجع نقطة النهاية، واستبدل السحاحة عند الاشتباه ثم أعد الضبط. قيّم أداءك قبل الاطلاع على التقرير.",
      "En cas d’échec, vérifier le virage, remplacer la burette si nécessaire et refaire le contrôle. S’autoévaluer.",
      "For failed QC, check the endpoint, replace a suspect burette and repeat QC. Self-assess before review.",
    ) +
    "</li></ol>" +
    small(
      lang(
        "حدود التمرين تعليمية. يُفترض مشعر فعّال ومنظّم مناسب وتبدأ القراءة الآلية فقط من الصفر، ولا تُحاكى المتداخلات.",
        "Limites pédagogiques. Indicateur fonctionnel, tampon adapté, zéro en automatique, sans interférences.",
        "Training limits. Effective indicator and buffer, zero start in auto mode, no interferences.",
      ),
    )
  );
}
function labView() {
  const w = words(),
    l = s.lab,
    f = l.flask,
    a = s.world.items.sample[0],
    c = color(s),
    colors = {
      clear: "#adebf9",
      uncertain: "#ad7b88",
      red: "#f44378",
      purple: "#ae78ff",
      blue: "#378dff",
      empty: "#53697d",
    },
    cname = {
      clear: lang("عديم اللون", "Incolore", "Clear"),
      empty: lang("دورق فارغ", "Fiole vide", "Empty flask"),
      red: lang("أحمر خمري", "Rouge vineux", "Wine red"),
      blue: lang("أزرق", "Bleu", "Blue"),
      purple: lang("بنفسجي", "Violet", "Purple"),
      uncertain: lang("لون غير مستقر", "Instable", "Unstable"),
    };
  if (!atBench())
    return (
      note(
        lang(
          "اختر نشاطك عند منضدة CHM-B01. تتاح معايرة الصلابة وتمارين التخفيف والمعايرة بنسبة 1∶1.",
          "CHM-B01 propose le titrage TH, la dilution et le calcul de titrage 1∶1.",
          "Use CHM-B01 for hardness, dilution and 1∶1 titration exercises.",
        ),
      ) +
      flex(
        btn(
          "station:CHM",
          lang("الانتقال إلى المنضدة", "Aller à la paillasse", "Go to bench"),
          "primary",
          "lab",
        ),
        phButton(),
        btn("intake", w.intake),
      ) +
      h("TH–01") +
      guide()
    );
  const switcher = tabs(local, method, phButton());
  if (method !== "TH-01")
    return switcher + practice(method, lang, practiceInputs, practiceResult);
  const tag = (v, t) => (v ? "✓ " + t : t);
  const readout = l.manual
    ? f.recorded
      ? "ΔV " + delivered(l.results.at(-1)).toFixed(2) + " mL"
      : f.optical?.first != null
        ? "V₂ · —"
        : "V₁ · —"
    : f.reading.toFixed(2) + " mL";
  return (
    switcher +
    modeBar(s, lang) +
    clearanceView(s, lang) +
    benchStatus(s, lang) +
    (l.manual ? '<div class="meterGrid"><div class="meterTools">' : "") +
    `<div class="measure"><div class="row"><span>${b("EDTA · 0.01000 mol/L")}</span>${badge("B" + l.rig + " · 50 mL")}</div>
 <div class="row"><strong dir="ltr">${readout}</strong><span><i class="dot" style="background:${colors[c]}"></i>${cname[c]}</span></div>
 <div class="row"><small>${f.kind ? w[f.kind] + " · " + b(f.aliquot + " mL") : "TH–01"}</small><small>${f.mixed ? lang("التحريك يعمل", "Agitation active", "Stirring on") : lang("التحريك متوقف", "Agitation arrêtée", "Stirring off")}</small></div></div>` +
    flex(
      btn(
        "ppe",
        s.world.ppe ? "✓ " + w.unwear : w.wear,
        s.world.ppe ? "soft" : "",
        "ppe",
      ),
      btn("guide", "TH–01", "", "help"),
      btn("report", w.report),
    ) +
    (a !== "CHM"
      ? note(
          a === "hand"
            ? btn(
                "place:CHM",
                lang(
                  "ضع العينة على الطاولة",
                  "Déposer à CHM",
                  "Place sample on bench",
                ),
                "primary",
              )
            : btn(
                "intake",
                lang(
                  "استلام العينة وتوزيعها",
                  "Réception et envoi",
                  "Receive & dispatch sample",
                ),
                "soft",
              ) +
                " " +
                b(locate("sample")),
        )
      : "") +
    h(lang("الجزء المأخوذ", "Prise d’essai", "Aliquot")) +
    flex(
      ...["control", "sample"].flatMap((k) =>
        [25, 50].map((v) =>
          btn(
            "op:" + k + ":" + v,
            w[k] + " " + b(v),
            f.kind === k && v === f.aliquot ? "active" : "",
          ),
        ),
      ),
    ) +
    small("mL  ·  QC = 200.18 mg/L ± 3%  ·  CaCO₃") +
    h(lang("التحضير", "Préparation", "Preparation")) +
    flex(
      btn("op:buffer", tag(f.buffer, w.buffer + " " + b("pH 10"))),
      btn("op:indicator", tag(f.indicator, w.indicator + " EBT")),
      btn("op:mix", tag(f.mixed, w.mix), "soft"),
    ) +
    h(lang("إضافة المعايِر بالملليلتر", "Ajout en mL", "Dose in mL")) +
    '<div dir="ltr" class="flex mini">' +
    [5, 1, 0.5, 0.1, 0.05]
      .map((v) => btn("op:dose:" + v, "+ " + v, "primary"))
      .join("") +
    "</div>" +
    valveButtons(s, lang) +
    flex(
      ...(l.manual
        ? []
        : [
            btn(
              "op:measure",
              w.measure,
              f.recorded ? "soft" : "primary",
              "journal",
            ),
          ]),
      btn("op:empty", w.empty, f.recorded ? "primary" : ""),
      btn("op:water", tag(f.water, w.water + " " + b("+25 mL"))),
    ) +
    (l.manual ? "</div>" + instrument(s, lang) + "</div>" : "") +
    (f.recorded
      ? note(
          b(l.results.at(-1).result.toFixed(2) + " mg/L · CaCO₃") +
            " · " +
            w[f.kind],
        )
      : "") +
    flex(
      btn(
        "paired",
        lang("بيان نتائج العينة", "Bilan de l’échantillon", "Sample results"),
        "soft",
        "report",
      ),
    ) +
    resultPH(s, lang) +
    h(w.results + " · TH") +
    results() +
    "<details><summary>" +
    lang(
      "التخفيف، السحاحة والمخزون",
      "Dilution, burette et stock",
      "Dilution, burette and stock",
    ) +
    "</summary>" +
    flex(btn("op:replace", w.replace)) +
    card(
      Object.entries(l.stock)
        .filter(([k]) => k !== "edta")
        .map(([k, v]) => field(w[k], b(v + " mL")))
        .join("") +
        field("EDTA", b("250 mL · " + lang("ابتدائي", "initial", "initial"))),
    ) +
    "</details>" +
    small(
      lang(
        "في الوضع الآلي يبدأ التدريج من الصفر. في اليدوي اقرأ البداية والنهاية وفرق الحجم. ينقل التفريغ محتوى الدورق إلى النفايات الافتراضية.",
        "Zéro en automatique. En manuel, relever les deux lectures. Vidange vers les déchets simulés.",
        "Auto starts at zero. In manual mode read both levels. Emptying transfers the contents to virtual waste.",
      ),
    )
  );
}
function reportView(decision) {
  const w = words();
  if (!decision)
    return (
      note(w.intro) +
      h(
        lang(
          "قيّم أداءك قبل الاطلاع على الحكم",
          "Autoévaluation préalable",
          "Self-assessment before feedback",
        ),
      ) +
      results() +
      card(
        '<label for="reported">' +
          lang(
            "متوسطك المحسوب بالملغ/لتر (اختياري)",
            "Votre moyenne en mg/L (facultatif)",
            "Your mean in mg/L (optional)",
          ) +
          '</label><input id="reported" type="number" dir="ltr" step="any" min="0" max="1000000" placeholder="mg/L · CaCO₃"><p>' +
          small(
            lang(
              "دون إدخال يدوي، يعتمد التقرير حساب المحاكي.",
              "Sinon, la moyenne calculée est utilisée.",
              "Leave blank to use the simulator mean.",
            ),
          ) +
          '</p><label for="choice">' +
          lang("ما القرار الذي تدافع عنه؟", "Votre décision", "Your decision") +
          '</label><select id="choice" style="width:100%;margin:6px 0 12px">' +
          ["hold", "issue", "reject"]
            .map((k) => '<option value="' + k + '">' + w[k] + "</option>")
            .join("") +
          "</select>" +
          field(
            lang("الثقة في القرار", "Confiance", "Confidence"),
            '<output id="confidenceVal">70 %</output>',
          ) +
          '<input type="range" aria-label="Confidence" id="confidence" min="0" max="100" step="5" value="70"><label for="memo">' +
          lang(
            "ما دليلك؟ ماذا ستغيّر؟",
            "Preuves et améliorations",
            "Evidence and improvements",
          ) +
          '</label><textarea id="memo" rows="3" maxlength="500"></textarea>' +
          flex(
            btn(
              "decide",
              lang(
                "تثبيت القرار وعرض التقييم",
                "Valider et évaluer",
                "Record and review",
              ),
              "primary",
            ),
          ),
      ) +
      (s.decisions.length
        ? btn("last", lang("آخر تقييم محفوظ", "Dernier bilan", "Last review"))
        : "")
    );
  const d = decision,
    e = s.events[d.id - 1],
    why = local(rules[d.verdict]);
  const values = s.lab.results
    .filter((m) => m.rig === d.rig && m.kind === "sample" && m.id < d.id)
    .slice(-2);
  return (
    '<div class="measure">' +
    field(
      b("E" + d.id) +
        " · " +
        w[d.choice] +
        " · " +
        lang("ثقتك بالقرار", "Confiance déclarée", "Your confidence"),
      b(d.confidence + " %"),
    ) +
    field(
      lang("متوسط آخر قياسين", "Moyenne du doublon", "Last pair mean"),
      b(d.mean == null ? "—" : d.mean.toFixed(2) + " mg/L"),
    ) +
    small(
      lang(
        "كمكافئ CaCO₃ عند لحظة القرار",
        "Équivalent CaCO₃ à la décision",
        "As CaCO₃ at decision time",
      ),
    ) +
    "</div>" +
    note(
      "<b>" +
        why +
        "</b>" +
        lang("حالة التقرير", "Rapport", "Report") +
        " · " +
        (d.issued
          ? lang("صادر للتدريب فقط", "Émis en simulation", "Simulation issued")
          : lang("غير صادر", "Non émis", "Not issued")),
      d.issued || d.verdict === "sound" ? "" : "warn",
    ) +
    card(
      field(w.sample, b(s.sampleId)) +
        field("TH–01", b("EDTA · B" + d.rig)) +
        field("UTC", b(e.time.slice(0, 19).replace("T", " "))) +
        values
          .map((m) =>
            field(
              b(
                "E" +
                  m.id +
                  " · " +
                  delivered(m).toFixed(2) +
                  " / " +
                  m.aliquot +
                  " mL",
              ),
              b(m.result.toFixed(2) + " mg/L"),
            ),
          )
          .join("") +
        (d.reported != null
          ? field(
              lang("القيمة المدخلة", "Saisie", "Entered"),
              b(d.reported + " mg/L"),
            )
          : "") +
        small(b("TH = 100090 × C(EDTA) × ΔV / V₀")),
    ) +
    decisionEvidence(d, s.events, lang) +
    (Number.isFinite(d.rpd)
      ? field(
          lang(
            "الفرق النسبي بين القياسين",
            "Écart relatif",
            "Relative difference",
          ),
          b(d.rpd.toFixed(2) + " %"),
        )
      : "") +
    (values.some((m) => m.optics)
      ? '<div class="readingPair">' +
        values
          .map((m) =>
            m.optics
              ? "<div>" + b("E" + m.id) + readingNote(m, lang) + "</div>"
              : "",
          )
          .join("") +
        "</div>"
      : "") +
    (e.after.memo ? card(esc(e.after.memo)) : "") +
    (d.confidence >= 85 && d.verdict === "unsupported"
      ? note(
          lang(
            "الثقة المعلنة مرتفعة مقارنةً بأدلة الإصدار المتاحة. راجع الموانع.",
            "Confiance élevée malgré les blocages.",
            "High stated confidence despite blocking evidence.",
          ),
          "warn",
        )
      : "") +
    h(lang("الأدلة المسجلة", "Éléments probants", "Recorded evidence")) +
    (d.messages.length
      ? d.messages
          .map((m) =>
            note(
              local(rules[m.rule]) +
                "<br>" +
                m.refs
                  .slice(0, 12)
                  .map((i) => btn("evidence:" + i, b("E" + i), "plain"))
                  .join("") +
                (m.refs.length > 12 ? "…" : ""),
              m.level,
            ),
          )
          .join("")
      : note(
          lang(
            "لا تكفي الأدلة للحكم.",
            "Données insuffisantes.",
            "Insufficient evidence.",
          ),
          "warn",
        )) +
    (!d.valid
      ? small(
          lang(
            "الإصدار يتطلب هوية مؤكدة وقبولًا وفحص ضبط ناجحًا ثم قياسين مقبولين، مع احترام الحماية.",
            "Identité, acceptation, contrôle, doublon valide et EPI requis.",
            "Release requires verified ID, acceptance, passing QC, a valid pair and PPE.",
          ),
        )
      : "") +
    "<p>" +
    w.intro +
    "</p>" +
    flex(
      btn("export", "JSON", "primary", "save"),
      btn("print", lang("طباعة", "Imprimer", "Print")),
      btn("journal", w.journal),
    )
  );
}

function journalView() {
  const w = words(),
    l = s.lab;
  return (
    note(w.intro) +
    flex(btn("replay", w.replay, "primary", "journal")) +
    small(
      lang(
        "استعرض الجلسة كاملة أو اقرأ ملف نشاط أو نسخة احتياطية دون استبدال عملك.",
        "Relire cette séance ou consulter un fichier sans modifier votre travail.",
        "Review this session or inspect an export without replacing your work.",
      ),
    ) +
    flex(
      btn("report", w.report + " · TH", "primary", "report"),
      phButton(),
      btn(
        "export",
        lang("الأداء", "Activité", "Activity") + " JSON",
        "",
        "save",
      ),
    ) +
    flex(
      btn(
        "paired",
        lang("بيان نتائج العينة", "Bilan de l’échantillon", "Sample results"),
        "soft",
        "report",
      ),
    ) +
    resultPH(s, lang) +
    h(w.results + " · TH") +
    results() +
    "<details><summary>" +
    lang("جرد المحاليل والنفايات", "Stock et déchets", "Stock & waste") +
    "</summary>" +
    card(
      Object.entries(l.stock)
        .filter(([k]) => k !== "edta")
        .map(([k, v]) => field(w[k], b(v + " mL")))
        .join("") +
        field(
          "EDTA",
          b(
            (
              250 -
              s.events.reduce(
                (n, e) => n + (e.type === "dose" ? e.after.amount : 0),
                0,
              )
            ).toFixed(2) + " mL*",
          ),
        ) +
        field(
          lang("حجم العينة المصروف في pH", "Écarté (pH)", "Discarded (pH)"),
          b(phDisposal(s.ph) + " mL"),
        ) +
        small(
          lang(
            "* رصيد دفتري محسوب من خطوات الإضافة الاسمية بما فيها المحاولات المفرغة. الجرد الفعلي في النسخة الاحتياطية.",
            "* Solde selon les volumes nominaux versés.",
            "* Balance based on all nominal additions.",
          ),
        ),
    ) +
    "</details>" +
    h(
      lang("سجل الأحداث", "Événements", "Event log") +
        " " +
        badge(s.events.length),
    ) +
    s.events
      .slice()
      .reverse()
      .slice(0, 150)
      .map(
        (e) =>
          '<details class="card"><summary>' +
          b("E" + e.id) +
          " · " +
          (Object.hasOwn(w, e.type) ? w[e.type] : esc(e.type)) +
          " · " +
          b(e.target) +
          "</summary>" +
          small(b(e.time + " · " + e.location)) +
          '<pre dir="ltr" style="white-space:pre-wrap;overflow-wrap:anywhere;font:12px/1.55 monospace">' +
          esc(
            JSON.stringify(
              {
                pose: e.pose,
                before: observed(e.before),
                after: observed(e.after),
                refs: e.refs,
              },
              null,
              2,
            ),
          ) +
          "</pre></details>",
      )
      .join("") +
    small(
      lang(
        "تظهر آخر 150 واقعة. التصدير يشمل السجل كاملًا.",
        "150 dernières entrées. Export complet.",
        "Showing last 150 events. Export includes all.",
      ),
    )
  );
}
function scenarioView() {
  const w = words();
  return (
    note(
      lang(
        "قبل الانتقال احفظ نسخة من الجلسة الحالية إن أردت العودة إليها. لا تُحفظ إلا جلسة نشطة واحدة في المتصفح.",
        "Une seule session active. Exportez une copie avant remplacement.",
        "One active session. Export a backup before replacing it.",
      ),
      "warn",
    ) +
    flex(btn("backup", w.backup, "", "save")) +
    card(
      h(lang("وضعية تمرين", "Cas d’exercice", "Training case")) +
        '<select id="case" style="width:100%">' +
        [
          [
            "T01",
            lang("ظروف مستقرة", "Conditions stables", "Stable conditions"),
          ],
          [
            "T02",
            lang(
              "مراجعة هوية العينة",
              "Identité à contrôler",
              "Check sample identity",
            ),
          ],
          [
            "T03",
            lang("تحقق مترولوجي", "Contrôle métrologique", "Metrology check"),
          ],
          [
            "T05",
            lang(
              "اضطرابات متزامنة",
              "Incidents combinés",
              "Combined incidents",
            ),
          ],
          [
            "T06",
            lang(
              "تأهيل منضدة تفتقر لوثيقة الجهاز",
              "Dossier de la paillasse",
              "Equipment evidence gap",
            ),
          ],
          [
            "blind",
            lang("اختبار مجهول الحالة", "Épreuve à l’aveugle", "Blind trial"),
          ],
        ]
          .map(
            ([k, v]) =>
              '<option value="' + k + '">' + k + " · " + v + "</option>",
          )
          .join("") +
        "</select>" +
        h(lang("بذرة التكرار", "Graine", "Repeatable seed")) +
        '<input type="number" id="seed" min="0" max="99999" step="1" value="' +
        s.seed +
        '">' +
        "<p>" +
        lang(
          "تكرار البذرة يثبّت تركيز العينة. كل وضعية تتيح التجول الحر.",
          "Même graine, même concentration. Exploration libre dans tous les cas.",
          "The same seed keeps the sample concentration. Free exploration is always on.",
        ) +
        "</p>" +
        flex(
          btn(
            "reset",
            lang(
              "استبدال الجلسة والبدء",
              "Remplacer et démarrer",
              "Replace and start",
            ),
            "primary",
          ),
        ),
    )
  );
}
function settingsView() {
  const w = words();
  const check = (k, t) =>
    '<label class="row">' +
    t +
    '<input type="checkbox" data-set="' +
    k +
    '" ' +
    (cfg[k] ? "checked" : "") +
    "></label>";
  const range = (k, t, a, z, step) =>
    field(t, '<output id="out-' + k + '">' + cfg[k] + "</output>") +
    '<input type="range" aria-label="' +
    t +
    '" min="' +
    a +
    '" max="' +
    z +
    '" step="' +
    step +
    '" data-set="' +
    k +
    '" value="' +
    cfg[k] +
    '">';
  const select = (k, arr) =>
    '<select aria-label="' +
    k +
    '" data-set="' +
    k +
    '">' +
    arr
      .map(
        (v, i) =>
          '<option value="' +
          i +
          '" ' +
          (i === cfg[k] ? "selected" : "") +
          ">" +
          v +
          "</option>",
      )
      .join("") +
    "</select>";
  return (
    field("Language", select("lang", ["العربية", "Français", "English"])) +
    field(
      lang("جودة الرسم", "Qualité", "Quality"),
      select("quality", [
        lang("اقتصادي", "Éco", "Low"),
        lang("متوازن", "Équilibré", "Balanced"),
        lang("عالٍ", "Élevée", "High"),
      ]),
    ) +
    flex(
      btn(
        "night",
        s.world.night ? w.day : w.night,
        "",
        s.world.night ? "sun" : "moon",
      ),
      btn("full", lang("ملء الشاشة", "Plein écran", "Fullscreen"), "", "full"),
      btn("go:EXT", w.exit),
    ) +
    card(
      h(lang("راحة الحركة", "Confort", "Comfort")) +
        check(
          "motionScale",
          lang(
            "تخفيف دقة المشهد أثناء الحركة في الاقتصادي والمتوازن",
            "Résolution réduite en mouvement (éco et équilibré)",
            "Reduce resolution while moving (low and balanced)",
          ),
        ) +
        check(
          "static",
          lang(
            "عرض ثابت وانتقال بالخريطة فقط",
            "Vue fixe et plan uniquement",
            "Fixed view with map travel only",
          ),
        ) +
        check(
          "step",
          lang(
            "دوران متدرج بالأسهم (15°)",
            "Rotation par pas de 15°",
            "Snap turn by 15°",
          ),
        ) +
        range(
          "speed",
          lang("سرعة المشي", "Vitesse", "Speed") + " m/s",
          0.7,
          4.5,
          0.05,
        ) +
        range(
          "fov",
          lang("مجال الرؤية", "Champ de vision", "Field of view") + " °",
          43,
          84,
          1,
        ) +
        range(
          "mouse",
          lang("حساسية الفأرة", "Sensibilité", "Sensitivity"),
          0.001,
          0.009,
          0.0005,
        ) +
        check("fps", "FPS") +
        small(
          lang(
            "دون اهتزاز كاميرا أو ضبابية حركة.",
            "Sans oscillation ni flou.",
            "No head bob or motion blur.",
          ),
        ),
    ) +
    "<details><summary>" +
    lang("تخصيص المفاتيح", "Touches", "Key bindings") +
    "</summary>" +
    Object.keys(cfg.keys)
      .map((k, i) =>
        field(
          [
            lang("تقدم", "Avancer", "Forward"),
            lang("يسار", "Gauche", "Left"),
            lang("تراجع", "Reculer", "Back"),
            lang("يمين", "Droite", "Right"),
            w.items,
            w.take,
          ][i],
          btn("remap:" + k, kbd(codeOf(k))),
        ),
      )
      .join("") +
    btn("keyreset", lang("استعادة المفاتيح", "Réinitialiser", "Reset keys")) +
    "</details>" +
    h(
      lang(
        "الحفظ والتشخيص",
        "Sauvegarde et diagnostic",
        "Save and diagnostics",
      ),
    ) +
    flex(
      btn("scenario", w.scenario, "soft"),
      btn("diagnostics", w.diagnostics),
    ) +
    flex(
      btn("backup", w.backup, "", "save"),
      btn("restore", lang("استعادة من ملف", "Restaurer", "Restore")),
    ) +
    '<input type="file" id="import" accept=".json" hidden>' +
    "<p>" +
    lang(
      "الحفظ التلقائي في هذا المتصفح. النسخة الاحتياطية تتضمن الحقيقة المخفية.",
      "Sauvegarde locale. La copie contient les données cachées.",
      "Local autosave. Backups include hidden data.",
    ) +
    "</p>"
  );
}
function helpView() {
  const w = words();
  return (
    note(w.intro) +
    mapButtons() +
    card(
      field(
        lang("المشي", "Marcher", "Move"),
        kbd("W A S D") + " " + kbd("↑ ↓"),
      ) +
        field(
          lang(
            "النظر بالسحب أو الأسهم",
            "Glisser pour regarder",
            "Drag to look",
          ),
          kbd("← →") + " " + kbd("PgUp PgDn"),
        ) +
        field(w.items, kbd("Q")) +
        field(
          lang("تفاعل أو انقر على جسم", "Agir ou cliquer", "Use or click"),
          kbd(codeOf("use")),
        ) +
        field(w.take + " / " + w.place, kbd(codeOf("grab"))) +
        field(w.map, kbd("M")) +
        field(w.exit, kbd("Home")) +
        field(
          lang("إيقاف أو استئناف", "Pause ou reprise", "Pause or resume"),
          kbd("Esc"),
        ),
    ) +
    "<p>" +
    lang(
      "تعرض Q الأجسام المتاحة في محيطك. استعمل M للبحث في كامل المخبر وL لاختيار نشاط المنضدة. يمكنك حمل أداة واحدة والانتقال بالخريطة دون إسقاطها.",
      "Utiliser Q près de l’armoire ouverte. Transport possible via le plan.",
      "Use Q near an open cabinet or drawer. Travel via the map while holding one item.",
    ) +
    "</p>" +
    flex(
      btn("intake", w.intake, "primary"),
      btn("guide", "TH–01", "", "lab"),
      btn("settings", w.settings),
    ) +
    h("VIRTULAB 3D · " + version) +
    small(
      lang(
        "الأجهزة التعريفية والمناطق الرمادية للمعاينة. تجمع قاعة CHM بين الصلابة وقياس pH وتمرينين حسابيين. لا اتصال خارجي.",
        "Zones grises et appareils L1–L2 en aperçu. TH, pH et deux exercices de calcul. Hors ligne.",
        "Grey rooms and L1–L2 equipment are previews. Hardness, pH and two calculation exercises. Offline.",
      ),
    )
  );
}
function diagnosticsView() {
  const d = diagnostics();
  return (
    card(
      field("WebGL 2", String(d.checks.webgl2)) +
        field("Load", b(d.loadMs + " ms")) +
        field("FPS", b(fps || "—")) +
        field("Draw calls", b(d.drawCalls)) +
        field("Triangles", b(d.triangles)) +
        field("Errors", b(errors.length)) +
        field("Storage", b(d.checks.storage ? "OK" : "!")) +
        small(esc(d.browser)),
    ) +
    note(
      lang(
        "يُصدّر التشخيص معلومات تقنية وأسماء الوظائف فقط، مع ملاحظاتك، دون نتائج التحليل أو نص التقييم.",
        "Données techniques, fonctions et notes. Aucun résultat ni texte d’évaluation.",
        "Technical data, feature usage and notes. No test values or assessment text.",
      ),
    ) +
    '<textarea id="remark" maxlength="1000" rows="3" placeholder="' +
    lang("ملاحظة عن تجربتك", "Vos observations", "Your notes") +
    '"></textarea>' +
    notes.map((n, i) => field(esc(n), btn("delete:" + i, "×"))).join("") +
    flex(
      btn("addNote", lang("حفظ الملاحظة", "Ajouter", "Add note")),
      btn("diag", "JSON", "primary", "save"),
    )
  );
}
function open(which, keep = false, trigger = "items") {
  if (which === "lab" && !atBench() && atPH()) which = "ph";
  if (which === "ph" && !atPH()) which = "lab";
  if (flow) stopFlow(false);
  $("reviewRoot")?.disposeReplay?.();
  if (!keep && which !== pane && which !== "replay") trace(s, "view", which);

  if (!keep && which === "items") {
    near = g.nearby(s.world.pose);
    record(
      s,
      "proximity",
      "Q",
      {},
      {
        trigger,
        range: reach,
        visible: near.map((t) => ({ id: t.id, m: rounded(t.d, 2) })),
        held: s.world.hand,
      },
    );
    save();
  }
  if (!keep && which === "guide") record(s, "help", "TH-01");
  pane = which;
  features.add(which);
  const w = words(),
    view = {
      map: routeView,
      intake: intakeView,
      items: itemsView,
      lab: labView,
      ph: () => phView(s, lang, w),
      paired: () =>
        pairedReport(s, lang) +
        flex(
          btn("print", lang("طباعة", "Imprimer", "Print"), "primary"),
          btn("journal", w.journal),
        ),
      report: reportView,
      journal: journalView,
      replay: () => '<div id="reviewRoot"></div>',
      settings: settingsView,
      help: helpView,
      scenario: scenarioView,
      diagnostics: diagnosticsView,
      object: objectView,
      info: () =>
        item.startsWith("MB-")
          ? opticalView()
          : item.startsWith("W-")
            ? card(
                badge(item) +
                  h(local(devInfo[item])) +
                  note(
                    lang(
                      "حاوية تعليمية في إدارة النفايات. لا توجد عملية تفريغ أو فرز مفعّلة هنا.",
                      "Bac de démonstration. Tri non simulé.",
                      "Display bin. Sorting is not simulated.",
                    ),
                  ),
              )
            : card(
                badge(item) +
                  " " +
                  badge("L2") +
                  h(local(devInfo[item])) +
                  lang(
                    "تعريف بصري فقط. لا يصدر الجهاز قياسًا في هذه النسخة.",
                    "Présentation uniquement. Mesure non simulée.",
                    "Identification only. No measurement simulation.",
                  ),
              ),
      last: () => reportView(s.decisions.at(-1)),
      documents: () => recordsView(s, lang),
      guide: () =>
        card(guide()) +
        flex(btn("lab", w.lab, "primary"), btn("intake", w.intake)),
    };
  display(
    w[which] ||
      {
        documents: lang(
          "ملف التجهيزات",
          "Dossier des équipements",
          "Equipment records",
        ),
        guide: "TH–01 · EDTA",
        info: item,
        object: local(objects[item]),
        last: w.report,
      }[which],
    view[which](),
    {
      intake: "report",
      documents: "journal",
      ph: "lab",
      paired: "report",
      guide: "lab",
      last: "report",
      diagnostics: "settings",
      replay: "journal",
      scenario: "lab",
    }[which] || which,
    ["map", "replay"].includes(which),
    keep,
  );
  if (which === "ph") refreshMeter(s, lang);
  if (which === "replay") mountReplay($("reviewRoot"), s, cfg.lang);
}
function rejected(action, reason, params = {}) {
  denied(s, action, reason, params);
  save();
}
function opError(e) {
  const map = refusalMessages(lang);
  if (e.message === "clearFirst" && s.lab.flask.recorded)
    map.clearFirst = lang(
      "سُجّلت القراءة. أفرغ الدورق قبل أي إضافة أو قياس آخر.",
      "Mesure enregistrée. Vider avant tout ajout ou mesure.",
      "Reading saved. Empty before adding or measuring again.",
    );
  if (!map[e.message]) fail(e);
  post(map[e.message] || e.message, true);
}

// A held control requests fixed increments. No hidden endpoint or clock catch-up.
let flow = null;
function stopFlow(refresh = true) {
  if (!flow) return;
  clearTimeout(flow.timer);
  const step = flow.step;
  flow = null;
  g.turnValve(0);
  dirty = true;
  trace(s, "release", "dose." + step);
  save();
  if (refresh && pane === "lab" && method === "TH-01") open("lab", true);
}
function pulse() {
  if (!flow) return;
  if (
    pane !== "lab" ||
    method !== "TH-01" ||
    document.hidden ||
    !atBench() ||
    !flow.button.isConnected
  ) {
    stopFlow();
    return;
  }
  try {
    operate(s, "dose", flow.step, "hold");
    $("toast").hidden = true;
    g.turnValve(flow.step);
  } catch (e) {
    rejected("dose", e.message, { amount: flow.step, input: "hold" });
    stopFlow();
    opError(e);
    return;
  }
  update();
  const t = document.createElement("template");
  t.innerHTML = labView();
  $("content")
    .querySelector(".measure")
    .replaceWith(t.content.querySelector(".measure"));
  const glass = $("content").querySelector("[data-lens]");
  if (glass) glass.replaceWith(t.content.querySelector("[data-lens]"));
  flow.timer = setTimeout(pulse, flow.first ? 390 : 170);
  flow.first = false;
}
document.addEventListener("pointerdown", (e) => {
  const button = e.target.closest("#holdflow");
  if (!button || flow || !e.isPrimary || e.button !== 0) return;
  e.preventDefault();
  flow = {
    button,
    pointer: e.pointerId,
    first: true,
    step: s.lab.step || 0.05,
  };
  button.dataset.on = "1";
  try {
    button.setPointerCapture(e.pointerId);
  } catch {}
  trace(s, "hold", "dose." + flow.step);
  pulse();
});
for (const k of ["pointerup", "pointercancel", "lostpointercapture"])
  document.addEventListener(
    k,
    (e) => {
      if (flow && flow.pointer === e.pointerId) stopFlow();
    },
    true,
  );
document.addEventListener("pointermove", (e) => {
  if (flow && flow.pointer === e.pointerId) {
    const r = flow.button.getBoundingClientRect();
    if (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    )
      stopFlow();
  }
});
// The original session and settings stay untouched during the whole review.
let home = null,
  visit = null,
  round,
  compactRound = false,
  roundStored = true;
function persistRound() {
  if (!round) return;
  try {
    localStorage.setItem(storageKey, JSON.stringify(round));
    roundStored = true;
  } catch {
    roundStored = false;
  }
}
function snapshot(rating = null) {
  if (!visit) return;
  remember(round, visit, s, cfg.quality, frameWindows, rating);
  persistRound();
}
function resetView() {
  if (flow) stopFlow(false);
  $("reviewRoot")?.disposeReplay?.();
  pane = "";
  remap = "";
  look = null;
  held.clear();
  wasMoving = false;
  panel.innerHTML = "";
  panel.hidden = $("veil").hidden = $("toast").hidden = true;
  document.body.classList.remove("inRound");
  $("roundDock").innerHTML = "";
}
function homeRound() {
  if (!home) {
    if (!round)
      try {
        round = readRound(localStorage.getItem(storageKey));
      } catch {
        round = freshRound();
        roundStored = false;
      }
    home = {
      s,
      cfg,
      method,
      item,
      practiceInputs,
      practiceResult,
      frameLog,
      frameWindows,
      profile,
      fps,
      layers,
      features: [...features],
      notes: [...notes],
    };
    cfg = structuredClone(cfg);
    features.clear();
    notes.length = 0;
  } else snapshot();
  resetView();
  visit = null;
  s = newState();
  method = "TH-01";
  layers = [];
  frameLog = [];
  frameWindows = [];
  profile = 0;
  fps = 0;
  lastLocation = where();
  menu();
  update(false);
  round.preflight = preflight(g.walls, g.targets);
  compactRound = false;
  pane = "tour";
  display(
    lang("مراجعة مجمّعة", "Visite d’évaluation", "Review round"),
    overview(round, lang, cfg.lang, roundStored),
    "journal",
    true,
  );
  panel.querySelector(".tourActions button")?.focus({ preventScroll: true });
}
function leaveRound() {
  if (!home) return;
  snapshot();
  resetView();
  ({
    s,
    cfg,
    method,
    item,
    practiceInputs,
    practiceResult,
    frameLog,
    frameWindows,
    profile,
    fps,
    layers,
  } = home);
  features.clear();
  home.features.forEach((v) => features.add(v));
  notes.splice(0, notes.length, ...home.notes);
  home = null;
  visit = null;
  lastLocation = where();
  profile = 0;
  fastView = false;
  lastDrag = -Infinity;
  g.resize(cfg);
  menu();
  update(false);
  canvas.focus({ preventScroll: true });
}
function launchCase(i) {
  if (!home || !cases[i] || round.preflight?.checks[i]?.ok === false) return;
  snapshot();
  resetView();
  const entry = cases[i],
    old = round.entries[entry.key];
  visit = {
    index: i,
    note: old?.note || "",
    previous: old ? (old.previousVisits || 0) + 1 : 0,
    start: new Date().toISOString(),
  };
  s = makeCase(i);
  lastLocation = where();
  frameWindows = [];
  frameLog = [];
  profile = 0;
  fps = 0;
  method = entry.key === "transfer" ? "DIL-01" : "TH-01";
  practiceInputs = method === "TH-01" ? [] : example(method);
  practiceResult = null;
  document.body.classList.add("inRound");
  menu();
  update(false);
  if (entry.pane) {
    open(entry.pane);
    if (entry.key === "scale" && innerWidth > 640) {
      const tools = panel.querySelector(".meterGrid");
      $("content").scrollTop +=
        tools.getBoundingClientRect().top -
        $("content").getBoundingClientRect().top -
        9;
    }
  } else canvas.focus({ preventScroll: true });
}
function reviewActions(a, k) {
  if (a === "tour") return homeRound();
  if (!home) return;
  if (a === "tourExit") return leaveRound();
  if (a === "shortTour") {
    compactRound = true;
    return launchCase(nextCase(round, -1, true));
  }
  if (a === "pilot") return launchCase(+k);
  if (a === "tourReset") {
    if (
      !confirm(
        lang(
          "بدء جولة جديدة يمسح تقييمات الجولة الحالية فقط. هل حفظت ما تحتاج إليه؟",
          "Effacer uniquement les avis de la visite actuelle ?",
          "Clear only this round's reviews?",
        ),
      )
    )
      return;
    round = freshRound();
    persistRound();
    return homeRound();
  }
  if (a === "tourNote" && visit) {
    const note = $("tourNotes");
    note.hidden = !note.hidden;
    if (!note.hidden) $("tourText").focus();
    else {
      snapshot();
      canvas.focus({ preventScroll: true });
    }
  }
  if (a === "rate" && visit) {
    const i = visit.index;
    snapshot(k);
    visit = null;
    const n = nextCase(round, i, compactRound);
    if (n < 0) return homeRound();
    return launchCase(n);
  }
  if (a === "tourExport") {
    snapshot();
    const report = packet(round);
    report.environment = {
      viewport: [innerWidth, innerHeight],
      lang: ["ar", "fr", "en"][cfg.lang],
      webgl2: !g.renderer.getContext().isContextLost(),
      storage: roundStored,
    };
    return download("review", report);
  }
}

function act(keyName) {
  if (flow) stopFlow(false);
  const [a, k, v] = keyName.split(":"),
    w = words();
  if (
    [
      "tour",
      "pilot",
      "tourExit",
      "tourNote",
      "rate",
      "tourReset",
      "shortTour",
      "tourExport",
    ].includes(a)
  )
    return reviewActions(a, k);
  if (home && !visit) return a === "close" ? leaveRound() : undefined;
  if (
    home &&
    [
      "restore",
      "reset",
      "scenario",
      "backup",
      "export",
      "diag",
      "addNote",
      "delete",
    ].includes(a)
  ) {
    return post(
      lang(
        "عُد إلى فهرس الجولة لتصدير المراجعة، أو اخرج للعودة إلى جلستك.",
        "Exporter via le sommaire ou quitter pour reprendre la séance.",
        "Export via the round overview or leave to return to training.",
      ),
    );
  }
  features.add(a);
  switch (a) {
    case "close":
      return close();
    case "use":
      return interact(focus);
    case "go":
      return jump(k);
    case "observe":
      if (
        !/^MB-OPT[1-4]$/.test(item) ||
        !near.some((t) => t.id === item) ||
        where() !== "MB"
      )
        return;
      record(
        s,
        "observation",
        item,
        {},
        { count: Number(k), expected: [0, 4, 6, 3, 5][Number(item.at(-1))] },
      );
      save();
      return open("info", true);
    case "method":
      if (!atBench() || !Object.hasOwn(methods, k)) return;
      if (k !== method) {
        record(s, "select", "CHM-B01", { method }, { method: k });
        method = k;
        practiceInputs = example(k);
        practiceResult = null;
        save();
      }
      return open("lab");
    case "clearPractice":
      trace(s, "option", "defaults." + method);
      practiceInputs = example(method);
      practiceResult = null;
      return open("lab");
    case "calculate": {
      if (!atBench() || method === "TH-01") return;
      const fields = [0, 1, 2, 3].map((i) => $("v" + i));
      if (!fields.every((el) => el.reportValidity()))
        return rejected(method, "field", {
          invalid: fields
            .map((el, i) => (el.validity.valid ? -1 : i))
            .filter((i) => i >= 0),
        });
      practiceInputs = fields.map((el) => el.valueAsNumber);
      try {
        practiceResult = exercise(s, method, practiceInputs);
      } catch {
        rejected(method, "range", { inputs: practiceInputs });
        return post(
          lang(
            "راجع القيم الموجبة وترتيب الحجمين أو القراءتين.",
            "Vérifier les valeurs positives et l’ordre des volumes.",
            "Check positive values and increasing volumes or readings.",
          ),
          true,
        );
      }
      save();
      return open("lab", true);
    }
    case "ph": {
      if (pane !== "ph" || !atPH()) return;
      operatePH(s, k);
      update();
      open("ph", !["weak", "drift", "replace", "clear"].includes(k));
      if (k === "issue" || k === "hold")
        panel.querySelector(".phReport")?.scrollIntoView({ block: "nearest" });
      return;
    }
    case "station":
      if (k === "PH-01") {
        if (!atPH()) jump("PH-01");
        if (!atPH()) return;
        record(s, "identify", "PH-01");
        save();
        return open("ph");
      }
      if (k === "CHM") method = "TH-01";
      jump(k);
      return open(k === "CHM" ? "lab" : "intake");
    case "object":
      item = k;
      return open("object");
    case "interact":
      return interact(
        near.find((t) => t.id === k),
        "list",
      );
    case "place":
      if (
        s.world.hand &&
        near.some((t) => t.id === k && t.type === "surface")
      ) {
        takeOrPlace(s.world.hand, k);
        open("lab");
      }
      return;
    case "inspect":
      inspect(s);
      break;
    case "receive":
      receive(s, k);
      break;
    case "dispatch":
      if (!carry(s, "sample", "CHM", true)) {
        rejected("dispatch", "noSlot");
        return post(
          lang(
            "حرّر موضعًا على طاولة CHM.",
            "Libérer une place à CHM.",
            "Clear a slot at CHM.",
          ),
          true,
        );
      }
      post(
        lang("وصلت العينة إلى CHM.", "Échantillon à CHM.", "Sample at CHM."),
      );
      break;
    case "ppe":
      return togglePPE();
    case "link": {
      if (!atBench() || pane !== "documents") return;
      try {
        operate(s, "linkRecord", k);
      } catch (e) {
        rejected("linkRecord", e.message);
        return opError(e);
      }
      update();
      return open("documents", true);
    }
    case "op": {
      const expanded = $("content").querySelector("details[open]");
      const reading = k === "initial" || (k === "measure" && s.lab.manual);
      const arg = reading
        ? parseLevel($("scaleInput")?.value ?? "")
        : v
          ? Number(v)
          : undefined;
      const draft = $("scaleInput")?.value;
      const volumeDraft = $("volumeInput")?.value;
      const volume =
        k === "measure" && volumeDraft?.trim()
          ? parseLevel(volumeDraft)
          : undefined;
      try {
        operate(s, k, arg, "single", volume);
        $("toast").hidden = true;
      } catch (e) {
        rejected(
          k,
          e.message,
          reading
            ? {
                entered: arg ?? null,
                ...(volume === undefined ? {} : { calculated: volume }),
              }
            : { amount: arg ?? null },
        );
        opError(e);
        return;
      }
      update();
      open("lab", true);
      if (expanded) $("content").querySelector("details").open = true;
      if (draft && !reading && $("scaleInput")) $("scaleInput").value = draft;
      if (volumeDraft && !reading && $("volumeInput"))
        $("volumeInput").value = volumeDraft;
      return;
    }
    case "decide":
      if (!$("reported").reportValidity())
        return rejected("decision", "reported");
      decide(
        s,
        $("choice").value,
        Number($("confidence").value),
        $("memo").value,
        $("reported").value === "" ? null : $("reported").valueAsNumber,
      );
      save();
      return open("last");
    case "evidence": {
      trace(s, "view", "evidence." + k);
      const e = s.events[Number(k) - 1];
      display(
        "E" + e.id + " · " + esc(e.type),
        card(
          field("UTC", b(e.time)) +
            field(w.map, b(e.location)) +
            field("ID", b(e.target)) +
            '<pre dir="ltr" style="font:12px/1.6 monospace;white-space:pre-wrap;overflow-wrap:anywhere">' +
            esc(
              JSON.stringify(
                {
                  pose: e.pose,
                  before: observed(e.before),
                  after: observed(e.after),
                  refs: e.refs,
                },
                null,
                2,
              ),
            ) +
            "</pre>",
        ) + btn("last", w.report, "primary", "report"),
        "journal",
      );
      return;
    }
    case "print":
      trace(s, "print", pane === "paired" ? "paired" : "report");
      save();
      return window.print();
    case "export":
      trace(s, "export", "activity");
      save();
      return download("activity", professional(s));
    case "backup":
      trace(s, "export", "backup");
      save();
      return download("backup", s);
    case "restore":
      return $("import").click();
    case "addNote":
    case "diag": {
      const n = $("remark").value.trim();
      if (n) notes.push(n);
      if (a === "diag") {
        trace(s, "export", "diagnostic");
        save();
        download("diagnostics", diagnostics());
      }
      return open("diagnostics", true);
    }
    case "delete":
      notes.splice(+k, 1);
      return open("diagnostics", true);
    case "remap":
      remap = k;
      post(
        lang(
          "اضغط حرفًا أو رقمًا غير محجوز.",
          "Appuyer sur une lettre ou un chiffre libre.",
          "Press an unused letter or number.",
        ),
      );
      return;
    case "keyreset":
      cfg.keys = { ...defaults.keys };
      break;
    case "night":
      s.world.night = !s.world.night;
      record(s, "lighting", "sky", {}, { night: s.world.night });
      break;
    case "full":
      trace(s, "option", "fullscreen");
      (document.fullscreenElement
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen()
      ).catch(() => post("Fullscreen unavailable", true));
      return;
    case "reset": {
      if (!$("seed").checkValidity() || $("seed").value === "")
        return post("0 – 99999", true);
      method = "TH-01";
      s = newState($("case").value, +$("seed").value);
      frameWindows = [];
      frameLog = [];
      profile = 0;
      lastLocation = where();
      stored = true;
      g.sync();
      jump("SMP");
      return open("intake");
    }
    default:
      return open(a);
  }
  update();
  if (pane) open(pane, true);
}
document.addEventListener("click", (e) => {
  if (e.detail === 0 && e.target.closest("#holdflow"))
    return act("op:dose:" + (s.lab.step || 0.05));
  let a = e.target.closest("[data-act]");
  if (a) act(a.dataset.act);
});
$("location").onclick = () => open("map");
$("veil").onclick = () => close();
document.addEventListener("input", (e) => {
  const el = e.target,
    k = el.dataset.set;
  if (el.id === "tourText" && visit) {
    visit.note = el.value;
    return;
  }
  if (/^v[0-3]$/.test(el.id) && $("calculation")) {
    practiceInputs[Number(el.id[1])] = Number.isFinite(el.valueAsNumber)
      ? el.valueAsNumber
      : null;
    practiceResult = null;
    $("calculation").innerHTML = "";
  }
  if (el.id === "filter")
    document
      .querySelectorAll(".roomlist button")
      .forEach(
        (o) =>
          (o.hidden = !o.textContent
            .toLowerCase()
            .includes(el.value.trim().toLowerCase())),
      );
  if (el.id === "confidence") $("confidenceVal").textContent = el.value + " %";
  if (k && el.type === "range") {
    cfg[k] = +el.value;
    $("out-" + k).textContent = el.value;
    dirty = true;
  }
});
document.addEventListener("change", async (e) => {
  const el = e.target,
    k = el.dataset.set;
  if (k) {
    trace(
      s,
      "option",
      k + ":" + (el.type === "checkbox" ? Number(el.checked) : +el.value),
    );
    cfg[k] = el.type === "checkbox" ? el.checked : +el.value;
    g.resize(cfg);
    dirty = true;
    menu();
    save();
    if (k === "lang") open("settings", true);
  }
  if (el.dataset.layer != null) {
    const i = +el.dataset.layer;
    trace(s, "layer", i + ":" + Number(el.checked));
    layers = el.checked ? [...layers, i] : layers.filter((v) => v !== i);
    $("plan").innerHTML = planSvg(s.world.pose, cfg.lang, layers);
  }
  if (!home && el.id === "import" && el.files[0]) {
    try {
      if (el.files[0].size > 12e6) throw Error("size");
      const j = restore(await el.files[0].text());
      if (home) return;
      resolvePosition(j, true);
      if (
        !confirm(
          lang(
            "استبدال الجلسة النشطة بالنسخة المختارة؟",
            "Remplacer la session ?",
            "Replace the active session?",
          ),
        )
      )
        return;
      method = "TH-01";
      s = j;
      frameWindows = [];
      frameLog = [];
      profile = 0;
      stored = true;
      lastLocation = where();
      record(s, "resume", "backup");
      close();
      update();
    } catch {
      post(
        lang(
          "ملف غير صالح أو إصدار غير متوافق.",
          "Fichier incompatible.",
          "Incompatible file.",
        ),
        true,
      );
    }
  }
});
function pointer(e) {
  const p = canvas.getBoundingClientRect();
  return g.hit(
    near,
    ((e.clientX - p.left) * 2) / p.width - 1,
    1 - ((e.clientY - p.top) * 2) / p.height,
  );
}
canvas.addEventListener("pointerdown", (e) => {
  if (pane || e.button !== 0) return;
  look = [e.clientX, e.clientY, 0];
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener("pointermove", (e) => {
  if (!look || pane) return;
  const dx = e.clientX - look[0],
    dy = e.clientY - look[1];
  look = [e.clientX, e.clientY, look[2] + Math.abs(dx) + Math.abs(dy)];
  if (cfg.static) return;
  let p = s.world.pose;
  if (dx || dy) lastDrag = performance.now();
  p[2] -= dx * cfg.mouse;
  p[3] = Math.max(-1.33, Math.min(1.33, p[3] - dy * cfg.mouse));
  dirty = true;
});
canvas.addEventListener("pointerup", (e) => {
  if (!look) return;
  let click = look[2] < 6;
  look = null;
  if (click) {
    const t = pointer(e);
    if (!pane) interact(t, "pointer");
  } else {
    trace(s, "look");
    save();
  }
});
canvas.addEventListener("pointercancel", () => (look = null));
const shortcuts = {
  KeyM: "map",
  KeyQ: "items",
  KeyR: "intake",
  KeyL: "lab",
  KeyJ: "journal",
  KeyH: "help",
  KeyP: "settings",
  Home: "go:EXT",
};
window.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.altKey || e.metaKey || !g) return;
  const c = e.code;
  if (e.target.id === "tourText") {
    if (c === "Escape") {
      e.preventDefault();
      act("tourNote");
    }
    return;
  }
  if (c === "F8" && !e.repeat && !remap) {
    e.preventDefault();
    return act("tour");
  }
  if (home && !visit && c !== "Escape") return;
  if (
    c === "Enter" &&
    ["scaleInput", "volumeInput"].includes(e.target.id) &&
    !e.repeat
  ) {
    e.preventDefault();
    return act(
      s.lab.flask.optical?.first == null ? "op:initial" : "op:measure",
    );
  }
  if (remap) {
    if (c === "Escape") {
      remap = "";
      return;
    }
    if (
      !/^(Key[A-Z]|Digit[0-9])$/.test(c) ||
      c in shortcuts ||
      Object.values(cfg.keys).includes(c)
    )
      return post(
        lang("المفتاح محجوز", "Touche réservée", "Key reserved"),
        true,
      );
    trace(s, "option", "remap." + remap);
    cfg.keys[remap] = c;
    remap = "";
    save();
    menu();
    open("settings", true);
    return;
  }
  if (flow && c === "Escape") {
    e.preventDefault();
    stopFlow();
    return;
  }
  if (c === "Escape" && !e.repeat) {
    e.preventDefault();
    return pane ? close() : open("settings");
  }
  if (pane) {
    if (c === "Enter" && e.target.tagName === "g" && e.target.dataset.act)
      act(e.target.dataset.act);
    if (
      !["INPUT", "SELECT", "TEXTAREA"].includes(e.target.tagName) &&
      shortcuts[c] &&
      !e.repeat
    ) {
      e.preventDefault();
      if (shortcuts[c] === pane) close();
      else act(shortcuts[c]);
    }
    return;
  }
  if (c in shortcuts) {
    e.preventDefault();
    if (!e.repeat) act(shortcuts[c]);
    return;
  }
  if (c === cfg.keys.use || c === cfg.keys.grab) {
    if (e.repeat) return;
    e.preventDefault();
    if (c === cfg.keys.use) interact(focus);
    else {
      let type = s.world.hand ? "surface" : "item";
      interact(
        focus?.type === type ? focus : near.find((t) => t.type === type),
        "grab",
      );
    }
    return;
  }
  if (
    !cfg.static &&
    [
      ...Object.values(cfg.keys),
      "ArrowLeft",
      "ArrowRight",
      "ArrowUp",
      "ArrowDown",
      "PageUp",
      "PageDown",
    ].includes(c)
  ) {
    e.preventDefault();
    if (cfg.step && ["ArrowLeft", "ArrowRight"].includes(c)) {
      if (!e.repeat) {
        s.world.pose[2] += ((c === "ArrowLeft" ? 1 : -1) * Math.PI) / 12;
        trace(s, "look", "step");
        dirty = true;
      }
      return;
    }
    held.add(c);
  }
});
window.addEventListener("keyup", (e) => held.delete(e.code));
window.addEventListener("focus", () => {
  if (g && pane !== "replay") trace(s, "return");
});
window.addEventListener("blur", () => {
  if (g && pane !== "replay") trace(s, "unfocused");
  if (flow) stopFlow();
  held.clear();
  look = null;
  save();
});
window.addEventListener("pagehide", () => {
  if (flow) stopFlow(false);
  snapshot();
  save();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    if (flow) stopFlow();
    snapshot();
    held.clear();
    look = null;
  }
  if (pane !== "replay")
    trace(s, "visibility", document.hidden ? "hidden" : "visible");
  save();
});
window.addEventListener("resize", () => {
  if (g) g.resize(cfg);
  dirty = true;
});
function frame(time) {
  if (pane === "ph") refreshMeter(s, lang);
  const p = s.world.pose,
    dt = Math.min(0.1, Math.max(0.001, (time - last) / 1000));
  last = time;
  if (!pane && held.size && !cfg.static) {
    const on = (k, q) => Number(held.has(cfg.keys[k] || k) || held.has(q));
    const f = on("forward", "ArrowUp") - on("back", "ArrowDown"),
      r = on("right") - on("left");
    p[2] += (on("ArrowLeft") - on("ArrowRight")) * dt * 1.4;
    p[3] = Math.max(
      -1.33,
      Math.min(1.33, p[3] + (on("PageUp") - on("PageDown")) * dt),
    );
    const dist = (cfg.speed * dt) / Math.max(1, Math.hypot(f, r));
    const a = Math.sin(p[2]),
      c = Math.cos(p[2]);
    const mx = p[0],
      mz = p[1];
    move(
      p,
      (r * c - f * a) * dist,
      (-f * c - r * a) * dist,
      g.walls,
      s.world.open,
    );
    if (f || r)
      trace(s, Math.hypot(mx - p[0], mz - p[1]) < 0.0001 ? "barrier" : "walk");
    else trace(s, "turn");
    dirty = true;
    if (lastLocation !== where()) {
      record(s, "walk", where(), { zone: lastLocation }, { zone: where() });
      lastLocation = where();
      top();
    }
    if (time - lastSave > 1300) save();
  } else if (wasMoving) save();
  wasMoving = !!held.size;
  // Only the 3D drawing buffer changes. Restore the selected quality at rest.
  const moveView = !!(
    cfg.motionScale &&
    !cfg.static &&
    cfg.quality < 2 &&
    !pane &&
    (wasMoving || time - lastDrag < 170)
  );
  if (fastView !== moveView) {
    fastView = moveView;
    g.resize(cfg, fastView);
    dirty = true;
  }
  if (dirty) {
    g.draw(
      p,
      cfg,
      pane === "ph" ? "ph" : pane === "lab" && atBench() && method === "TH-01",
    );
    frameCount++;
    if (!pane) {
      near = g.nearby(p);
      focus = g.hit(near);
      context();
    }
    if (!profile || time - lastFPS > 3000 || (dt > 0.09 && !held.size)) {
      lastFPS = time;
      profile = 0;
    }
    profile++;
    if (time - lastFPS >= 700 && profile > 2) {
      fps = rounded((1000 * (profile - 1)) / (time - lastFPS), 1);
      frameLog.push(fps);
      frameWindows.push({
        at: new Date().toISOString(),
        event: s.events.length,
        zone: where(),
        mode: pane || "world",
        quality: cfg.quality,
        intervals: profile - 1,
        reduced: fastView,
        resolution: [canvas.width, canvas.height],
        windowMs: Math.round(time - lastFPS),
        fps,
      });
      if (frameWindows.length > 100) frameWindows.shift();
      if (frameLog.length > 500) frameLog.shift();
      top();
      lastFPS = time;
      profile = 0;
    }
    dirty = false;
  }
  requestAnimationFrame(frame);
}
try {
  initial = new Date().toISOString();
  g = createScene(canvas, () => s);
  g.resize(cfg);
  g.draw(s.world.pose, cfg);
  resolvePosition(s);
  lastLocation = where();
  if (recovered) record(s, "resume", "local");
  menu();
  update();
  loadTime = Math.round(performance.now());
  $("loader").hidden = true;
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    save();
    $("loader").hidden = false;
    $("loader").querySelector("span").textContent = lang(
      "توقف العرض. أعد فتح الملف لاستئناف الجلسة.",
      "Rechargez le fichier.",
      "Reload to resume.",
    );
    fail("WebGL context lost");
  });
  if (recovered)
    post(
      lang("استعيدت جلستك المحلية.", "Session restaurée.", "Session restored."),
    );
  requestAnimationFrame(frame);
} catch (e) {
  fail(e);
  $("loader").querySelector("span").textContent =
    "تعذّر تحميل المشهد. تحقّق من تفعيل WebGL 2 في Firefox أو Chromium.  •  " +
    String(e.message).slice(0, 120);
}
