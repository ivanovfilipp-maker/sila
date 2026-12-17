// Checks the repo: JavaScript syntax of every source file, and that docs/ was rebuilt from the current src/.
// Run: node check.js   (CI runs it on every push and pull request)
const fs = require("fs");
const path = require("path");
const os = require("os");
const { execFileSync } = require("child_process");

let bad = 0;
const fail = (m) => { console.log("FAIL " + m); bad++; };
const ok = (m) => console.log("ok   " + m);

function syntax(file, esm) {
  const code = fs.readFileSync(file, "utf8").replace("__SEED__", "{}");
  const tmp = path.join(os.tmpdir(), "sila-check-" + path.basename(file) + (esm ? ".mjs" : ".js"));
  fs.writeFileSync(tmp, code);
  try { execFileSync(process.execPath, ["--check", tmp], { stdio: "pipe" }); ok("syntax " + file); }
  catch (e) { fail("syntax " + file + "\n" + String(e.stderr || e.message)); }
}
for (const f of ["src/app.js", "src/web.js", "src/sw.js", "build.js"]) syntax(f, false);
for (const f of ["server/worker.js", "server/push.js"]) syntax(f, true);

try { JSON.parse(fs.readFileSync("src/seed.json", "utf8")); ok("src/seed.json is valid JSON"); } catch (e) { fail("src/seed.json: " + e.message); }

const before = ["docs/index.html", "docs/sw.js"].map((f) => fs.readFileSync(f, "utf8"));
execFileSync(process.execPath, ["build.js"], { stdio: "pipe" });
const after = ["docs/index.html", "docs/sw.js"].map((f) => fs.readFileSync(f, "utf8"));
if (before[0] !== after[0] || before[1] !== after[1]) fail("docs/ is out of date: run `node build.js` and commit docs/ together with src/");
else ok("docs/ matches src/");

const v = (fs.readFileSync("src/app.js", "utf8").match(/var VERSION = "([^"]+)"/) || [])[1];
if (!/^\d+\.\d+\.\d+$/.test(v || "")) fail("VERSION in src/app.js must look like 1.2.3"); else ok("version " + v);

if (bad) { console.log(`\n${bad} problem(s)`); process.exit(1); }
console.log("\nAll checks passed");
