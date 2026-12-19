import { group, causes } from "./study.mjs";
import { demonstration } from "./study-demo.mjs";
const el = (id) => document.getElementById(id);
const byCode = {
  document: "تطابق معرّف الجهاز بعد محاولة ربط غير مطابقة.",
  subtraction: "صُحّح حساب الفرق على الجزء نفسه.",
  optics: "الفرق صحيح مع ملاحظة على المحاذاة أو القراءة.",
  reissued: "صدرت نتيجة بعد تعليق أو حجب سابق.",
  reported: "صدرت نتيجة تدريبية.",
  blocked: "طُلب إصدار النتيجة دون استيفاء الأدلة.",
  confidence: "حُجب طلب الإصدار رغم ثقة معلنة لا تقل عن 80٪.",
  withheld: "عُلّقت النتيجة مع نقص في الأدلة.",
  rejected: "رُفضت العينة بعد ثبوت اختلاف الهوية.",
  stabilized: "أُعيدت القراءة بعد استقرار الجزء نفسه.",
  probeChange: "نجح التحقّق بعد استبدال القطب عقب تحقّق فاشل.",
  newCheck: "نجح تحقّق لاحق على القطب نفسه.",
  unverified: "سُجّلت قراءة قبل التحقّق المستقل.",
  heldReady: "عُلّقت النتيجة رغم اكتمال الأدلة.",
  slope: "كفاءة الميل خارج حدود التمرين.",
  range: "نقطتا المعايرة لا تحيطان بالمجال المتوقع.",
  deviation: "تجاوز خطأ محلول التحقّق حدّ التمرين.",
};
let report,
  active,
  filter = "all",
  nameList = [],
  sequence = 0;
const outcomes = {
  issued: "صدرت",
  blocked: "حُجبت",
  held: "عُلّقت",
  rejected: "رُفضت",
  none: "دون قرار",
};
const n2 = (n) => String(n).padStart(2, "0");
const stat = (n, title, desc, path, color) =>
  `<div class="stat"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="${color}" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"><path d="${path}"/></svg><b>${n}</b><strong>${title}</strong><small>${desc}</small></div>`;
function display(v, demo, names = []) {
  report = { ...v, synthetic: demo };
  nameList = names;
  const t = v.totals,
    { duplicates, invalid, conflicts, prepared } = v.excluded;
  const count = (arr) => arr.map((s) => "#" + s).join("، ");
  const excluded = [
    invalid.length && "ملف غير مدعوم أو غير مكتمل " + count(invalid),
    duplicates.length && "تكرار أو نسخة أقصر " + count(duplicates),
    ...conflicts.map((c) => "تعارض " + count(c)),
    prepared.length && "إعداد آلي " + count(prepared),
  ].filter(Boolean);
  const msg = demo
    ? "عرض توضيحي من ثلاث جلسات اصطناعية. اختيار ملفاتك يستبدل المثال بالكامل."
    : `الملفات المختارة ${t.files}. ${excluded.join(" • ")}`;
  el("notice").textContent = msg;
  el("notice").className = excluded.length ? "warn" : "";
  el("results").innerHTML = `<section class="stats">
 ${stat(t.sessions, "جلسات مستقلة", "بعد استبعاد النسخ المكررة", "M4 6h16v15H4zM8 3h8v5H8zM8 13h8M8 17h5", "#76e4d0")}
 ${stat(t.attention, "للمراجعة", "تتضمن دليلًا يحتاج إلى تفسير", "M12 3L2 21h20L12 3zM12 10v4M12 17v.1", "#b16b28")}
 ${stat(t.repairs, "تصحيح لاحق", "تضم محاولة وتغييرًا مؤيدًا بدليل", "M21 12a9 9 0 1 1-4-7M8 11l4 4 9-10", "#078274")}
 ${stat(t.dual, "التحليلان معًا", "قرار لكل من الصلابة وpH", "M2 3h8v18H2zM14 3h8v18h-8zM5 8h2M17 8h2M5 12h2M17 12h2", "#327392")}
 </section>
 <div class="bar"><h2>آخر قرار لكل تحليل</h2><div class="buttons">
 <select id="filter" aria-label="عرض الجلسات"><option value="all">كل الجلسات</option><option value="attention">للمراجعة</option><option value="repair">تصحيح لاحق</option><option value="dual">التحليلان معًا</option></select>
 <button class="light" id="print">طباعة المحدّد</button><button id="save">تصدير ملخص المجموعة</button>
 <button class="light" id="clear">مسح العرض</button></div></div>
 <div class="causes" id="causes"></div>
 <div class="grid"><section class="panel"><h3>الجلسات حسب ترتيب الملفات</h3><div class="list" id="rows"></div></section>
 <section class="panel" id="details" aria-live="polite"></section></div>`;
  filter = "all";
  active = 0;
  el("save").disabled = !t.sessions;
  el("filter").onchange = (e) => {
    filter = e.target.value;
    active = 0;
    render();
  };
  el("clear").onclick = () => {
    sequence++;
    display(group().finish(), false);
    el("notice").textContent =
      "مُسحت المجموعة من العرض. ملفاتك الأصلية محفوظة على جهازك.";
  };
  el("print").onclick = () => window.print();
  el("save").onclick = () => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }),
    );
    link.download = report.synthetic
      ? "VIRTULAB-study-example.json"
      : "VIRTULAB-study.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  };
  render();
}
const method = (label, d) =>
  `<span class="${d.last || "empty"}">${outcomes[d.last || "none"]}<bdi>${label} ${d.ref ? "· E" + d.ref : ""}</bdi></span>`;
