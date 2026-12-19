import { build } from "esbuild";
import fs from "node:fs";
const { outputFiles } = await build({
  entryPoints: ["src/app.mjs"],
  bundle: true,
  minify: true,
  charset: "utf8",
  write: false,
  format: "iife",
  target: ["firefox115", "chrome115"],
  legalComments: "inline",
});
const read = (f) => fs.readFileSync(f, "utf8");
const html = read("src/page.html")
  .replace("/*STYLE*/", () => read("src/style.css"))
  .replace("/*SCRIPT*/", () =>
    outputFiles[0].text.replace(/<\/script/gi, "<\\/script"),
  );
fs.writeFileSync(
  "index.html",
  html + "\n<!-- " + read("THREE-LICENSE.txt") + " -->\n",
);
console.log("Offline index.html", Buffer.byteLength(html), "bytes");

const study = await build({
  entryPoints: ["src/study-view.mjs"],
  bundle: true,
  minify: true,
  charset: "utf8",
  write: false,
  format: "iife",
  target: ["firefox115", "chrome115"],
});
const tool = read("src/study.html")
  .replace("/*STYLE*/", () => read("src/study.css"))
  .replace("/*SCRIPT*/", () =>
    study.outputFiles[0].text.replace(/<\/script/gi, "<\\/script"),
  );
fs.writeFileSync("REVIEW.html", tool);
console.log("Offline REVIEW.html", Buffer.byteLength(tool), "bytes");
