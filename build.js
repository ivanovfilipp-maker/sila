// Builds the app from src/ into docs/ (the folder GitHub Pages serves). Run: node build.js
// No dependencies. docs/index.html and docs/sw.js are generated — never edit them by hand.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const SERVER = "https://sila.ivanov-filipp.workers.dev";
const src = (f) => fs.readFileSync(path.join(__dirname, "src", f), "utf8");
const out = (f, s) => fs.writeFileSync(path.join(__dirname, "docs", f), s);

const app = src("app.js");
const seed = JSON.stringify(JSON.parse(src("seed.json")));   // validates and minifies the starting data
const version = (app.match(/var VERSION = "([^"]+)"/) || [])[1];
if (!version) throw new Error('src/app.js: line `var VERSION = "x.y.z";` not found');
for (const [f, mark] of [["app.js", "__SEED__"], ["web.js", "__SERVER__"], ["sw.js", "__CACHE__"]])
  if (src(f).split(mark).length !== 2) throw new Error(`src/${f}: placeholder ${mark} must appear exactly once`);

const html = src("shell.html")
  .replace("/*@STYLE@*/", () => src("style.css"))
  .replace("/*@WEB@*/", () => src("web.js").replace("__SERVER__", () => SERVER))
  .replace("/*@APP@*/", () => app.replace("__SEED__", () => seed));
const hash = crypto.createHash("sha1").update(html).digest("hex").slice(0, 8);

out("index.html", html);
out("sw.js", src("sw.js").replace("__CACHE__", () => `sila-${version}-${hash}`));
console.log(`Built Сила ${version} (${hash}) → docs/`);
