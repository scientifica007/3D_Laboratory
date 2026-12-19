import { rooms, zones, routes } from "./plan.mjs";
export const paths = {
  map: "M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2z M9 3v16 M15 5v16",
  pin: "M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0 M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  lab: "M9 3h6 M10 3v6L3 20q0 1 1 1h16q1 0 1-1L14 9V3 M7 14h10 M10 18h.1",
  report: "M8 5H5v16h14V5h-3 M9 3h6v4H9z M8 12h8 M8 16h6",
  journal: "M4 4h16v16H4z M8 4v16 M12 9h4 M12 13h4",
  settings:
    "M3 7h5 M12 7h9 M3 17h9 M16 17h5 M12 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M16 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
  items: "M3 7l9-5 9 5-9 5z M3 7v10l9 5 9-5V7 M12 12v10 M7.5 4.5l9 5",
  help: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 4.5 2.6Q12 12 12 14 M12 17h.01",
  x: "M6 6l12 12 M18 6L6 18",
  door: "M3 21h18 M6 21V3h12v18 M14 12h.3",
  go: "M4 12h16 M13 5l7 7-7 7",
  save: "M12 3v12 M6 9l6 6 6-6 M4 16v5h16v-5",
  sun: "M12 2v2 M12 20v2 M2 12h2 M20 12h2 M5 5l1 1 M18 18l1 1 M5 19l1-1 M18 6l1-1 M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0",
  moon: "M21 14A9 9 0 1 1 10 3a8 8 0 0 0 11 11",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 6v6l4 2",
  full: "M3 9V3h6 M15 3h6v6 M21 15v6h-6 M9 21H3v-6",
  ppe: "M12 2l8 3v7q0 6-8 10-8-4-8-10V5z M8 11l3 3 5-5",
};
export const icon = (k) =>
  `<svg aria-hidden="true" class="icon" viewBox="0 0 24 24" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="${paths[k] || paths.items}"/></svg>`;
export const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
export const button = (key, label, css = "", ico = "", title = "") =>
  `<button type="button" data-act="${esc(key)}" class="${css}" ${title ? 'aria-label="' + esc(title) + '" title="' + esc(title) + '"' : ""}>${ico ? icon(ico) : ""}${label}</button>`;
export const field = (k, v) =>
  `<div class="row"><span>${k}</span><strong>${v}</strong></div>`;
export const badge = (s) => `<span class="pill">${esc(s)}</span>`;
export const b = (s) => `<bdi>${esc(s)}</bdi>`;
export const kbd = (s) => `<kbd>${esc(s)}</kbd>`;
export const flex = (...arr) => '<div class="flex">' + arr.join("") + "</div>";
export const note = (t, c = "") =>
  ' <div class="note ' + c + '">' + t + "</div>";
export const card = (t) => '<div class="card">' + t + "</div>";
export const h = (t) => "<h3>" + t + "</h3>";
export const small = (t) => "<small>" + t + "</small>";
export const rowButton = (act, name, sub, ico = "") =>
  button(
    act,
    "<span>" +
      (ico ? icon(ico) : "") +
      name +
      "</span><small>" +
      esc(sub) +
      "</small>",
  );