function render() {
  const selected = report.reasons.find(
    (v) => v.method + "/" + v.code === filter,
  );
  const prior = el("filter").querySelector("[data-pinned]");
  if (prior) prior.remove();
  if (selected) {
    const option = document.createElement("option");
    option.value = filter;
    option.dataset.pinned = "1";
    option.textContent = "حسب سبب الحجب";
    el("filter").append(option);
  }
  el("filter").value = filter;
  el("causes").innerHTML = report.reasons.length
    ? "<strong>أسباب الحجب حسب عدد الجلسات</strong>" +
      report.reasons
        .map(
          (v) =>
            `<button title="اختيار السبب أو إلغاء اختياره" aria-pressed="${v === selected}" data-reason="${v.method}/${v.code}"><bdi>${v.method === "PH-01" ? "pH" : "TH"}</bdi> · ${causes[v.method][v.code]} (${v.sessions})</button>`,
        )
        .join("")
    : "";
  el("causes").onclick = (ev) => {
    const button = ev.target.closest("[data-reason]");
    if (!button) return;
    filter = filter === button.dataset.reason ? "all" : button.dataset.reason;
    active = 0;

    render();
    el("causes")
      .querySelector('[data-reason="' + button.dataset.reason + '"]')
      .focus({ preventScroll: true });
  };
  const visible = report.rows.filter((r) =>
    selected
      ? r.stops.some(
          (v) => v.method === selected.method && v.code === selected.code,
        )
      : filter === "all" ||
        (filter === "dual"
          ? r.TH.count && r.PH.count
          : r.notes.some((n) => n.kind === filter)),
  );
  const item = visible.find((r) => r.file === active) || visible[0];
  active = item?.file;
  el("print").disabled = !item;
  el("rows").innerHTML =
    visible
      .map(
        (r) =>
          `<button class="session ${r === item ? "chosen" : ""}" aria-pressed="${r === item}" data-slot="${r.file}"><span>ملف ${n2(r.file)}<small>الوقائع ${r.events} · الملاحظات ${r.notes.length}</small></span>${method("TH", r.TH)}${method("pH", r.PH)}</button>`,
      )
      .join("") || '<p class="blank">لا توجد جلسات تطابق هذا الاختيار.</p>';
  el("rows").onclick = (e) => {
    const button = e.target.closest("[data-slot]");
    if (button) {
      active = Number(button.dataset.slot);
      render();
      el("rows").querySelector(".chosen").focus({ preventScroll: true });
    }
  };
  if (!item) {
    el("details").innerHTML =
      '<p class="blank">اختر ملفات نشاط أو نسخًا احتياطية صالحة، أو غيّر مرشّح العرض.</p>';
    return;
  }
  const notes = item.notes.slice(-150).reverse();
  const stops = item.stops
    .slice(-30)
    .reverse()
    .map(
      (stop) =>
        `<div class="line attention"><bdi>${stop.method}</bdi><span>حجب الإصدار · ${causes[stop.method][stop.code]}</span><bdi dir="ltr">${stop.refs
          .slice(-2)
          .map((id) => "E" + id)
          .join(" · ")}${stop.refs.length ? " → " : ""}E${stop.id}</bdi></div>`,
    )
    .join("");
  el("details").innerHTML =
    `<div class="rowHead"><h3>أدلة الملف ${n2(item.file)}</h3><small dir="ltr">v${item.version}</small></div><div class="meta">أوامر مرفوضة &nbsp; ${item.attempts ?? "—"} &nbsp; · &nbsp; القرارات &nbsp; ${item.TH.count + item.PH.count} ${item.notes.length > 150 ? " · آخر 150 ملاحظة" : ""}<div id="localName"></div></div>
 <div class="list">${stops}${notes.map((n) => `<div class="line ${n.kind}"><bdi>${n.method}</bdi><span>${byCode[n.code] || "ملاحظة مرتبطة بدليل"}</span><bdi dir="ltr">${n.events.map((s) => "E" + s).join(" → ")}</bdi></div>`).join("") || '<p class="blank">لم تتعرّف القواعد على نمط من الأنماط المدعومة. لا يعني ذلك خلو العمل من الأخطاء.</p>'}</div>`;
  el("localName").textContent = nameList[item.file - 1] || "";
}
function demo() {
  sequence++;
  const b = group();
  for (const d of demonstration()) b.ingest(JSON.stringify(d));
  display(b.finish(), true);
}
el("sample").onclick = demo;
el("pick").onclick = () => el("files").click();
el("files").onchange = async () => {
  const files = [...el("files").files];
  el("files").value = "";
  if (!files.length) return;
  const index = ++sequence;
  if (
    files.length > 60 ||
    files.some((f) => f.size > 12000000) ||
    files.reduce((n, f) => n + f.size, 0) > 48000000
  ) {
    el("notice").className = "warn";
    el("notice").textContent =
      "تجاوز الاختيار حدود القراءة. بقيت المجموعة السابقة دون تغيير." +
      (report.synthetic ? " المعروض مثال اصطناعي." : "");
    return;
  }
  const b = group();
  for (let i = 0; i < files.length; i++) {
    el("notice").textContent = "قراءة الملف " + (i + 1) + " من " + files.length;
    let raw = "";
    try {
      raw = await files[i].text();
    } catch {}
    if (index !== sequence) return;
    b.ingest(raw);
  }
  display(
    b.finish(),
    false,
    files.map((f) => f.name),
  );
};
demo();
