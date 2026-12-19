import { marked } from "marked";
import fs from "node:fs";
const files = [
  "README.md",
  "docs/REVIEW_PROTOCOL.md",
  "docs/LABORATORY_LAYOUT.md",
  "docs/LABORATORY_INVENTORY.md",
  "docs/SCIENTIFIC_MODELS.md",
  "docs/REQUIREMENTS_TRACEABILITY.md",
  "docs/TEST_REPORT.md",
  "docs/PERFORMANCE_REPORT.md",
  "docs/KNOWN_ISSUES.md",
  "docs/REFERENCES.md",
  "docs/DECISION_LOG.md",
  "docs/ARCHITECTURE.md",
  "docs/DATA_SCHEMA.md",
  "docs/ASSET_LICENSES.md",
  "CHANGELOG.md",
  "ROADMAP.md",
  "GOVERNANCE.md",
  "CONTRIBUTING.md",
  "HANDOVER.md",
];
const labels = [
  "ابدأ هنا",
  "جولة المراجعة",
  "المخطط",
  "الجرد",
  "المنضدة والتحاليل",
  "الوضعيات",
  "الاختبارات",
  "الأداء",
  "القيود",
  "المراجع",
  "القرارات",
  "بنية التطبيق",
  "البيانات",
  "الأصول",
  "سجل التغييرات",
  "التطوير",
  "سياسة النشر",
  "المساهمات",
  "استئناف المشروع",
];
const nav = labels
  .map(
    (l, i) =>
      '<a href="#s' +
      i +
      '"><b>' +
      String(i + 1).padStart(2, "0") +
      "</b>" +
      l +
      "</a>",
  )
  .join("");
const body = files
  .map((f, i) => {
    let v = fs.readFileSync(f, "utf8");
    if (!i)
      v = v
        .replace("# 3D_Laboratory", "تجربة مخبرية تفاعلية")
        .replace(
          "## VIRTULAB 3D · Virtual Analytical Laboratory",
          "# VIRTULAB 3D",
        );
    let html = marked
      .parse(v, { gfm: true })
      .replace(/(href|src)="([^"]+)"/g, (m, a, s) => {
        if (s.startsWith("http")) return m;
        const r = s.startsWith("../")
          ? s.slice(3)
          : f.startsWith("docs/")
            ? "docs/" + s
            : s;
        return (
          a + '="' + (files.includes(r) ? "#s" + files.indexOf(r) : r) + '"'
        );
      });
    return (
      '<section id="s' +
      i +
      '"><div class="k">' +
      String(i + 1).padStart(2, "0") +
      " / " +
      labels[i] +
      "</div>" +
      html +
      "</section>"
    );
  })
  .join("");
fs.writeFileSync(
  "GUIDE.html",
  '<!doctype html><html dir="rtl" lang="ar"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>دليل VIRTULAB 3D</title><style>' +
    fs.readFileSync("docs/guide.css", "utf8") +
    '</style><body><header><a class="launch" href="./index.html">فتح المخبر ←</a><strong dir="ltr">VIRTULAB <em>3D</em></strong></header><main><nav>' +
    nav +
    "</nav><article>" +
    body +
    "</article></main></body></html>",
);
