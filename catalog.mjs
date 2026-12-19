// Generate machine-readable inventories and the printable drawing from the runtime coordinates.
import fs from "node:fs";
import {
  rooms,
  stops,
  viewpoints,
  routes,
  objects,
  surfaces,
  reach,
} from "./src/plan.mjs";
import { initial } from "./src/model.mjs";
import { planSvg } from "./src/ui.mjs";
const dim = {
  ADM: "L2",
  SMP: "L3",
  STO: "L2",
  CHM: "L3",
  PRE: "L2",
  SAF: "L2",
  MB: "L2",
  WST: "L2",
};
const brief = {
  ADM: "واجهة وردهة ومكتب وانتظار وتوجيه",
  SMP: "طلب مشترك للصلابة والأسّ الهيدروجيني وفحص الهوية والتوزيع، ثلاجة وطباعة للعرض",
  STO: "رفوف وخزانة ودرج عاملان، تخزين محدود بمواضع",
  CHM: "منضدة متعددة الأغراض، قياس الصلابة والأس الهيدروجيني وتمرينان حسابيان مستقلان",
  PRE: "سطح لوضع الأدوات، تجهيزات معاينة",
  TRN: "مقاعد وحواسيب",
  QMS: "مكاتب بلا إجراءات جودة عاملة",
  SEN: "مقصورات تصورية دون محاكاة حسية",
  MET: "ميزان وتجهيزات عرض",
  WSH: "أحواض للعرض",
  PHY: "أجهزة عرض",
  INS: "تجهيزات عامة بديلة، لا تحليل آلي",
  SAF: "تبديل حالة الحماية، مطفأة عرض",
  ICT: "خزائن خوادم بصرية",
  MNT: "رفوف للعرض",
  TEC: "تجهيزات خدمات رمزية",
  CLD: "ثلاجات غير حرارية",
  ENV: "منضدة وجهاز عرض",
  WST: "تعريف محلي بثلاث حاويات، رصيد السوائل محاسبي فقط",
  MB: "تجول ومنضدتان وأربعة مجاهر تعليمية ومراجعة ملاحظات هندسية اصطناعية",
};
const roomData = rooms.map((r) => ({
  ...r,
  previewLevel: dim[r.id] || "L1",
  arrival: stops[r.id] || null,
  scope: brief[r.id],
}));
const put = (p, v) => fs.writeFileSync(p, v + "\n");
const table = (p, rows) =>
  put("data/" + p + ".tsv", rows.map((row) => row.join("\t")).join("\n"));