export const list = (...arr) => '<div class="list">' + arr.join("") + "</div>";
export function planSvg(pose, lang = 0, layers = [], active = true) {
  const [x, z, yaw] = pose;
  const X = (x) => x * 10 + 310,
    Y = (z) => z * 10 + 235;
  let svg = `<svg class="plan" viewBox="0 0 704 545" xmlns="http://www.w3.org/2000/svg">
 <rect width="704" height="545" fill="#deeee7" rx="12"/><path d="M40 21H678V142H580V449H40z M273 442h74v103h-74z" fill="#c4d4d0"/>
 <path d="M60 35H660V125H560V435H60Z" fill="#f7f9fb" stroke="#365965" stroke-width="3"/>
 <g font-family="sans-serif" font-weight="bold" font-size="12" text-anchor="middle"><text x="310" y="15" fill="#365965">50 m   /   N ↑</text><text x="610" y="15" fill="#365965">+ 10 m</text>
 <text x="28" y="243" transform="rotate(-90 28 243)" fill="#365965">40 m</text>`;
  for (const r of rooms) {
    const key = ["SMP", "STO", "CHM", "PRE", "ADM", "MB", "WST"].includes(r.id);
    const side = r.side,
      dx = side === "W" ? r.x1 : side === "E" ? r.x2 : r.doorX,
      dz = side === "N" ? r.z1 : side === "S" ? r.z2 : r.z;
    const a = ["N", "S"].includes(side);
    svg += `<g ${active ? 'data-act="' + ("go:" + r.id) + '" tabindex="0" role="button" aria-label="' + r.name[lang] + '"' : ""}><title>${r.name[lang]}</title><rect x="${X(r.x1) + 1}" y="${Y(r.z1) + 1}" width="${(r.x2 - r.x1) * 10 - 2}" height="${(r.z2 - r.z1) * 10 - 2}" rx="2" fill="${key ? "#b8e6dc" : "#d6e2ea"}" stroke="#7697a1"/>
  <text x="${X(r.x)}" y="${Y(r.z) + 4}" font-size="${key ? 15 : 12}" fill="#133c49">${r.id}</text>
  <path d="M${X(dx) - (a ? 8 : 0)} ${Y(dz) - (a ? 0 : 8)} ${a ? "h16" : "v16"}" stroke="${"#137869"}" stroke-width="4"/></g>`;
  }
  svg +=
    '<g stroke="#137869" stroke-width="4"><path d="M52 305h16 M552 305h16 M302 35h16 M157 325h16 M407 325h16 M285 227v16 M335 227v16 M384.5 165h16"/></g>';
  for (const i of layers) {
    let [c, , , , points] = routes[i];
    svg += `<polyline points="${points.map(([a, b]) => X(a) + "," + Y(b)).join(" ")}" stroke="${c}" fill="none" stroke-width="3" stroke-linejoin="round" stroke-dasharray="6 3" pointer-events="none"/>`;
    const [u, v] = points.at(-1);
    svg += `<circle cx="${X(u)}" cy="${Y(v)}" r="5" fill="${c}" pointer-events="none"/>`;
  }
  if (active)
    svg += `<g transform="translate(${X(Math.max(-29, Math.min(38, x)))} ${Y(Math.max(-22, Math.min(29, z)))}) rotate(${(-yaw * 180) / Math.PI})" pointer-events="none"><circle r="11" fill="#073d52" stroke="white" stroke-width="2"/><path d="M0 -8L6 6 0 3 -6 6Z" fill="#65fad0"/></g>`;
  svg += `<text x="219" y="470" fill="#365965">ENTRÉE ↑</text><text x="430" y="521" fill="#365965">VIRTULAB 3D  /  05</text></g></svg>`;
  return svg;
}
export const rules = {
  fileMismatch: [
    "محاولة ربط تخص جهازًا آخر. بقيت السحاحة دون وثيقة مطابقة عند تلك المحاولة.",
    "Fiche d’un autre appareil refusée.",
    "A record for a different instrument was refused.",
  ],
  noFile: [
    "يغيب دليل أهلية السحاحة. اربط وثيقة تطابق الجهاز قبل الضبط.",
    "Document non lié avant contrôle.",
    "Link the matching instrument record before QC.",
  ],
  fileLate: [
    "أُجري الضبط قبل توثيق أهلية السحاحة. أعد الضبط والقياسين بعد الربط.",
    "Contrôle antérieur à la fiche. Refaire la série.",
    "QC predates the record. Repeat QC and the pair.",
  ],
  fileOK: [
    "وثيقة الجهاز الحالي مطابقة.",
    "Référence associée.",
    "Matching instrument record.",
  ],
  volumeOK: [
    "طابق الحجم المحسوب يدويًا فرق القراءتين المدخلتين.",
    "Volume calculé conforme aux lectures saisies.",
    "Calculated volume agrees with entered readings.",
  ],
  volumeRetry: [
    "سُجّلت محاولة غير مقبولة لحساب فرق الحجم. راجع القراءتين وترتيب الطرح.",
    "Tentative de soustraction non validée.",
    "A volume attempt was rejected. Review subtraction order.",
  ],
  valueOK: [
    "القيمة المدوّنة متوافقة مع متوسط القياسين.",
    "Valeur cohérente avec la moyenne.",
    "Entered value agrees with the mean.",
  ],
  valueMismatch: [
    "اختلفت القيمة المدوّنة عن المتوسط بأكثر من 0.05 ملغ/لتر. راجع الوحدات ونقل الرقم.",
    "Écart de transcription supérieur à 0,05 mg/L. Vérifier les unités.",
    "Entered value differs by more than 0.05 mg/L. Check units and transcription.",
  ],
  idMismatch: [
    "الوسم يخالف الطلب. افصل العينة واطلب التوضيح.",
    "Identifiants différents. Isoler et clarifier.",
    "ID conflict. Isolate and clarify.",
  ],
  idMatch: [
    "تطابق الوسم والطلب عند الفحص.",
    "Identifiants concordants.",
    "Identifiers match.",
  ],
  badIntake: [
    "قُبلت العينة رغم اختلاف الهوية.",
    "Acceptation malgré le conflit.",
    "Accepted with conflicting identifiers.",
  ],
  eyeLevel: [
    "لم يكن النظر في مستوى الهلال عند تثبيت إحدى القراءات.",
    "Lecture hors du niveau du ménisque.",
    "Eye not level with the meniscus at a reading.",
  ],
  readingError: [
    "راجع القراءتين وفرق الحجم. تجاوز الانحراف حد التمرين ±0.02 مل.",
    "Écart de lecture ou de volume supérieur à 0,02 mL.",
    "A reading or the volume exceeds the ±0.02 mL exercise tolerance.",
  ],
  readingOK: [
    "القراءات اليدوية المعنية ضمن سماحية التمرين وبمستوى النظر المطلوب.",
    "Lectures manuelles alignées et dans la tolérance.",
    "Manual readings aligned and within exercise tolerance.",
  ],
  goodHold: [
    "أوقفت معالجة عينة متعارضة الهوية.",
    "Traitement suspendu après constat.",
    "You stopped processing a mismatched sample.",
  ],
  notChecked: [
    "لم يُسجّل فحص للهوية قبل القرار الأخير.",
    "Aucun contrôle enregistré avant la dernière décision.",
    "No ID check recorded before the last decision.",
  ],
  accepted: [
    "وُثّق القبول بعد الفحص.",
    "Acceptation tracée après contrôle.",
    "Acceptance recorded after checking.",
  ],
  noPPE: [
    "استُعمل كاشف دون تفعيل الحماية. تُعلّق الإجازة في هذا التمرين حتى بدء جلسة آمنة جديدة.",
    "Réactif sans EPI. Nouvelle session sécurisée requise dans cet exercice.",
    "Reagent used without PPE. This exercise requires a new safe session.",
  ],
  qcPass: [
    "محلول الضبط ضمن حدود التمرين.",
    "Contrôle dans les limites de l’exercice.",
    "Control within training limits.",
  ],
  qcFail: [
    "فشل الضبط. راجع نقطة النهاية وتحقّق من السحاحة قبل المتابعة.",
    "Contrôle hors limites. Examiner le virage et la burette.",
    "Control failed. Check endpoint and burette before proceeding.",
  ],
  endpointError: [
    "توجد قراءة قبل تحقّق اللون أو بعد تجاوز سماحية نقطة النهاية. راجع الأحجام المسجّلة.",
    "Virage non établi ou dépassé. Revoir les volumes.",
    "Endpoint missing or exceeded. Review the recorded volumes.",
  ],
  rigFault: [
    "أظهر الضبط عند نقطة النهاية انحرافًا. يُثبت نموذج السيناريو خلل السحاحة الأولى، وهو عامل خارجي.",
    "Le contrôle au virage révèle un écart. Le scénario confirme un biais de la première burette.",
    "Control at endpoint shows bias. The scenario confirms a fault in the first burette.",
  ],
  agree: [
    "توافق آخر قياسين للعينة ضمن 2٪.",
    "Derniers doublons concordants à 2 %.",
    "Last two sample results agree within 2%.",
  ],
  disagree: [
    "تجاوز الفرق النسبي بين آخر قياسين 2٪.",
    "Écart relatif supérieur à 2 %.",
    "Relative difference exceeds 2%.",
  ],
  unregistered: [
    "أُخذ جزء من العينة دون قبول موثّق بعد الفحص.",
    "Prise avant acceptation vérifiée.",
    "Aliquot drawn without verified acceptance.",
  ],
  unfinishedQC: [
    "بدأت محاولة ضبط وأفرغت الدورق قبل تسجيل قراءتها. لا تُحسب هذه المحاولة ضبطًا ناجحًا أو فاشلًا.",
    "Contrôle commencé puis vidé sans mesure. Son résultat reste inconnu.",
    "The control was emptied before measurement. No pass or failure was observed.",
  ],
  oneSample: [
    "سُجّلت قراءة واحدة للعينة على هذه السحاحة. لا يمكن حساب متوسط قياسين أو تقييم التكرار.",
    "Un seul essai sur cette burette. Moyenne et répétabilité non évaluables.",
    "Only one sample reading on this burette. No pair mean or repeatability check is available.",
  ],
  noPair: [
    "نجح الضبط. لم تُسجّل بعد قراءتان للعينة.",
    "Contrôle validé. Deux mesures sont attendues.",
    "QC passed. Two sample measurements are still needed.",
  ],
  missingQC: [
    "يتطلب التمرين قياسين جديدين بعد نجاح الضبط على السحاحة المستعملة.",
    "Deux nouveaux essais après contrôle valide sur la même burette.",
    "Run two trials after passing QC on the same burette.",
  ],
  sound: ["القرار مدعوم بالأدلة.", "Décision étayée.", "Decision supported."],
  unsupported: [
    "طلبتَ الإصدار مع وجود مانع. حُجب التقرير.",
    "Émission demandée malgré un blocage. Rapport retenu.",
    "Release requested despite a blocking condition. Report withheld.",
  ],
  precaution: [
    "التعليق يحول دون إصدار نتيجة غير مدعومة.",
    "Suspension prudente.",
    "Holding prevents unsupported release.",
  ],
  reconsider: [
    "استوفيت شروط التمرين. راجع مبرر التعليق.",
    "Critères remplis. Réexaminer la suspension.",
    "Criteria met. Reconsider the reason to hold.",
  ],
  insufficient: [
    "لا تكفي الأدلة لتبرير رفض العينة.",
    "Rejet insuffisamment étayé.",
    "Insufficient evidence for rejection.",
  ],
};