put(
  "data/layout.json",
  JSON.stringify(
    {
      version: 2,
      units: "m",
      axes: "x east, z south, origin at centre of main building",
      envelope: [60, 40],
      footprint: [
        [-25, -20],
        [35, -20],
        [35, -11],
        [25, -11],
        [25, 20],
        [-25, 20],
      ],
      area: 2090,
      viewpoints,
      reach,
      rooms: roomData,
      routes,
      surfaces,
    },
    null,
    2,
  ),
);
table("rooms", [
  [
    "ID",
    "العربية",
    "Français",
    "English",
    "x_min",
    "z_min",
    "x_max",
    "z_max",
    "m²",
    "نوع التجهيز",
    "النطاق",
  ],
  ...roomData.map((r) => [
    r.id,
    ...r.name,
    r.x1,
    r.z1,
    r.x2,
    r.z2,
    r.area,
    r.previewLevel,
    r.scope,
  ]),
]);
const devices = [
  [
    "CHM-B01",
    "CHM",
    "منضدة تحاليل متعددة الأغراض",
    1,
    "L3",
    "TH-01 وتمرينان حسابيان DIL-01 وVOL-01",
  ],
  [
    "MB-OPT1..4",
    "MB",
    "مجاهر تعليمية",
    4,
    "L2",
    "مشاهد هندسية اصطناعية وتسجيل ملاحظات",
  ],
  [
    "MB-REG / MB-REV",
    "MB",
    "سجل ومراجعة",
    2,
    "L2",
    "استعراض الملاحظات المحلية",
  ],
  ["W-01..03", "WST", "حاويات تعريفية", 3, "L2", "تفاعل محلي دون فرز فعلي"],
  [
    "B1 / B2",
    "CHM",
    "سحاحة ومنظومة معايرة",
    "1 + 1 spare",
    "L3",
    "سحاحة 50 مل، قرار نقطة النهاية والحجم المقروء والانحراف",
  ],
  [
    "STIR-TH",
    "CHM",
    "محرّك مغناطيسي",
    1,
    "L3",
    "يغير قابلية تفسير اللون، بلا دوامة ديناميكية",
  ],
  [
    "LIMS-01",
    "SMP",
    "حاسوب الاستقبال",
    1,
    "L3",
    "فحص تسجيل قرار وإرسال عينة واحدة",
  ],
  ["BAL-S", "SMP", "ميزان استقبال", 1, "L2", "تعريف دون قياس"],
  ["BAL-01", "CHM", "ميزان تحليلي", 1, "L2", "تعريف دون قياس"],
  [
    "PH-01",
    "CHM",
    "مقياس الأس الهيدروجيني",
    1,
    "L3",
    "معايرة بنقطتين وتحقّق وقراءتان وقرار مستقل عند 25 °C",
  ],
  ["H-01", "CHM", "خزانة شفط كيميائي", 1, "L2", "تعريف دون حساب تدفق"],
  ["WS-01", "CHM", "مغسلة", 1, "L2", "تعريف دون هيدروليك"],
  ["COLD", "SMP / CLD", "خزانة تبريد", 3, "L1", "لا تحاكي الحفظ الحراري"],
  ["ID-KIT", "SMP", "قارئ وطابعة ملصقات", 1, "L1", "فحص الوسم رقمي مستقل"],
  [
    "PPE",
    "CHM / SAF",
    "محطة وسائل حماية",
    2,
    "L2",
    "تغيير حالة مشتركة، محطة إضافية للعرض بالممر",
  ],
  ["cabinet", "STO", "خزانة زجاجيات", 1, "L2", "رف متاح، فتح وغلق وإرجاع"],
  ["drawer", "STO", "درج ماصات", 1, "L2", "سحب وإرجاع الماصة فقط"],
  [
    "BENCH",
    "SMP / STO / PRE / CHM",
    "سطح يدعم الوضع",
    4,
    "L2",
    "مواضع محددة لا تداخل بينها",
  ],
  [
    "L0-VIS",
    "INS",
    "UV-Vis / HPLC / GC / AAS / ICP",
    "0",
    "L0",
    "لا نموذج قياس في الإصدار",
  ],
  ["L0-MET", "MET", "مراجع كتلية ومعايرة حجمية", "0", "L0", "تطوير لاحق"],
];
table("equipment", [
  ["id", "room", "التجهيز", "quantity", "level", "نطاق التمثيل"],
  ...devices,
]);
const sols = {
  sample: "ماء افتراضي، دفعة مرتبطة بالبذرة",
  control: "محلول ضبط تعليمي 200.18 ملغ/لتر كمكافئ CaCO3",
  buffer: "منظّم افتراضي يمثل شرط pH 10",
  indicator: "EBT افتراضي",
  water: "ماء تخفيف مثالي",
  edta: "محلول معاير 0.01000 mol/L مفترض التقييس",
};
table("materials", [
  ["ID", "الاسم", "الموقع الابتدائي", "السعة أو الرصيد", "الجاهزية", "الحد"],
  ...Object.entries(objects).map(([k, v]) => [
    k,
    v[0],
    v[3],
    v[5],
    k === "sample" ? "L3" : "L2",
    k === "sample"
      ? "قارورة المخزون sample أدناه"
      : "يقبل الإمساك والنقل دون قياس مستقل",
  ]),
  ...Object.entries(initial).map(([k, n]) => [
    "stock." + k,
    sols[k],
    k === "sample" ? "SMP → CHM" : "CHM",
    n + " mL",
    "L3",
    "رصيد حسابي فقط",
  ]),
  [
    "PH-STD",
    "محاليل مرجعية افتراضية 4 و7 و10",
    "CHM",
    "جزء جديد",
    "L3",
    "لا يُحاكى نفاد المحاليل",
  ],
  [
    "PH-QC",
    "محلول تحقق مستقل افتراضي 6 أو 8",
    "CHM",
    "جزء جديد",
    "L3",
    "تتبع الجهاز فقط",
  ],
]);
const svg = planSvg([0, 0, 0], 0, [1, 9], false).replace(
  "<svg ",
  '<svg x="16" y="106" width="863" height="759" ',
);
const labels = roomData
  .map(
    (r, i) =>
      `<g transform="translate(894,${143 + i * 35.3})"><rect width="318" height="32" rx="5" fill="${i % 2 ? "#f1f6f7" : "#f9fbfc"}"/><text x="10" y="21" font-size="14" font-weight="bold" fill="#007e71">${r.id}</text><text x="303" y="21" font-size="14" direction="rtl" text-anchor="start">${r.name[0]}</text></g>`,
  )
  .join("");
put(
  "docs/LABORATORY_LAYOUT.svg",
  `<svg xmlns="http://www.w3.org/2000/svg" width="1240" height="948" viewBox="0 0 1240 948">
<style>text{font-family:"Noto Sans Arabic",Arial,sans-serif}</style>
<rect width="1240" height="948" fill="white"/>
<rect width="1240" height="83" fill="#15374a"/><text x="32" y="49" font-weight="bold" fill="#7bf1d5" font-size="23">VIRTULAB 3D   /   05</text>
<text x="1204" y="50" direction="rtl" text-anchor="start" fill="#ffffff" font-size="23" font-weight="bold">المخطط الوظيفي للمخبر الافتراضي</text>
${svg}
<g fill="#183a4a"><text x="898" y="127" font-size="17" font-weight="bold">2 090 m²    •    20 UNITS</text>${labels}
<rect x="24" y="882" width="28" height="5" fill="#dc5d1c"/><text x="63" y="891" font-size="15">Échantillons</text>
<rect x="201" y="882" width="28" height="5" fill="#148343"/><text x="245" y="891" font-size="15">Évacuation</text>
<text x="1207" y="893" direction="rtl" text-anchor="start" font-size="16">مخطط تعليمي تصوّري. المسارات تقريبية ولا تصلح للاعتماد الهندسي أو الإخلاء الفعلي.</text>
<text x="26" y="928" font-size="13" fill="#486276">V0.5.0    /    2026-12-19    /    50 × 40 + 10 × 9 m    /    Plan de principe</text></g></svg>`,
);
console.log("20 rooms, 3 catalogues, 1 map");
