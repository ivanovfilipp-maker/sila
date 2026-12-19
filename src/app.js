(function () {
"use strict";
var BOOT = window.__BOOT || null;
var SEED = __SEED__;
var KEY = "sila-app-v2";
var LB = 2.20462;
var VERSION = "2.1.0";

/* ============================== state ============================== */
function clone(o) { return JSON.parse(JSON.stringify(o)); }
function valid(s) { return s && s.v === 2 && s.ex && Array.isArray(s.days) && Array.isArray(s.workouts) && s.food; }
var S = null;
if (valid(BOOT)) S = BOOT;
if (!S) { try { var ls = JSON.parse(localStorage.getItem(KEY) || "null"); if (valid(ls)) S = ls; } catch (e) {} }
if (!S) S = clone(SEED);
function migrate() {
  S.set = Object.assign({ rest: 120, warmRest: 60, sound: true, askRpe: true }, S.set || {});
  S.plates = S.plates || clone(SEED.plates);
  S.body = S.body || [];
  S.food = S.food || clone(SEED.food);
  S.food.log = S.food.log || [];
  S.food.day = S.food.day || { d: null, por: {} };
  S.order = S.order || ["A", "B", "C"];
  Object.keys(S.ex).forEach(function (k) { var e = S.ex[k]; e.load = e.load || { type: "none", base: 0 }; e.mus = e.mus || {}; });
  S.deload = Object.assign({ every: 7, last: null, active: null, snooze: null }, S.deload || {});
  S.mig = S.mig || {};
  if (!S.mig.grip2) {
    if (S.ex.grip) { S.ex.grip.note = "GD Iron Grip EXT 90: уровни 25/38/51/64/77/90 кг, удлинители (легче), ширина хвата. Вес подхода = уровень. RPE ≤ 9."; }
    if (!S.ex.pinch) S.ex.pinch = { id: "pinch", name: "Эспандер: щипковый хват", kind: "grip", stepLb: 0, stepKg: 0, iso: true, elbow: false, mus: { forearms: 1 }, load: { type: "none", base: 0 }, note: "Насадки для щипкового хвата на GD Iron Grip: большой палец против четырёх. Начни с 25 кг с удлинителями.", def: { sets: 3, lo: 6, hi: 10, rest: 60 } };
    S.days.forEach(function (d) { d.items.forEach(function (it) { if (it.ex === "grip" && it.lo === 15 && it.hi === 15) it.lo = 10; }); });
    S.mig.grip2 = true;
  }
  if (!S.mig.isorowTotal && S.ex.isorow) {
    // Iso-Lateral row: history was logged per side; from now on weight = plates on both sides together (×2)
    var seen = [];
    var dbl = function (arr) { if (!arr || seen.indexOf(arr) >= 0) return; seen.push(arr); arr[0] = arr[0] * 2; };
    S.workouts.forEach(function (w) { w.ex.forEach(function (e) { if (e.e === "isorow") e.s.forEach(dbl); }); });
    if (S.active) S.active.ex.forEach(function (x) {
      if (x.e !== "isorow") return;
      x.sets.forEach(function (z) { if (z.w != null) z.w *= 2; if (z.wx) z.wx *= 2; });
      if (x.prev && x.prev.s) x.prev.s.forEach(dbl);
      if (x.rm) x.rm *= 2; if (x.rm0) x.rm0 *= 2;
      x.rec = { c: "rm", t: "Вес ×2", x: "Теперь вес — сумма блинов с обеих сторон тренажёра. История и подходы пересчитаны ×2." };
    });
    S.days.forEach(function (d) { d.items.forEach(function (it) { if (it.ex === "isorow" && it.startW) it.startW *= 2; }); });
    var ir = S.ex.isorow;
    if (ir.nextW) ["w", "top", "back"].forEach(function (k) { if (ir.nextW[k]) ir.nextW[k] *= 2; });
    if (ir.rmo) ir.rmo.v *= 2;
    ir.load = { type: "plates", base: 0, sides: 2 };
    ir.note = "Вес — сумма блинов с обеих сторон (делаешь по одной руке). До 02.11 история пересчитана ×2.";
    S.mig.isorowTotal = true;
  }
  if (!S.mig.legs1) {
    // leg extension + calf machine added to day A as a superset at the end (light start: RPE 7–8)
    if (!S.ex.legext) S.ex.legext = { id: "legext", name: "Разгибания ног в тренажёре", kind: "machine", stepLb: 10, stepKg: 5, iso: true, elbow: false, mus: { quads: 1 }, load: { type: "none", base: 0 }, note: "Ось колена напротив оси тренажёра. Дыши, не задерживай дыхание. Первые 2 недели RPE ≤ 8. Боль в колене или паху — стоп." };
    if (!S.ex.calf) S.ex.calf = { id: "calf", name: "Икры в тренажёре", kind: "machine", stepLb: 10, stepKg: 5, iso: true, elbow: false, mus: { calves: 1 }, load: { type: "none", base: 0 }, note: "Полная амплитуда, пауза 1–2 с внизу в растяжении. Дыши, не задерживай дыхание. Первые 2 недели RPE ≤ 8." };
    var dA = null; S.days.forEach(function (d) { if (d.id === "A") dA = d; });
    if (dA) {
      var has = function (id) { return dA.items.some(function (it) { return it.ex === id; }); };
      var g = "1";
      if (!has("legext")) dA.items.push({ ex: "legext", sets: 2, lo: 12, hi: 20, rpeLo: 7, rpeHi: 8, rest: 45, group: g });
      if (!has("calf")) dA.items.push({ ex: "calf", sets: 2, lo: 12, hi: 20, rpeLo: 7, rpeHi: 8, rest: 90, group: g });
    }
    S.mig.legs1 = true;
  }
  if (!S.mig.pullup1) {
    // pull-ups (bodyweight): replace the lat pulldown in day B; invited users keep their own program
    if (!S.ex.pullup) S.ex.pullup = { id: "pullup", name: "Подтягивания", kind: "body", stepLb: 5, stepKg: 2.5, iso: false, elbow: true, mus: { back: 1, biceps: 0.5 }, load: { type: "none", base: 0 }, def: { sets: 4, lo: 4, hi: 10, rest: 150 },
      note: "Строго: из полного виса, подбородок над перекладиной, спуск 2–3 с, без раскачки. Хват нейтральный, если есть, иначе прямой на ширине плеч. Перед карточкой разминка на верхней тяге: 110×10 → 210×5. Без отказа. Боль с внутренней стороны локтя выше 2/10 — стоп, доделай верхней тягой 300 × 8." };
    var invited = false; try { invited = window.SilaWeb && window.SilaWeb._cfg().role === "user"; } catch (e) {}
    var dB = null; S.days.forEach(function (d) { if (d.id === "B") dB = d; });
    if (!invited && dB && !dB.items.some(function (it) { return it.ex === "pullup"; })) {
      var pu = { ex: "pullup", sets: 4, lo: 4, hi: 10, rpeLo: 8, rpeHi: 8.5, rest: 150, warm: 1 }, kB = -1;
      dB.items.forEach(function (it, ii) { if (kB < 0 && it.ex === "pulldown") kB = ii; });
      if (kB >= 0) dB.items[kB] = pu; else dB.items.unshift(pu);
      S.mig.pullupDayB = true;
    }
    S.mig.pullup1 = true;
  }
  if (!S.mig.pulldownPlates && S.ex.pulldown) { if (!S.ex.pulldown.load || S.ex.pulldown.load.type === "none") S.ex.pulldown.load = { type: "plates", base: 0, sides: 2 }; S.mig.pulldownPlates = true; }
  S.nutr = Object.assign({ cutStart: "2026-08-05", maint: 2400, brk: null, breaks: [] }, S.nutr || {});
}
migrate();

var U = { tab: S.active ? "train" : (S.uiTab || "train"), sub: null, rmEdit: null, calc: {}, calcRm: {}, calcRmEdit: null, calcEdit: null, calcRpe: 10, foodQ: "", pick: null, scroll: {}, confirm: null };

/* ============================== utils ============================== */
var $ = function (id) { return document.getElementById(id); };
function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function num(v, d) { if (v == null || !isFinite(v)) return ""; var p = Math.pow(10, d == null ? 1 : d); return String(Math.round(v * p) / p); }
function parseNum(s) { if (s == null) return NaN; var v = parseFloat(String(s).replace(",", ".").replace(/\s/g, "")); return isFinite(v) ? v : NaN; }
function pad(n) { return (n < 10 ? "0" : "") + n; }
function isoOf(dt) { return dt.getFullYear() + "-" + pad(dt.getMonth() + 1) + "-" + pad(dt.getDate()); }
function today() { return isoOf(new Date()); }
function dateOf(iso) { var p = iso.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
function addDays(iso, n) { var d = dateOf(iso); d.setDate(d.getDate() + n); return isoOf(d); }
function daysBetween(a, b) { return Math.round((dateOf(b) - dateOf(a)) / 86400000); }
var WD = ["вс", "пн", "вт", "ср", "чт", "пт", "сб"];
var WDL = ["воскресенье", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"];
var MON = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
function dShort(iso) { var p = iso.split("-"); return p[2] + "." + p[1]; }
function wdShort(iso) { return ["вс", "пн", "вт", "ср", "чт", "пт", "сб"][dateOf(iso).getDay()]; }
function dDay(iso) { return WD[dateOf(iso).getDay()] + ", " + dShort(iso); }
function dLong(iso) { var d = dateOf(iso); return WDL[d.getDay()] + ", " + d.getDate() + " " + MON[d.getMonth()] + " " + d.getFullYear(); }
function ago(iso) { var n = daysBetween(iso, today()); if (n === 0) return "сегодня"; if (n === 1) return "вчера"; return n + " " + plural(n, "день", "дня", "дней") + " назад"; }
function plural(n, a, b, c) { var m10 = n % 10, m100 = n % 100; if (m10 === 1 && m100 !== 11) return a; if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return b; return c; }
function mmss(sec) { sec = Math.max(0, Math.round(sec)); return Math.floor(sec / 60) + ":" + pad(sec % 60); }
function uid(p) { return (p || "x") + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36); }

/* units: everything is stored in lb */
function uN() { return S.unit === "kg" ? "кг" : "lb"; }
function toU(lb) { return S.unit === "kg" ? lb / LB : lb; }
function fromU(v) { return S.unit === "kg" ? v * LB : v; }
function stepU(ex) { if (!ex) return S.unit === "kg" ? 2.5 : 5; return S.unit === "kg" ? ex.stepKg : ex.stepLb; }
function roundU(v, step) { return step > 0 ? Math.round(v / step) * step : Math.round(v * 10) / 10; }
function rnd(lb, ex) { if (lb == null || !isFinite(lb)) return null; var s = stepU(ex); return fromU(roundU(toU(lb), s)); }
function rndDown(lb, ex) { if (lb == null || !isFinite(lb)) return null; var s = stepU(ex); return s > 0 ? fromU(Math.floor(toU(lb) / s + 1e-9) * s) : fromU(Math.round(toU(lb) * 10) / 10); }
function fw(lb) { if (lb == null || !isFinite(lb)) return ""; return num(toU(lb), S.unit === "kg" ? 2 : 1); }
function fwu(lb) { return fw(lb) + " " + uN(); }

/* ============================== formulas ============================== */
var RAW = {
  epley: function (r) { return 1 / (1 + r / 30); },
  brzycki: function (r) { return (37 - r) / 36; },
  lander: function (r) { return (101.3 - 2.67123 * r) / 100; },
  mayhew: function (r) { return (52.2 + 41.9 * Math.exp(-0.055 * r)) / 100; },
  wathan: function (r) { return (48.8 + 53.8 * Math.exp(-0.075 * r)) / 100; },
  lombardi: function (r) { return Math.pow(r, -0.10); },
  oconner: function (r) { return 1 / (1 + 0.025 * r); }
};
var AVG = ["epley", "brzycki", "lander", "mayhew", "wathan"];
var FORMULAS = [
  { id: "epley", name: "Epley", note: "Рекомендую: точнее всех на твоём жиме, 1,8%" },
  { id: "wathan", name: "Wathan", note: "Почти как Epley на твоих данных" },
  { id: "oconner", name: "O'Conner", note: "Мягкая: веса на 15+ выше" },
  { id: "mayhew", name: "Mayhew", note: "Мягкая, щедрая на 15–20" },
  { id: "lombardi", name: "Lombardi", note: "Самая пологая кривая" },
  { id: "lander", name: "Lander", note: "Строгая: у тебя занижает на 10+" },
  { id: "brzycki", name: "Brzycki", note: "Строгая, как в Strong" },
  { id: "avg", name: "Среднее", note: "Среднее из Epley, Brzycki, Lander, Mayhew, Wathan" }
];
function pctWith(id, r) {
  r = clamp(r, 1, 30);
  if (id === "avg") { var s = 0; AVG.forEach(function (k) { s += RAW[k](r) / RAW[k](1); }); return s / AVG.length; }
  var f = RAW[id] || RAW.epley; return f(r) / f(1);
}
function pct(r) { return pctWith(S.formula, r); }
function e1(w, r, rpe) { if (!(w > 0) || !(r > 0)) return 0; return w / pct(r + 10 - (rpe == null ? 10 : rpe)); }
function wFor(rm, r, rpe) { return rm * pct(r + 10 - (rpe == null ? 10 : rpe)); }
function fname(id) { for (var i = 0; i < FORMULAS.length; i++) if (FORMULAS[i].id === id) return FORMULAS[i].name; return "Epley"; }

/* ============================== data helpers ============================== */
function EX(id) { return S.ex[id] || { id: id, name: id, stepLb: 5, stepKg: 2.5, mus: {}, load: { type: "none", base: 0 } }; }
function dayOf(id) { for (var i = 0; i < S.days.length; i++) if (S.days[i].id === id) return S.days[i]; return null; }
function dayName(id) { var d = dayOf(id); return d ? d.name : "Свободная"; }
function sortedWorkouts() { return S.workouts.slice().sort(function (a, b) { return a.d < b.d ? 1 : a.d > b.d ? -1 : (b.t0 || 0) - (a.t0 || 0); }); }
function sessionsOf(exId) {
  var out = [];
  sortedWorkouts().forEach(function (w) {
    var sets = [], note = "", cfg = null, bw = null;
    w.ex.forEach(function (e) { if (e.e === exId) { sets = sets.concat(e.s); if (e.n) note = e.n; if (e.cfg) cfg = e.cfg; if (e.bw > 0) bw = e.bw; } });
    if (sets.length) out.push({ w: w, s: sets, n: note, cfg: cfg, bw: bw });
  });
  return out;
}
function work(sets) { return sets.filter(function (s) { return s[3] !== 1; }); }
function bestOf(sets) {
  var ws = work(sets), best = 0, est = false, bs = null;
  ws.forEach(function (s) { if (s[2] != null) { var v = e1(s[0], s[1], s[2]); if (v > best) { best = v; bs = s; } } });
  if (!best) { ws.forEach(function (s) { var v = e1(s[0], s[1], 10); if (v > best) { best = v; bs = s; } }); est = best > 0; }
  return { v: best, est: est, set: bs };
}
function rmNow(exId) {
  // current 1RM = best of the last 3 sessions within 21 days of the latest one; prev = best of the 3 sessions before
  var ss = sessionsOf(exId).map(function (x) { var b = bestOf(x.s); return { d: x.w.d, v: b.v, est: b.est }; }).filter(function (x) { return x.v > 0; });
  if (!ss.length) return null;
  var win = ss.filter(function (x, i) { return i < 3 && daysBetween(x.d, ss[0].d) <= 21; });
  var best = win.reduce(function (a, b) { return b.v > a.v ? b : a; });
  var rest = ss.slice(win.length, win.length + 3), prev = rest.length ? Math.max.apply(null, rest.map(function (x) { return x.v; })) : null;
  return { v: best.v, d: best.d, est: best.est, prev: prev };
}
function rmSeries(exId) { return sessionsOf(exId).map(function (x) { var b = bestOf(x.s); return { d: x.w.d, v: b.v, t: (x.w.day ? x.w.day + " · " + dayName(x.w.day) + " · " : "") + (b.set ? fmtSet(b.set) + (b.est ? " (без RPE)" : "") : "") }; }).filter(function (p) { return p.v > 0; }).reverse(); }
function allTimeBest(exId, exceptWid) {
  var b = 0;
  S.workouts.forEach(function (w) { if (w.id === exceptWid) return; w.ex.forEach(function (e) { if (e.e === exId) work(e.s).forEach(function (s) { b = Math.max(b, e1(s[0], s[1], s[2] == null ? 10 : s[2])); }); }); });
  return b;
}
function fmtSet(s, withRpe) { return fw(s[0]) + "×" + s[1] + (withRpe !== false && s[2] != null ? " @" + num(s[2], 1) : ""); }
/* ============================== bodyweight exercises (kind "body": pull-ups) ============================== */
// A set keeps the total load (body weight + added − assistance), so 1RM, records and charts stay comparable.
// The card and the log show only the added part: «СВ» = own weight, «+10» = on the belt, «−30» = band or assisted machine.
function isBody(id) { return EX(id).kind === "body"; }
function bodyLbNow() {
  // newest of «Прогресс → Вес тела» and the body weight typed into a bodyweight exercise at a workout
  var best = null;
  S.body.forEach(function (b) { if (b.kg > 0 && (!best || b.d > best.d)) best = { d: b.d, lb: b.kg * LB, src: "body" }; });
  S.workouts.forEach(function (w) { w.ex.forEach(function (e) { if (e.bw > 0 && (!best || w.d > best.d)) best = { d: w.d, lb: e.bw, src: "wo" }; }); });
  return best;
}
function kgOf(lb) { return num(lb / LB, 1); }
function fmtAdd(d) { if (d == null || !isFinite(d)) return "—"; if (Math.abs(toU(d)) < 0.05) return "СВ"; return (d > 0 ? "+" : "−") + fw(Math.abs(d)); }
function fmtAddU(d) { var t = fmtAdd(d); return t === "СВ" || t === "—" ? t : t + " " + uN(); }
function fmtSetB(s, bw, withRpe) { return bw > 0 ? fmtAdd(s[0] - bw) + "×" + s[1] + (withRpe !== false && s[2] != null ? " @" + num(s[2], 1) : "") : fmtSet(s, withRpe); }
function withAdd(e) { return isBody(e.e) && e.bw > 0 ? e.s.map(function (s) { return [s[0], s[1], s[2], s[3], s[0] - e.bw]; }) : e.s; }
function wKey(s) { return s[4] != null ? "a" + Math.round(s[4] * 10) / 10 : s[0]; }
function wIn(x, s) {   // what the weight box of a set shows
  if (EX(x.e).kind !== "body") return s.w != null ? fw(s.w) : "";
  if (!(x.bw > 0) || s.w == null) return "";
  var a = s.w - x.bw, v = x.asst ? -a : a;
  return Math.abs(toU(v)) < 0.05 ? "" : fw(v);
}
// a past session in added-weight terms: the most used added weight and the working sets done at it
function bodyLast(prev, bw) {
  var pbw = prev.bw || bw; if (!(pbw > 0)) return null;
  var ws = work(prev.s).filter(function (s) { return s[3] === 0; }); if (!ws.length) return null;
  var adds = ws.map(function (s) { return Math.round((s[0] - pbw) * 10) / 10; });
  var a0 = modeWeight(adds.map(function (a) { return [a]; }));
  return { bw: pbw, add: a0, at: ws.filter(function (s, i) { return adds[i] === a0; }), ws: ws };
}
function bodyPlan(item, dayId) {
  var ex = EX(item.ex), st = stepLb(ex), B = bodyLbNow(), bw = B ? B.lb : null;
  var anyL = sessionsOf(item.ex)[0] || null, prev = lastSame(item.ex, dayId) || anyL, rm = rmNow(item.ex);
  var rmv = ex.rmo && (!rm || ex.rmo.d >= rm.d) ? ex.rmo.v : rm ? rm.v : null;
  var nx = ex.nextW && (!anyL || ex.nextW.d >= anyL.w.d) ? ex.nextW : null;
  var out = { body: true, bw: bw, bwSrc: B ? B.src : null, bwD: B ? B.d : null, sets: [], rec: null, prev: prev ? { d: prev.w.d, day: prev.w.day, s: prev.s, n: prev.n, bw: prev.bw } : null };
  var add = 0, targets = null, rec = null, test = false, last = prev ? bodyLast(prev, bw) : null;
  if (nx) { add = nx.w || 0; targets = nx.r; rec = { c: "rm", t: "Из плана", x: (nx.note ? nx.note + " " : "") + fmtAddU(add) + " × " + (nx.r ? nx.r.join("/") : repRange(item.lo, item.hi)) + "." }; }
  else if (!last) {
    add = item.startW || 0; test = true;
    rec = { c: "new", t: "Тест", x: "Первый раз. Подход 1 — тест: строго, из полного виса, остановись, когда в запасе 2 повтора (RPE 8). Повторы остальных подходов приложение посчитает по нему." };
  } else {
    var reps = last.at.map(function (s) { return s[1]; }), rpes = last.at.map(function (s) { return s[2]; });
    var chk = (item.last10 ? rpes.slice(0, -1) : rpes).filter(function (v) { return v != null; });
    var maxR = chk.length ? Math.max.apply(null, chk) : null, avgR = chk.length ? chk.reduce(function (a, b) { return a + b; }, 0) / chk.length : null;
    var allTop = last.at.length >= Math.min(item.sets, last.ws.length) && reps.every(function (r) { return r >= item.hi; });
    var lastTxt = fmtAdd(last.add) + " × " + last.at.map(function (s) { return s[1] + (s[2] != null ? "@" + num(s[2], 1) : ""); }).join(", ");
    add = last.add;
    if (allTop && (avgR == null || (avgR <= item.rpeHi + 0.01 && maxR <= item.rpeHi + 1)) && st > 0) {
      add = last.add + st;
      rec = { c: "up", t: add > 0.05 ? "+" + fw(st) + " " + uN() : "Меньше помощи", x: "Прошлый раз все подходы на " + item.hi + "+ (" + lastTxt + "). Теперь " + fmtAddU(add) + (add > 0.05 ? " на поясе" : "") + "." };
    } else if (reps[0] < item.lo && st > 0) {
      add = last.add - st; targets = [item.lo];
      rec = { c: "down", t: add < -0.05 ? "Помощь" : "−" + fw(st) + " " + uN(), x: "Не добрал до " + item.lo + " (" + lastTxt + "). " + (add < -0.05 ? "Резинка или гравитрон: помощь " + fwu(-add) : "Легче: " + fmtAddU(add)) + ", цель " + repRange(item.lo, item.hi) + "." };
    } else if (maxR != null && maxR >= item.rpeHi + 1) {
      targets = reps.map(function (r) { return clamp(r, item.lo, item.hi); });
      rec = { c: "warn", t: "Держи запас", x: "RPE " + num(maxR, 1) + " выше цели ≤ " + num(item.rpeHi, 1) + " (" + lastTxt + "). Те же повторы, останавливайся с запасом." };
    } else {
      targets = reps.map(function (r) { return Math.min(item.hi, r + 1); });
      rec = { c: "hold", t: allTop ? "Тот же вес" : "+1 повтор", x: allTop ? "Верх диапазона взят, но RPE выше цели (" + lastTxt + "). Повтори на RPE ≤ " + num(item.rpeHi, 1) + "." : "Добавь по повтору: цель " + targets.join("/") + " (было " + lastTxt + ")." };
    }
  }
  if (bw > 0 && rmv && !test) {
    if (!targets) targets = [clamp(repsAt(rmv, bw + add, item.rpeHi), 1, item.hi)];
    else if (!nx && last && Math.abs(bw - last.bw) >= 0.5 * LB) {
      // body weight moved since last time: the same added weight is a different load, the reps follow the 1RM
      var dr = repsAt(rmv, bw + add, item.rpeHi) - repsAt(rmv, last.bw + add, item.rpeHi);
      if (dr) targets = targets.map(function (t) { return Math.max(1, t + dr); });
      if (rec) rec.x += " Вес тела " + (bw > last.bw ? "+" : "−") + num(Math.abs(bw - last.bw) / LB, 1) + " кг с прошлого раза: " + (dr ? (dr > 0 ? "+" : "") + dr + " " + plural(Math.abs(dr), "повтор", "повтора", "повторов") + "." : "повторы те же.");
    }
  }
  if (!targets && !test) targets = [item.lo];
  if (!(bw > 0)) rec = { c: "warn", t: "Вес тела", x: "Впиши вес тела в карточке: от него считаются повторы." + (rec ? " " + rec.x : "") };
  for (var i = 0; i < item.sets; i++) out.sets.push({ k: 0, w: bw > 0 ? bw + add : null, tr: test ? (i === 0 ? null : item.lo) : targets[Math.min(i, targets.length - 1)], lo: item.lo, hi: item.hi, trpe: test && i === 0 ? item.rpeLo : item.rpeHi, last10: item.last10 && i === item.sets - 1 });
  out.add = add;
  out.warm = bw > 0 && item.warm !== 0 ? [[bw + Math.min(add, 0), 3]] : [];
  out.rec = rec;
  return out;
}
function bodyDeload(item, dayId) {
  var p = bodyPlan(item, dayId), last = p.prev ? bodyLast({ s: p.prev.s, bw: p.prev.bw }, p.bw) : null, add = last ? last.add : (p.add || 0);
  var n = Math.max(1, Math.round(item.sets / 2));
  p.sets = []; for (var i = 0; i < n; i++) p.sets.push({ k: 0, w: p.bw > 0 ? p.bw + add : null, tr: item.lo, lo: item.lo, hi: item.hi, trpe: 7 });
  p.add = add;
  p.rec = { c: "warn", t: "Разгрузка", x: "Вес прежний (" + fmtAddU(add) + "), подходов " + n + " вместо " + item.sets + ", RPE 6–7, без отказа." };
  p.warm = p.bw > 0 && item.warm !== 0 ? [[p.bw + Math.min(add, 0), 3]] : [];
  return p;
}
function bodyNext(x) { for (var k = 0; k < x.sets.length; k++) if (!x.sets[k].done && x.sets[k].k !== 1) return k; return -1; }
// the reps of the sets ahead follow today's 1RM (a set done today, or the 1RM typed in); hist: fall back to past workouts
function bodyRetarget(x, hist) {
  if (!x || EX(x.e).kind !== "body") return;
  var b = x.rm || null, ref = null;
  if (!b) for (var k = x.sets.length - 1; k >= 0; k--) { var p = x.sets[k]; if (p.done && p.k !== 1 && p.w > 0 && p.r > 0) { ref = p; b = e1(p.w, p.r, p.rpe == null ? 10 : p.rpe); break; } }
  if (!b && hist) { var r = rmNow(x.e); b = r ? r.v : null; }
  if (!b) return;
  x.sets.forEach(function (s) {
    if (s.done || s.k === 1 || !(s.w > 0) || (s.r != null && s.r !== "")) return;
    s.tr = Math.max(1, repsAt(b, s.w, s.trpe || x.it.rpeHi)); delete s.tr0;
  });
  if (ref && x.rec && x.rec.t === "Тест") {   // the test set is in: say what it showed and what comes next
    var nq = x.sets[bodyNext(x)];
    x.rec = { c: "rm", t: "По тесту", x: "Тест " + fmtSetB([ref.w, ref.r, ref.rpe], x.bw) + " → 1ПМ " + fwu(b) + " с весом тела." + (nq ? " Дальше " + nq.tr + " " + plural(nq.tr, "повтор", "повтора", "повторов") + " до RPE " + num(nq.trpe || x.it.rpeHi, 1) + ", без отказа." + (nq.tr < x.it.lo ? " Это меньше плана " + repRange(x.it.lo, x.it.hi) + ": возьми резинку или гравитрон." : "") : "") };
  }
}
// body weight typed into the card (kg): every set keeps its added weight, the reps ahead follow the new load
function bodySetWeight(i, kg) {
  var x = A().ex[i]; if (!x) return;
  if (!(kg >= 30 && kg <= 250)) { toast("Вес тела в кг, например 95.4"); return; }
  var nb = kg * LB, ob = x.bw > 0 ? x.bw : null, rh = rmNow(x.e), rmH = rh ? rh.v : null;
  var today0 = !x.rm && !x.sets.some(function (s) { return s.done && s.k !== 1; });
  x.sets.forEach(function (s) {
    var old = s.w;
    s.w = ob && old != null ? old - ob + nb : nb + (s.k === 1 ? Math.min(x.add0 || 0, 0) : (x.add0 || 0));
    delete s.wx;
    if (today0 && !s.done && s.k !== 1 && ob && old != null && rmH && s.tr && (s.r == null || s.r === "")) {
      var d = repsAt(rmH, s.w, s.trpe || x.it.rpeHi) - repsAt(rmH, old, s.trpe || x.it.rpeHi); if (d) s.tr = Math.max(1, s.tr + d);
    }
  });
  x.bw = nb; x.bwSrc = "typed"; x.bwD = today();
  if (!today0) bodyRetarget(x);
  else if (!ob) bodyRetarget(x, true);
}
// switching between weight on the belt and assistance: the sets ahead start again from own weight
function bodyMode(x, asst) {
  if (!!x.asst === asst) return;
  x.asst = asst;
  x.sets.forEach(function (s) { if (!s.done && x.bw > 0) { s.w = x.bw; s.manW = false; delete s.wx; } });
  bodyRetarget(x, true);
}
function bodyCfgHtml(x, i) {
  var src = x.bwSrc === "typed" ? "вписан сегодня" : x.bwSrc === "body" ? "из «Вес тела» " + dShort(x.bwD) : x.bwSrc === "wo" ? "с тренировки " + dShort(x.bwD) : "впиши, без него повторы не посчитать";
  return '<div class="grip-cfg"><div class="bw-line"><label for="bw-' + i + '">Вес тела</label><input id="bw-' + i + '" data-in="bw" data-i="' + i + '" inputmode="decimal" autocomplete="off" value="' + (x.bw > 0 ? kgOf(x.bw) : "") + '" placeholder="кг" aria-label="Вес тела, кг"><span class="muted">кг</span><small>' + esc(src) + "</small></div>" +
    '<div class="gchips"><button class="chip" data-act="bwMode" data-i="' + i + '" data-v="0" aria-pressed="' + !x.asst + '">Свой вес / на поясе</button><button class="chip" data-act="bwMode" data-i="' + i + '" data-v="1" aria-pressed="' + !!x.asst + '">Помощь: резинка, гравитрон</button></div>' +
    '<div class="note">' + (x.asst ? "В колонке «−" + uN() + "» — помощь гравитрона (для резинки впиши примерно). " : "В колонке «+" + uN() + "» — вес на поясе, пусто = свой вес. ") + "Повторы считаются от 1ПМ с весом тела и меняются вместе с ним.</div></div>";
}

function lastWorkout() { var w = sortedWorkouts(); return w[0] || null; }
function nextDayId() {
  var lw = lastWorkout(); if (!lw) return S.order[0];
  var i = S.order.indexOf(lw.day); if (i < 0) return S.order[0];
  return S.order[(i + 1) % S.order.length];
}
function repRange(lo, hi) { return lo === hi ? String(lo) : lo + "–" + hi; }
function rpeRange(lo, hi) { return lo === hi ? num(lo, 1) : num(lo, 1) + "–" + num(hi, 1); }

/* ============================== planner ============================== */
/* ============================== gripper (GD Iron Grip EXT 90) ============================== */
var GRIP_LV = [25, 38, 51, 64, 77, 90];
var GRIP_SPR = 3;
function gripLb(kg) { return Math.round(kg * LB); }
function cfgFromW(lb) { var best = GRIP_LV[0]; GRIP_LV.forEach(function (k) { if (Math.abs(gripLb(k) - lb) < Math.abs(gripLb(best) - lb)) best = k; }); return { lv: best, ext: false, spr: 1 }; }
function rungOf(c) { return GRIP_LV.indexOf(c.lv) * GRIP_SPR * 2 + (c.ext ? 0 : GRIP_SPR) + (c.spr - 1); }
function cfgOfRung(r) { r = clamp(r, 0, GRIP_LV.length * GRIP_SPR * 2 - 1); var lv = Math.floor(r / (GRIP_SPR * 2)), rem = r % (GRIP_SPR * 2); return { lv: GRIP_LV[lv], ext: rem < GRIP_SPR, spr: rem % GRIP_SPR + 1 }; }
function cfgText(c) { return c.lv + " кг · " + (c.ext ? "с удлинителями" : "без удлинителей") + " · ширина " + c.spr; }
function gripPlan(item, dayId) {
  var ex = EX(item.ex), L = lastSame(item.ex, dayId) || sessionsOf(item.ex)[0] || null, cfg, targets = null, rec;
  if (!L) { cfg = { lv: 25, ext: true, spr: 1 }; rec = { c: "new", t: "Старт", x: "Начни с самой лёгкой ступени. Если " + item.hi + " повторов даются на RPE ≤ " + num(item.rpeHi, 1) + ", в следующий раз ступень выше." }; }
  else {
    var c0 = L.cfg || cfgFromW(modeWeight(work(L.s)) || 0), ws = work(L.s), reps = ws.map(function (z) { return z[1]; }), rp = ws.map(function (z) { return z[2]; }).filter(function (v) { return v != null; });
    var avg = rp.length ? rp.reduce(function (a, b) { return a + b; }, 0) / rp.length : null, last = ws.map(function (z) { return z[1] + (z[2] != null ? "@" + num(z[2], 1) : ""); }).join(", ");
    if (reps.length && reps.every(function (r) { return r >= item.hi; }) && (avg == null || avg <= item.rpeHi)) { cfg = cfgOfRung(rungOf(c0) + 1); targets = [item.lo]; rec = { c: "up", t: "Ступень выше", x: "Прошлый раз " + cfgText(c0) + ": все подходы на " + item.hi + "+ (" + last + "). Теперь " + cfgText(cfg) + ", повторы с " + item.lo + "." }; }
    else if (reps[0] < item.lo) { cfg = cfgOfRung(rungOf(c0) - 1); targets = [item.lo]; rec = { c: "down", t: "Ступень ниже", x: "Не добрал до " + item.lo + " (" + last + "). Теперь " + cfgText(cfg) + "." }; }
    else { cfg = c0; targets = reps.map(function (r) { return Math.min(item.hi, r + 1); }); rec = { c: "hold", t: "+1 повтор", x: cfgText(c0) + ", добавь по повтору: " + targets.join("/") + " (было " + last + ")." }; }
    if (!L.cfg) rec.x += " Настройка прошлых тренировок не записана: считаю, что было " + cfgText(c0) + ".";
  }
  var out = { sets: [], rec: rec, cfg: cfg, prev: L ? { d: L.w.d, day: L.w.day, s: L.s, n: L.n, cfg: L.cfg } : null, warm: [] };
  for (var i = 0; i < item.sets; i++) out.sets.push({ k: 0, w: gripLb(cfg.lv), tr: targets ? targets[Math.min(i, targets.length - 1)] : item.lo, lo: item.lo, hi: item.hi, trpe: item.rpeHi });
  if (item.warm !== 0 && rungOf(cfg) > 0) out.warm = [[gripLb(cfgOfRung(Math.max(0, rungOf(cfg) - 6)).lv), 8]];
  return out;
}

/* ============================== deload & return after a break ============================== */
function workoutDatesAsc() { var m = {}; S.workouts.forEach(function (w) { m[w.d] = 1; }); return Object.keys(m).sort(); }
function streakStart() {
  var ds = workoutDatesAsc(); if (!ds.length) return today();
  var st = ds[0];
  for (var i = 1; i < ds.length; i++) if (daysBetween(ds[i - 1], ds[i]) >= 14) st = ds[i];
  if (daysBetween(ds[ds.length - 1], today()) >= 14) st = today();
  return st;
}
function returnWeek() {
  // first week after a break of 14+ days: weights −10%, RPE ≤ 8 (program rule)
  var ds = workoutDatesAsc(); if (!ds.length) return null;
  var last = ds[ds.length - 1];
  if (daysBetween(last, today()) >= 14) return { from: today(), gap: daysBetween(last, today()) };
  for (var i = ds.length - 1; i > 0; i--) {
    if (daysBetween(ds[i - 1], ds[i]) >= 14) { return daysBetween(ds[i], today()) < 7 ? { from: ds[i], gap: daysBetween(ds[i - 1], ds[i]) } : null; }
  }
  return null;
}
function deloadState() {
  var D = S.deload;
  if (D.active && today() > D.active.to) { D.last = D.active.to; D.active = null; persist(); }
  if (D.active) return { active: true, to: D.active.to, from: D.active.from };
  var base = streakStart(); if (D.last && D.last > base) base = D.last;
  var weeks = Math.max(0, daysBetween(base, today()) / 7);
  var due = weeks >= D.every && !(D.snooze && today() < D.snooze);
  return { active: false, weeks: weeks, base: base, due: due };
}
function deloadLine() {
  var st = deloadState();
  if (st.active) return "Сейчас разгрузочная неделя, до " + dShort(st.to) + ".";
  var w = Math.floor(st.weeks) + 1;
  return "Идёт неделя " + Math.min(w, S.deload.every) + " из " + S.deload.every + " с " + dShort(st.base) + (st.due ? ". Пора разгрузиться." : ". Перерыв 2+ недели обнуляет счётчик.");
}
function deloadPlan(item, dayId) {
  if (EX(item.ex).kind === "body") return bodyDeload(item, dayId);
  var ex = EX(item.ex), L = lastSame(item.ex, dayId), W = null;
  if (L) { var ws = work(L.s).filter(function (z) { return z[3] === 0; }); if (ws.length) W = rnd(modeWeight(ws), ex); }
  if (W == null && item.scheme === "topback" && item.top && item.top.startW) W = rnd(item.top.startW * (item.backPct || 0.9), ex);
  if (W == null && item.startW) W = rnd(item.startW, ex);
  var rm = rmNow(item.ex); if (W == null && rm) W = rndDown(wFor(rm.v, item.lo, 7), ex);
  var n = Math.max(1, Math.round(item.sets / 2)), out = { sets: [], prev: L ? { d: L.w.d, day: L.w.day, s: L.s, n: L.n } : null };
  for (var i = 0; i < n; i++) out.sets.push({ k: 0, w: W, tr: item.lo, lo: item.lo, hi: item.hi, trpe: 7 });
  out.rec = { c: "warn", t: "Разгрузка", x: "Вес прежний, подходов " + n + " вместо " + item.sets + ", RPE 6–7, без отказа." };
  out.warm = warmups(item, ex, W);
  return out;
}

function modeWeight(sets) {
  var c = {}, best = null, bc = 0;
  sets.forEach(function (s) { c[s[0]] = (c[s[0]] || 0) + 1; });
  Object.keys(c).forEach(function (k) { var w = +k; if (c[k] > bc || (c[k] === bc && w > best)) { bc = c[k]; best = w; } });
  return best;
}
function lastSame(exId, dayId) { var ss = sessionsOf(exId); for (var i = 0; i < ss.length; i++) if (ss[i].w.day === dayId) return ss[i]; return null; }
function stepLb(ex) { return fromU(stepU(ex)); }

function warmups(item, ex, firstW) {
  if (!(firstW > 0)) return [];
  var n = item.warm != null ? item.warm : (ex.kind === "grip" ? 1 : ex.iso ? 1 : 2);
  if (!n) return [];
  var out = [];
  if (ex.load && ex.load.type === "bar") {
    var bar = ex.load.base || 45;
    var lad = { 1: [], 2: [0.6], 3: [0.5, 0.73], 4: [0.45, 0.65, 0.85], 5: [0.45, 0.63, 0.81, 0.91] }[Math.min(n, 5)] || [];
    var reps = { 1: [], 2: [5], 3: [5, 3], 4: [5, 3, 2], 5: [5, 3, 2, 1] }[Math.min(n, 5)] || [];
    out.push([bar, 10]);
    lad.forEach(function (p, i) { out.push([Math.max(bar, rnd(firstW * p, ex)), reps[i]]); });
  } else if (ex.kind === "grip") {
    out.push([55, 10]);
  } else {
    var L = { 1: [[0.55, 10]], 2: [[0.55, 6], [0.78, 3]], 3: [[0.35, 10], [0.65, 5], [0.85, 3]] }[Math.min(n, 3)];
    L.forEach(function (x) { out.push([rnd(firstW * x[0], ex), x[1]]); });
  }
  var res = [], last = 0;
  out.forEach(function (x) { if (x[0] > last && x[0] < firstW) { res.push(x); last = x[0]; } });
  return res;
}

function plan(item, dayId) {
  if (S.deload.active && deloadState().active) return deloadPlan(item, dayId);
  var p = planCore(item, dayId), ret = returnWeek();
  if (ret) {
    var ex0 = EX(item.ex), body = ex0.kind === "body";
    p.sets.forEach(function (z) { if (body) { if (z.tr) z.tr = Math.max(1, Math.round(z.tr * 0.8)); } else if (z.w) z.w = rndDown(z.w * 0.9, ex0); z.trpe = Math.min(z.trpe || 8, 8); z.last10 = false; });
    p.rec = { c: "warn", t: "После перерыва", x: "Перерыв " + ret.gap + " дн.: до " + dShort(addDays(ret.from, 6)) + (body ? " повторы −20%" : " веса −10%") + ", RPE ≤ 8." + (p.rec ? " Без поправки: " + p.rec.x : "") };
    if (!body) p.warm = warmups(item, ex0, p.sets[0] && p.sets[0].w);
  }
  return p;
}
function planCore(item, dayId) {
  if (EX(item.ex).kind === "grip") return gripPlan(item, dayId);
  if (EX(item.ex).kind === "body") return bodyPlan(item, dayId);
  var ex = EX(item.ex), st = stepLb(ex), rm = rmNow(item.ex);
  var L = lastSame(item.ex, dayId), anyL = sessionsOf(item.ex)[0] || null;
  var prev = L || anyL;
  var out = { sets: [], rec: null, prev: prev ? { d: prev.w.d, day: prev.w.day, s: prev.s, n: prev.n } : null };
  var mid = Math.round((item.lo + item.hi) / 2), rpeMid = (item.rpeLo + item.rpeHi) / 2;
  var rmo = ex.rmo && (!rm || ex.rmo.d >= rm.d) ? ex.rmo.v : null;
  var nx = ex.nextW && (!anyL || ex.nextW.d >= anyL.w.d) ? ex.nextW : null;

  function straight(W, targets) {
    for (var i = 0; i < item.sets; i++) out.sets.push({ k: 0, w: W, tr: targets ? targets[Math.min(i, targets.length - 1)] : mid, lo: item.lo, hi: item.hi, trpe: item.rpeHi, last10: item.last10 && i === item.sets - 1 });
  }

  if (item.scheme === "topback") {
    var T = item.top, topW, topR = T.hi, rec;
    var tops = []; sessionsOf(item.ex).forEach(function (x) { if (x.w.day === dayId) x.s.forEach(function (s) { if (s[3] === 2) tops.push({ s: s, d: x.w.d }); }); });
    if (nx && (nx.top || nx.w)) { topW = rnd(nx.top || nx.w, ex); topR = nx.r ? nx.r[0] : T.hi; rec = { c: "rm", t: "Из плана", x: (nx.note ? nx.note + " " : "") + "Топ-сет " + fw(topW) + (nx.back ? ", откаты " + fw(nx.back) : "") + "." }; }
    else if (rmo) { topW = rndDown(wFor(rmo, T.hi, T.rpeHi), ex); rec = { c: "rm", t: "От 1ПМ", x: "Веса посчитаны от 1ПМ " + fwu(rmo) + " из калькулятора." }; }
    else if (!tops.length) { topW = T.startW ? rnd(T.startW, ex) : (rm ? rndDown(wFor(rm.v, T.hi, T.rpeHi), ex) : null); topR = T.hi; rec = { c: "new", t: "Новое", x: "Первый топ-сет: " + fw(topW) + " × " + repRange(T.lo, T.hi) + " при RPE " + rpeRange(T.rpeLo, T.rpeHi) + ", затем откаты ~" + Math.round(item.backPct * 100) + "%." }; }
    else {
      var lt = tops[0].s;
      if (lt[1] >= T.hi && (lt[2] == null || lt[2] <= T.rpeHi)) { topW = rnd(lt[0] + st, ex); topR = T.lo; rec = { c: "up", t: "+" + fw(st) + " " + uN(), x: "Топ-сет " + fmtSet(lt) + ": верх диапазона при RPE ≤ " + num(T.rpeHi, 1) + ". Добавляем вес." }; }
      else if (lt[1] < T.lo || (lt[2] != null && lt[2] >= 9.5)) { topW = rnd(lt[0], ex); topR = T.lo; rec = { c: "hold", t: "Тот же вес", x: "Топ-сет " + fmtSet(lt) + " тяжело дался. Повтори " + fw(lt[0]) + ", цель " + repRange(T.lo, T.hi) + "." }; }
      else { topW = rnd(lt[0], ex); topR = Math.min(T.hi, lt[1] + 1); rec = { c: "hold", t: "+1 повтор", x: "Топ-сет " + fmtSet(lt) + ". Тот же вес, цель " + topR + " повт." }; }
    }
    out.sets.push({ k: 2, w: topW, tr: topR, lo: T.lo, hi: T.hi, trpe: T.rpeHi, rest: T.rest });
    var backW = nx && nx.back ? rnd(nx.back, ex) : topW ? rnd(topW * (item.backPct || 0.9), ex) : null;
    straight(backW, null);
    out.sets.forEach(function (s, i) { if (i > 0) s.tr = item.hi; });
    out.rec = rec;
  } else {
    var W = null, targets = null, rec2;
    if (nx && nx.w) { W = rnd(nx.w, ex); targets = nx.r; rec2 = { c: "rm", t: "Из плана", x: (nx.note ? nx.note + " " : "") + fwu(W) + (nx.r ? " × " + nx.r.join("/") : " × " + repRange(item.lo, item.hi)) + "." }; }
    else if (rmo) { W = rndDown(wFor(rmo, mid, rpeMid), ex); rec2 = { c: "rm", t: "От 1ПМ", x: "Вес посчитан от 1ПМ " + fwu(rmo) + " на " + mid + " повт. при RPE " + num(rpeMid, 1) + "." }; }
    else if (!L) {
      if (item.startW) { W = rnd(item.startW, ex); rec2 = { c: "new", t: "Старт", x: "Стартовый вес из программы: " + fwu(W) + "." }; }
      else if (rm) { W = rndDown(wFor(rm.v, mid, rpeMid), ex); rec2 = { c: "new", t: "По 1ПМ", x: "В этом дне ещё не делал. Вес от 1ПМ " + fwu(rm.v) + ": " + mid + " повт. при RPE " + num(rpeMid, 1) + "." }; }
      else rec2 = { c: "new", t: "Новое", x: "Истории нет. Подбери вес на " + mid + " повт. при RPE " + num(rpeMid, 1) + "." };
    } else {
      var ws = work(L.s).filter(function (s) { return s[3] === 0; });
      W = modeWeight(ws);
      var Wraw = W;
      var atW = ws.filter(function (s) { return s[0] === Wraw; });
      W = rnd(Wraw, ex);
      var reps = atW.map(function (s) { return s[1]; });
      var rpes = atW.map(function (s) { return s[2]; });
      var chk = (item.last10 ? rpes.slice(0, -1) : rpes).filter(function (x) { return x != null; });
      var maxR = chk.length ? Math.max.apply(null, chk) : null;
      var avgR = chk.length ? chk.reduce(function (a, b) { return a + b; }, 0) / chk.length : null;
      var allTop = atW.length >= Math.min(item.sets, ws.length) && reps.every(function (r) { return r >= item.hi; });
      var lastTxt = atW.map(function (s) { return s[1] + (s[2] != null ? "@" + num(s[2], 1) : ""); }).join(", ");
      if (allTop && (avgR == null || (avgR <= item.rpeHi + 0.01 && maxR <= item.rpeHi + 1)) && st > 0) {
        W = rnd(W + st, ex); targets = [item.lo];
        rec2 = { c: "up", t: "+" + fw(st) + " " + uN(), x: "Прошлый раз все подходы на " + item.hi + "+, средний RPE ≤ " + num(item.rpeHi, 1) + " (" + lastTxt + "). Вес вверх, повторы с " + item.lo + "." };
      } else if (reps[0] < item.lo && st > 0) {
        W = rnd(W - st, ex); targets = [item.lo];
        rec2 = { c: "down", t: "−" + fw(st) + " " + uN(), x: "Не добрал до " + item.lo + " (" + lastTxt + "). Чуть легче, цель " + repRange(item.lo, item.hi) + "." };
      } else if (maxR != null && maxR >= item.rpeHi + 1) {
        targets = reps.map(function (r) { return clamp(r, item.lo, item.hi); });
        rec2 = { c: "warn", t: "Держи запас", x: "RPE " + num(maxR, 1) + " выше цели ≤ " + num(item.rpeHi, 1) + ". Тот же вес и повторы, останавливайся с запасом." };
      } else {
        targets = reps.map(function (r) { return Math.min(item.hi, r + 1); });
        rec2 = { c: "hold", t: allTop ? "Тот же вес" : "+1 повтор", x: allTop ? "Верх диапазона взят, но RPE выше цели. Повтори вес на RPE ≤ " + num(item.rpeHi, 1) + "." : "Тот же вес, добавь по повтору: цель " + targets.join("/") + " (было " + lastTxt + ")." };
      }
    }
    straight(W, targets);
    out.rec = rec2;
  }
  out.warm = warmups(item, ex, out.sets[0] && out.sets[0].w);
  return out;
}

/* ============================== active workout ============================== */
function buildEx(item, dayId) {
  var p = plan(item, dayId);
  var sets = p.warm.map(function (w) { return { k: 1, w: w[0], tr: w[1], r: null, rpe: null, done: false }; });
  p.sets.forEach(function (s) { sets.push({ k: s.k, w: s.w, tr: s.tr, lo: s.lo, hi: s.hi, trpe: s.trpe, r: null, rpe: null, done: false }); });
  var o = { e: item.ex, it: clone(item), sets: sets, note: "", rm: null, rec: p.rec, prev: p.prev, showNote: false };
  if (p.cfg) o.cfg = clone(p.cfg);
  if (p.body) { o.bw = p.bw; o.bwSrc = p.bwSrc; o.bwD = p.bwD; o.add0 = p.add || 0; o.asst = (p.add || 0) < -0.05; }
  return o;
}
function adhocItem(exId) { var ex = EX(exId); if (ex.def) return { ex: exId, sets: ex.def.sets, lo: ex.def.lo, hi: ex.def.hi, rpeLo: 8, rpeHi: 9, rest: ex.def.rest }; return ex.iso ? { ex: exId, sets: 3, lo: 10, hi: 15, rpeLo: 8, rpeHi: 9, rest: 90 } : { ex: exId, sets: 3, lo: 8, hi: 12, rpeLo: 8, rpeHi: 9, rest: 150 }; }
function startWorkout(dayId) {
  var day = dayOf(dayId);
  S.active = { id: uid("w"), d: today(), day: dayId || "X", t0: Date.now(), ex: day ? day.items.map(function (it) { var x = buildEx(it, dayId); x.fromT = true; if (it.optional) x.optional = true; return x; }) : [] };
  U.tab = "train"; U.cardioOpen = false; U.sub = null; window.scrollTo(0, 0);
  persist(); render();
}
function A() { return S.active; }
function setRM(i, v) {
  var x = A().ex[i], it = x.it, ex = EX(x.e);
  if (ex.kind === "body") { x.rm = v; x.rm0 = null; bodyRetarget(x); x.rec = { c: "rm", t: "От 1ПМ", x: "Повторы пересчитаны от 1ПМ " + fwu(v) + " (с весом тела)." }; return; }
  x.rm = v; x.rm0 = null;
  x.sets.forEach(function (s) { delete s.wx; if (!s.done && s.k !== 1) s.w = rndDown(wFor(v, s.tr || it.lo, s.trpe || it.rpeHi), ex); });
  var fw0 = null; x.sets.forEach(function (s) { if (s.k !== 1 && fw0 == null) fw0 = s.w; });
  var warm = warmups(it, ex, fw0), wi = 0;
  x.sets.forEach(function (s) { if (s.k === 1 && !s.done && warm[wi]) { s.w = warm[wi][0]; s.tr = warm[wi][1]; wi++; } else if (s.k === 1) wi++; });
  x.rec = { c: "rm", t: "От 1ПМ", x: "Подходы пересчитаны от 1ПМ " + fwu(v) + " (" + fname(S.formula) + ")." };
}
// Move the 1RM of a running exercise to v: unfinished sets scale by the same ratio (exact value kept in wx, shown rounded to the step)
function scaleRM(i, v) {
  var x = A().ex[i], ex = EX(x.e), cur = x.rm || (exRM(x) || {}).v;
  if (!(cur > 0) || !(v > 0)) return false;
  if (ex.kind === "body") { x.rm0 = x.rm0 || cur; x.rm = v; bodyRetarget(x); var db = v - x.rm0; x.rec = { c: "rm", t: "1ПМ " + (db >= 0 ? "+" : "") + fw(db), x: "Повторы пересчитаны от 1ПМ с весом тела: " + fwu(x.rm0) + " → " + fwu(v) + "." }; return true; }
  var ratio = v / cur, bar = ex.load && ex.load.type === "bar" ? (ex.load.base || 45) : 0;
  x.rm0 = x.rm0 || cur;
  x.sets.forEach(function (z) {
    if (z.done || !(z.w > 0)) return;
    if (z.k === 1 && bar && z.w <= bar + 0.01) return;
    z.wx = (z.wx || z.w) * ratio; z.w = rnd(z.wx, ex);
  });
  x.rm = v;
  var d = v - x.rm0;
  x.rec = { c: "rm", t: "1ПМ " + (d >= 0 ? "+" : "") + fw(d), x: "Веса подходов пересчитаны пропорционально 1ПМ: " + fwu(x.rm0) + " → " + fwu(v) + ". Округление до шага " + fw(stepLb(ex)) + " " + uN() + ", поэтому вес меняется не с каждым нажатием." };
  return true;
}
function resetPlan(i) {
  var x = A().ex[i], fresh = buildEx(x.it, A().day);
  x.rm = null; x.rm0 = null; x.rec = fresh.rec;
  var done = x.sets.filter(function (s) { return s.done; });
  x.sets = done.concat(fresh.sets.slice(done.length));
}
function exRM(x) {
  if (x.rm) return { v: x.rm, src: "вручную" };
  var best = 0; x.sets.forEach(function (s) { if (s.done && s.k !== 1 && s.rpe != null) best = Math.max(best, e1(s.w, s.r, s.rpe)); });
  var r = rmNow(x.e);
  if (best) return { v: best, src: "сегодня", prev: r ? r.v : null };
  if (r) return { v: r.v, src: dShort(r.d) + (r.est ? ", оценка" : ""), prev: r.prev };
  return null;
}
function restFor(x, s) { if (s.k === 1) return S.set.warmRest; if (s.k === 2 && x.it.top) return x.it.top.rest || x.it.rest; return x.it.rest || S.set.rest; }
// after the top set: back-off weight follows how the top set went (RPE and reps)
function backAdjust(i) {
  var x = A().ex[i], it = x.it || {};
  if (it.scheme !== "topback") return;
  var top = null; x.sets.forEach(function (s) { if (s.k === 2 && s.done && s.w > 0) top = s; });
  if (!top || top.rpe == null) return;
  var T = it.top || { lo: 3, hi: 5 }, base = it.backPct || 0.9, rpe = top.rpe, d;
  if (top.r < T.lo || rpe >= 9.5) d = -0.04;
  else if (rpe >= 9) d = -0.02;
  else if (rpe >= 8.5) d = 0;
  else d = 0.03;
  var ex = EX(x.e), W = rnd(top.w * (base + d), ex), ch = 0, old = null;
  x.sets.forEach(function (s) { if (s.k === 0 && !s.done && !s.manW) { if (old == null) old = s.w; if (s.w !== W) { s.w = W; delete s.wx; ch++; } } });
  if (old == null) return;
  x.rec = { c: d > 0 ? "up" : d < 0 ? "hold" : "rm", t: "Откаты", x: "Топ " + fmtSet([top.w, top.r, top.rpe]) + " → откаты " + fwu(W) + " (" + Math.round((base + d) * 100) + "% от топа). " + (d > 0 ? "Топ дался легко, откаты тяжелее." : d < 0 ? "Топ дался тяжело, откаты легче." : "Топ по плану, откаты без изменений.") + " Вес, который ты вписал сам, не меняется." };
  if (ch) toast("Откаты: " + fw(old) + " → " + fwu(W));
}
function markDone(i, j) {
  var x = A().ex[i], s = x.sets[j];
  if (s.r == null || s.r === "") s.r = s.tr || null;
  if (!(s.w > 0) && s.w !== 0) s.w = null;
  if (!s.r) { toast("Впиши повторы"); return; }
  s.done = true; U.just = i + ":" + j;
  if (s.k !== 1 && s.w > 0) {
    var v = e1(s.w, s.r, s.rpe == null ? 10 : s.rpe), prior = allTimeBest(x.e, A().editOf);
    s.pr = prior > 0 && v > prior + 0.05;
  }
  if (s.k === 2) backAdjust(i);
  if (s.k !== 1) bodyRetarget(x);
  startRest(restFor(x, s), EX(x.e).name);
  persist(); render();
}
// reps the lifter can do at a weight they typed in, at the set's target RPE, from the current 1RM estimate
function repsAt(rm, w, rpe) { var best = 0; for (var r = 1; r <= 30; r++) { if (wFor(rm, r, rpe) >= w * 0.99) best = r; else break; } return best; }   // 1% slack: weights are rounded to the plate step
function rmBasis(x, j) {
  if (x.rm) return { v: x.rm, src: "введён вручную" };
  for (var k = j - 1; k >= 0; k--) { var p = x.sets[k]; if (p.done && p.k !== 1 && p.rpe != null && p.w > 0) return { v: e1(p.w, p.r, p.rpe), src: "по подходу сегодня" }; }
  var r = exRM(x); return r ? { v: r.v, src: r.src === "сегодня" ? "по подходам сегодня" : "от " + r.src } : null;
}
function repHint(x, j) {
  var s = x.sets[j], ex = EX(x.e);
  if (!s || s.done || s.k === 1 || !(s.w > 0) || ex.kind === "grip") return null;
  if (ex.kind === "body") { if (!s.manW && j !== bodyNext(x)) return null; }   // bodyweight: always for the next set
  else if (!s.manW) return null;
  var b = rmBasis(x, j); if (!b || !(b.v > 0)) return null;
  var T = s.k === 2 && x.it.top ? x.it.top : x.it, rpe = s.trpe || T.rpeHi || 9, r = repsAt(b.v, s.w, rpe);
  return { r: Math.max(r, 1), over: r === 0, cap: r >= 30, rpe: rpe, rm: b.v, src: b.src, lo: s.lo || T.lo, hi: s.hi || T.hi, body: ex.kind === "body" };
}
function repHintHtml(h) {
  if (!h) return "";
  var t = h.over ? "Тяжелее расчётного: даже 1 повтор выйдет тяжелее RPE " + num(h.rpe, 1)
    : "≈ " + (h.cap ? "30+" : h.r) + " " + plural(h.r, "повтор", "повтора", "повторов") + " до RPE " + num(h.rpe, 1);
  var lw = h.body ? ", нужна резинка или гравитрон" : ", вес тяжеловат", hw = h.body ? ", можно с весом на поясе" : ", можно тяжелее";
  var w = h.over ? (h.body ? ": нужна резинка или гравитрон" : "") : h.lo && h.r < h.lo ? " — меньше плана " + h.lo + "–" + h.hi + lw : h.hi && h.r > h.hi ? " — больше плана " + h.lo + "–" + h.hi + hw : " — в плане " + h.lo + "–" + h.hi;
  return t + w + ' <span style="opacity:.7">(1ПМ ' + fw(h.rm) + (h.body ? " с весом тела" : "") + " " + esc(h.src) + ")</span>";
}
// after the weight of an unfinished set is typed in: the reps target (placeholder, auto-filled on ✓) follows the 1RM estimate
function repFollow(i, j) {
  var x = A().ex[i], s = x.sets[j]; if (!s) return null;
  if (s.tr0 == null) s.tr0 = s.tr;
  var h = repHint(x, j);
  s.tr = h ? h.r : s.tr0;
  return h;
}
function liveHint(x, j) {
  var s = x.sets[j]; if (s.done || s.k === 1 || x.rm || EX(x.e).kind === "body") return null;
  var ex = EX(x.e), st = stepLb(ex); if (!(st > 0)) return null;
  var ref = null; for (var k = j - 1; k >= 0; k--) { var p = x.sets[k]; if (p.done && p.k !== 1 && p.rpe != null && p.w > 0) { ref = p; break; } }
  if (!ref) return null;
  var tr = s.tr || x.it.lo, trpe = s.trpe || x.it.rpeHi;
  var sug = rnd(wFor(e1(ref.w, ref.r, ref.rpe), tr, trpe), ex);
  if (!(s.w > 0) || Math.abs(sug - s.w) < st - 0.01) return null;
  return { w: sug, tr: tr };
}
function finishData() {
  var a = A(), sets = 0, vol = 0, prs = [], fails = 0;
  a.ex.forEach(function (x) {
    var best = null, bv = 0;
    x.sets.forEach(function (s) { if (s.done && s.k !== 1) { sets++; vol += (s.w || 0) * (s.r || 0); if (s.rpe >= 9.5) fails++; if (s.pr) { var v = e1(s.w, s.r, s.rpe == null ? 10 : s.rpe); if (v > bv) { bv = v; best = s; } } } });
    if (best) prs.push(EX(x.e).name + ": " + fmtSetB([best.w, best.r, best.rpe], isBody(x.e) ? x.bw : null) + " → 1ПМ " + fwu(bv));
  });
  return { sets: sets, vol: vol, prs: prs, fails: fails, min: Math.round((Date.now() - a.t0) / 60000) };
}
// the workout in progress as a history-shaped record: only sets already ticked off
function liveWorkout() {
  var a = S.active; if (!a) return null;
  var w = { id: a.editOf || a.id, d: a.d, day: a.day, live: true, ex: [] };
  a.ex.forEach(function (x) {
    var s = x.sets.filter(function (z) { return z.done && z.r > 0 && z.w != null; }).map(function (z) { return [Math.round(z.w * 1000) / 1000, +z.r, z.rpe == null ? null : +z.rpe, z.k]; });
    if (s.length) w.ex.push(x.bw > 0 && isBody(x.e) ? { e: x.e, s: s, bw: Math.round(x.bw * 1000) / 1000 } : { e: x.e, s: s });
  });
  return w.ex.length ? w : null;
}
// saved history plus the workout in progress (an edited workout replaces its saved copy)
function statWorkouts() {
  var a = S.active, l = liveWorkout();
  var ws = a && a.editOf ? S.workouts.filter(function (z) { return z.id !== a.editOf; }) : S.workouts.slice();
  if (l) ws.push(l);
  return ws;
}
function saveWorkout() {
  var a = A();
  var w = { id: a.editOf || a.id, d: a.d, day: a.day, t0: a.t0, t1: a.editOf ? a.t1 : Date.now(), ex: [] };
  a.ex.forEach(function (x) {
    var s = x.sets.filter(function (z) { return z.done && z.r > 0 && z.w != null; }).map(function (z) { return [Math.round(z.w * 1000) / 1000, +z.r, z.rpe == null ? null : +z.rpe, z.k]; });
    if (s.length) { var e = { e: x.e, s: s }; if (x.bw > 0 && isBody(x.e)) e.bw = Math.round(x.bw * 1000) / 1000; if (x.note) e.n = x.note; if (x.cfg) e.cfg = clone(x.cfg); w.ex.push(e); var ro = EX(x.e).rmo; if (ro && !(ro.t && a.t0 && !a.editOf && ro.t > a.t0)) delete EX(x.e).rmo; if (EX(x.e).nextW) delete EX(x.e).nextW; }
  });
  var cd = a.cardio || {};
  if (cd.mi > 0 || cd.kcal > 0 || cd.min > 0) w.cardio = { mi: cd.mi || null, kcal: cd.kcal || null, min: cd.min || null, mph: cd.mph || null };
  // An empty edit must never remove the original, even if the sheet is stale.
  if (!w.ex.length && !w.cardio) return null;
  if (a.editOf) S.workouts = S.workouts.filter(function (z) { return z.id !== a.editOf; });
  S.workouts.push(w);
  S.active = null; clearRest();
  if (window.SilaWeb) window.SilaWeb.bridge("finished", null, S);
  persist();
  return w;
}
function lastCardio(exceptId) { var ws = sortedWorkouts(); for (var i = 0; i < ws.length; i++) if (ws[i].cardio && ws[i].id !== exceptId) return ws[i]; return null; }
function fmtMin(m) { if (!(m > 0)) return "—"; var t = Math.round(m * 60); return Math.floor(t / 60) + ":" + pad(t % 60); }
function parseMin(v) { v = String(v || "").trim(); if (!v) return null; if (v.indexOf(":") >= 0) { var p = v.split(":"); return (+p[0] || 0) + (+p[1] || 0) / 60; } var n = parseNum(v); return isFinite(n) ? n : null; }
function cardioText(c) { return [c.mi ? num(c.mi, 2) + " mi" : "", c.min ? fmtMin(c.min) + " мин" : "", c.mph ? num(c.mph, 1) + " mph" : "", c.kcal ? Math.round(c.kcal) + " ккал" : ""].filter(Boolean).join(" · "); }
function cardioCard() {
  var a = A(), c = a.cardio = a.cardio || {}, pv = lastCardio(a.editOf);
  var f = function (k, lbl, v, ph, mode) { return '<div class="field"><label for="cd_' + k + '">' + lbl + '</label><input id="cd_' + k + '" data-in="cardio" data-k="' + k + '" inputmode="' + mode + '" value="' + esc(v) + '" placeholder="' + esc(ph) + '"></div>'; };
  var recorded = c.mi > 0 || c.min > 0 || c.kcal > 0;
  return '<article class="ex-card cardio"><button class="cardio-toggle" data-act="cardioToggle" aria-expanded="' + !!U.cardioOpen +
    '"><span><small>Разминка</small>Беговая дорожка</span>' + (recorded ? '<span class="pill up">записано</span>' : "") + I.chev + '</button>' +
    '<div class="ex-top"' + (U.cardioOpen ? "" : " hidden") + '>' +
    (pv ? '<div class="prev-line">Прошлый раз · ' + dShort(pv.d) + ": <b>" + esc(cardioText(pv.cardio)) + "</b></div>" : "") +
    '<div class="grid2">' + f("mi", "Мили", c.mi != null ? num(c.mi, 2) : "", pv && pv.cardio.mi ? num(pv.cardio.mi, 2) : "1.0", "decimal") + f("min", "Время, мин (12:30)", c.min != null ? fmtMin(c.min) : "", pv && pv.cardio.min ? fmtMin(pv.cardio.min) : "10:00", "text") +
    f("mph", "Средняя скорость, mph", c.mph != null ? num(c.mph, 1) : "", pv && pv.cardio.mph ? num(pv.cardio.mph, 1) : "", "decimal") + f("kcal", "Сожжено, ккал", c.kcal != null ? Math.round(c.kcal) : "", pv && pv.cardio.kcal ? Math.round(pv.cardio.kcal) : "", "numeric") +
    '</div><div class="note">Цифры с экрана дорожки. Пустую разминку приложение не сохранит.</div></div></article>';
}



/* ============================== program sync ============================== */
function programDiff(a) {
  var day = dayOf(a.day); if (!day || a.editOf) return [];
  var doneIds = {}, tmpl = {}, ch = [], seen = {}, replaced = {};
  a.ex.forEach(function (x) { if (x.sets.some(function (s) { return s.done && s.k !== 1; })) doneIds[x.e] = 1; });
  day.items.forEach(function (it) { tmpl[it.ex] = 1; });
  a.ex.forEach(function (x, i) {
    if (!doneIds[x.e] || tmpl[x.e] || seen[x.e]) return; seen[x.e] = 1;
    var n = x.sets.filter(function (s) { return s.done && s.k === 0; }).length || x.it.sets;
    if (x.swapFrom && tmpl[x.swapFrom] && !replaced[x.swapFrom]) { replaced[x.swapFrom] = 1; ch.push({ t: "replace", ex: x.e, from: x.swapFrom, on: true }); }
    else ch.push({ t: "add", ex: x.e, i: i, sets: n, on: true });
  });
  var rm = {};
  day.items.forEach(function (it) { if (!doneIds[it.ex] && !it.optional && !replaced[it.ex] && !rm[it.ex]) { rm[it.ex] = 1; ch.push({ t: "remove", ex: it.ex, on: false }); } });
  var wo = a.ex.map(function (x) { return x.swapFrom || x.e; }).filter(function (e) { return tmpl[e]; }), dorder = day.items.map(function (it) { return it.ex; }).filter(function (e) { return wo.indexOf(e) >= 0; });
  if (a.ex.some(function (x) { return x.moved; }) && wo.join() !== dorder.join()) ch.push({ t: "order", order: a.ex.map(function (x) { return x.swapFrom || x.e; }), on: true });
  return ch;
}
function applyProgram(a, ch) {
  var day = dayOf(a.day); if (!day) return 0;
  var n = 0;
  ch.forEach(function (c) {
    if (!c.on) return; n++;
    if (c.t === "replace") day.items.forEach(function (it) { if (it.ex === c.from) { it.ex = c.ex; delete it.startW; if (it.top) delete it.top.startW; } });
    else if (c.t === "remove") day.items = day.items.filter(function (it) { return it.ex !== c.ex; });
  });
  ch.forEach(function (c) {
    if (!c.on || c.t !== "order") return;
    var pos = function (it) { var k = c.order.indexOf(it.ex); if (k < 0) { var r = ch.filter(function (z) { return z.t === "replace" && z.on && z.ex === it.ex; })[0]; if (r) k = c.order.indexOf(r.from); } return k; };
    var idx = day.items.map(function (it, i) { return { it: it, i: i, p: pos(it) }; });
    var placed = idx.filter(function (z) { return z.p >= 0; }).sort(function (a, b) { return a.p - b.p; }), slots = idx.filter(function (z) { return z.p >= 0; }).map(function (z) { return z.i; });
    slots.forEach(function (sl, k) { day.items[sl] = placed[k].it; });
  });
  ch.forEach(function (c) {
    if (!c.on || c.t !== "add") return;
    var x = a.ex[c.i], it = clone(x.it); it.ex = c.ex; it.sets = c.sets; delete it.startW; delete it.optional;
    var pos = 0;
    for (var k = c.i - 1; k >= 0; k--) { var pe = a.ex[k].e, idx = -1; day.items.forEach(function (t, ii) { if (t.ex === pe) idx = ii; }); if (idx >= 0) { pos = idx + 1; break; } }
    day.items.splice(pos, 0, it);
  });
  return n;
}
function diffRow(c, k) {
  var nm = function (id) { return "«" + esc(EX(id).name) + "»"; };
  if (c.t === "order") return '<div class="toggle"><div><b>Сохранить новый порядок упражнений</b><small>Как сегодня: ' + c.order.map(function (e) { return esc(EX(e).name.split(" ")[0]); }).join(" → ") + '</small></div><button class="switch" id="pc' + k + '" role="switch" data-act="flip" aria-checked="true" aria-label="Сохранить порядок"></button></div>';
  var t = c.t === "add" ? "Добавить " + nm(c.ex) : c.t === "remove" ? "Убрать " + nm(c.ex) : "Заменить " + nm(c.from) + " на " + nm(c.ex);
  var sm = c.t === "add" ? c.sets + " " + plural(c.sets, "подход", "подхода", "подходов") + ", на то же место, что сегодня" : c.t === "remove" ? "Сегодня не делал. Оставь выключенным, если пропустил разово" : "Сегодня сделал вместо него";
  return '<div class="toggle"><div><b>' + t + "</b><small>" + sm + '</small></div><button class="switch" id="pc' + k + '" role="switch" data-act="flip" aria-checked="' + !!c.on + '" aria-label="' + esc(t.replace(/«|»/g, "")) + '"></button></div>';
}

/* ============================== workout summary (records, progression) ============================== */
function exStats(sets) {
  var ws = work(sets), vol = 0, reps = 0, e = 0, est = false, maxW = 0, best = null;
  ws.forEach(function (s) { vol += s[0] * s[1]; reps += s[1]; maxW = Math.max(maxW, s[0]); var v = e1(s[0], s[1], s[2] == null ? 10 : s[2]); if (v > e) { e = v; best = s; est = s[2] == null; } });
  return { vol: vol, reps: reps, e1: e, est: est, maxW: maxW, best: best, n: ws.length, mode: modeWeight(ws), modeA: ws.length && ws[0][4] != null ? modeWeight(ws.map(function (s) { return [Math.round(s[4] * 10) / 10]; })) : null };
}
function priorOf(w) { return S.workouts.filter(function (z) { return z.id !== w.id && (z.d < w.d || (z.d === w.d && (z.t0 || 0) < (w.t0 || 0))); }).sort(function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : (a.t0 || 0) - (b.t0 || 0); }); }
function summarize(w) {
  var prior = priorOf(w), P = {};
  prior.forEach(function (z) {
    var by = {}; z.ex.forEach(function (e) { by[e.e] = (by[e.e] || []).concat(withAdd(e)); });
    Object.keys(by).forEach(function (k) {
      var st = exStats(by[k]), p = P[k] = P[k] || { e1: 0, w: 0, vol: 0, repsAt: {}, last: null, byDay: {} };
      p.e1 = Math.max(p.e1, st.e1); p.w = Math.max(p.w, st.maxW); p.vol = Math.max(p.vol, st.vol);
      work(by[k]).forEach(function (s) { var key = wKey(s); p.repsAt[key] = Math.max(p.repsAt[key] || 0, s[1]); if (s[4] != null) p.wA = Math.max(p.wA == null ? -1e9 : p.wA, s[4]); });
      p.last = { d: z.d, st: st }; p.byDay[z.day] = p.last;
    });
  });
  var out = { ex: [], vol: 0, sets: 0, reps: 0, recs: [], rpeSum: 0, rpeN: 0, fails: 0, mus: {}, n: prior.length + 1 };
  var by2 = {}, order = [];
  w.ex.forEach(function (e) { if (!by2[e.e]) { by2[e.e] = { s: [], n: "" }; order.push(e.e); } by2[e.e].s = by2[e.e].s.concat(withAdd(e)); if (e.bw > 0 && isBody(e.e)) by2[e.e].bw = e.bw; if (e.n) by2[e.e].n = e.n; if (e.cfg) by2[e.e].cfg = e.cfg; });
  order.forEach(function (k) {
    var sets = by2[k].s, st = exStats(sets), p = P[k], ex = EX(k), badges = {}, exb = [];
    var ws = work(sets);
    if (p && ex.kind !== "grip") {
      var bi = -1, bv = 0; ws.forEach(function (s, i) { var v = e1(s[0], s[1], s[2] == null ? 10 : s[2]); if (v > bv) { bv = v; bi = i; } });
      if (bi >= 0 && bv > p.e1 + 0.05) { (badges[bi] = badges[bi] || []).push("1ПМ"); out.recs.push({ ex: k, t: "1ПМ", v: fwu(bv), was: fwu(p.e1) }); }
      var bodyA = ws.length > 0 && ws[0][4] != null && p.wA != null;
      var wi = -1, wv = bodyA ? -1e9 : 0; ws.forEach(function (s, i) { var v = bodyA ? s[4] : s[0]; if (v > wv) { wv = v; wi = i; } });
      if (wi >= 0 && (bodyA ? wv > p.wA + 0.05 : wv > p.w + 0.01)) { (badges[wi] = badges[wi] || []).push("Вес"); out.recs.push({ ex: k, t: "Вес", v: bodyA ? fmtAddU(wv) : fwu(wv), was: bodyA ? fmtAddU(p.wA) : fwu(p.w) }); }
      var doneAt = {};
      ws.forEach(function (s, i) { var key = wKey(s), prev = p.repsAt[key]; if (prev && s[1] > prev && !doneAt[key]) { var mx = i, mr = s[1]; ws.forEach(function (t, j) { if (wKey(t) === key && t[1] > mr) { mr = t[1]; mx = j; } }); doneAt[key] = 1; var wl = s[4] != null ? fmtAdd(s[4]) : fw(s[0]); (badges[mx] = badges[mx] || []).push("Повторы"); out.recs.push({ ex: k, t: "Повторы", v: wl + " × " + mr, was: wl + " × " + prev }); } });
      if (st.vol > p.vol + 0.5) { exb.push("Объём"); out.recs.push({ ex: k, t: "Объём", v: num(toU(st.vol), 0) + " " + uN(), was: num(toU(p.vol), 0) }); }
    }
    var lp = p ? (p.byDay[w.day] || p.last) : null;
    out.ex.push({ e: k, bw: by2[k].bw || null, cfg: by2[k].cfg, s: sets, n: by2[k].n, st: st, badges: badges, exb: exb, first: !p, last: lp ? lp.st : null, lastD: lp ? lp.d : null });
    out.vol += st.vol; out.sets += st.n; out.reps += st.reps;
    ws.forEach(function (s) { if (s[2] != null) { out.rpeSum += s[2]; out.rpeN++; if (s[2] >= 9.5) out.fails++; } Object.keys(ex.mus || {}).forEach(function (m) { out.mus[m] = (out.mus[m] || 0) + ex.mus[m]; }); });
  });
  var same = prior.filter(function (z) { return z.day === w.day; });
  if (same.length) { var z = same[same.length - 1], v = 0, n = 0; z.ex.forEach(function (e) { work(e.s).forEach(function (s) { v += s[0] * s[1]; n++; }); }); out.prevSame = { d: z.d, vol: v, sets: n, min: z.t0 && z.t1 ? Math.round((z.t1 - z.t0) / 60000) : null }; }
  return out;
}
function deltaPill(v, fmtF, unit) { if (v == null || Math.abs(v) < 0.05) return '<span class="pill hold">= как в прошлый раз</span>'; return '<span class="pill ' + (v > 0 ? "up" : "down") + '">' + (v > 0 ? "▲ +" : "▼ ") + fmtF(v) + (unit ? " " + unit : "") + "</span>"; }


/* ============================== import / export program (Claude) ============================== */
var ITEM_KEYS = ["ex", "sets", "lo", "hi", "rpeLo", "rpeHi", "rest", "last10", "group", "warm", "startW", "scheme", "top", "backPct", "optional"];
function programExport() {
  var used = {}; S.days.forEach(function (d) { d.items.forEach(function (it) { used[it.ex] = 1; }); });
  var ex = {}; Object.keys(S.ex).forEach(function (k) { var e = S.ex[k]; if (!used[k]) return; ex[k] = { name: e.name, kind: e.kind, stepLb: e.stepLb, iso: !!e.iso, load: e.load }; });
  return JSON.stringify({ sila: 1, _format: "Обновление для приложения «Сила»: пришли JSON с sila:1. days — дни целиком (id, name, items: ex, sets, lo, hi, rpeLo, rpeHi, rest с, last10, group, warm, startW, scheme:'topback' + top{lo,hi,rpeLo,rpeHi,startW,rest} + backPct); ex — новые или изменённые упражнения по id (name, kind, stepLb, stepKg, iso, elbow, mus{мышца:1|0.5}, load{type:none|bar|plates, base}, note; kind:'body' — свой вес: вес подхода = вес тела + вес на поясе, в next w — вес на поясе, 0 = свой вес, минус = помощь); next — веса на следующую тренировку {exId:{w, top, back, r:[повторы], note}}; note — короткий текст; goals — цели питания; replace:true — заменить программу целиком (дни, которых нет в блоке, удалятся). Веса в lb.", unit: "lb", order: S.order, days: S.days.map(function (d) { return { id: d.id, name: d.name, items: d.items.map(function (it) { var o = {}; ITEM_KEYS.forEach(function (k) { if (it[k] != null) o[k] = it[k]; }); return o; }) }; }), ex: ex });
}
function parseImport(txt) {
  var t = String(txt || "").replace(/```(json)?/gi, "");
  var a = t.indexOf("{"), b = t.lastIndexOf("}");
  if (a < 0 || b <= a) throw new Error("Не нашёл блок программы: он начинается с { и заканчивается }.");
  var o; try { o = JSON.parse(t.slice(a, b + 1)); } catch (e) { throw new Error("Блок повреждён: скопируй его из чата целиком."); }
  if (!o || o.sila !== 1) throw new Error("Это не блок программы «Сила».");
  var known = {}; Object.keys(S.ex).forEach(function (k) { known[k] = 1; }); Object.keys(o.ex || {}).forEach(function (k) { known[k] = 1; });
  Object.keys(o.ex || {}).forEach(function (k) { if (!S.ex[k] && !(o.ex[k] && o.ex[k].name)) throw new Error("У нового упражнения «" + k + "» нет названия."); });
  (o.days || []).forEach(function (d) {
    if (!d.id) throw new Error("У дня нет id (A, B, C).");
    (d.items || []).forEach(function (it) {
      if (!known[it.ex]) throw new Error("В дне " + d.id + " неизвестное упражнение «" + it.ex + "».");
      if (!(it.sets > 0) || !(it.lo > 0) || !(it.hi >= it.lo)) throw new Error("В дне " + d.id + " у «" + it.ex + "» неверные подходы или повторы.");
    });
  });
  Object.keys(o.next || {}).forEach(function (k) { if (!known[k]) throw new Error("Вес на следующую тренировку для неизвестного упражнения «" + k + "»."); });
  return o;
}
function exNameIn(o, id) { return (o.ex && o.ex[id] && o.ex[id].name) || EX(id).name; }
function importPreview(o) {
  var L = [];
  if (o.replace && (o.days || []).length) {
    var keepIds = o.days.map(function (d) { return d.id; });
    L.push({ c: "hold", t: "Вся программа", x: "заменится целиком: " + o.days.map(function (d) { return d.id + " · " + (d.name || d.id); }).join(", ") });
    S.days.forEach(function (d) { if (keepIds.indexOf(d.id) < 0) L.push({ c: "down", t: "Убрать день", x: d.id + " · " + d.name }); });
  }
  Object.keys(o.ex || {}).forEach(function (k) { if (!S.ex[k]) L.push({ c: "up", t: "Новое упражнение", x: o.ex[k].name }); else { var ch = Object.keys(o.ex[k]).filter(function (f) { return JSON.stringify(S.ex[k][f]) !== JSON.stringify(o.ex[k][f]); }); if (ch.length) L.push({ c: "hold", t: "Изменено", x: S.ex[k].name + ": " + ch.join(", ") }); } });
  (o.days || []).forEach(function (d) {
    var cur = dayOf(d.id), nm = d.name || (cur ? cur.name : d.id);
    if (!cur) { L.push({ c: "up", t: "Новый день", x: d.id + " · " + nm + ": " + (d.items || []).length + " упр." }); return; }
    if (d.name && d.name !== cur.name) L.push({ c: "hold", t: "День " + d.id, x: "название «" + cur.name + "» → «" + d.name + "»" });
    if (!d.items) return;
    var a = cur.items.map(function (it) { return it.ex; }), b = d.items.map(function (it) { return it.ex; });
    b.forEach(function (e) { if (a.indexOf(e) < 0) L.push({ c: "up", t: "День " + d.id + " +", x: exNameIn(o, e) }); });
    a.forEach(function (e) { if (b.indexOf(e) < 0) L.push({ c: "down", t: "День " + d.id + " −", x: EX(e).name }); });
    d.items.forEach(function (it) {
      var old = cur.items.filter(function (z) { return z.ex === it.ex; })[0]; if (!old) return;
      var f = []; if (old.sets !== it.sets) f.push("подходы " + old.sets + "→" + it.sets);
      if (old.lo !== it.lo || old.hi !== it.hi) f.push("повторы " + repRange(old.lo, old.hi) + "→" + repRange(it.lo, it.hi));
      if (old.rpeLo !== it.rpeLo || old.rpeHi !== it.rpeHi) f.push("RPE " + rpeRange(old.rpeLo, old.rpeHi) + "→" + rpeRange(it.rpeLo, it.rpeHi));
      if ((old.rest || 0) !== (it.rest || 0)) f.push("отдых " + mmss(old.rest || S.set.rest) + "→" + mmss(it.rest || S.set.rest));
      if ((old.scheme || "") !== (it.scheme || "")) f.push(it.scheme === "topback" ? "схема: топ-сет + откаты" : "схема: обычные подходы");
      if (f.length) L.push({ c: "hold", t: "День " + d.id, x: EX(it.ex).name + ": " + f.join(", ") });
    });
    if (a.join() !== b.join() && a.slice().sort().join() === b.slice().sort().join()) L.push({ c: "hold", t: "День " + d.id, x: "новый порядок упражнений" });
  });
  Object.keys(o.next || {}).forEach(function (k) { var n = o.next[k]; L.push({ c: "rm", t: "Вес на след. раз", x: exNameIn(o, k) + ": " + [n.top ? "топ " + n.top : "", n.w ? n.w + " lb" : "", n.r ? "× " + [].concat(n.r).join("/") : ""].filter(Boolean).join(" ") }); });
  if (o.goals) L.push({ c: "hold", t: "Питание", x: "цели: " + Object.keys(o.goals).map(function (k) { return k + " " + o.goals[k]; }).join(", ") });
  if (o.order) L.push({ c: "hold", t: "Порядок дней", x: o.order.join(" → ") });
  return L;
}
function applyImport(o) {
  var toLb = o.unit === "kg" ? LB : 1;
  if (o.replace && (o.days || []).length) { S.days = []; S.order = []; }
  Object.keys(o.ex || {}).forEach(function (k) {
    var base = S.ex[k] || { id: k, name: k, kind: "machine", stepLb: 5, stepKg: 2.5, iso: false, elbow: false, mus: {}, load: { type: "none", base: 0 }, note: "" };
    S.ex[k] = Object.assign(base, o.ex[k], { id: k });
    S.ex[k].load = S.ex[k].load || { type: "none", base: 0 }; S.ex[k].mus = S.ex[k].mus || {};
  });
  (o.days || []).forEach(function (d) {
    var cur = dayOf(d.id);
    if (!cur) { cur = { id: d.id, name: d.name || d.id, items: [] }; S.days.push(cur); if (S.order.indexOf(d.id) < 0) S.order.push(d.id); }
    if (d.name) cur.name = d.name;
    if (d.items) cur.items = d.items.map(function (it) {
      var n = {}; ITEM_KEYS.forEach(function (k) { if (it[k] != null) n[k] = it[k]; });
      n.rpeLo = n.rpeLo || 8; n.rpeHi = n.rpeHi || Math.max(n.rpeLo, 9); n.rest = n.rest || S.set.rest;
      if (n.startW) n.startW *= toLb;
      if (n.scheme === "topback") { n.top = Object.assign({ lo: 3, hi: 5, rpeLo: 8, rpeHi: 8.5, rest: 180 }, n.top || {}); if (n.top.startW) n.top.startW *= toLb; n.backPct = n.backPct || 0.9; }
      return n;
    });
  });
  if (o.order) S.order = o.order.filter(function (id) { return dayOf(id); });
  if (o.goals) Object.assign(S.food.goals, o.goals);
  Object.keys(o.next || {}).forEach(function (k) {
    var n = o.next[k], e = EX(k);
    e.nextW = { d: today(), w: n.w ? n.w * toLb : null, top: n.top ? n.top * toLb : null, back: n.back ? n.back * toLb : null, r: n.r ? [].concat(n.r) : null, note: n.note || "" };
  });
  S.lastImport = { d: today(), note: o.note || "" };
}

/* ============================== export text ============================== */
function workoutText(w) {
  var t = dayName(w.day) + (w.day !== "X" ? " · день " + w.day : "") + "\n" + dLong(w.d);
  if (w.t0 && w.t1) { var dt = new Date(w.t0); t += ", " + pad(dt.getHours()) + ":" + pad(dt.getMinutes()) + " · " + Math.round((w.t1 - w.t0) / 60000) + " мин"; }
  t += "\n";
  if (w.cardio) t += "\nБеговая дорожка (разминка): " + cardioText(w.cardio) + "\n";
  w.ex.forEach(function (e) {
    t += "\n" + EX(e.e).name + "\n";
    if (e.cfg) t += "Настройка: " + cfgText(e.cfg) + "\n";
    var bwE = isBody(e.e) && e.bw > 0 ? e.bw : null, wT = function (v) { return bwE ? fmtAddU(v - bwE) : fwu(v); };
    if (bwE) t += "Вес тела: " + kgOf(bwE) + " кг (СВ — свой вес)\n";
    var wi = 0, si = 0;
    e.s.forEach(function (s) {
      if (s[3] === 1) { wi++; t += "Р" + wi + ": " + wT(s[0]) + " × " + s[1] + (s[2] != null ? " @ " + num(s[2], 1) : "") + " [Разминка]\n"; }
      else { si++; t += "Сет " + si + ": " + wT(s[0]) + " × " + s[1] + (s[2] != null ? " @ " + num(s[2], 1) : "") + (s[3] === 2 ? " [Топ-сет]" : "") + "\n"; }
    });
    if (e.n) t += "Заметки: " + e.n + "\n";
  });
  var sm = summarize(w);
  t += "\nИтог: " + sm.sets + " рабочих подходов, объём " + num(toU(sm.vol), 0) + " " + uN() + (sm.rpeN ? ", средний RPE " + num(sm.rpeSum / sm.rpeN, 1) : "") + (sm.fails ? ", RPE ≥ 9.5: " + sm.fails : "") + "\n";
  if (sm.recs.length) t += "Рекорды: " + sm.recs.map(function (r) { return EX(r.ex).name + " — " + (r.t === "1ПМ" ? r.t : r.t.toLowerCase()) + " " + r.v + " (было " + r.was + ")"; }).join("; ") + "\n";
  return t;
}

/* ============================== timer & sound ============================== */
var actx = null;
function unlockAudio() { try { if (!actx) { var C = window.AudioContext || window.webkitAudioContext; if (C) actx = new C(); } if (actx && actx.state === "suspended") actx.resume(); } catch (e) {} }
function beep() {
  if (!S.set.sound || !actx) return;
  try {
    [0, 0.28, 0.56].forEach(function (t, i) {
      var o = actx.createOscillator(), g = actx.createGain();
      o.frequency.value = i === 2 ? 1320 : 880; o.type = "sine";
      g.gain.setValueAtTime(0.0001, actx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.35, actx.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + t + 0.22);
      o.connect(g); g.connect(actx.destination); o.start(actx.currentTime + t); o.stop(actx.currentTime + t + 0.25);
    });
  } catch (e) {}
}
function startRest(sec, label) {
  if (!(sec > 0)) return;
  S.timer = { end: Date.now() + sec * 1000, dur: sec, label: label || "" };
  bridge("notify", { at: S.timer.end, title: "Отдых окончен", body: label ? "Следующий подход: " + label : "Следующий подход" });
  renderTimer();
}
function clearRest() { if (S.timer) bridge("cancel", {}); S.timer = null; renderTimer(); }
function adjustRest(d) { if (!S.timer) return; S.timer.end += d * 1000; S.timer.dur = Math.max(5, S.timer.dur + d); S.timer.fired = false; bridge("notify", { at: S.timer.end, title: "Отдых окончен", body: S.timer.label }); persist(); renderTimer(); }
function renderTimer() {
  var el = $("timer"); if (!el) return;
  var t = S.timer, box = el.firstChild, rem = 0;
  if (t) {
    rem = (t.end - Date.now()) / 1000;
    if (rem <= 0 && !t.fired) { t.fired = true; t.firedAt = Date.now(); beep(); persist(); }
    if (t.fired && Date.now() - (t.firedAt || 0) > 10000) { S.timer = null; persist(); t = null; }
  }
  document.body.classList.toggle("has-timer", !!t);
  if (!t) {
    if (box && !box.classList.contains("out")) { box.classList.add("out"); setTimeout(function () { if (!S.timer) el.innerHTML = ""; }, 280); }
    return;
  }
  var done = rem <= 0, key = done ? "1" : "0";
  var p = done ? 100 : clamp(100 - rem / t.dur * 100, 0, 100);
  if (!box || box.dataset.done !== key) {
    el.innerHTML = '<div class="timer' + (done ? " done" : "") + (box ? " swap" : "") + '" role="timer" data-done="' + key + '"><div class="fill"><i style="width:' + p.toFixed(1) + '%"></i></div>' +
      '<button class="tm-main" data-act="restSheet" data-i="-1"><div class="t"></div><div class="lbl"></div></button>' +
      '<div class="ctrls">' + (done ? "" : '<button data-act="restAdj" data-d="-15">−15</button><button data-act="restAdj" data-d="15">+15</button>') + '<button data-act="restClear" aria-label="Закрыть таймер">✕</button></div></div>';
    box = el.firstChild;
  }
  box.classList.remove("out");
  var tt = done ? "Пора!" : mmss(rem), ll = done ? "Отдых окончен" : "Отдых · " + t.label;
  var tEl = box.querySelector(".t"), lEl = box.querySelector(".lbl");
  if (tEl.textContent !== tt) tEl.textContent = tt;
  if (lEl.textContent !== ll) lEl.textContent = ll;
  box.querySelector(".fill i").style.width = p.toFixed(1) + "%";
}

/* ============================== bridge to Scriptable ============================== */
var Q = [], busy = false, saveT = null;
function bridge(cmd, data) {
  if (window.__TEST__) { (window.__BR = window.__BR || []).push([cmd, cmd === "save" ? "…" : data]); if (!window.SilaWeb) return; }
  if (window.SilaWeb) { window.SilaWeb.bridge(cmd, data, S); return; }
  if (cmd === "save") Q = Q.filter(function (m) { return m[0] !== "save"; });
  Q.push([cmd, data]); pump();
}
function pump() {
  if (busy || !Q.length) return;
  busy = true;
  var m = Q.shift();
  var payload = m[0] === "save" ? JSON.stringify(S) : JSON.stringify(m[1]);
  try { window.location.href = "strength://bridge?c=" + m[0] + "&d=" + encodeURIComponent(payload); } catch (e) {}
  setTimeout(function () { busy = false; pump(); }, 150);
}
function persist() {
  clearTimeout(saveT);
  saveT = setTimeout(flushPendingSave, 400);
}
function flushPendingSave() {
  if (saveT === null) return;
  clearTimeout(saveT);
  saveT = null;
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {}
  bridge("save", null);
}
window.addEventListener("pagehide", flushPendingSave);
document.addEventListener("visibilitychange", function () {
  if (document.hidden) flushPendingSave();
}, true);
window.__getState = function () { return S; };
window.__toast = function (t) { toast(t); };
function toast(t) {
  var el = $("toast"); if (!el) return;
  el.textContent = t; el.classList.add("show");
  clearTimeout(toast.t); toast.t = setTimeout(function () { el.classList.remove("show"); }, Math.min(4800, 2000 + String(t).length * 28));
}
function copyText(t) {
  bridge("copy", { text: t });
  try { if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(t).catch(function () {}); } catch (e) {}
  toast("Скопировано в буфер обмена");
}

/* ============================== icons ============================== */
var I = {
  mark: '<svg viewBox="0 0 34 20" aria-hidden="true"><path fill="currentColor" d="M0 20L8 0H15L7 20ZM10 20L18 0H25L17 20ZM20 20L28 0H35L27 20Z"/></svg>',
  play: '<svg viewBox="0 0 20 20" aria-hidden="true"><path fill="currentColor" d="M5 2Q3 1 3 4V16Q3 19 5 18L17 11Q19 10 17 9Z"/></svg>',
  check: '<svg viewBox="0 0 24 24" class="ico" style="stroke-width:3"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  dots: '<svg viewBox="0 0 24 24" class="ico"><circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/></svg>',
  gear: '<svg viewBox="0 0 24 24" class="ico"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
  chev: '<svg viewBox="0 0 24 24" class="ico chev" style="width:18px;height:18px"><path d="M9 6l6 6-6 6"/></svg>',
  backA: '<svg viewBox="0 0 24 24" class="ico" style="width:20px;height:20px"><path d="M15 6l-6 6 6 6"/></svg>',
  plate: '<svg viewBox="0 0 24 24" class="ico" style="width:16px;height:16px"><rect x="3" y="10.5" width="18" height="3" rx="1"/><rect x="7" y="5" width="3" height="14" rx="1"/><rect x="14" y="5" width="3" height="14" rx="1"/></svg>',
  copy: '<svg viewBox="0 0 24 24" class="ico" style="width:18px;height:18px"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/></svg>',
  tTrain: '<svg viewBox="0 0 24 24"><path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"/></svg>',
  tHist: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  tProg: '<svg viewBox="0 0 24 24"><path d="M4 19V5M4 19h16M8 15l4-4 3 3 5-6"/></svg>',
  tFood: '<svg viewBox="0 0 24 24"><path d="M7 3v8a2 2 0 0 0 2 2v8M11 3v8M7 7h4M17 3c-2 1-3 4-3 7h3v11"/></svg>',
  tMore: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="1.2"/><circle cx="12" cy="5" r="1.2"/><circle cx="12" cy="19" r="1.2"/></svg>'
};

/* ============================== charts ============================== */
function lineChart(pts, o) {
  o = o || {};
  var W = 340, H = 170, L = 40, R = 12, T = 14, B = 24;
  if (!pts.length) return '<div class="empty">Нет данных</div>';
  var xs = pts.map(function (p) { return dateOf(p.d).getTime(); }), ys = pts.map(function (p) { return p.v; });
  var x0 = o.from ? dateOf(o.from).getTime() : Math.min.apply(null, xs), x1 = o.to ? dateOf(o.to).getTime() : Math.max.apply(null, xs); if (x1 === x0) { x0 -= 864e5 * 3; x1 += 864e5 * 3; }
  var y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys), padY = Math.max((y1 - y0) * 0.15, o.minPad || 2); y0 -= padY; y1 += padY;
  function X(v) { return L + (v - x0) / (x1 - x0) * (W - L - R); }
  function Y(v) { return T + (y1 - v) / (y1 - y0) * (H - T - B); }
  var g = "";
  for (var k = 0; k <= 3; k++) { var yv = y0 + (y1 - y0) * k / 3; g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(yv).toFixed(1) + '" y2="' + Y(yv).toFixed(1) + '" stroke="var(--line)"/><text x="' + (L - 6) + '" y="' + (Y(yv) + 4).toFixed(1) + '" text-anchor="end" font-size="10" fill="var(--muted)">' + num(o.fmt ? o.fmt(yv) : yv, o.dec || 0) + "</text>"; }
  var d = pts.map(function (p, i) { return (i ? "L" : "M") + X(xs[i]).toFixed(1) + "," + Y(p.v).toFixed(1); }).join(" ");
  var area = d + " L" + X(xs[xs.length - 1]).toFixed(1) + "," + (H - B) + " L" + X(xs[0]).toFixed(1) + "," + (H - B) + " Z";
  var dots = pts.map(function (p, i) { var last = i === pts.length - 1; return '<circle class="lc-dot" style="--k:' + (pts.length > 1 ? (i / (pts.length - 1)).toFixed(2) : 0) + '" cx="' + X(xs[i]).toFixed(1) + '" cy="' + Y(p.v).toFixed(1) + '" r="' + (last ? 4.5 : 2.6) + '" fill="' + (last ? "var(--surface)" : "var(--accent)") + '" stroke="var(--accent)" stroke-width="' + (last ? 2.5 : 0) + '"/>'; }).join("");
  var lab = '<text x="' + L + '" y="' + (H - 6) + '" font-size="10" fill="var(--muted)">' + dShort(o.from || pts[0].d) + '</text><text x="' + (W - R) + '" y="' + (H - 6) + '" font-size="10" text-anchor="end" fill="var(--muted)">' + dShort(o.to || pts[pts.length - 1].d) + "</text>";
  var td = o.tdec != null ? o.tdec : Math.max(1, o.dec || 0);
  var dat = pts.map(function (p, i) { return [+X(xs[i]).toFixed(1), +Y(p.v).toFixed(1), dShort(p.d) + " " + wdShort(p.d), num(o.fmt ? o.fmt(p.v) : p.v, td) + (o.unit ? " " + o.unit : ""), p.t || ""]; });
  var tip = '<g class="lc-tip" style="display:none"><line class="lc-vl" y1="' + T + '" y2="' + (H - B) + '" stroke="var(--muted)" stroke-dasharray="3 3"/><circle class="lc-pt" r="5" fill="var(--surface)" stroke="var(--ink)" stroke-width="2.2"/><rect class="lc-bx" rx="7" fill="var(--surface2)" stroke="var(--line)"/><text class="lc-t1" font-size="10" fill="var(--muted)"></text><text class="lc-t2" font-size="13" font-weight="800" fill="var(--ink)"></text><text class="lc-t3" font-size="10" fill="var(--muted)"></text></g>';
  var lastLab = '<text class="lc-last" x="' + clamp(X(xs[xs.length - 1]), L + 37, W - R).toFixed(1) + '" y="' + (Y(pts[pts.length - 1].v) - 9).toFixed(1) + '" font-size="11" font-weight="700" text-anchor="end" fill="var(--ink)">' + num(o.fmt ? o.fmt(pts[pts.length - 1].v) : pts[pts.length - 1].v, o.dec || 0) + "</text>";
  return '<svg class="chart lc" data-w="' + W + '" data-l="' + L + '" data-r="' + R + '" data-t="' + T + '" data-pts="' + esc(JSON.stringify(dat)) + '" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + esc(o.label || "график") + '"><defs><linearGradient id="ga" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--accent)" stop-opacity=".22"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/></linearGradient><filter id="gl" x="-10%" y="-60%" width="120%" height="240%"><feGaussianBlur stdDeviation="4"/></filter></defs>' + g + '<path class="lc-area" d="' + area + '" fill="url(#ga)"/><path class="lc-glow" d="' + d + '" transform="translate(0 5)" fill="none" stroke="var(--accent)" stroke-width="3" stroke-linejoin="round" opacity=".5" filter="url(#gl)"/><path class="lc-line" pathLength="1" d="' + d + '" fill="none" stroke="var(--accent)" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>' + dots + lab + lastLab + tip + "</svg>";
}
function spark(pts) {
  if (pts.length < 2) return '<svg class="spark"></svg>';
  var ys = pts.map(function (p) { return p.v; }), a = Math.min.apply(null, ys), b = Math.max.apply(null, ys); if (b === a) { a -= 1; b += 1; }
  var d = pts.map(function (p, i) { return (i ? "L" : "M") + (2 + i / (pts.length - 1) * 80).toFixed(1) + "," + (3 + (b - p.v) / (b - a) * 22).toFixed(1); }).join(" ");
  var lx = 82, ly = 3 + (b - ys[ys.length - 1]) / (b - a) * 22;
  return '<svg class="spark" viewBox="0 0 84 28" aria-hidden="true"><path pathLength="1" d="' + d + '" fill="none" stroke="var(--accent)" stroke-width="1.8" stroke-linejoin="round"/><circle cx="' + lx + '" cy="' + ly.toFixed(1) + '" r="2.6" fill="var(--accent)"/></svg>';
}
function barChart(items, goal, o) {
  o = o || {};
  var W = 340, H = 160, L = 34, R = 8, T = 16, B = 22;
  if (!items.length) return '<div class="empty">' + esc(o.empty || "Пока нет данных") + "</div>";
  var vals = items.map(function (x) { return x.v; });
  var mx = Math.max(goal || 0, o.band ? o.band[1] : 0, Math.max.apply(null, vals)) * 1.12 || 1;
  var bw = (W - L - R) / items.length;
  function Y(v) { return T + (1 - v / mx) * (H - T - B); }
  var g = ""; [0, 0.5, 1].forEach(function (f) { var v = mx * f / 1.12; g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '" stroke="var(--line)"/><text x="' + (L - 5) + '" y="' + (Y(v) + 4).toFixed(1) + '" font-size="10" text-anchor="end" fill="var(--muted)">' + num(v, v < 10 ? 1 : 0) + "</text>"; });
  var band = o.band && o.band[1] ? '<rect x="' + L + '" y="' + Y(o.band[1]).toFixed(1) + '" width="' + (W - L - R) + '" height="' + (Y(o.band[0]) - Y(o.band[1])).toFixed(1) + '" fill="var(--good)" opacity=".12"/>' : "";
  var step = Math.ceil(items.length / 7), showVal = items.length <= 12;
  var bars = items.map(function (x, i) {
    var over = goal && x.v > goal * 1.05, cx = L + i * bw + bw / 2;
    var col = o.color || (over ? "var(--danger)" : "var(--z2)");
    return '<rect class="bar" style="--k:' + i + '" x="' + (L + i * bw + bw * 0.18).toFixed(1) + '" y="' + Y(x.v).toFixed(1) + '" width="' + (bw * 0.64).toFixed(1) + '" height="' + Math.max(0, H - B - Y(x.v)).toFixed(1) + '" rx="4" fill="' + col + '" opacity="' + (i === items.length - 1 ? 1 : 0.72) + '"/>' +
      (showVal && x.v ? '<text x="' + cx.toFixed(1) + '" y="' + (Y(x.v) - 4).toFixed(1) + '" font-size="9.5" text-anchor="middle" fill="var(--ink)">' + num(x.v, o.dec || 0) + "</text>" : "") +
      (i % step === 0 || i === items.length - 1 ? '<text x="' + cx.toFixed(1) + '" y="' + (H - 7) + '" font-size="9.5" text-anchor="middle" fill="var(--muted)">' + esc(x.l || dShort(x.d)) + "</text>" : "");
  }).join("");
  var gl = goal ? '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(goal).toFixed(1) + '" y2="' + Y(goal).toFixed(1) + '" stroke="var(--good)" stroke-width="1.5" stroke-dasharray="4 3"/><text x="' + (W - R) + '" y="' + (Y(goal) - 4).toFixed(1) + '" font-size="10" text-anchor="end" fill="var(--good)">цель ' + goal + "</text>" : "";
  return '<svg class="chart" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + esc(o.label || "") + '">' + g + band + bars + gl + "</svg>";
}

/* ============================== charts data ============================== */
var CH = [
  { id: "e1", n: "1ПМ", ex: true, type: "line" },
  { id: "mw", n: "Рабочий вес", ex: true, type: "line" },
  { id: "xv", n: "Объём упражнения", ex: true, type: "bar" },
  { id: "wv", n: "Объём за неделю", type: "bar" },
  { id: "ms", n: "Подходы на мышцу", mus: true, type: "bar" },
  { id: "wf", n: "Тренировок в неделю", type: "bar" },
  { id: "fp", n: "Отказы, %", type: "bar" },
  { id: "tm", n: "Дорожка, мили", type: "bar" },
  { id: "tk", n: "Дорожка, ккал", type: "bar" },
  { id: "bw", n: "Вес тела", type: "line" },
  { id: "ws", n: "Талия", type: "line" },
  { id: "kc", n: "Калории", type: "bar" },
  { id: "pr", n: "Белок", type: "bar" }
];
function weekStart(iso) { var d = dateOf(iso); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return isoOf(d); }
function weekly(fn, from) {
  var ws = statWorkouts().sort(function (a, b) { return a.d < b.d ? -1 : 1; });
  if (!ws.length) return [];
  var start = weekStart(from && from > ws[0].d ? from : ws[0].d), end = weekStart(today()), out = [], map = {};
  for (var d = start; d <= end; d = addDays(d, 7)) { map[d] = { d: d, acc: {} }; out.push(map[d]); }
  ws.forEach(function (w) { var k = weekStart(w.d); if (map[k] && (!from || w.d >= from) && w.d <= today()) fn(w, map[k].acc); });
  return out;
}
function chartData(c, U2) {
  var from = U2.rg === "all" ? null : addDays(today(), 1 - Number(U2.rg));
  var inR = function (d) { return d <= today() && (!from || d >= from); };
  var ex = U2.ex, pts = [], o = {};
  if (c.id === "e1") { pts = rmSeries(ex).filter(function (p) { return inR(p.d); }).map(function (p) { return { d: p.d, v: toU(p.v), t: p.t }; }); o.unit = uN(); o.tdec = 1; }
  else if (c.id === "mw" || c.id === "xv") {
    pts = sessionsOf(ex).slice().reverse().filter(function (x) { return inR(x.w.d); }).map(function (x) { var st = exStats(x.s); return { d: x.w.d, v: toU(c.id === "mw" ? st.maxW : st.vol) }; }).filter(function (p) { return p.v > 0; });
    o.unit = uN();
  } else if (c.id === "wv" || c.id === "wf" || c.id === "fp" || c.id === "ms") {
    var wk = weekly(function (w, acc) {
      acc.n = (acc.n || 0) + 1;
      w.ex.forEach(function (e) { var exx = EX(e.e); work(e.s).forEach(function (st) {
        acc.v = (acc.v || 0) + st[0] * st[1];
        if (st[2] != null) { acc.r = (acc.r || 0) + 1; if (st[2] >= 9.5) acc.f = (acc.f || 0) + 1; }
        acc.m = (acc.m || 0) + ((exx.mus || {})[U2.mus] || 0);
      }); });
    }, from);
    pts = wk.map(function (x) { var a = x.acc; return { d: x.d, v: c.id === "wv" ? toU(a.v || 0) / 1000 : c.id === "wf" ? (a.n || 0) : c.id === "fp" ? (a.r ? Math.round((a.f || 0) / a.r * 100) : 0) : (a.m || 0) }; });
    o.unit = c.id === "wv" ? "тыс. " + uN() : c.id === "wf" ? "трен." : c.id === "fp" ? "%" : "подх."; o.dec = c.id === "wv" || c.id === "ms" ? 1 : 0;
    if (c.id === "ms") { var m = MUS.filter(function (z) { return z[0] === U2.mus; })[0]; if (m && m[3]) o.band = [m[2], m[3]]; }
    if (c.id === "fp") o.goal = 25;
    o.note = "по неделям, с понедельника";
  } else if (c.id === "tm" || c.id === "tk") {
    pts = S.workouts.filter(function (w) { return w.cardio && inR(w.d) && (c.id === "tm" ? w.cardio.mi : w.cardio.kcal); }).sort(function (a, b) { return a.d < b.d ? -1 : 1; }).map(function (w) { return { d: w.d, v: c.id === "tm" ? w.cardio.mi : w.cardio.kcal }; });
    o.unit = c.id === "tm" ? "mi" : "ккал"; o.dec = c.id === "tm" ? 2 : 0; o.empty = "Записывай дорожку в начале тренировки"; o.color = "var(--z3)";
  } else if (c.id === "bw" || c.id === "ws") {
    var k = c.id === "bw" ? "kg" : "waist";
    pts = S.body.filter(function (b) { return b[k] && inR(b.d); }).sort(function (a, b) { return a.d < b.d ? -1 : 1; }).map(function (b) { return { d: b.d, v: b[k] }; });
    o.unit = c.id === "bw" ? "кг" : "см"; o.dec = 1; o.minPad = 0.5;
  } else if (c.id === "kc" || c.id === "pr") {
    var key = c.id === "kc" ? "kcal" : "p";
    pts = S.food.log.filter(function (x) { return inR(x.d); }).sort(function (a, b) { return a.d < b.d ? -1 : 1; }).map(function (x) { return { d: x.d, v: x[key] }; });
    o.goal = S.food.goals[key]; o.unit = c.id === "kc" ? "ккал" : "г"; o.empty = "Сохраняй дни во вкладке «Питание»";
  }
  return { pts: pts, o: o };
}
function viewCharts() {
  var C = U.ch = U.ch || { m: "e1", ex: "bench", mus: "chest", rg: "all" };
  var c = CH.filter(function (x) { return x.id === C.m; })[0] || CH[0];
  var h = '<div class="head"><button class="back" data-act="back">' + I.backA + 'Прогресс</button><h1>Графики</h1></div>';
  h += '<div class="pane chart-filters">';
  h += '<div class="chips">' + CH.map(function (x) { return '<button class="chip" data-act="chM" data-v="' + x.id + '" aria-pressed="' + (x.id === c.id) + '">' + x.n + "</button>"; }).join("") + "</div>";
  if (c.ex) {
    var used = {}; S.workouts.forEach(function (w) { w.ex.forEach(function (e) { used[e.e] = 1; }); });
    var allowed = Object.keys(S.ex).filter(function (k) { return used[k] && (c.id !== "e1" || S.ex[k].kind !== "grip"); });
    if (allowed.length && allowed.indexOf(C.ex) === -1) C.ex = allowed[0];
    if (allowed.length) h += '<label class="field">Упражнение<select data-in="chartEx">' +
      allowed.map(function (k) { return '<option value="' + esc(k) + '"' + (k === C.ex ? ' selected' : '') + '>' + esc(S.ex[k].name) + '</option>'; }).join("") + '</select></label>';
  }
  if (c.mus) h += '<label class="field">Группа мышц<select data-in="chartMus">' + MUS.map(function (m) {
    return '<option value="' + m[0] + '"' + (m[0] === C.mus ? ' selected' : '') + '>' + esc(m[1]) + '</option>';
  }).join("") + '</select></label>';
  h += '</div><div class="pane stick chart-result">';
  h += '<div class="seg">' + [["30", "30 дней"], ["90", "90 дней"], ["all", "Всё время"]].map(function (r) { return '<button data-act="chRg" data-v="' + r[0] + '" aria-pressed="' + (C.rg === r[0]) + '">' + r[1] + "</button>"; }).join("") + "</div>";
  var D = chartData(c, C), pts = D.pts, o = D.o;
  var title = c.n + (c.ex ? " · " + EX(C.ex).name : c.mus ? " · " + (MUS.filter(function (m) { return m[0] === C.mus; })[0] || [0, ""])[1] : "");
  h += '<section class="card"><div class="label">' + esc(title) + "</div>";
  if (pts.length) {
    var last = pts[pts.length - 1], first = pts[0], d = last.v - first.v;
    h += '<div class="row-between"><div><div class="ch-val">' + num(last.v, o.dec != null ? o.dec : 1) + ' <span style="font-size:15px;color:var(--muted)">' + esc(o.unit || "") + '</span></div><div class="ch-sub">' + dShort(last.d) + (o.note ? " · " + o.note : "") + "</div></div>" +
      (pts.length > 1 ? '<span class="pill ' + (Math.abs(d) < 0.05 ? "hold" : (d > 0) === !(c.id === "bw" || c.id === "ws" || c.id === "fp") ? "up" : "down") + '">' + (d >= 0 ? "+" : "") + num(d, o.dec != null ? o.dec : 1) + " с " + dShort(first.d) + "</span>" : "") + "</div>";
  }
  h += (c.type === "line" ? lineChart(pts, { label: title, dec: o.dec || 0, minPad: o.minPad, unit: o.unit, tdec: o.tdec }) : barChart(pts.map(function (p) { return { d: p.d, v: p.v }; }), o.goal, { label: title, band: o.band, dec: o.dec, empty: o.empty, color: o.color })) + "</section>";
  var tips = { e1: "Лучший расчётный 1ПМ в каждой тренировке. Растёт — значит, сила растёт, даже если веса на штанге те же.", mw: "Самый тяжёлый рабочий вес в тренировке.", xv: "Сумма вес × повторы рабочих подходов.", wv: "Сумма вес × повторы всех рабочих подходов за неделю.", ms: "Прямые подходы считаются за 1, вспомогательные за 0.5. Зелёная полоса — ориентир программы.", wf: "План: 3 тренировки за 7–8 дней.", fp: "Доля подходов на RPE ≥ 9.5 среди подходов с RPE. Цель ≤ 25%.", bw: "Записи из «Прогресс → Вес тела».", ws: "Обхват на уровне пупка.", kc: "Сохранённые дни из «Питания». Красным — выше цели больше чем на 5%.", pr: "Белок по дням. Цель из настроек питания.", tm: "Мили на дорожке в разминке по тренировкам.", tk: "Калории с экрана дорожки." };
  h += '<div class="note">' + esc(tips[c.id] || "") + "</div></div>";
  return h;
}
/* ============================== views: train ============================== */
/* Session preview. Use the same plan as startWorkout, including deload overrides. */
function planSummary(item, p) {
  var first = p.sets[0], back = p.sets[1];
  if (!first) return "Без подходов";
  if (p.body) return p.sets.length + " × " + (first.tr || repRange(item.lo, item.hi)) + " · " + (first.w && p.bw ? fmtAddU(first.w - p.bw) : "СВ");
  if (first.k === 2 && item.top) return (first.w ? fwu(first.w) : "Топ") + " × " + repRange(item.top.lo, item.top.hi) +
    (back ? " + " + (p.sets.length - 1) + " × " + (back.w ? fwu(back.w) : "—") : "");
  return p.sets.length + " × " + repRange(item.lo, item.hi) + (first.w ? " · " + fwu(first.w) : "");
}
function previewRow(it, p, i) {
  var e = EX(it.ex), tag = it.group ? "Суперсет " + it.group : it.optional ? "По желанию" : p.rec && p.rec.t;
  var last = p.prev && work(p.prev.s).map(function (s) { return fmtSetB(s, isBody(it.ex) ? p.prev.bw : null); }).join(" · ");
  var targets = p.sets.map(function (s) { return s.trpe; }).filter(Boolean);
  var detail = "Отдых " + mmss(it.rest || S.set.rest) + (targets.length ? " · RPE до " + num(Math.max.apply(null, targets), 1) : "") +
    (p.warm.length ? " · Разминка × " + p.warm.length : "");
  return '<details class="plan-row"><summary><span class="ordinal">' + pad(i + 1) + '</span><span><b>' + esc(e.name) +
    '</b><small>' + esc(planSummary(it, p)) + '</small></span>' + (tag ? '<span class="plan-tag">' + esc(tag) + '</span>' : "") + I.chev +
    '</summary><div class="plan-detail"><b>' + esc(detail) + '</b>' +
    (p.rec && p.rec.x ? '<div>' + esc(p.rec.x) + '</div>' : "") +
    (last ? '<div>Прошлый раз · ' + dShort(p.prev.d) + ' · ' + esc(last) + '</div>' : "") +
    (it.optional ? '<div>По желанию</div>' : "") + '</div></details>';
}
function weeklyStrip(lw) {
  var ws = weekStats(), days = {}, cells = "";
  S.workouts.forEach(function (w) { days[w.d] = true; });
  for (var i = -6; i <= 0; i++) {
    var d = addDays(today(), i);
    var tag = days[d] ? 'button data-act="openDate" data-d="' + d + '"' : "span";
    cells += '<' + tag + (i === 0 ? ' class="today"' : '') + ' aria-label="' + dLong(d) + (days[d] ? ', тренировка' : '') +
      '">' + wdShort(d) + '<b>' + dateOf(d).getDate() + '</b></' + (days[d] ? 'button' : 'span') + '>';
  }
  return '<section class="card week"><div class="row-between"><h2>Последние 7 дней</h2><button class="text-link" data-act="tab" data-t="history">История' + I.chev +
    '</button></div><div class="week-days">' + cells + '</div><div class="week-numbers"><div><b>' + ws.n + '</b>Тренировки</div><div><b>' +
    ws.sets + '</b>Рабочие сеты</div><div><b>' + (ws.rated ? ws.failPct + "%" : "—") + '</b>RPE ≥ 9.5</div></div>' +
    (lw ? '<button class="last-link" data-act="openDate" data-d="' + lw.d + '">Последняя · ' + esc(dayName(lw.day)) + ' · ' + dShort(lw.d) + I.chev + '</button>' : "") + '</section>';
}
function viewTrainStart() {
  var next = nextDayId(), nd = U.pick || next, day = dayOf(nd), lw = lastWorkout();
  var h = '<div class="head home-head"><div><div class="wordmark">' + I.mark + 'СИЛА</div><h1>Тренировка</h1></div><div class="date-stamp">' + WDL[new Date().getDay()] + '<b>' + new Date().getDate() + ' ' + MON[new Date().getMonth()] + '</b></div></div>';
  if (window.SilaWeb) h += window.SilaWeb.bannerHtml();
  var dls = deloadState(), ret = returnWeek();
  if (dls.active) h += '<div class="warnbox"><b>Разгрузочная неделя до ' + dShort(dls.to) + '.</b> Подходов вдвое меньше, RPE 6–7, веса прежние. <button class="pill" data-act="dlEnd">Закончить досрочно</button></div>';
  else if (dls.due) h += '<div class="warnbox"><b>Пора разгрузиться.</b> ' + Math.floor(dls.weeks) + " " + plural(Math.floor(dls.weeks), "неделя", "недели", "недель") + ' тренировок без разгрузки (по программе раз в ' + S.deload.every + ' нед).<div class="btns" style="margin-top:8px"><button class="btn sm primary" data-act="dlStart">Начать на 7 дней</button><button class="btn sm" data-act="dlSnooze">Через неделю</button></div></div>';
  if (ret && !dls.active) h += '<div class="warnbox"><b>Неделя после перерыва (' + ret.gap + " дн.).</b> До " + dShort(addDays(ret.from, 6)) + " веса в плане снижены на 10%, RPE ≤ 8.</div>";
  var sd = strengthDrop(); if (sd) h += '<div class="warnbox">' + esc(sd) + "</div>";
  h += '<div class="pane launch"><div class="day-picker" role="group" aria-label="День программы">' + S.days.map(function (d) {
    return '<button data-act="pickDay" data-d="' + esc(d.id) + '" aria-pressed="' + (d.id === nd) + '">' + esc(d.id) + ' · ' + esc(d.name) + '</button>';
  }).join("") + "</div>";
  var rows = "", sets = 0;
  if (day) {
    day.items.forEach(function (it, index) {
      var p = plan(it, nd);
      rows += previewRow(it, p, index);
      sets += p.sets.length;
    });
    var count = day.items.length;
    h += '<section class="hero"><div class="hero-main">' + $("weight-art").innerHTML +
      '<div class="eyebrow">День ' + esc(day.id) + ' · ' + (nd === next ? 'По плану' : 'Выбран') + '</div><h2>' + esc(day.name) + '</h2><p>' +
      count + ' ' + plural(count, "упражнение", "упражнения", "упражнений") + ' · ' + sets + ' ' + plural(sets, "подход", "подхода", "подходов") + '</p></div>' +
      '<button class="btn block launch-btn" data-act="start" data-d="' + esc(day.id) + '">' + I.play + 'Начать тренировку</button></section>';
  }
  h += weeklyStrip(lw);
  if (!dls.active && !dls.due) h += '<div class="note deload-info">' + esc(deloadLine()) + "</div>";
  h += '</div><div class="pane routine">';
  if (day) h += '<section class="card flat plan"><div class="row-between"><h2>Упражнения</h2><span class="note">День ' + esc(nd) + '</span></div>' + (rows || '<div class="empty">Добавь упражнения в разделе «Ещё»</div>') + '</section>';
  return h + '<button class="btn block free-start" data-act="start" data-d="">＋ Тренировка без плана</button></div>';
}
function sessionMap(a) {
  if (!a.ex.length) return "";
  var done = 0, total = 0;
  var parts = a.ex.map(function (x, i) {
    var n = x.sets.filter(function (s) { return s.done; }).length, count = x.sets.length;
    done += n;
    total += count;
    var name = esc(EX(x.e).name);
    return '<button class="' + (count && n === count ? "complete" : "") + '" data-act="jumpEx" data-i="' + i +
      '" aria-label="' + name + ', ' + n + ' из ' + count + '"><span>' + (i + 1) + '</span><b>' + name +
      '</b><small>' + n + '/' + count + '</small><i><i style="width:' + (count ? n / count * 100 : 0) + '%"></i></i></button>';
  });
  return '<nav class="session-map" aria-label="Упражнения"><div class="map-total"><strong>' + done + ' / ' + total +
    '</strong><small>подходов</small></div><div class="map-list">' + parts.join("") + '</div></nav>';
}
// Track the visible exercise, independently of the cardio disclosure or the shape of the screen.
var sessionFrame = 0, sessionAnchor = null, sessionWidth = 0;
function sessionOffset() {
  var hd = document.querySelector(".wo-head"), map = document.querySelector(".session-map");
  return (hd ? hd.offsetHeight : 0) + (map && !document.body.classList.contains("wide-session") ? map.offsetHeight : 0) + 10;
}
function showExercise(i, smooth) {
  var card = document.querySelector('.wo-stream [data-ex-index="' + i + '"]');
  if (!card) return;
  var y = card.getBoundingClientRect().top + window.scrollY - sessionOffset();
  window.scrollTo({ top: y, behavior: smooth && !matchMedia("(prefers-reduced-motion: reduce)").matches ? "smooth" : "instant" });
}
function trackExercise() {
  sessionFrame = 0;
  var map = document.querySelector(".session-map");
  if (!map) return;
  var cards = document.querySelectorAll(".wo-stream [data-ex-index]"), index = 0, top = sessionOffset();
  for (var i = 1; i < cards.length; i++) {
    if (cards[i].getBoundingClientRect().top > top + 38) break;
    index = i;
  }
  if (window.scrollY > 0 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) index = cards.length - 1;
  var current = map.querySelector('[data-i="' + index + '"]');
  if (!current) return;
  sessionAnchor = { key: cards[index].dataset.key, delta: cards[index].getBoundingClientRect().top - top };
  if (current.hasAttribute("aria-current")) return;
  var previous = map.querySelector("[aria-current]");
  if (previous) previous.removeAttribute("aria-current");
  current.setAttribute("aria-current", "step");
  var list = current.parentElement, box = current.getBoundingClientRect(), viewport = list.getBoundingClientRect();
  if (box.top < viewport.top || box.bottom > viewport.bottom) list.scrollTop += box.top - viewport.top - 8;
  if (box.left < viewport.left || box.right > viewport.right) list.scrollLeft += box.left - viewport.left - 10;
}
function sizeSession() {
  var map = document.querySelector(".session-map"), head = document.querySelector(".wo-head"), body = document.body;
  var wide = !!map && getComputedStyle(map).flexDirection === "column";
  body.classList.toggle("wide-session", wide);
  if (!map) { sessionAnchor = null; return; }
  body.style.setProperty("--head-size", head.offsetHeight + "px");
  if (wide) {
    body.style.setProperty("--map-left", map.getBoundingClientRect().left + "px");
    body.style.setProperty("--map-width", map.offsetWidth + "px");
  }
  var width = document.querySelector(".wo-stream").offsetWidth;
  if (sessionWidth !== width && sessionAnchor && window.scrollY > 8) {
    var anchor = sessionAnchor;
    document.querySelectorAll(".wo-stream [data-ex-index]").forEach(function (el) {
      if (el.dataset.key === anchor.key) window.scrollBy(0, el.getBoundingClientRect().top - sessionOffset() - anchor.delta);
    });
  }
  sessionWidth = width;
  trackExercise();
}
window.addEventListener("scroll", function () {
  if (U.tab === "train" && S.active && !sessionFrame) sessionFrame = requestAnimationFrame(trackExercise);
}, { passive: true });
window.addEventListener("resize", sizeSession);
var sessionObserver = window.ResizeObserver && new ResizeObserver(sizeSession);
function viewActive() {
  var a = A();
  var h = '<div class="wo-head"><div class="wrap"><div class="row-between"><div><h1>' + esc(dayName(a.day)) + (a.editOf ? ' <span class="pill warn">правка</span>' : "") +
    '</h1><div class="wo-time" id="woTime">' + (a.editOf ? dDay(a.d) : mmss((Date.now() - a.t0) / 1000)) + "</div></div>" +
    '<div class="session-tools"><button class="icon-btn" data-act="woMenu" aria-label="Меню тренировки">' + I.dots + '</button><button class="btn good" data-act="finish">Завершить</button></div></div></div></div>';
  h += '<div class="wrap wo-list">' + sessionMap(a) + '<div class="wo-stream">' + cardioCard();
  a.ex.forEach(function (x, i) { h += exCard(x, i); });
  h += '<button class="btn block" data-act="addEx">+ Добавить упражнение</button></div></div>';
  return h;
}
function gripCfgHtml(x, i) {
  var c = x.cfg;
  return '<div class="grip-cfg"><div class="label">Уровень, кг</div><div class="gchips">' + GRIP_LV.map(function (k) { return '<button class="chip" data-act="gcfg" data-i="' + i + '" data-f="lv" data-v="' + k + '" aria-pressed="' + (c.lv === k) + '">' + k + "</button>"; }).join("") + "</div>" +
    '<div class="gchips"><button class="chip" data-act="gcfg" data-i="' + i + '" data-f="ext" data-v="1" aria-pressed="' + !!c.ext + '">С удлинителями</button><button class="chip" data-act="gcfg" data-i="' + i + '" data-f="ext" data-v="0" aria-pressed="' + !c.ext + '">Без</button><span class="note" style="align-self:center">ширина</span>' +
    [1, 2, 3].map(function (n) { return '<button class="chip" data-act="gcfg" data-i="' + i + '" data-f="spr" data-v="' + n + '" aria-pressed="' + (c.spr === n) + '">' + n + "</button>"; }).join("") + "</div>" +
    '<div class="note">Ступень ' + (rungOf(c) + 1) + " из " + GRIP_LV.length * GRIP_SPR * 2 + ". Вес подхода = уровень (" + gripLb(c.lv) + " lb).</div></div>";
}
function groupLabel(x, i) {
  if (!x.it.group) return "";
  var a = A(), same = a.ex.filter(function (y) { return y.it.group === x.it.group; }), pos = same.indexOf(x);
  return "Суперсет " + esc(x.it.group) + " · " + "abcdef"[pos];
}
function exCard(x, i) {
  var ex = EX(x.e), it = x.it, rm = exRM(x);
  if (!x.uid) x.uid = uid("x");
  var h = '<article class="ex-card' + (it.group ? " ss" : "") + '" data-key="' + esc(x.uid) + '" data-ex-index="' + i + '">' +
    '<div class="ex-top"><div class="ex-title"><span class="ordinal">' + pad(i + 1) + '</span><div>' +
    (it.group ? '<div class="ssl">' + groupLabel(x, i) + "</div>" : "") + '<h3>' + esc(ex.name) +
    (x.optional ? ' <span class="muted" style="font-size:13px;font-weight:600">по желанию</span>' : "") +
    '</h3></div><button class="mv" data-act="exMenu" data-i="' + i + '" aria-label="Меню упражнения">' + I.dots + '</button></div>';
  h += '<div class="rm-strip">';
  if (U.rmEdit === i) {
    h += '<div class="rm-edit"><input id="rmIn" inputmode="decimal" value="' + (rm ? num(toU(rm.v), 1) : "") + '" aria-label="1ПМ, ' + uN() + '"><span class="muted">' + uN() + '</span><button class="btn sm primary" data-act="rmApply" data-i="' + i + '">Пересчитать</button><button class="btn sm" data-act="rmCancel">Отмена</button></div>';
  } else if (ex.kind !== "grip") {
    var delta = rm && rm.prev ? rm.v - rm.prev : null;
    if (rm) h += '<button class="rm-step" data-act="rmStep" data-i="' + i + '" data-d="-1" aria-label="1ПМ минус ' + (S.unit === "kg" ? "0.5 кг" : "1 lb") + '">−' + (S.unit === "kg" ? "0.5" : "1") + "</button>";
    h += '<button class="rm-btn" data-act="rmEdit" data-i="' + i + '"><span>1ПМ</span><b' + (U.tick && U.tick.k === "rm" + i ? ' class="tick-' + (U.tick.d > 0 ? "up" : "down") + '"' : "") + ">" + (rm ? fw(rm.v) : "—") + '</b><i>' + uN() + (ex.kind === "body" ? " с весом тела" : "") + (rm ? " · " + esc(rm.src) : " · впиши") + "</i></button>";
    if (rm) h += '<button class="rm-step" data-act="rmStep" data-i="' + i + '" data-d="1" aria-label="1ПМ плюс ' + (S.unit === "kg" ? "0.5 кг" : "1 lb") + '">+' + (S.unit === "kg" ? "0.5" : "1") + "</button>";
    if (delta != null && Math.abs(delta) >= 0.5) h += '<span class="pill ' + (delta > 0 ? "up" : "down") + '">' + (delta > 0 ? "▲ +" : "▼ ") + fw(delta) + "</span>";
    if (x.rm) h += '<button class="pill" data-act="rmReset" data-i="' + i + '">↺ к рекомендации</button>';
  }
  if (ex.load && ex.load.type !== "none") h += '<button class="pill" data-act="plates" data-i="' + i + '">' + I.plate + " Блины</button>";
  h += "</div>";
  if (x.prev) {
    var pw = work(x.prev.s);
    h += '<div class="prev-line">Прошлый раз · ' + dShort(x.prev.d) + (x.prev.day !== A().day ? " (" + esc(dayName(x.prev.day)) + ")" : "") + ": <b>" + pw.map(function (s) { return fmtSetB(s, ex.kind === "body" ? x.prev.bw : null); }).join(" · ") + "</b>" + (x.prev.n ? '<br><span>Заметка: ' + esc(x.prev.n) + "</span>" : "") + "</div>";
  }
  if (x.rec) h += '<div class="rec"><span class="pill ' + ({ up: "up", down: "down", warn: "warn", rm: "warn", new: "hold", hold: "hold" }[x.rec.c] || "hold") + '">' + esc(x.rec.t) + "</span><span>" + esc(x.rec.x) + "</span></div>";
  var nWork = x.sets.filter(function (z) { return z.k === 0; }).length, hasTop = x.sets.some(function (z) { return z.k === 2; });
  var tgt = hasTop && it.top ? "Топ " + repRange(it.top.lo, it.top.hi) + " @" + rpeRange(it.top.rpeLo, it.top.rpeHi) + " + " + nWork + " × " + repRange(it.lo, it.hi) : nWork + " × " + repRange(it.lo, it.hi);
  h += '<div class="target"><span class="pill">' + tgt + '</span><span class="pill">RPE ' + rpeRange(it.rpeLo, it.rpeHi) + (it.last10 ? ", последний до 10" : "") + '</span><button class="pill" data-act="restSheet" data-i="' + i + '">⏱ ' + mmss(it.rest || S.set.rest) + "</button></div>";
  if (x.cfg) h += gripCfgHtml(x, i);
  if (ex.kind === "body") h += bodyCfgHtml(x, i);
  if (ex.note) h += '<div class="note">' + esc(ex.note) + "</div>";
  h += "</div>";
  h += '<div class="sets"><div class="set-h"><span>#</span><span>Прошлый</span><span>' + (ex.kind === "body" ? (x.asst ? "−" : "+") + uN() : uN()) + "</span><span>Повт</span><span>RPE</span><span></span></div>";
  var pw2 = x.prev ? x.prev.s : [], pWarm = pw2.filter(function (s) { return s[3] === 1; }), pWork = pw2.filter(function (s) { return s[3] !== 1; });
  var wi = 0, si = 0, pi = 0;
  x.sets.forEach(function (s, j) {
    var lbl, cls, pv;
    if (s.k === 1) { wi++; lbl = "Р"; cls = "w"; pv = pWarm[wi - 1]; }
    else { pi++; if (s.k === 0) si++; lbl = s.k === 2 ? "Т" : String(si); cls = s.k === 2 ? "t" : ""; pv = pWork[pi - 1]; }
    var rpePh = s.k === 1 ? "—" : (s.trpe ? "≤" + num(s.trpe, 1) : "—");
    if (s.k !== 1 && s.last10) rpePh = "≤10";
    h += '<div class="set' + (s.done ? " done" : "") + (U.just === i + ":" + j ? " just" : "") + '"><button class="no ' + cls + '" data-act="setMenu" data-i="' + i + '" data-j="' + j + '" aria-label="Подход">' + lbl + "</button>" +
      '<div class="prev">' + (pv ? fmtSetB(pv, ex.kind === "body" && x.prev ? x.prev.bw : null) : "—") + "</div>" +
      '<input data-in="w" data-i="' + i + '" data-j="' + j + '" inputmode="decimal" autocomplete="off" value="' + esc(wIn(x, s)) + '" placeholder="' + (ex.kind === "body" ? (x.asst ? "0" : "СВ") : "—") + '" aria-label="' + (ex.kind === "body" ? (x.asst ? "Помощь" : "Вес на поясе") : "Вес") + '">' +
      '<input data-in="r" data-i="' + i + '" data-j="' + j + '" inputmode="numeric" autocomplete="off" value="' + (s.r != null ? s.r : "") + '" placeholder="' + (s.tr || "") + '" aria-label="Повторы">' +
      '<button class="rpe' + (s.rpe == null ? " ph" : "") + '" data-act="rpe" data-i="' + i + '" data-j="' + j + '">' + (s.rpe != null ? num(s.rpe, 1) : rpePh) + "</button>" +
      '<button class="ok" data-act="done" data-i="' + i + '" data-j="' + j + '" aria-label="Подход выполнен" aria-pressed="' + !!s.done + '">' + I.check + "</button></div>";
    if (s.done && s.k !== 1 && s.w > 0 && ex.kind !== "grip") {
      h += '<div class="set" style="padding-top:0;padding-bottom:2px"><span></span><div class="set-meta"><span>1ПМ по подходу ' + fw(e1(s.w, s.r, s.rpe == null ? 10 : s.rpe)) + (s.rpe == null ? " (без RPE)" : "") + "</span>" + (s.pr ? '<span class="pill pr">★ рекорд</span>' : "") + "</div></div>";
    }
    h += '<div class="hint rh" id="rh-' + i + "-" + j + '">' + repHintHtml(repHint(x, j)) + "</div>";
    var hint = liveHint(x, j);
    if (hint) h += '<div class="hint">По сегодняшнему подходу: ' + fwu(hint.w) + " × " + hint.tr + ' <button data-act="hintApply" data-i="' + i + '" data-j="' + j + '" data-w="' + hint.w + '">поставить</button></div>';
  });
  h += '</div><div class="ex-foot"><button class="btn sm" data-act="addSet" data-i="' + i + '">+ Подход</button><button class="btn sm" data-act="addWarm" data-i="' + i + '">+ Разминка</button><button class="btn sm" data-act="noteToggle" data-i="' + i + '">' + (x.note ? "Заметка ✎" : "Заметка") + "</button></div>";
  if (x.showNote || x.note) h += '<div style="padding:0 12px 12px"><textarea class="ex-note" data-in="note" data-i="' + i + '" rows="2" placeholder="Заметка к упражнению">' + esc(x.note) + "</textarea></div>";
  return h + "</article>";
}

/* ============================== views: history ============================== */
var MONTH_NAMES = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];
function calendar(ws) {
  var month = U.month || today().slice(0, 7), first = dateOf(month + "-01");
  var last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  var dates = {}, count = 0;
  ws.forEach(function (w) {
    if (w.d.slice(0, 7) !== month) return;
    count++;
    dates[w.d] = (dates[w.d] || 0) + 1;
  });
  var h = '<section class="card calendar"><div class="row-between"><button data-act="monthShift" data-n="-1" aria-label="Предыдущий месяц">' + I.backA +
    '</button><h2 class="section-title">' + MONTH_NAMES[first.getMonth()] + ' ' + first.getFullYear() +
    '</h2><button data-act="monthShift" data-n="1" aria-label="Следующий месяц">' + I.chev + '</button></div><div class="month-grid">';
  for (var k = 1; k <= 7; k++) h += '<small>' + WD[k % 7] + '</small>';
  for (var i = 0; i < (first.getDay() + 6) % 7; i++) h += '<span></span>';
  for (var n = 1; n <= last; n++) {
    var d = month + "-" + pad(n), cl = d === today() ? ' class="today"' : "";
    h += dates[d] ? '<button data-act="calendarDay" data-d="' + d + '" aria-pressed="' + (U.historyDay === d) +
      '" aria-label="' + dLong(d) + ', тренировок ' + dates[d] + '"' + cl + '>' + n + '</button>' : '<span' + cl + '>' + n + '</span>';
  }
  return h + '</div><div class="row-between"><button class="text-link" data-act="monthOnly" aria-pressed="' + !!U.monthOnly + '">За месяц · ' + count +
    '</button><button class="text-link" data-act="allDates">Все даты</button></div></section>';
}
function viewHistory() {
  if (U.sub && U.sub.hist) return viewHistDetail(U.sub.hist);
  var ws = sortedWorkouts();
  var h = '<div class="head"><div><h1>История</h1><div class="sub">' + ws.length + " " + plural(ws.length, "тренировка", "тренировки", "тренировок") + "</div></div></div>";
  h += '<div class="pane stick">' + calendar(ws) + '</div><div class="pane">';
  var list = ws.filter(function (w) {
    if (U.historyDay) return U.historyDay === w.d;
    return !U.monthOnly || w.d.slice(0, 7) === (U.month || today().slice(0, 7));
  });
  var title = U.historyDay ? dLong(U.historyDay) : U.monthOnly ? "За месяц" : "Все тренировки";
  h += '<section class="card flat history-feed"><div class="row-between"><h2 class="section-title">' + title + '</h2>' +
    (U.historyDay || U.monthOnly ? '<button data-act="allDates" class="text-link">Сбросить</button>' : "") + '</div>';
  if (!list.length) h += '<div class="empty">' + (ws.length ? "В этом месяце нет тренировок" : "Здесь появится первая сохранённая тренировка") + '</div>';
  list.forEach(function (w) {
    var sets = 0, volume = 0;
    w.ex.forEach(function (e) { work(e.s).forEach(function (s) { sets++; volume += s[0] * s[1]; }); });
    var info = [sets + " " + plural(sets, "подход", "подхода", "подходов")];
    if (w.t0 && w.t1) info.push(Math.round((w.t1 - w.t0) / 60000) + " мин");
    if (volume) info.push(num(toU(volume), 0) + " " + uN());
    if (w.cardio && w.cardio.mi) info.push(num(w.cardio.mi, 2) + " mi");
    h += '<button class="hist-item" data-act="histOpen" data-id="' + esc(w.id) + '"><span class="ordinal">' + esc(dayOf(w.day) ? w.day : "•") +
      '</span><span><span class="t1">' + esc(dayName(w.day)) + '</span><span class="t2">' + info.join(" · ") + '</span></span><span class="hist-date">' +
      dShort(w.d) + '<small>' + w.d.slice(0, 4) + '</small></span>' + I.chev + '</button>';
  });
  return h + '</section></div>';
}
function viewHistDetail(id) {
  var w = S.workouts.filter(function (z) { return z.id === id; })[0];
  if (!w) { U.sub = null; return viewHistory(); }
  var sm = summarize(w), fresh = U.sub && U.sub.fresh, mins = w.t0 && w.t1 ? Math.round((w.t1 - w.t0) / 60000) : null;
  var h = '<div class="head"><button class="back" data-act="back">' + I.backA + "История</button></div>";
  if (fresh) h += '<section class="card sum-done"><div class="row-between"><div><div class="label" style="color:inherit;opacity:.8">Тренировка сохранена</div><b style="font-size:18px">' + (U.sub.copied ? "Отчёт скопирован в буфер обмена" : "Отчёт готов") + "</b>" + (U.sub.prog ? '<div class="note" style="color:inherit;opacity:.85">Программа обновлена: ' + U.sub.prog + " " + plural(U.sub.prog, "изменение", "изменения", "изменений") + "</div>" : "") + '</div></div><button class="btn block" style="background:rgba(255,255,255,.22);color:inherit" data-act="histCopy" data-id="' + w.id + '">' + I.copy + (U.sub.copied ? " Скопировать ещё раз" : " Скопировать отчёт") + "</button></section>";
  h += '<div class="head"><div><div class="label">Тренировка №' + sm.n + "</div><h1>" + esc(dayName(w.day)) + '</h1><div class="sub">' + esc(dLong(w.d)) + "</div></div></div>";
  h += '<section class="card"><div class="stat-grid">' +
    '<div class="stat"><b>' + (mins != null ? mins : "—") + '</b><span>минут</span></div>' +
    '<div class="stat"><b>' + num(toU(sm.vol) / 1000, 1) + 'k</b><span>объём, ' + uN() + "</span></div>" +
    '<div class="stat"><b>' + sm.recs.length + '</b><span>' + plural(sm.recs.length, "рекорд", "рекорда", "рекордов") + " ★</span></div>" +
    '<div class="stat"><b>' + sm.sets + '</b><span>рабочих подходов</span></div>' +
    '<div class="stat"><b>' + sm.reps + '</b><span>повторов</span></div>' +
    '<div class="stat"><b>' + (sm.rpeN ? num(sm.rpeSum / sm.rpeN, 1) : "—") + '</b><span>средний RPE</span></div></div>';
  if (sm.prevSame) {
    var dv = sm.prevSame.vol ? (sm.vol - sm.prevSame.vol) / sm.prevSame.vol * 100 : null;
    h += '<div class="note">К прошлой тренировке «' + esc(dayName(w.day)) + "» (" + dShort(sm.prevSame.d) + "): объём " + (dv == null ? "—" : '<b style="color:' + (dv >= 0 ? "var(--good)" : "var(--accent)") + '">' + (dv >= 0 ? "+" : "") + Math.round(dv) + "%</b>") + ", подходов " + sm.sets + " против " + sm.prevSame.sets + (mins != null && sm.prevSame.min ? ", время " + mins + " против " + sm.prevSame.min + " мин" : "") + ".</div>";
  }
  if (sm.fails) h += '<div class="note">Подходов на RPE ≥ 9.5: ' + sm.fails + " из " + sm.rpeN + ".</div>";
  h += "</section>";
  if (sm.recs.length) {
    h += '<section class="card"><div class="label">★ Рекорды</div>';
    sm.recs.forEach(function (r) { h += '<div class="rec-line"><span class="pill pr">' + r.t + "</span><div><b>" + esc(EX(r.ex).name) + "</b><small>" + esc(r.v) + " · было " + esc(r.was) + "</small></div></div>"; });
    h += "</section>";
  }
  if (w.cardio) {
    var pc = priorOf(w).filter(function (z) { return z.cardio; }).pop();
    h += '<section class="card"><div class="label">Беговая дорожка · разминка</div><div class="stat-grid">' + [["mi", "миль", 2], ["min", "минут", null], ["mph", "mph, средняя", 1], ["kcal", "ккал", 0]].filter(function (q) { return w.cardio[q[0]]; }).map(function (q) { return '<div class="stat"><b>' + (q[0] === "min" ? fmtMin(w.cardio.min) : num(w.cardio[q[0]], q[2])) + "</b><span>" + q[1] + "</span></div>"; }).join("") + "</div>" + (pc ? '<div class="note">Прошлый раз ' + dShort(pc.d) + ": " + esc(cardioText(pc.cardio)) + "</div>" : "") + "</section>";
  }
  var musKeys = MUS.filter(function (m) { return sm.mus[m[0]]; });
  if (musKeys.length) {
    var mx = Math.max.apply(null, musKeys.map(function (m) { return sm.mus[m[0]]; }));
    h += '<section class="card"><div class="label">Подходов на мышцу</div>';
    musKeys.forEach(function (m) { var v = sm.mus[m[0]]; h += '<div class="mus"><span>' + m[1] + '</span><div class="trk"><div class="val" style="width:' + (v / mx * 100) + '%"></div></div><span class="n">' + num(v, 1) + "</span></div>"; });
    h += "</section>";
  }
  h += '<div class="btns"><button class="btn" data-act="histCopy" data-id="' + w.id + '">' + I.copy + ' Скопировать</button><button class="btn" data-act="histEdit" data-id="' + w.id + '">Изменить</button></div>';
  sm.ex.forEach(function (x) {
    var ex = EX(x.e), st = x.st, L = x.last;
    h += '<section class="card"><div class="row-between"><h3 style="margin:0;font-size:17px">' + esc(ex.name) + "</h3>" + (x.first ? '<span class="pill warn">впервые</span>' : x.exb.map(function (b) { return '<span class="pill pr">★ ' + b + "</span>"; }).join("")) + "</div>";
    if (L && ex.kind !== "grip") {
      h += '<div class="target">' + '<span class="note">к ' + dShort(x.lastD) + ":</span>" +
        '<span class="pill hold">1ПМ ' + fw(st.e1) + "</span>" + deltaPill(st.e1 - L.e1, fw, "") +
        (st.modeA != null ? '<span class="pill hold">вес ' + fmtAdd(st.modeA) + "</span>" + (L.modeA != null && Math.abs(st.modeA - L.modeA) > 0.05 ? deltaPill(st.modeA - L.modeA, fw, uN()) : "") : '<span class="pill hold">вес ' + fw(st.mode) + "</span>" + (Math.abs(st.mode - L.mode) > 0.01 ? deltaPill(st.mode - L.mode, fw, uN()) : "")) +
        '<span class="pill hold">объём ' + num(toU(st.vol), 0) + "</span>" + deltaPill(toU(st.vol - L.vol), function (v) { return num(v, 0); }, "") + "</div>";
    } else if (ex.kind !== "grip" && st.e1) h += '<div class="target"><span class="pill hold">1ПМ ' + fw(st.e1) + (st.est ? "*" : "") + '</span><span class="pill hold">объём ' + num(toU(st.vol), 0) + " " + uN() + "</span></div>";
    var wi = 0, si = 0, wk = -1;
    h += '<div class="sum-sets">';
    x.s.forEach(function (sv) {
      var isW = sv[3] === 1;
      if (isW) { wi++; h += '<div class="sum-set w"><span class="no">Р' + wi + "</span><span>" + (sv[4] != null ? fmtAddU(sv[4]) : fwu(sv[0])) + " × " + sv[1] + "</span><span></span></div>"; return; }
      wk++; si += sv[3] === 0 ? 1 : 0;
      var isBest = st.best === sv, b = x.badges[wk] || [];
      h += '<div class="sum-set' + (isBest ? " best" : "") + '"><span class="no">' + (sv[3] === 2 ? "Топ" : si) + "</span><span><b>" + (sv[4] != null ? fmtAddU(sv[4]) : fwu(sv[0])) + " × " + sv[1] + "</b>" + (sv[2] != null ? ' <span class="muted">@ ' + num(sv[2], 1) + "</span>" : "") + "</span>" +
        '<span class="r">' + b.map(function (t) { return '<span class="pill pr">★ ' + t + "</span>"; }).join("") + (ex.kind !== "grip" ? '<span class="muted num">' + fw(e1(sv[0], sv[1], sv[2] == null ? 10 : sv[2])) + "</span>" : "") + "</span></div>";
    });
    h += "</div>";
    if (x.cfg) h += '<div class="note">Настройка: ' + esc(cfgText(x.cfg)) + "</div>";
    if (x.bw) h += '<div class="note">Вес тела ' + kgOf(x.bw) + " кг. 1ПМ — вместе с весом тела.</div>";
    if (x.n) h += '<div class="note">Заметка: ' + esc(x.n) + "</div>";
    h += "</section>";
  });
  h += '<div class="note" style="text-align:center">Справа у подходов — расчётный 1ПМ по подходу. Лучший подход подсвечен.</div>';
  h += '<button class="btn danger block" data-act="histDel" data-id="' + w.id + '">' + (U.confirm === "del" + w.id ? "Точно удалить? Нажми ещё раз" : "Удалить тренировку") + "</button>";
  return h;
}

/* ============================== views: progress ============================== */
var MUS = [
  ["chest", "Грудь", 12, 16], ["back", "Спина", 12, 16], ["side", "Ср. дельты", 9, 12], ["rear", "Задн. дельты", 6, 12],
  ["biceps", "Бицепс", 10, 18], ["triceps", "Трицепс", 10, 18], ["forearms", "Предплечья", 0, 8], ["abs", "Пресс", 0, 9],
  ["quads", "Квадрицепс", 4, 8], ["calves", "Икры", 4, 8]
];
function weekStats() {
  var from = addDays(today(), -6), n = 0, sets = 0, withR = 0, fails = 0, elbowF = 0, mus = {}, live = 0;
  statWorkouts().forEach(function (w) {
    if (w.d < from || w.d > today()) return; n++;
    if (w.live) w.ex.forEach(function (e) { live += work(e.s).length; });
    w.ex.forEach(function (e) {
      var ex = EX(e.e);
      work(e.s).forEach(function (s) {
        sets++;
        if (s[2] != null) { withR++; if (s[2] >= 9.5) { fails++; if (ex.elbow) elbowF++; } }
        Object.keys(ex.mus || {}).forEach(function (m) { mus[m] = (mus[m] || 0) + ex.mus[m]; });
      });
    });
  });
  return { n: n, sets: sets, rated: withR, failPct: withR ? Math.round(fails / withR * 100) : 0, fails: fails, elbowF: elbowF, mus: mus, live: live };
}
/* Consecutive local calendar windows. Never fill a missing observation with zero. */
var METRICS = {
  sets: { label: "Подходы", unit: "подх.", total: true },
  volume: { label: "Объём", total: true },
  kcal: { label: "Калории", unit: "ккал" },
  p: { label: "Белок", unit: "г" },
  kg: { label: "Вес", unit: "кг" },
  waist: { label: "Талия", unit: "см" }
};
function periodSeries(metric, span, end) {
  var daily = {}, from = addDays(end, 1 - span);
  function add(d, v) {
    if (d < from || d > end || v == null || !isFinite(+v)) return;
    daily[d] = (daily[d] || 0) + +v;
  }
  if (METRICS[metric].total) {
    statWorkouts().forEach(function (w) {
      if (w.d < from || w.d > end) return;
      var v = 0;
      w.ex.forEach(function (e) { work(e.s).forEach(function (s) { v += metric === "sets" ? 1 : toU(s[0] * s[1]); }); });
      add(w.d, v);
    });
  } else {
    var list = metric === "kg" || metric === "waist" ? S.body : S.food.log;
    list.forEach(function (row) { add(row.d, row[metric]); });
  }
  var pts = Object.keys(daily).sort().map(function (d) { return { d: d, v: daily[d] }; });
  var sum = pts.reduce(function (a, p) { return a + p.v; }, 0);
  return { pts: pts, from: from, value: !pts.length ? null : METRICS[metric].total ? sum : sum / pts.length };
}
function periodCard() {
  var key = U.metric || "sets", meta = METRICS[key], span = U.span || 7, unit = meta.unit || uN();
  var current = periodSeries(key, span, today()), prior = periodSeries(key, span, addDays(today(), -span));
  var dec = key === "sets" || key === "kcal" || key === "volume" ? 0 : 1;
  var h = '<section class="card trends"><div class="row-between"><h2 class="section-title">Динамика</h2><div class="seg" role="group" aria-label="Период в днях">' +
    [7, 30, 90].map(function (n) {
      return '<button data-act="period" data-days="' + n + '" aria-pressed="' + (span === n) + '">' + n + ' дн.</button>';
    }).join("") + '</div></div><div class="metric-tabs" role="group" aria-label="Показатель">' +
    Object.keys(METRICS).map(function (k) {
      return '<button data-act="metric" data-key="' + k + '" aria-pressed="' + (k === key) + '">' + METRICS[k].label + '</button>';
    }).join("") + '</div>';
  var pts = current.pts, desc = meta.total ? "Всего" : "В среднем";
  h += '<div class="label">' + desc + ' · ' + dShort(current.from) + ' – ' + dShort(today()) + '</div>';
  if (!pts.length) {
    h += '<div class="empty">За этот период нет записей</div>';
  } else {
    var comparison = "Нет записей за прошлый период";
    if (prior.value != null) {
      var delta = +num(current.value - prior.value, dec);
      comparison = 'Ранее ' + num(prior.value, dec) + ' ' + unit + ' за ' + prior.pts.length + ' ' + plural(prior.pts.length, "день", "дня", "дней") +
        ' · ' + dShort(prior.from) + ' – ' + dShort(addDays(current.from, -1));
    }
    h += '<div class="row-between"><div class="ch-val">' + num(current.value, dec) + ' <small>' + unit + '</small></div>' +
      (prior.value == null ? "" : '<span class="delta">' + (delta > 0 ? "+" : "") + delta + ' ' + unit + '</span>') + '</div>' +
      '<div class="note">Дней с записями · ' + pts.length + ' из ' + span + '</div>' +
      lineChart(pts, { label: meta.label + " по датам записей", dec: dec, tdec: dec, unit: unit, minPad: dec ? 0.5 : 2, from:current.from, to:today() }) +
      '<div class="note">' + comparison + '</div>';
  }
  return h + '<button class="btn block" data-act="chartsOpen">Все графики' + I.chev + '</button></section>';
}
function viewProgress() {
  if (U.sub && U.sub.ex) return viewExDetail(U.sub.ex);
  if (U.sub && U.sub.body) return viewBody();
  if (U.sub && U.sub.charts) return viewCharts();
  var ws = weekStats();
  var h = '<div class="head"><div><h1>Прогресс</h1><div class="sub">Формула: ' + fname(S.formula) + "</div></div></div>";
  h += '<div class="pane">' + periodCard();
  h += '<section class="card"><div class="label">Последние 7 дней</div><div class="stat-grid"><div class="stat"><b>' + ws.n + '</b><span>' + plural(ws.n, "тренировка", "тренировки", "тренировок") + '</span></div><div class="stat"><b>' + ws.sets + '</b><span>' + plural(ws.sets, "рабочий подход", "рабочих подхода", "рабочих подходов") + '</span></div><div class="stat"><b>' + ws.failPct + '%</b><span>RPE ≥ 9.5 (цель ≤ 25%)</span></div></div>';
  if (ws.elbowF > 4) h += '<div class="warnbox">Отказ в упражнениях на локти: ' + ws.elbowF + " " + plural(ws.elbowF, "подход", "подхода", "подходов") + " за неделю. Держи Скотт, молотки, обратные сгибания и эспандер на RPE ≤ 9.</div>";
  h += '<div class="label" style="margin-top:4px">Подходов на мышцу · зелёным ориентир</div>';
  MUS.forEach(function (m) {
    var v = ws.mus[m[0]] || 0, mx = 20;
    h += '<div class="mus"><span>' + m[1] + '</span><div class="trk">' + (m[3] ? '<div class="band" style="left:' + (m[2] / mx * 100) + "%;width:" + ((m[3] - m[2]) / mx * 100) + '%"></div>' : "") + '<div class="val" style="width:' + Math.min(100, v / mx * 100) + '%"></div></div><span class="n">' + num(v, 1) + "</span></div>";
  });
  h += '<div class="note">' + (ws.live ? '<b class="live-note">Идёт тренировка:</b> ' + ws.live + " " + plural(ws.live, "отмеченный подход уже учтён", "отмеченных подхода уже учтены", "отмеченных подходов уже учтены") + ". " : "") + "Вспомогательная работа считается за полподхода: например, тяги дают бицепсу 0.5.</div></section>";
  h += '</div><div class="pane"><section class="card flat exercise-rms"><div class="list-row" style="padding-bottom:6px"><div class="label">Упражнения · расчётный 1ПМ</div></div>';
  var used = {}; S.workouts.forEach(function (w) { w.ex.forEach(function (e) { used[e.e] = 1; }); });
  Object.keys(S.ex).filter(function (k) { return used[k] && S.ex[k].kind !== "grip"; }).forEach(function (k) {
    var ser = rmSeries(k), last = ser[ser.length - 1], first = ser[0];
    var dlt = last && first && ser.length > 1 ? last.v - first.v : null;
    h += '<button class="list-row" data-act="exOpen" data-id="' + k + '"><div class="grow"><b>' + esc(S.ex[k].name) + "</b><small>" + (last ? fwu(last.v) + " · " + dShort(last.d) : "—") + (dlt != null ? " · с " + dShort(first.d) + " " + (dlt >= 0 ? "+" : "") + fw(dlt) : "") + "</small></div>" + spark(ser) + I.chev + "</button>";
  });
  if (!Object.keys(used).some(function (key) { return S.ex[key] && S.ex[key].kind !== "grip"; })) h += '<div class="empty">Здесь появятся результаты силовых тренировок</div>';
  h += "</section>";
  var bw = S.body.filter(function (b) { return b.kg; }).sort(function (a, b) { return a.d < b.d ? -1 : 1; });
  var lb = bw[bw.length - 1];
  h += '<section class="card flat"><button class="list-row" data-act="bodyOpen"><div class="grow"><b>Вес тела и талия</b><small>' + (lb ? num(lb.kg, 2) + " кг · " + dShort(lb.d) + (bw.length > 1 ? " · с " + dShort(bw[0].d) + " " + num(lb.kg - bw[0].kg, 2) + " кг" : "") : "Нет записей") + "</small></div>" + spark(bw.map(function (b) { return { d: b.d, v: b.kg }; })) + I.chev + "</button></section>";
  h += '</div>';
  return h;
}
function viewExDetail(id) {
  var ex = EX(id), ser = rmSeries(id), rm = rmNow(id), sess = sessionsOf(id);
  var h = '<div class="head"><button class="back" data-act="back">' + I.backA + 'Прогресс</button><button class="icon-btn" data-act="exEdit" data-id="' + id + '" aria-label="Настройки упражнения">' + I.gear + "</button></div>";
  h += '<div class="head"><div><h1>' + esc(ex.name) + '</h1><div class="sub">' + (rm ? "1ПМ " + fwu(rm.v) + " · " + dShort(rm.d) + (rm.est ? " · оценка без RPE" : "") : "Нет данных") + "</div></div></div>";
  if (ser.length) h += '<section class="card"><div class="label">Расчётный 1ПМ по тренировкам, ' + uN() + "</div>" + lineChart(ser.map(function (p) { return { d: p.d, v: toU(p.v), t: p.t }; }), { label: "1ПМ " + ex.name, dec: 0, tdec: 1, unit: uN() }) + "</section>";
  var recs = {}; sess.forEach(function (x) { work(x.s).forEach(function (s) { var o = recs[s[1]], rp = s[2] == null ? 10 : s[2], orp = o ? (o.rpe == null ? 10 : o.rpe) : 0; if (!o || s[0] > o.w || (s[0] === o.w && rp <= orp)) recs[s[1]] = { w: s[0], d: x.w.d, rpe: s[2] }; }); });
  // a record stays only if no set has the same or more reps with the same or more weight
  var rk = Object.keys(recs).map(Number).sort(function (a, b) { return a - b; }).filter(function (r) { return !Object.keys(recs).some(function (k) { k = +k; return k > r && recs[k].w >= recs[r].w; }); });
  if (rk.length) {
    h += '<section class="card"><div class="label">Рекорды: вес × повторы</div><div class="rec-table">';
    rk.forEach(function (r) { h += '<div class="rec-cell">' + r + " повт<b>" + fw(recs[r].w) + "</b>" + dShort(recs[r].d) + (recs[r].rpe != null ? " · @" + num(recs[r].rpe, 1) : "") + "</div>"; });
    h += '</div><div class="note">Если тот же или больший вес поднят на большее число повторов, такой рекорд скрывается. При равном весе побеждает подход с меньшим RPE.</div></section>';
  }
  h += calcCard(id);
  h += '<section class="card"><div class="label">Последние подходы</div>';
  sess.slice(0, 6).forEach(function (x) { h += '<div class="prev-line"><b>' + dShort(x.w.d) + "</b> · " + work(x.s).map(function (s) { return fmtSetB(s, isBody(id) ? x.bw : null); }).join(" · ") + "</div>"; });
  if (!sess.length) h += '<div class="note">Пока нет</div>';
  return h + "</section>";
}
// What the calculator shows for an exercise: its 1RM (lb), where the number came from, and whether the exercise is still open in the running workout
function calcCtx(id) {
  var ai = -1;
  if (S.active) S.active.ex.forEach(function (x, i) { if (ai < 0 && x.e === id && x.sets.some(function (s) { return !s.done && s.k !== 1; })) ai = i; });
  var A0 = U.calc[id], hist = rmNow(id), live = ai >= 0 ? exRM(S.active.ex[ai]) : null;
  var auto = A0 ? e1(A0.w, A0.r, A0.rpe) : live ? live.v : hist ? hist.v : null;
  var src = A0 ? "из " + fw(A0.w) + " × " + A0.r + (A0.rpe < 10 ? " @ " + A0.rpe : " до отказа")
    : live ? (live.src === "вручную" ? "как в текущей тренировке" : live.src === "сегодня" ? "по подходам сегодня" : "по тренировке " + live.src)
    : hist ? "по тренировке " + dShort(hist.d) : "";
  var man = U.calcRm[id];
  return { ai: ai, A0: A0, auto: auto, v: man != null ? man : auto, man: man != null && auto != null ? man - auto : null, src: src, live: live ? live.v : null };
}
function calcCard(id) {
  var ex = EX(id), c = calcCtx(id), A0 = c.A0, rm = c.v;
  var st = stepU(ex), su = S.unit === "kg" ? "0.5" : "1", sl = S.unit === "kg" ? "0.5 кг" : "1 lb";
  var tk = U.tick && U.tick.k === "calc" ? (U.tick.d > 0 ? " tick-up" : " tick-down") : "";
  var h = '<section class="card flat"><div class="calc-top"><div class="row-between"><div class="label">Калькулятор 1–20 повторов</div><button class="pill" data-act="formulaSheet">Формула: ' + fname(S.formula) + "</button></div>";
  if (U.calcRmEdit === id) {
    h += '<div class="rm-edit"><input id="calcRmIn" inputmode="decimal" value="' + (rm ? num(toU(rm), 1) : "") + '" aria-label="1ПМ, ' + uN() + '"><span class="muted">' + uN() + '</span><button class="btn sm primary" data-act="calcRmApply" data-id="' + id + '">Готово</button><button class="btn sm" data-act="calcRmCancel">Отмена</button></div>';
  } else if (rm) {
    h += '<div class="calc-rm"><button class="rm-step" data-act="calcStep" data-id="' + id + '" data-d="-1" aria-label="1ПМ минус ' + sl + '">−' + su + '</button>' +
      '<button class="calc-big' + tk + '" data-act="calcRmEdit" data-id="' + id + '" aria-label="Вписать 1ПМ"><b>' + fw(rm) + "</b><span>" + uN() + "</span></button>" +
      '<button class="rm-step" data-act="calcStep" data-id="' + id + '" data-d="1" aria-label="1ПМ плюс ' + sl + '">+' + su + "</button></div>";
  } else h += '<div class="calc-rm"><div class="calc-big"><b>—</b></div></div>';
  var srcT = c.src ? c.src.charAt(0).toUpperCase() + c.src.slice(1) + ". " : "";
  h += '<div class="note calc-src">' + (c.man != null ? "Вручную: " + (c.man > 0 ? "+" : "−") + fw(Math.abs(c.man)) + " " + uN() + " к расчётному " + fw(c.auto) + ' <button class="pill" data-act="calcReset" data-id="' + id + '">↺ сбросить</button>' : rm ? esc(srcT) + "Тапни по числу, чтобы вписать своё." : "Тапни по строке и впиши вес.") + "</div>";
  if (rm && c.ai >= 0) {
    var chg = Math.abs(rm - c.live) >= 0.05, nx = null;
    S.active.ex[c.ai].sets.forEach(function (z) { if (!nx && !z.done && z.k !== 1 && z.w > 0) nx = z; });
    h += '<button class="btn primary block" data-act="calcToWo" data-id="' + id + '"' + (chg ? "" : " disabled") + ">В текущую тренировку</button>";
    if (chg && nx) { var w1 = rnd((nx.wx || nx.w) * rm / c.live, ex); h += '<div class="note calc-src">' + (Math.abs(w1 - nx.w) > 0.01 ? "Следующий подход: " + fw(nx.w) + " → <b>" + fwu(w1) + "</b>" : "Следующий подход останется " + fwu(nx.w) + ": шаг веса " + fw(stepLb(ex)) + " " + uN()) + "</div>"; }
  }
  else if (rm) h += '<button class="btn block" data-act="rmoSet" data-id="' + id + '" data-v="' + rm + '">В следующую тренировку</button>';
  if (ex.rmo) h += '<div class="note calc-src">Следующая тренировка посчитается от 1ПМ ' + fwu(ex.rmo.v) + ' <button class="pill" data-act="rmoClear" data-id="' + id + '">убрать</button></div>';
  h += "</div>";
  if (ex.iso) h += '<div class="list-row note" style="background:var(--surface2)">Изоляция: строки 1–5 только ориентир.</div>';
  if (ex.kind === "body") { var Bw = bodyLbNow(); h += '<div class="list-row note" style="background:var(--surface2)">Вес в таблице — вместе с весом тела. Вес на поясе = число из таблицы − вес тела' + (Bw ? " (" + kgOf(Bw.lb) + " кг = " + fw(Bw.lb) + " " + uN() + ")" : "") + ".</div>"; }
  for (var r = 1; r <= 20; r++) {
    var z = r <= 5 ? "z1" : r <= 12 ? "z2" : "z3", p = pct(r), w = rm ? rm * p : null;
    var isA = A0 && A0.r === r;
    h += '<button class="calc-row ' + z + (isA ? " anchor" : "") + (ex.iso && r <= 5 ? " dim" : "") + '" data-act="calcRow" data-id="' + id + '" data-r="' + r + '"><span class="rep">' + r + '</span><span class="w">' + (w ? "<b>" + num(roundU(toU(w), st), 2) + "</b><i>" + uN() + "</i><small>" + fw(w) + "</small>" : "<b>—</b>") + '</span><span class="pc"><span class="trk"><i style="width:' + (p * 100).toFixed(1) + '%"></i></span><em>' + Math.round(p * 100) + "%</em></span></button>";
    if (U.calcEdit && U.calcEdit.id === id && U.calcEdit.r === r) {
      var start = isA ? toU(A0.w) : w ? roundU(toU(w), st) : "";
      h += '<div class="calc-ed"><div class="note">Сколько ты поднял на <b>' + r + " " + plural(r, "повтор", "повтора", "повторов") + '</b>?</div><div class="rm-edit"><input id="calcIn" inputmode="decimal" value="' + (start === "" ? "" : num(start, 2)) + '" style="width:120px"><span class="muted">' + uN() + '</span></div><div class="rpe-grid">' +
        [10, 9.5, 9, 8.5, 8, 7.5, 7, 6.5, 6].map(function (v) { return '<button data-act="calcRpe" data-v="' + v + '" aria-pressed="' + (v === U.calcRpe) + '">' + (v === 10 ? "10<small>отказ</small>" : num(v, 1)) + "</button>"; }).join("") +
        '</div><div class="btns"><button class="btn" data-act="calcCancel">Отмена</button><button class="btn primary" data-act="calcApply" data-id="' + id + '">Пересчитать</button></div></div>';
    }
  }
  return h + "</section>";
}
function viewBody() {
  var rows = S.body.slice().sort(function (a, b) { return a.d < b.d ? 1 : -1; });
  var kg = S.body.filter(function (b) { return b.kg; }).sort(function (a, b) { return a.d < b.d ? -1 : 1; });
  var wa = S.body.filter(function (b) { return b.waist; }).sort(function (a, b) { return a.d < b.d ? -1 : 1; });
  var h = '<div class="head"><button class="back" data-act="back">' + I.backA + 'Прогресс</button><button class="btn sm primary" data-act="bodyAdd">+ Запись</button></div><div class="head"><h1>Вес тела</h1></div>';
  if (kg.length) h += '<section class="card"><div class="label">Вес, кг</div>' + lineChart(kg.map(function (b) { return { d: b.d, v: b.kg }; }), { label: "Вес тела", dec: 1, minPad: 0.5, unit: "кг", tdec: 2 }) + "</section>";
  if (wa.length > 1) h += '<section class="card"><div class="label">Талия, см</div>' + lineChart(wa.map(function (b) { return { d: b.d, v: b.waist }; }), { label: "Талия", dec: 0, minPad: 1, unit: "см", tdec: 1 }) + "</section>";
  h += '<section class="card flat">';
  rows.forEach(function (b, i) {
    h += '<button class="list-row" data-act="bodyEdit" data-d="' + b.d + '"><div class="grow"><b>' + dDay(b.d) + "</b><small>" + [b.kg ? num(b.kg, 2) + " кг" : "", b.fat ? "жир " + num(b.fat, 1) + "%" : "", b.waist ? "талия " + num(b.waist, 1) + " см" : ""].filter(Boolean).join(" · ") + "</small></div>" + I.chev + "</button>";
  });
  if (!rows.length) h += '<div class="empty">Нет записей</div>';
  return h + "</section>";
}


/* ============================== nutrition rules (from the program) ============================== */
function strengthDrop() {
  var bad = [];
  ["bench", "pulldown"].forEach(function (k) {
    if (!S.ex[k]) return;
    var ser = sessionsOf(k).slice(0, 3).map(function (x) { return bestOf(x.s).v; });
    if (ser.length === 3 && ser[0] < ser[1] - 0.5 && ser[1] < ser[2] - 0.5) bad.push(S.ex[k].name);
  });
  return bad.length ? "Расчётный 1ПМ падает 2 тренировки подряд: " + bad.join(", ") + ". По программе: +200 ккал или внеплановая разгрузка." : null;
}
function bodyAvg(fromIso, toIso) { var v = S.body.filter(function (b) { return b.kg && b.d >= fromIso && b.d <= toIso; }); if (!v.length) return null; return { v: v.reduce(function (a, b) { return a + b.kg; }, 0) / v.length, n: v.length }; }
function weightSlope(days) {
  var from = addDays(today(), -days), pts = S.body.filter(function (b) { return b.kg && b.d >= from; });
  if (pts.length < 2) return null;
  var x = pts.map(function (b) { return daysBetween(from, b.d); }), y = pts.map(function (b) { return b.kg; });
  var n = x.length, mx = x.reduce(function (a, b) { return a + b; }, 0) / n, my = y.reduce(function (a, b) { return a + b; }, 0) / n, num_ = 0, den = 0;
  for (var i = 0; i < n; i++) { num_ += (x[i] - mx) * (y[i] - my); den += (x[i] - mx) * (x[i] - mx); }
  if (!den) return null;
  return { perWeek: num_ / den * 7, n: n, last: y[n - 1] };
}
function breakState() {
  var B = S.nutr.brk;
  if (B && today() > B.to) { S.food.goals.kcal = B.prevKcal; S.nutr.breaks.push({ from: B.from, to: B.to }); S.nutr.brk = null; persist(); return null; }
  return B;
}
function nutritionAdvice() {
  var out = [], t = today(), g = S.food.goals, B = breakState();
  if (B) out.push({ c: "ok", t: "Диетическая пауза", x: "До " + dShort(B.to) + " цель " + g.kcal + " ккал, потом вернётся " + B.prevKcal + ".", act: { a: "brkEnd", l: "Закончить паузу" } });
  // weight trend
  var sl = weightSlope(28), wk = S.body.filter(function (b) { return b.kg && b.d >= addDays(t, -6); }).length;
  if (sl) {
    var pct = Math.abs(sl.perWeek) / sl.last * 100, dir = sl.perWeek < 0 ? "−" : "+";
    var c = sl.perWeek < 0 && pct >= 0.5 && pct <= 1 ? "ok" : "warn";
    out.push({ c: c, t: "Темп веса", x: "За 4 недели " + dir + num(Math.abs(sl.perWeek), 2) + " кг/нед (" + num(pct, 1) + "% веса). Коридор программы 0.5–1% в неделю." + (sl.n < 4 ? " Мало взвешиваний (" + sl.n + "), оценка грубая." : "") });
  }
  if (wk < 3) out.push({ c: "warn", t: "Взвешивания", x: "За неделю " + wk + " " + plural(wk, "взвешивание", "взвешивания", "взвешиваний") + ". Решения по калориям — по среднему за 7 дней, поэтому взвешивайся каждое утро натощак (Прогресс → Вес тела).", act: { a: "bodyQuick", l: "Записать вес" } });
  var a0 = bodyAvg(addDays(t, -6), t), a1 = bodyAvg(addDays(t, -13), addDays(t, -7)), a2 = bodyAvg(addDays(t, -20), addDays(t, -14)), a3 = bodyAvg(addDays(t, -27), addDays(t, -21));
  if (!B && a0 && a1 && a2 && a1.v - a0.v > 1 && a2.v - a1.v > 1) out.push({ c: "act", t: "+200 ккал", x: "Средний вес падает быстрее 1 кг/нед две недели подряд (" + num(a2.v, 1) + " → " + num(a1.v, 1) + " → " + num(a0.v, 1) + " кг). По программе: +200 ккал.", act: { a: "kcalAdj", v: 200, l: "Цель " + (g.kcal + 200) + " ккал" } });
  var w0 = S.body.filter(function (b) { return b.waist && b.d >= addDays(t, -10); }).sort(function (a, b) { return a.d < b.d ? 1 : -1; })[0], w3 = S.body.filter(function (b) { return b.waist && b.d <= addDays(t, -18); }).sort(function (a, b) { return a.d < b.d ? 1 : -1; })[0];
  if (!B && a0 && a3 && Math.abs(a0.v - a3.v) < 0.3 && (!w0 || !w3 || w0.waist >= w3.waist)) out.push({ c: "act", t: "−150 ккал", x: "Средний вес стоит 3 недели (" + num(a3.v, 1) + " → " + num(a0.v, 1) + " кг)" + (w0 && w3 ? ", талия тоже" : "") + ". По программе: −150–200 ккал.", act: { a: "kcalAdj", v: -150, l: "Цель " + (g.kcal - 150) + " ккал" } });
  // diet break
  var lastBreak = S.nutr.breaks.length ? S.nutr.breaks[S.nutr.breaks.length - 1].to : null;
  var since = lastBreak && lastBreak > S.nutr.cutStart ? lastBreak : S.nutr.cutStart;
  var weeks = Math.floor(daysBetween(since, t) / 7);
  if (!B && weeks >= 8) out.push({ c: "act", t: "Диет. пауза", x: "Дефицит идёт " + weeks + " " + plural(weeks, "неделю", "недели", "недель") + " (с " + dShort(since) + "). По программе после 8–12 недель: 1–2 недели на ~" + S.nutr.maint + " ккал. По желанию.", act: { a: "brkStart", l: "Пауза 14 дней на " + S.nutr.maint } });
  // macros from saved days (last 7)
  var log = S.food.log.filter(function (x) { return x.d >= addDays(t, -7); });
  if (log.length >= 3) {
    var avg = function (k) { return log.reduce(function (a, b) { return a + (b[k] || 0); }, 0) / log.length; };
    var p = avg("p"), fib = avg("fib"), lowF = log.filter(function (x) { return x.f < 45; }).length, lowP = log.filter(function (x) { return x.p < 150; }).length;
    out.push({ c: p >= 170 ? "ok" : "warn", t: "Белок", x: "В среднем " + Math.round(p) + " г за " + log.length + " " + plural(log.length, "день", "дня", "дней") + ". Минимум 170, цель 180–200." + (lowP ? " Дней ниже 150 г: " + lowP + "." : "") });
    if (fib < 30) out.push({ c: "warn", t: "Клетчатка", x: "В среднем " + Math.round(fib) + " г. Цель ≥ 30 г: овощи, фасоль, ягоды, овсянка." });
    if (lowF) out.push({ c: "warn", t: "Жиры", x: "Дней с жирами ниже 45 г: " + lowF + " из " + log.length + ". Минимум 45 г в день." });
  } else out.push({ c: "hold", t: "Журнал", x: "Сохрани хотя бы 3 дня кнопкой «Сохранить день», и здесь появятся средние по белку, клетчатке и жирам." });
  var sd = strengthDrop(); if (sd) out.push({ c: "act", t: "Сила", x: sd });
  return out;
}
function adviceHtml() {
  var A0 = nutritionAdvice(); if (!A0.length) return "";
  var cls = { ok: "up", warn: "warn", act: "down", hold: "hold" };
  return '<section class="card"><div class="label">По правилам программы</div>' + A0.map(function (r) {
    return '<div class="rec-line"><span class="pill ' + cls[r.c] + '">' + esc(r.t) + '</span><div style="flex:1"><small style="font-family:var(--body);color:var(--ink);font-size:14px">' + esc(r.x) + "</small>" + (r.act ? '<button class="btn sm" style="margin-top:6px" data-act="' + r.act.a + '"' + (r.act.v != null ? ' data-v="' + r.act.v + '"' : "") + ">" + esc(r.act.l) + "</button>" : "") + "</div></div>";
  }).join("") + "</section>";
}

/* ============================== views: food ============================== */
function foodTotals(por) {
  var t = { kcal: 0, p: 0, f: 0, c: 0, fib: 0 };
  S.food.items.forEach(function (it) { var n = +(por[it.id] || 0); if (n) ["kcal", "p", "f", "c", "fib"].forEach(function (k) { t[k] += (it[k] || 0) * n; }); });
  return t;
}
var MAC = [["p", "Белки", "var(--z2)"], ["f", "Жиры", "var(--warn)"], ["c", "Углеводы", "var(--z3)"], ["fib", "Клетчатка", "var(--muted)"]];
function foodSumHtml() {
  var t = foodTotals(S.food.day.por), g = S.food.goals;
  var hasGoal = g.kcal > 0, rem = Math.round(g.kcal) - Math.round(t.kcal), over = hasGoal && rem < 0;
  var p = hasGoal ? clamp(t.kcal / g.kcal, 0, 1) : 0;
  var h = '<div class="nutrition"><div class="food-sum"><div class="ring' + (over ? " over" : "") + '"><svg viewBox="0 0 112 112" aria-hidden="true">' +
    '<circle cx="56" cy="56" r="48" stroke="var(--fill2)" stroke-width="8" fill="none"/>' +
    (p ? '<circle class="ring-val" cx="56" cy="56" r="48" stroke="currentColor" stroke-width="8" fill="none" stroke-linecap="round" stroke-dasharray="' + (96 * Math.PI * p).toFixed(2) + ' 302"/>' : "") +
    '</svg><div class="c"><div><b>' + Math.round(t.kcal) + '</b><span>' + (hasGoal ? "из " + g.kcal + " " : "") + 'ккал</span></div></div></div>' +
    '<div class="energy"><span class="label">' + (hasGoal ? (over ? "Сверх цели" : "Осталось") : "Цель на день") + '</span><strong' + (over ? ' class="over"' : "") + '>' +
    (hasGoal ? Math.abs(rem) + ' <small>ккал</small>' : 'Не задана') + '</strong>' +
    '<button class="text-link" data-act="goals">Изменить цели' + I.chev + '</button></div></div>';
  h += '<div class="macro"><div class="macro-head"><span>В граммах</span><span>Съедено / цель</span><span>Остаток</span></div>';
  MAC.forEach(function (m) {
    var v = t[m[0]], goal = g[m[0]] || 0, left = Math.round(goal) - Math.round(v);
    h += '<div class="m"><span>' + m[1] + '</span><em>' + Math.round(v) + (goal > 0 ? '<small> / ' + goal + '</small>' : "") +
      '</em><b>' + (goal > 0 ? (left < 0 ? "+" + Math.abs(left) : left) : "—") + '</b>' +
      '<span class="trk"><i style="width:' + (goal > 0 ? clamp(v / goal * 100, 0, 100) : 0) + '%;background:' + m[2] + '"></i></span></div>';
  });
  return h + "</div></div>";
}
function dishLine(it, n) {
  var mult = U.selectedFood ? n : 1;
  return Math.round(it.kcal * mult) + " ккал · Б" + num(it.p * mult, 1) + " Ж" + num(it.f * mult, 1) +
    " У" + num(it.c * mult, 1) + " Кл" + num((it.fib || 0) * mult, 1);
}
function foodListHtml() {
  var q = U.foodQ.trim().toLowerCase(), por = S.food.day.por;
  if (U.foodSort) {
    var all = S.food.items;
    return all.map(function (it, i) {
      return '<div class="food-row sort" data-key="' + esc(it.id) + '"><div class="nm"><b>' + esc(it.name) + "</b><small>" + Math.round(it.kcal) + ' ккал</small></div><div style="display:flex;gap:6px"><button class="mv" data-act="foodMv" data-i="' + i + '" data-m="top" aria-label="В начало"' + (i === 0 ? " disabled" : "") + '>⤒</button><button class="mv" data-act="foodMv" data-i="' + i + '" data-m="-1" aria-label="Выше"' + (i === 0 ? " disabled" : "") + '>↑</button><button class="mv" data-act="foodMv" data-i="' + i + '" data-m="1" aria-label="Ниже"' + (i === all.length - 1 ? " disabled" : "") + ">↓</button></div></div>";
    }).join("");
  }
  var items = S.food.items.filter(function (it) { return (!U.selectedFood || por[it.id] > 0) && (!q || it.name.toLowerCase().indexOf(q) >= 0); });
  if (!items.length && U.selectedFood && !q) return '<div class="empty">Пока нет блюд. Выбери «Все блюда» и добавь порцию.</div>';
  if (!items.length) return '<div class="empty">Ничего не найдено</div>';
  return items.map(function (it) {
    var n = +(por[it.id] || 0);
    return '<div class="food-row' + (n ? " on" : "") + '" data-key="' + esc(it.id) + '"><button class="nm" data-act="foodEdit" data-id="' + esc(it.id) + '"><b>' +
      esc(it.name) + "</b><small>" + dishLine(it, n) + "</small></button>" +
      '<div class="stepper"><button data-act="por" data-id="' + esc(it.id) + '" data-d="-0.5" aria-label="Меньше">−</button>' +
      '<input data-in="por" data-id="' + esc(it.id) + '" inputmode="decimal" value="' + num(n, 2) + '" aria-label="Порций, ' + esc(it.name) + '">' +
      '<button data-act="por" data-id="' + esc(it.id) + '" data-d="0.5" aria-label="Больше">+</button></div></div>';
  }).join("");
}
// Keep the touched node in place until release (Safari tracks the original target).
// Only the preview moves. The saved array is untouched on cancellation.
var dishHold = null;
function bindDishList(list) {
  function begin(ev) {
    if (dishHold || (ev.touches ? ev.touches.length !== 1 : ev.button !== 0)) return;
    var name = ev.target.closest(".nm");
    if (!name || list.children.length < 2) return;
    var p = ev.touches ? ev.touches[0] : ev;
    var h = dishHold = { list:list, row:name.closest(".food-row"), x:p.clientX, y:p.clientY, touch:!!ev.touches };
    h.timer = setTimeout(function () {
      if (!h.row.isConnected || dishHold !== h) return endDish(false);
      var rect = h.row.getBoundingClientRect();
      h.rows = Array.from(list.children);
      h.from = h.to = h.rows.indexOf(h.row);
      h.mid = h.rows.map(function (row) {
        var r = row.getBoundingClientRect();
        return r.top + window.scrollY + r.height / 2;
      });
      h.height = rect.height;
      h.offset = h.y - rect.top;
      h.preview = h.row.cloneNode(true);
      h.preview.classList.add("dish-preview");
      h.preview.setAttribute("aria-hidden", "true");
      h.preview.inert = true;
      h.preview.style.cssText = "left:" + rect.left + "px;width:" + rect.width + "px;top:" + rect.top + "px";
      document.body.appendChild(h.preview);
      list.classList.add("holding");
      h.row.classList.add("dish-source");
    }, 420);
  }
  list.addEventListener("touchstart", begin, { passive:true });
  list.addEventListener("touchmove", moveDish, { passive:false });
  list.addEventListener("touchend", releaseDish, { passive:false });
  list.addEventListener("touchcancel", cancelDish);
  list.addEventListener("mousedown", begin);
  list.addEventListener("contextmenu", function (ev) { if (ev.target.closest(".nm")) ev.preventDefault(); });
}
function moveDish(ev) {
  var h = dishHold;
  if (!h || h.touch !== !!ev.touches) return;
  var p = h.touch ? ev.touches[0] : ev;
  if (!h.preview) {
    if (Math.hypot(p.clientX - h.x, p.clientY - h.y) > 9) cancelDish();
    return;
  }
  if (!ev.cancelable && h.touch) return cancelDish();
  ev.preventDefault();
  h.y = p.clientY;
  if (!h.frame) h.frame = requestAnimationFrame(positionDish);
}
function positionDish(time) {
  var h = dishHold;
  if (!h || !h.preview) return;
  h.frame = 0;
  if (!h.row.isConnected) return cancelDish();
  var box = h.list.getBoundingClientRect(), tabs = document.querySelector(".tabs").getBoundingClientRect();
  var bottom = tabs.width > tabs.height ? tabs.top : window.innerHeight;
  var speed = h.y < 90 ? -Math.min(1, (90 - h.y) / 54) : clamp((h.y - bottom + 54) / 54, 0, 1);
  if (speed && ((speed < 0 && box.top < 0) || (speed > 0 && box.bottom > bottom))) {
    var before = window.scrollY;
    window.scrollBy(0, speed * Math.min(32, time - (h.time || time - 16)) * .65);
    if (window.scrollY !== before) h.frame = requestAnimationFrame(positionDish);
  }
  h.time = time;
  var top = Math.max(0, Math.min(bottom - h.height, h.y - h.offset));
  h.preview.style.top = top + "px";
  var center = top + window.scrollY + h.height / 2;
  // Compare the lifted row with insertion points in the collapsed list.
  var to = h.mid.filter(function (m, i) {
    return i !== h.from && m + (i < h.from ? h.height / 2 : -h.height / 2) < center;
  }).length;
  if (to === h.to) return;
  h.to = to;
  h.rows.forEach(function (row, i) {
    var shift = i < h.from && i >= to ? h.height : i > h.from && i <= to ? -h.height : 0;
    row.style.transform = shift ? "translateY(" + shift + "px)" : "";
  });
}
function cancelDish() { endDish(false); }
function releaseDish(ev) {
  var h = dishHold;
  if (!h || h.touch !== !!ev.touches) return;
  if (h.preview) {
    ev.preventDefault();
    if (h.frame) { cancelAnimationFrame(h.frame); positionDish(performance.now()); }
  }
  endDish(true);
}
function endDish(save) {
  var h = dishHold;
  if (!h) return;
  dishHold = null;
  clearTimeout(h.timer);
  if (!h.preview) return;
  cancelAnimationFrame(h.frame);
  h.preview.remove();
  h.list.classList.remove("holding");
  h.row.classList.remove("dish-source");
  h.rows.forEach(function (row) { row.style.transform = ""; });
  // A long mouse press can still synthesize a click on the edit button.
  if (!h.touch) {
    var block = function (ev) { ev.preventDefault(); ev.stopPropagation(); };
    h.list.addEventListener("click", block, true);
    setTimeout(function () { h.list.removeEventListener("click", block, true); }, 0);
  }
  if (!save || h.from === h.to || !h.row.isConnected) return;
  // Under search or "В рационе", leave hidden dishes in their existing slots.
  var ids = new Set(h.rows.map(function (r) { return r.dataset.key; }));
  var items = S.food.items, slots = [];
  items.forEach(function (it, i) { if (ids.has(String(it.id))) slots.push(i); });
  if (slots.length !== h.rows.length) return;
  var visible = slots.map(function (i) { return items[i]; });
  visible.splice(h.to, 0, visible.splice(h.from, 1)[0]);
  slots.forEach(function (i, j) { items[i] = visible[j]; });
  persist();
  h.list.innerHTML = foodListHtml();
}
document.addEventListener("touchstart", function (ev) {
  if (ev.touches.length > 1) cancelDish();
}, { passive:true, capture:true });
document.addEventListener("mousemove", moveDish);
document.addEventListener("mouseup", releaseDish);
document.addEventListener("keydown", function (ev) { if (ev.key === "Escape") cancelDish(); });
window.addEventListener("blur", cancelDish);
window.addEventListener("resize", cancelDish);
document.addEventListener("visibilitychange", cancelDish);

function miniFood() {
  var t = foodTotals(S.food.day.por), g = S.food.goals;
  return '<span>' + Math.round(t.kcal) + (g.kcal > 0 ? ' / ' + g.kcal : '') + ' ккал</span><span>Белок ' +
    Math.round(t.p) + (g.p > 0 ? ' / ' + g.p : '') + ' г</span><b>↑</b>';
}
function viewFood() {
  if (U.sub && U.sub.log) return viewFoodLog();
  var day = S.food.day, t = today();
  var h = '<div class="head"><div><h1>Питание</h1><div class="sub">' + (day.d && day.d !== t ? "Порции за " + dDay(day.d) : "Сегодня, " + dDay(t)) + '</div></div><button class="btn sm" data-act="foodLog">Журнал</button></div>';
  var hasPor = Object.keys(day.por).some(function (k) { return +day.por[k]; });
  if (day.d && day.d < t && hasPor) h += '<div class="warnbox">Сейчас открыт рацион за ' + dDay(day.d) + '. <button class="pill" data-act="saveDay">Сохранить за ' + dShort(day.d) + '</button> <button class="pill" data-act="newDay">Начать новый день</button></div>';
  h += '<div class="pane stick"><section class="card" id="foodSum">' + foodSumHtml() + '<div class="btns"><button class="btn primary" data-act="saveDay">Сохранить день</button><button class="btn" data-act="resetPor">Сбросить</button></div></section>';

  var log = S.food.log.slice().sort(function (a, b) { return a.d < b.d ? 1 : -1; });
  h += '<section class="card flat n5"><button class="list-row" data-act="foodLog"><div class="grow"><b>Журнал по дням</b><small>' + (log.length ? log.length + " " + plural(log.length, "день", "дня", "дней") + " · последний " + dShort(log[0].d) + avgLine(log.slice(0, 7)) : "Пока нет сохранённых дней") + "</small></div>" + I.chev + "</button></section>";
  h += '</div><div class="pane">';
  h += '<div style="display:flex;gap:8px;align-items:center">' + (U.foodSort ? '<div class="grow note" style="flex:1">Удерживай название и перетащи блюдо или нажми стрелку</div>' : '<input class="search" style="flex:1" data-in="foodQ" placeholder="Поиск блюда" value="' + esc(U.foodQ) + '" aria-label="Поиск блюда">') + '<button class="btn sm' + (U.foodSort ? " primary" : "") + '" data-act="foodSort">' + (U.foodSort ? "Готово" : "Порядок") + "</button></div>";
  if (!U.foodSort) h += '<div class="food-mode"><button data-act="foodMode" data-mode="all" aria-pressed="'+(!U.selectedFood)+'">Все блюда</button><button data-act="foodMode" data-mode="selected" aria-pressed="'+!!U.selectedFood+'">В рационе</button></div>';
  if (!U.foodSort) h += '<div class="food-units"><span>' + (U.selectedFood ? "На съеденное количество" : "На одну порцию") + '</span><button class="text-link" data-act="foodNew">＋ Блюдо</button></div>';
  h += '<button class="mini-food" data-act="sumTop" aria-label="Вернуться к сводке питания">' + miniFood() + '</button>';
  h += '<section class="card flat" id="foodList">' + foodListHtml() + "</section>";
  h += '<div class="tail">';
  h += '<div class="note">Б — белки, Ж — жиры, У — углеводы, Кл — клетчатка. Для переноса блюда удерживай его название. Количество порций можно вписать вручную.</div>';
  h += adviceHtml();
  h += '</div>';
  h += '</div>';
  return h;
}
function avgLine(l) { if (!l.length) return ""; var k = 0, p = 0; l.forEach(function (x) { k += x.kcal; p += x.p; }); return " · в среднем " + Math.round(k / l.length) + " ккал, " + Math.round(p / l.length) + " г белка"; }
function viewFoodLog() {
  var log = S.food.log.slice().sort(function (a, b) { return a.d < b.d ? 1 : -1; }), g = S.food.goals;
  var h = '<div class="head"><button class="back" data-act="back">' + I.backA + 'Питание</button></div><div class="head"><h1>Журнал</h1></div>';
  var l7 = log.slice(0, 7);
  if (l7.length) {
    var a = { kcal: 0, p: 0, f: 0, c: 0, fib: 0 }; l7.forEach(function (x) { Object.keys(a).forEach(function (k) { a[k] += x[k] || 0; }); });
    h += '<section class="card"><div class="label">Среднее за последние ' + l7.length + " " + plural(l7.length, "день", "дня", "дней") + '</div><div class="stat-grid"><div class="stat"><b>' + Math.round(a.kcal / l7.length) + '</b><span>ккал (цель ' + g.kcal + ')</span></div><div class="stat"><b>' + Math.round(a.p / l7.length) + '</b><span>белок, г (' + g.p + ')</span></div><div class="stat"><b>' + Math.round(a.fib / l7.length) + '</b><span>клетчатка, г (' + g.fib + ")</span></div></div></section>";
    h += '<section class="card"><div class="label">Калории по дням</div>' + barChart(log.slice(0, 21).reverse().map(function (x) { return { d: x.d, v: x.kcal }; }), g.kcal, { label: "Калории" }) + "</section>";
  }
  h += '<section class="card flat"><div class="log-row h"><span>Дата</span><span>Ккал</span><span>Б</span><span>Ж</span><span>У</span><span>Кл</span><span></span></div>';
  log.forEach(function (x) {
    h += '<div class="log-row"><span>' + dShort(x.d) + '</span><span class="' + (x.kcal > g.kcal * 1.05 ? "bad" : "") + '">' + Math.round(x.kcal) + '</span><span class="' + (x.p >= g.p * 0.9 ? "ok" : "") + '">' + Math.round(x.p) + "</span><span>" + Math.round(x.f) + "</span><span>" + Math.round(x.c) + '</span><span class="' + (x.fib >= g.fib ? "ok" : "") + '">' + Math.round(x.fib) + '</span><button class="muted" data-act="logDel" data-d="' + x.d + '" aria-label="Удалить день">' + (U.confirm === "log" + x.d ? "?" : "✕") + "</button></div>";
  });
  if (!log.length) h += '<div class="empty">Сохраняй день кнопкой «Сохранить день»</div>';
  return h + "</section>";
}

/* ============================== views: more ============================== */
function viewMore() {
  if (U.sub && U.sub.program) return viewProgram();
  if (U.sub && U.sub.exlist) return viewExList();
  var h = '<div class="head"><h1>Ещё</h1></div>';
  h += '<div class="pane"><section class="card"><h2 class="section-title">Оформление</h2><div class="seg" role="group" aria-label="Тема">' +
    [["auto", "Как в iOS"], ["light", "Светлая"], ["dark", "Тёмная"]].map(function (item) {
      return '<button data-act="appearance" data-mode="' + item[0] + '" aria-pressed="' + (item[0] === document.documentElement.dataset.appearance) + '">' + item[1] + '</button>';
    }).join("") + '</div></section><section class="card"><div class="row-between"><b>Единицы</b><div class="seg" style="width:140px"><button data-act="unit" data-u="lb" aria-pressed="' + (S.unit === "lb") + '">lb</button><button data-act="unit" data-u="kg" aria-pressed="' + (S.unit === "kg") + '">кг</button></div></div>';
  h += '<button class="row-between" data-act="formulaSheet" style="width:100%"><b>Формула 1ПМ</b><span class="pill">' + fname(S.formula) + "</span></button>";
  h += '<button class="row-between" data-act="restSheet" data-i="-2" style="width:100%"><b>Отдых по умолчанию</b><span class="pill">' + mmss(S.set.rest) + "</span></button>";
  h += '<button class="row-between" data-act="restSheet" data-i="-3" style="width:100%"><b>Отдых после разминки</b><span class="pill">' + mmss(S.set.warmRest) + "</span></button>";
  h += sw("askRpe", "Спрашивать RPE после подхода", "Открывает выбор RPE, когда отмечаешь рабочий подход");
  h += sw("sound", "Звук таймера", "Сигнал в приложении; на заблокированном экране придёт уведомление") + "</section>";
  h += '<section class="card"><div class="label">Обмен программой</div><div class="note">Скопируй программу в чат с Claude или ChatGPT. Вставь полученный JSON и проверь изменения до сохранения.' + (S.lastImport ? " Последнее обновление: " + dShort(S.lastImport.d) + (S.lastImport.note ? " — " + esc(S.lastImport.note) : "") + "." : "") + '</div><button class="btn primary block" data-act="importOpen">Вставить обновление</button><button class="btn block" data-act="progCopy">' + I.copy + ' Скопировать программу</button></section>';
  h += '<section class="card"><div class="label">Разгрузка</div><div class="row-between"><b>Каждые</b><div class="seg" style="width:190px">' + [6, 7, 8].map(function (n) { return '<button data-act="dlEvery" data-v="' + n + '" aria-pressed="' + (S.deload.every === n) + '">' + n + " нед</button>"; }).join("") + '</div></div><div class="note">' + esc(deloadLine()) + "</div></section>";
  h += '</div><div class="pane"><section class="card flat"><button class="list-row" data-act="programOpen"><div class="grow"><b>Программа</b><small>' + S.days.map(function (d) { return d.id + " " + d.name; }).join(" · ") + "</small></div>" + I.chev + '</button><button class="list-row" data-act="exListOpen"><div class="grow"><b>Упражнения</b><small>' + Object.keys(S.ex).length + " · шаг веса, блины, заметки</small></div>" + I.chev + '</button><button class="list-row" data-act="plates" data-i="-1"><div class="grow"><b>Калькулятор блинов</b><small>Штанга и рычажные тренажёры</small></div>' + I.chev + "</button></section>";
  if (window.SilaWeb) h += window.SilaWeb.cardHtml();
  else h += '<section class="card"><div class="label">Резервная копия</div><div class="note">Данные хранятся в Scriptable на этом iPhone. Копия сохраняется в iCloud Drive → Scriptable, если он включён.</div><div class="btns"><button class="btn" data-act="backup">Сохранить копию</button><button class="btn" data-act="copyAll">Скопировать данные</button></div><button class="btn block" data-act="restore">Восстановить из копии</button></section>';
  h += '</div><div class="note" style="text-align:center">Сила ' + VERSION + " · " + S.workouts.length + " тренировок в истории</div>";
  return h;
}
function sw(key, t, s) { return '<div class="toggle"><div><b>' + t + "</b><small>" + s + '</small></div><button class="switch" role="switch" data-act="toggleSet" data-k="' + key + '" aria-checked="' + !!S.set[key] + '" aria-label="' + esc(t) + '"></button></div>'; }
function itemLine(it) {
  if (it.scheme === "topback") return "Топ " + repRange(it.top.lo, it.top.hi) + " + " + it.sets + " × " + repRange(it.lo, it.hi) + " · RPE " + rpeRange(it.rpeLo, it.rpeHi) + " · " + mmss(it.rest);
  return it.sets + " × " + repRange(it.lo, it.hi) + " · RPE " + rpeRange(it.rpeLo, it.rpeHi) + (it.last10 ? " (посл. до 10)" : "") + " · " + mmss(it.rest || S.set.rest);
}
function viewProgram() {
  var h = '<div class="head"><button class="back" data-act="back">' + I.backA + 'Ещё</button></div><div class="head"><div><h1>Программа</h1><div class="sub">Порядок: ' + S.order.join(" → ") + " → " + S.order[0] + "</div></div></div>";
  S.days.forEach(function (d) {
    h += '<section class="card flat"><div class="list-row"><span class="day-badge day-' + d.id + '">' + d.id + '</span><div class="grow"><b>' + esc(d.name) + "</b><small>" + d.items.length + ' упр.</small></div><button class="btn sm" data-act="dayRename" data-d="' + d.id + '">Переименовать</button></div>';
    d.items.forEach(function (it, i) {
      h += '<div class="list-row prog-row"><button class="grow" style="text-align:left" data-act="itemEdit" data-d="' + d.id + '" data-i="' + i + '"><b>' + (it.group ? '<span class="ss-mark">' + esc(it.group) + "</span>" : "") + esc(EX(it.ex).name) + "</b><small>" + itemLine(it) + '</small></button><button class="mv" data-act="itemMv" data-d="' + d.id + '" data-i="' + i + '" data-m="-1" aria-label="Выше"' + (i === 0 ? " disabled" : "") + '>↑</button><button class="mv" data-act="itemMv" data-d="' + d.id + '" data-i="' + i + '" data-m="1" aria-label="Ниже"' + (i === d.items.length - 1 ? " disabled" : "") + '>↓</button><button class="mv" data-act="itemSwap" data-d="' + d.id + '" data-i="' + i + '" aria-label="Заменить упражнение">⇄</button></div>';
    });
    h += '<button class="list-row" data-act="itemAdd" data-d="' + d.id + '" style="color:var(--accent);font-weight:600">+ Добавить упражнение</button></section>';
  });
  return h;
}
function viewExList() {
  var h = '<div class="head"><button class="back" data-act="back">' + I.backA + 'Ещё</button><button class="btn sm primary" data-act="exNew">+ Новое</button></div><div class="head"><h1>Упражнения</h1></div><section class="card flat">';
  Object.keys(S.ex).forEach(function (k) {
    var e = S.ex[k];
    h += '<button class="list-row" data-act="exEdit" data-id="' + k + '"><div class="grow"><b>' + esc(e.name) + "</b><small>шаг " + num(e.stepLb, 1) + " lb / " + num(e.stepKg, 2) + " кг" + (e.load.type === "bar" ? " · гриф " + e.load.base + " lb" : e.load.type === "plates" ? " · блины на 2 стороны" : "") + (e.iso ? " · изоляция" : "") + "</small></div>" + I.chev + "</button>";
  });
  return h + "</section>";
}

/* ============================== sheets ============================== */
var sheetCb = null;
function openSheet(html, cb) { sheetCb = cb || null; $("sheet").innerHTML = '<div class="grab"></div><button class="sheet-x" data-act="closeSheet" aria-label="Закрыть">✕</button>' + html; $("backdrop").classList.add("open"); $("sheet").classList.add("open"); $("sheet").scrollTop = 0; }
function closeSheet() { $("backdrop").classList.remove("open"); $("sheet").classList.remove("open"); sheetCb = null; U.sheetCtx = null; setTimeout(function () { if (!$("sheet").classList.contains("open")) $("sheet").innerHTML = ""; }, 340); }
function fld(id, label, val, type, extra) { return '<div class="field"><label for="' + id + '">' + label + '</label><input id="' + id + '" ' + (type === "text" ? 'type="text"' : 'inputmode="decimal"') + ' value="' + esc(val == null ? "" : val) + '" ' + (extra || "") + "></div>"; }
function val(id) { var el = $(id); return el ? el.value : ""; }
function nval(id) { return parseNum(val(id)); }

function rpeSheet(i, j, after) {
  var s = A().ex[i].sets[j];
  U.sheetCtx = { i: i, j: j, after: after };
  var vals = [6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10];
  var lbl = { 10: "отказ", 9: "1 в запасе", 8: "2 в запасе", 7: "3 в запасе", 6: "4 в запасе" };
  var xr = A().ex[i];
  openSheet("<h2>RPE подхода " + (s.w ? (EX(xr.e).kind === "body" && xr.bw > 0 ? fmtAddU(s.w - xr.bw) : fwu(s.w)) + " × " + (s.r || s.tr || "") : "") + '</h2><div class="rpe-grid">' + vals.map(function (v) { return '<button data-act="rpePick" data-v="' + v + '" aria-pressed="' + (s.rpe === v) + '">' + num(v, 1) + "<small>" + (lbl[v] || "") + "</small></button>"; }).join("") +
    '<button data-act="rpePick" data-v="">—<small>не знаю</small></button></div><div class="note" style="margin-top:10px">Цель: RPE ' + (s.last10 ? "до 10" : "≤ " + num(s.trpe || A().ex[i].it.rpeHi, 1)) + ". RPE 8 = осталось 2 повтора.</div>");
}
function restSheet(i) {
  U.sheetCtx = { i: i };
  var cur = i >= 0 ? (A().ex[i].it.rest || S.set.rest) : i === -1 && S.timer ? S.timer.dur : i === -3 ? S.set.warmRest : S.set.rest;
  var vals = [30, 45, 60, 75, 90, 105, 120, 150, 180, 210, 240, 300];
  var title = i >= 0 ? "Отдых: " + esc(EX(A().ex[i].e).name) : i === -1 ? "Таймер отдыха" : i === -3 ? "Отдых после разминки" : "Отдых по умолчанию";
  var h = "<h2>" + title + '</h2><div class="presets">' + vals.map(function (v) { return '<button data-act="restPick" data-v="' + v + '" aria-pressed="' + (v === cur) + '">' + mmss(v) + "</button>"; }).join("") + "</div>";
  h += '<div class="grid2" style="margin-top:12px">' + fld("restMin", "Минуты", Math.floor(cur / 60)) + fld("restSec", "Секунды", cur % 60) + '</div><button class="btn block" style="margin-top:8px" data-act="restPick" data-v="custom">Поставить своё время</button>';
  if (i >= 0) h += '<div class="toggle" style="margin-top:8px"><div><b>Сохранить в программу</b><small>Для этого упражнения в дне ' + esc(dayName(A().day)) + '</small></div><button class="switch" id="restSave" role="switch" data-act="flip" aria-checked="true" aria-label="Сохранить в программу"></button></div>';
  if (i >= 0) h += '<button class="btn primary block" style="margin-top:8px" data-act="restNow" data-i="' + i + '">Запустить таймер сейчас</button>';
  openSheet(h);
}
function formulaSheet() {
  var h = "<h2>Формула 1ПМ</h2>";
  FORMULAS.forEach(function (F) {
    h += '<button class="opt" data-act="formulaPick" data-f="' + F.id + '" aria-pressed="' + (F.id === S.formula) + '"><span class="radio"></span><span><b>' + F.name + "</b><small>" + F.note + '</small></span><span class="mini">5 · 10 · 15<br><b>' + [5, 10, 15].map(function (r) { return Math.round(pctWith(F.id, r) * 100); }).join(" · ") + "%</b></span></button>";
  });
  h += '<div class="note" style="margin-top:8px">Все формулы приведены к правилу «1 повтор = 100% 1ПМ». RPE добавляет повторы в запасе: 205 × 8 @ 8.5 = 9.5 до отказа.</div>';
  openSheet(h);
}
function finishSheet() {
  var f = finishData(), a = A();
  var incomplete = a.ex.findIndex(function (x) {
    return x.sets.some(function (s) { return s.done && (s.w == null || s.w < 0 || !(s.r > 0)); });
  });
  if (incomplete >= 0) {
    showExercise(incomplete, false);
    toast("Проверь вес и повторы в отмеченных подходах · " + EX(a.ex[incomplete].e).name);
    return;
  }
  var undone = 0; a.ex.forEach(function (x) { x.sets.forEach(function (s) { if (!s.done && s.k !== 1) undone++; }); });
  var h = "<h2>" + (a.editOf ? "Сохранить изменения?" : "Завершить тренировку?") + '</h2><div class="stat-grid"><div class="stat"><b>' + (a.editOf ? "—" : f.min) + '</b><span>минут</span></div><div class="stat"><b>' + f.sets + '</b><span>рабочих подходов</span></div><div class="stat"><b>' + num(toU(f.vol) / 1000, 1) + 'k</b><span>объём, ' + uN() + "</span></div></div>";
  if (f.prs.length) h += '<div class="warnbox" style="margin-top:10px">★ Рекорды 1ПМ: ' + f.prs.map(esc).join("; ") + "</div>";
  if (undone) h += '<div class="note" style="margin-top:10px">Неотмеченные подходы (' + undone + ") не сохранятся.</div>";
  var cardio = a.cardio || {}, any = liveWorkout() || cardio.mi > 0 || cardio.min > 0 || cardio.kcal > 0;
  if (!any) {
    h += '<div class="warnbox" style="margin-top:10px">Заполни и отметь хотя бы один подход или запиши разминку. ' +
      (a.editOf ? "Исходная тренировка сохранена." : "Отменить тренировку можно через меню.") + '</div><button class="btn block" data-act="closeSheet">Вернуться</button>';
    openSheet(h);
    return;
  }
  if (cardio.mi > 0 || cardio.min > 0 || cardio.kcal > 0) h += '<div class="note">Дорожка · ' + esc(cardioText(cardio)) + '</div>';
  var ch = f.sets ? programDiff(a) : [];
  U.finishCh = ch;
  if (ch.length) h += '<div style="margin-top:14px;padding:12px;border-radius:14px;background:var(--surface2)"><b>Обновить программу «' + esc(dayName(a.day)) + '»?</b><div class="note" style="margin-bottom:4px">Состав упражнений сегодня отличался от программы. Включи то, что нужно внести.</div>' + ch.map(diffRow).join("") + "</div>";
  h += '<div class="stack" style="margin-top:14px"><button class="btn good block" data-act="finishSave" data-copy="1">' + I.copy + ' Сохранить и скопировать отчёт</button><button class="btn block" data-act="finishSave">Сохранить</button><button class="btn ghost block" data-act="closeSheet">Продолжить тренировку</button></div>';
  openSheet(h);
}
function pickExSheet(cb, title) {
  U.sheetCtx = { cb: cb };
  var h = "<h2>" + (title || "Добавить упражнение") + '</h2><input class="search" id="exQ" data-in="exQ" placeholder="Поиск" aria-label="Поиск упражнения"><div id="exPickList" style="margin-top:8px">' + exPickList("") + '</div><button class="btn block" style="margin-top:10px" data-act="exNew" data-then="pick">+ Новое упражнение</button>';
  openSheet(h);
}
function exPickList(q) {
  q = (q || "").toLowerCase();
  return Object.keys(S.ex).filter(function (k) { return !q || S.ex[k].name.toLowerCase().indexOf(q) >= 0; }).map(function (k) { return '<button class="list-row" data-act="exPicked" data-id="' + k + '"><div class="grow"><b>' + esc(S.ex[k].name) + "</b></div>" + I.chev + "</button>"; }).join("");
}
var KINDS = [["barbell", "Штанга"], ["dumbbell", "Гантели"], ["machine", "Тренажёр"], ["cable", "Блок"], ["body", "Свой вес"], ["grip", "Эспандер"]];
function exSheet(id) {
  var e = id ? S.ex[id] : { name: "", kind: "machine", stepLb: 5, stepKg: 2.5, iso: false, elbow: false, load: { type: "none", base: 0 }, note: "", mus: {} };
  var prim = Object.keys(e.mus || {}).filter(function (m) { return e.mus[m] === 1; })[0] || "";
  var sec = Object.keys(e.mus || {}).filter(function (m) { return e.mus[m] < 1; })[0] || "";
  var df = e.def || (e.iso ? { sets: 3, lo: 10, hi: 15, rest: 90 } : { sets: 3, lo: 8, hi: 12, rest: 150 });
  U.sheetCtx = Object.assign(U.sheetCtx || {}, { exId: id || null });
  var h = "<h2>" + (id ? "Упражнение" : "Новое упражнение") + '</h2><div class="stack">' + fld("exName", "Название", e.name, "text") +
    '<div class="grid2"><div class="field"><label for="exKind">Тип</label><select id="exKind">' + KINDS.map(function (k) { return '<option value="' + k[0] + '"' + (e.kind === k[0] ? " selected" : "") + ">" + k[1] + "</option>"; }).join("") + '</select></div><div class="field"><label for="exMus">Основная мышца</label><select id="exMus"><option value="">—</option>' + MUS.map(function (m) { return '<option value="' + m[0] + '"' + (prim === m[0] ? " selected" : "") + ">" + m[1] + "</option>"; }).join("") + "</select></div></div>" +
    '<div class="field"><label for="exSec">Вспомогательная мышца (½ подхода)</label><select id="exSec"><option value="">—</option>' + MUS.map(function (m) { return '<option value="' + m[0] + '"' + (sec === m[0] ? " selected" : "") + ">" + m[1] + "</option>"; }).join("") + "</select></div>" +
    '<div class="label">Если добавлять вне программы</div><div class="grid2">' + fld("exDS", "Подходов", df.sets) + fld("exDR", "Отдых, с", df.rest) + fld("exDL", "Повторы от", df.lo) + fld("exDH", "Повторы до", df.hi) + "</div>" +
    '<div class="grid2">' + fld("exStepLb", "Шаг веса, lb", e.stepLb) + fld("exStepKg", "Шаг веса, кг", e.stepKg) + "</div>" +
    '<div class="grid2"><div class="field"><label for="exLoad">Блины</label><select id="exLoad"><option value="none"' + (e.load.type === "none" ? " selected" : "") + '>Не нужны (стек)</option><option value="bar"' + (e.load.type === "bar" ? " selected" : "") + '>Штанга с грифом</option><option value="plates"' + (e.load.type === "plates" ? " selected" : "") + ">Тренажёр с блинами</option></select></div>" + fld("exBase", "Гриф / пустой тренажёр, lb", e.load.base) + "</div>" +
    '<div class="toggle"><div><b>Изоляция</b><small>Строки 1–5 в калькуляторе бледнее</small></div><button class="switch" id="exIso" role="switch" data-act="flip" aria-checked="' + !!e.iso + '" aria-label="Изоляция"></button></div>' +
    '<div class="toggle"><div><b>Нагружает локти</b><small>Считается в предупреждении об отказах</small></div><button class="switch" id="exElbow" role="switch" data-act="flip" aria-checked="' + !!e.elbow + '" aria-label="Нагружает локти"></button></div>' +
    '<div class="field"><label for="exNote">Заметка (видна в тренировке)</label><textarea id="exNote" style="height:84px;font-family:var(--body);font-size:15px">' + esc(e.note) + "</textarea></div>" +
    '<div class="note" id="exErr" style="color:var(--accent)"></div><button class="btn primary block" data-act="exSave">' + (id ? "Сохранить" : "Добавить") + "</button>" +
    (id ? '<button class="btn danger block" data-act="exDel">' + (U.confirm === "ex" + id ? "Точно удалить?" : "Удалить упражнение") + "</button>" : "") + "</div>";
  openSheet(h);
}
function itemSheet(dayId, idx, schemeOv) {
  var d = dayOf(dayId), isNew = idx == null, it = isNew ? { ex: Object.keys(S.ex)[0], sets: 3, lo: 8, hi: 12, rpeLo: 8, rpeHi: 9, rest: 120 } : d.items[idx];
  U.sheetCtx = { d: dayId, i: idx };
  var tb = schemeOv != null ? schemeOv === "topback" : it.scheme === "topback";
  if (tb && !it.top) it = Object.assign({}, it, { top: { lo: 3, hi: 5, rpeLo: 8, rpeHi: 8.5, rest: 180 }, backPct: 0.9 });
  var h = "<h2>" + (isNew ? "Добавить в «" + esc(d.name) + "»" : esc(EX(it.ex).name)) + '</h2><div class="stack"><div class="field"><label for="itEx">Упражнение</label><select id="itEx">' + Object.keys(S.ex).map(function (k) { return '<option value="' + k + '"' + (k === it.ex ? " selected" : "") + ">" + esc(S.ex[k].name) + "</option>"; }).join("") + "</select></div>" +
    '<div class="field"><label for="itScheme">Схема</label><select id="itScheme"><option value=""' + (!tb ? " selected" : "") + '>Обычные подходы</option><option value="topback"' + (tb ? " selected" : "") + ">Топ-сет + откаты</option></select></div>";
  if (tb) h += '<div class="label">Топ-сет</div><div class="grid2">' + fld("tLo", "Повторы от", it.top.lo) + fld("tHi", "до", it.top.hi) + fld("tRl", "RPE от", it.top.rpeLo) + fld("tRh", "RPE до", it.top.rpeHi) + fld("tStart", "Стартовый вес, lb", it.top.startW || "") + fld("tRest", "Отдых после, с", it.top.rest) + fld("tPct", "Откаты, % от топа", Math.round((it.backPct || 0.9) * 100)) + "</div><div class=\"label\">Откаты</div>";
  h += '<div class="grid3">' + fld("itSets", "Подходов", it.sets) + fld("itLo", "Повторы от", it.lo) + fld("itHi", "до", it.hi) + "</div>" +
    '<div class="grid3">' + fld("itRl", "RPE от", it.rpeLo) + fld("itRh", "RPE до", it.rpeHi) + fld("itRest", "Отдых, с", it.rest || S.set.rest) + "</div>" +
    '<div class="grid3">' + fld("itWarm", "Разминок", it.warm != null ? it.warm : "") + (tb ? "" : fld("itStart", "Старт, lb", it.startW || "")) + '<div class="field"><label for="itGroup">Суперсет</label><select id="itGroup">' + ["", "1", "2", "3", "4"].map(function (g) { return '<option value="' + g + '"' + ((it.group || "") === g ? " selected" : "") + ">" + (g || "нет") + "</option>"; }).join("") + "</select></div></div>" +
    '<div class="toggle"><div><b>Последний подход до RPE 10</b><small>Для изоляции</small></div><button class="switch" id="itL10" role="switch" data-act="flip" aria-checked="' + !!it.last10 + '" aria-label="Последний до 10"></button></div>' +
    '<div class="toggle"><div><b>По желанию</b></div><button class="switch" id="itOpt" role="switch" data-act="flip" aria-checked="' + !!it.optional + '" aria-label="По желанию"></button></div>' +
    '<div class="note">Пустое поле «Разминок» = автоматически. Стартовый вес нужен, только пока нет истории.</div>' +
    '<button class="btn primary block" data-act="itemSave">' + (isNew ? "Добавить" : "Сохранить") + "</button>" +
    (isNew ? "" : '<div class="btns"><button class="btn" data-act="itemMove" data-m="-1">↑ Выше</button><button class="btn" data-act="itemMove" data-m="1">↓ Ниже</button></div><button class="btn danger block" data-act="itemDel">' + (U.confirm === "it" + dayId + idx ? "Точно убрать?" : "Убрать из дня") + "</button>") + "</div>";
  openSheet(h);
}
function foodSheet(id) {
  var it = id ? S.food.items.filter(function (x) { return x.id === id; })[0] : { name: "", kcal: "", p: "", f: "", c: "", fib: "" };
  U.sheetCtx = { foodId: id || null };
  var h = "<h2>" + (id ? "Блюдо" : "Новое блюдо") + '</h2><div class="stack">' + fld("fdName", "Название", it.name, "text") + '<div class="note">На одну порцию</div><div class="grid5">' +
    fld("fdK", "Ккал", it.kcal) + fld("fdP", "Белки", it.p) + fld("fdF", "Жиры", it.f) + fld("fdC", "Углев.", it.c) + fld("fdFib", "Клетч.", it.fib) + '</div><div class="note" id="fdErr" style="color:var(--accent)"></div><button class="btn primary block" data-act="foodSave">' + (id ? "Сохранить" : "Добавить") + "</button>" +
    (id ? '<button class="btn danger block" data-act="foodDel">' + (U.confirm === "food" + id ? "Точно удалить?" : "Удалить блюдо") + "</button>" : "") + "</div>";
  openSheet(h);
}
function goalsSheet() {
  var g = S.food.goals;
  openSheet('<h2>Цели на день</h2><div class="stack"><div class="grid5">' + fld("gK", "Ккал", g.kcal) + fld("gP", "Белки", g.p) + fld("gF", "Жиры", g.f) + fld("gC", "Углев.", g.c) + fld("gFib", "Клетч.", g.fib) + '</div><div class="grid2"><div class="field"><label for="gCut">Начало дефицита</label><input id="gCut" type="date" value="' + S.nutr.cutStart + '"></div>' + fld("gMaint", "Поддержка, ккал", S.nutr.maint) + '</div><div class="note">Поддержка нужна для диетической паузы. По твоим данным она ~2400–2500 ккал.</div><button class="btn primary block" data-act="goalsSave">Сохранить</button></div>');
}
function saveDaySheet() {
  var day = S.food.day, d = day.d || today(), t = foodTotals(day.por);
  openSheet('<h2>Сохранить день</h2><div class="stack"><div class="field"><label for="sdDate">Дата</label><input id="sdDate" type="date" value="' + esc(d) + '"></div>' +
    '<div class="stat-grid"><div class="stat"><b>' + Math.round(t.kcal) + '</b><span>ккал</span></div><div class="stat"><b>' + Math.round(t.p) + '</b><span>белок, г</span></div><div class="stat"><b>' + Math.round(t.fib) + '</b><span>клетчатка, г</span></div></div><div class="note">Жиры ' + Math.round(t.f) + " г · углеводы " + Math.round(t.c) + ' г</div><div id="replaceDay"></div>' +
    '<button class="btn primary block" data-act="saveDayGo" data-reset="1">Сохранить и обнулить порции</button><button class="btn block" data-act="saveDayGo">Сохранить, порции оставить</button></div>');
  dayWarning();
}
function dayWarning() {
  var d = val("sdDate"), old = S.food.log.find(function (x) { return x.d === d; });
  $("replaceDay").innerHTML = old ? '<label class="warnbox replace-day"><input type="checkbox" id="allowReplace" data-date="' + esc(d) + '"><span>Заменить запись за ' +
    dShort(d) + ' (' + Math.round(old.kcal) + ' ккал, ' + Math.round(old.p) + ' г белка)</span></label>' : "";
}
function bodySheet(d) {
  var b = d ? S.body.filter(function (x) { return x.d === d; })[0] : { d: today() };
  U.sheetCtx = { bodyD: d || null };
  openSheet("<h2>" + (d ? "Запись " + dShort(d) : "Новая запись") + '</h2><div class="stack"><div class="field"><label for="bdD">Дата</label><input id="bdD" type="date" value="' + b.d + '"></div><div class="grid3">' + fld("bdKg", "Вес, кг", b.kg || "") + fld("bdFat", "Жир, %", b.fat || "") + fld("bdW", "Талия, см", b.waist || "") + '</div><button class="btn primary block" data-act="bodySave">Сохранить</button>' + (d ? '<button class="btn danger block" data-act="bodyDel">' + (U.confirm === "body" + d ? "Точно удалить?" : "Удалить запись") + "</button>" : "") + "</div>");
}

function importSheet(err) {
  var o = U.imp;
  if (o && !err) {
    var L = importPreview(o);
    openSheet("<h2>Обновление программы</h2>" + (o.note ? '<div class="note" style="margin-bottom:8px">' + esc(o.note) + "</div>" : "") + '<div class="stack">' + (L.length ? L.map(function (r) { return '<div class="rec-line"><span class="pill ' + ({ up: "up", down: "down", rm: "warn" }[r.c] || "hold") + '">' + esc(r.t) + "</span><div><b>" + esc(r.x) + "</b></div></div>"; }).join("") : '<div class="note">Изменений нет: программа уже такая.</div>') +
      '<button class="btn primary block" data-act="importApply">Применить</button><button class="btn block" data-act="importBack">Назад</button></div>');
    return;
  }
  openSheet('<h2>Вставить обновление</h2><div class="stack"><div class="note">Скопируй блок из моего сообщения целиком, вместе с фигурными скобками, и вставь сюда. Текст вокруг блока можно не убирать.</div><div class="field"><textarea id="impTxt" aria-label="Блок от Claude">' + esc(U.impTxt || "") + '</textarea></div><div class="note" style="color:var(--accent)">' + esc(err || "") + '</div><button class="btn primary block" data-act="importCheck">Проверить</button></div>');
}

/* plates */
var PL_COL = { lb: { 55: "#d7263d", 45: "#2f6fd6", 35: "#e5b100", 25: "#2e9b5f", 10: "#e9ecef", 5: "#3a3f47", 2.5: "#9aa1ab" }, kg: { 25: "#d7263d", 20: "#2f6fd6", 15: "#e5b100", 10: "#2e9b5f", 5: "#e9ecef", 2.5: "#3a3f47", 1.25: "#9aa1ab" } };
var PL_DIM = { lb: { 55: [26, 132], 45: [24, 132], 35: [21, 112], 25: [17, 96], 10: [12, 74], 5: [10, 58], 2.5: [10, 50] }, kg: { 25: [26, 132], 20: [24, 132], 15: [21, 112], 10: [17, 96], 5: [12, 74], 2.5: [10, 58], 1.25: [10, 46] } };
function platesFor(totalU, baseU, sides, unit) {
  var inv = S.plates[unit], sizes = Object.keys(inv).map(Number).filter(function (p) { return inv[p]; }).sort(function (a, b) { return b - a; });
  var per = (totalU - baseU) / sides, rem = per, out = [];
  if (per < 0) return { plates: [], rem: per * sides, per: per };
  sizes.forEach(function (p) { while (rem >= p - 1e-6) { out.push(p); rem -= p; } });
  return { plates: out, rem: Math.round(rem * sides * 100) / 100, per: per };
}
function plateSvg(res, unit, type, baseU) {
  var W = 340, H = 150, cy = 75, x = 70, s = "";
  s += '<rect x="0" y="' + (cy - 9) + '" width="56" height="18" rx="3" fill="#b9bec6"/>';
  s += '<rect x="56" y="' + (cy - 26) + '" width="12" height="52" rx="2" fill="#9aa1ab"/>';
  s += '<rect x="68" y="' + (cy - 11) + '" width="262" height="22" rx="4" fill="#c9cdd3"/>';
  s += '<text x="28" y="' + (cy + 4) + '" font-size="11" font-weight="700" text-anchor="middle" fill="#2a2f36">' + (type === "bar" ? num(baseU, 2) : "0") + "</text>";
  res.plates.forEach(function (p) {
    var dm = PL_DIM[unit][p] || [10, 50], c = PL_COL[unit][p] || "#888";
    var light = c === "#e9ecef";
    s += '<rect x="' + x + '" y="' + (cy - dm[1] / 2) + '" width="' + dm[0] + '" height="' + dm[1] + '" rx="4" fill="' + c + '"' + (light ? ' stroke="#9aa1ab"' : "") + "/>";
    if (dm[0] >= 8) s += '<text transform="translate(' + (x + dm[0] / 2 + 4) + "," + cy + ') rotate(-90)" font-size="' + (dm[0] >= 17 ? 13 : dm[0] >= 12 ? 10 : 8) + '" font-weight="800" text-anchor="middle" fill="' + (light ? "#2a2f36" : "#fff") + '">' + num(p, 2) + "</text>";
    x += dm[0] + 2;
  });
  if (!res.plates.length) s += '<text x="200" y="' + (cy - 24) + '" font-size="13" text-anchor="middle" fill="var(--muted)">Без блинов</text>';
  return '<svg class="plate-svg" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Блины на одну сторону">' + s + "</svg>";
}
function plTargets(x, w0) {
  // sets that carry the weight being replaced: work sets first, warm-ups only if no work set has it
  if (w0 == null) return [];
  var m = function (s) { return !s.done && Math.abs(s.w - w0) < 0.01; };
  var wk = x.sets.filter(function (s) { return m(s) && s.k !== 1; });
  return wk.length ? wk : x.sets.filter(function (s) { return m(s) && s.k === 1; });
}
function platesSheet(i) {
  var ctx = U.plateCtx;
  if (!ctx || ctx.i !== i) {
    if (i >= 0) {
      var x = A().ex[i], ex = EX(x.e), next = x.sets.filter(function (s) { return !s.done && s.w > 0; })[0] || x.sets[x.sets.length - 1];
      var lt = ex.load.type === "none" ? (ex.kind === "barbell" ? "bar" : "plates") : ex.load.type;
      ctx = U.plateCtx = { i: i, w: next ? next.w : 135, w0: next ? next.w : null, type: lt, base: ex.load.type === "none" ? (lt === "bar" ? 45 : 0) : ex.load.base, sides: ex.load.sides || 2 };
    } else ctx = U.plateCtx = { i: -1, w: 135, type: "bar", base: 45, sides: 2 };
  }
  var unit = S.unit, totalU = roundU(toU(ctx.w), 0) , baseU = toU(ctx.base);
  if (unit === "kg" && ctx.type === "bar" && Math.abs(ctx.base - 45) < 0.1) baseU = 20;
  var sides = ctx.type === "bar" ? 2 : (ctx.sides || 2);
  var res = platesFor(totalU, baseU, sides, unit);
  var h = '<div class="plate-wrap"><div class="plate-big"><b>' + num(totalU, 2) + " " + uN() + '</b><span class="' + (Math.abs(res.rem) > 0.01 ? "bad" : "") + '">' + (res.per < 0 ? "Меньше веса " + (ctx.type === "bar" ? "грифа" : "тренажёра") : Math.abs(res.rem) > 0.01 ? "Не хватает: " + num(res.rem, 2) + " " + uN() : "Ровно") + "</span></div>";
  h += plateSvg(res, unit, ctx.type, baseU);
  h += '<div class="per-side">' + (sides === 1 ? "На рычаг: <b>" : "На каждую сторону: <b>") + (res.plates.length ? res.plates.map(function (p) { return num(p, 2); }).join(" + ") + " = " + num(res.per - (Math.abs(res.rem) > 0.01 ? res.rem / sides : 0), 2) + " " + uN() : "—") + "</b></div>";
  if (i >= 0) {
    var ws = []; A().ex[i].sets.forEach(function (s) { if (s.w > 0 && ws.indexOf(s.w) < 0) ws.push(s.w); });
    h += '<div class="chips" style="margin:0">' + ws.map(function (w) { return '<button class="chip" data-act="plW" data-w="' + w + '" aria-pressed="' + (Math.abs(w - ctx.w) < 0.01) + '">' + fw(w) + "</button>"; }).join("") + "</div>";
  }
  var inv0 = S.plates[unit], small = Object.keys(inv0).map(Number).filter(function (p) { return inv0[p]; }).sort(function (a, b) { return a - b; })[0] || (unit === "kg" ? 1.25 : 2.5), stp = small * sides;
  h += '<div class="pl-steps">' + [-2, -1, 1, 2].map(function (k) { return '<button class="btn" data-act="plStep" data-d="' + k * stp + '">' + (k > 0 ? "+" : "−") + num(Math.abs(k * stp), 2) + "</button>"; }).join("") + "</div>";
  if (i >= 0 && S.active) {
    var xs = A().ex[i].sets, same = plTargets(A().ex[i], ctx.w0);
    var nxt = xs.filter(function (s) { return !s.done; })[0];
    var tgt = same.length ? same : nxt ? [nxt] : [];
    if (tgt.length && !tgt.every(function (s) { return Math.abs(s.w - ctx.w) < 0.01; })) h += '<button class="btn primary block" data-act="plApply">' + (same.length ? "Поставить " + fw(ctx.w) + " вместо " + fw(ctx.w0) + " · " + same.length + " " + plural(same.length, "подход", "подхода", "подходов") : "Поставить " + fw(ctx.w) + " в следующий подход") + "</button>";
  }
  h += '<div class="grid2"><div class="field"><label for="plIn">Вес, ' + uN() + '</label><input id="plIn" inputmode="decimal" value="' + num(totalU, 2) + '"></div><div class="field"><label>&nbsp;</label><button class="btn" data-act="plGo">Посчитать</button></div></div>';
  h += '<div class="seg"><button data-act="plType" data-t="bar" aria-pressed="' + (ctx.type === "bar") + '">Штанга</button><button data-act="plType" data-t="plates" aria-pressed="' + (ctx.type === "plates") + '">Тренажёр (Hammer)</button></div>';
  if (ctx.type === "bar") {
    var bars = unit === "kg" ? [20, 15, 10] : [45, 35, 25, 15];
    h += '<div class="chips" style="margin:0">' + bars.map(function (b) { return '<button class="chip" data-act="plBase" data-b="' + fromU(b) + '" aria-pressed="' + (Math.abs(baseU - b) < 0.01) + '">Гриф ' + b + " " + uN() + "</button>"; }).join("") + "</div>";
  } else {
    h += '<div class="grid2"><div class="field"><label for="plBaseIn">Вес пустого тренажёра, ' + uN() + '</label><input id="plBaseIn" inputmode="decimal" value="' + num(baseU, 2) + '"></div><div class="field"><label>&nbsp;</label><button class="btn" data-act="plBaseGo">Применить</button></div></div><div class="row-between"><b style="font-size:15px">Мест для блинов</b><div class="seg" style="width:170px"><button data-act="plSides" data-v="2" aria-pressed="' + (sides === 2) + '">2 стороны</button><button data-act="plSides" data-v="1" aria-pressed="' + (sides === 1) + '">1</button></div></div><div class="note">' + (sides === 2 ? "Вес считается на обе стороны вместе: 280 = по 140 на сторону." : "Все блины на одну ось.") + "</div>";
  }
  var inv = S.plates[unit];
  h += '<div class="label">Блины в зале (тапни, чтобы убрать)</div><div class="plate-chips">' + Object.keys(inv).map(Number).sort(function (a, b) { return b - a; }).map(function (p) { return '<button data-act="plToggle" data-p="' + p + '" aria-pressed="' + !!inv[p] + '">' + num(p, 2) + "</button>"; }).join("") + "</div>";
  if (i >= 0) h += '<button class="btn block" data-act="plSave" data-i="' + i + '">Запомнить ' + (ctx.type === "bar" ? "гриф" : "тип") + " для упражнения</button>";
  h += "</div>";
  openSheet(h);
}

/* ============================== render ============================== */
function view() {
  if (U.tab === "train") return viewTrainStart();
  if (U.tab === "history") return viewHistory();
  if (U.tab === "progress") return viewProgress();
  if (U.tab === "food") return viewFood();
  return viewMore();
}
function tabbar() {
  var nav = $("nav"), T = [["train", "Тренировка", I.tTrain], ["history", "История", I.tHist], ["progress", "Прогресс", I.tProg], ["food", "Питание", I.tFood], ["more", "Ещё", I.tMore]];
  if (!nav.firstChild) nav.innerHTML = '<div class="tabs-fade" aria-hidden="true"></div><nav class="tabs" aria-label="Разделы"><i class="ind" aria-hidden="true"></i>' + T.map(function (t) { return '<button data-act="tab" data-t="' + t[0] + '">' + t[2] + "<span>" + t[1] + "</span>" + (t[0] === "train" ? '<b class="live" aria-hidden="true"></b>' : "") + "</button>"; }).join("") + "</nav>";
  var bar = nav.querySelector(".tabs"), bs = bar.querySelectorAll("button"), live = !!S.active && U.tab !== "train";
  T.forEach(function (t, k) {
    if (t[0] === U.tab) { bs[k].setAttribute("aria-current", "page"); bar.style.setProperty("--i", k); } else bs[k].removeAttribute("aria-current");
  });
  bar.classList.toggle("has-live", live);
  if (live) bs[0].setAttribute("aria-label", "Тренировка, идёт сейчас"); else bs[0].removeAttribute("aria-label");
}
// which screen is showing, so render() can tell a navigation from a plain refresh
var lastView = null;
var nutritionObserver = window.IntersectionObserver && new IntersectionObserver(function (entries) {
  var mini = document.querySelector(".mini-food");
  entries.forEach(function (entry) {
    if (mini && entry.target.isConnected) mini.classList.toggle("show", entry.boundingClientRect.bottom < 1);
  });
});
function viewKey() { var k = U.sub ? Object.keys(U.sub)[0] : ""; return { tab: U.tab, sub: k ? k + ":" + U.sub[k] : "", wo: U.tab === "train" && !!S.active }; }
// ambient colour follows the training day: A ember, B cobalt, C green
function tone() {
  var d = null;
  if (U.tab === "train") d = S.active ? S.active.day : (U.pick || nextDayId());
  else if (U.tab === "history" && U.sub && U.sub.hist) { var w = S.workouts.filter(function (z) { return z.id === U.sub.hist; })[0]; d = w ? w.day : null; }
  var k = -1; S.days.forEach(function (x, n) { if (x.id === d) k = n; });
  return k < 0 ? "A" : "ABC"[k % 3];
}
function render(keepScroll) {
  cancelDish();
  var y = window.scrollY, app = $("app");
  var oldMap = app.querySelector(".map-list");
  var oldMapPos = oldMap && [oldMap.scrollTop, oldMap.scrollLeft];
  if (sessionObserver) sessionObserver.disconnect();
  if (nutritionObserver) nutritionObserver.disconnect();
  var isWo = U.tab === "train" && S.active;
  var vk = viewKey(), enter = "";
  if (!lastView) enter = "tab";
  else if (vk.sub && (vk.sub !== lastView.sub || vk.tab !== lastView.tab)) enter = "push";
  else if (vk.tab !== lastView.tab) enter = "tab";
  else if (vk.wo !== lastView.wo) enter = vk.wo ? "push" : "pop";
  else if (!vk.sub && lastView.sub) enter = "pop";
  lastView = vk;
  app.className = enter ? "enter enter-" + enter : "";
  app.innerHTML = isWo ? viewActive() : '<div class="wrap">' + view() + "</div>";
  if ($("foodList")) bindDishList($("foodList"));
  var units = app.querySelector(".food-units");
  if (nutritionObserver && units) nutritionObserver.observe(units);
  tabbar();
  renderTimer();
  document.body.dataset.tone = tone();
  U.tick = null; U.just = null;
  if (keepScroll !== false) window.scrollTo(0, y);
  var map = app.querySelector(".map-list");
  if (oldMap && map) { map.scrollTop = oldMapPos[0]; map.scrollLeft = oldMapPos[1]; }
  if (isWo && sessionObserver) {
    sessionObserver.observe(app.querySelector(".wo-head"));
    sessionObserver.observe(app.querySelector(".wo-stream"));
  }
  if (isWo || oldMap) sizeSession();
  app.querySelectorAll('.day-picker [aria-pressed="true"], .chart-filters .chip[aria-pressed="true"]').forEach(function (el) {
    var list = el.parentElement;
    if (list.scrollWidth > list.clientWidth) list.scrollLeft = el.getBoundingClientRect().left - list.getBoundingClientRect().left + list.scrollLeft - (list.clientWidth - el.offsetWidth) / 2;
  });
}
// reordering: rows glide from where they were to where they are now
function flip(sel, fn) {
  var pos = {}, q = function (f) { var els = document.querySelectorAll(sel); for (var k = 0; k < els.length; k++) f(els[k]); };
  q(function (el) { pos[el.dataset.key] = el.getBoundingClientRect().top; });
  fn();
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  q(function (el) {
    var b = pos[el.dataset.key]; if (b == null) return;
    var d = b - el.getBoundingClientRect().top; if (Math.abs(d) < 1) return;
    el.style.transition = "none"; el.style.transform = "translateY(" + d + "px)"; el.style.position = "relative"; el.style.zIndex = d < 0 ? "2" : "1";
    void el.offsetHeight;
    el.style.transition = "transform .5s cubic-bezier(.3,1.2,.4,1)"; el.style.transform = "";
    setTimeout(function () { el.style.transition = ""; el.style.position = ""; el.style.zIndex = ""; }, 540);
  });
}

/* ============================== actions ============================== */
function setOf(el) { return A().ex[+el.dataset.i].sets[+el.dataset.j]; }
var ACT = {
  appearance: function (el) { window.setSilaAppearance(el.dataset.mode); render(); },
  tab: function (el) { U.scroll[U.tab] = window.scrollY; U.tab = el.dataset.t; U.sub = null; U.confirm = null; S.uiTab = U.tab; render(false); window.scrollTo(0, U.scroll[U.tab] || 0); persist(); },
  back: function () { U.sub = null; U.confirm = null; render(false); window.scrollTo(0, U.scroll["sub" + U.tab] || 0); },
  pickDay: function (el) { U.pick = el.dataset.d; render(); },
  start: function (el) { U.pick = null; startWorkout(el.dataset.d || null); },
  woMenu: function () {
    openSheet('<h2>Тренировка</h2><div class="stack"><button class="btn block" data-act="addEx">+ Добавить упражнение</button><button class="btn danger block" data-act="woCancel">' + (U.confirm === "wo" ? "Точно отменить? Подходы не сохранятся" : (A().editOf ? "Отменить правку" : "Отменить тренировку")) + "</button></div>");
  },
  woCancel: function () { if (U.confirm !== "wo") { U.confirm = "wo"; ACT.woMenu(); return; } U.confirm = null; S.active = null; clearRest(); closeSheet(); persist(); render(false); },
  finish: function () { finishSheet(); },
  finishSave: function (el) {
    var a = A(), ch = U.finishCh || [], nApplied = 0;
    if (!a || !$("sheet").classList.contains("open")) return;
    ch.forEach(function (c, k) { var sw = $("pc" + k); c.on = !!sw && sw.getAttribute("aria-checked") === "true"; });
    if (ch.length) nApplied = applyProgram(a, ch);
    var w = saveWorkout(); closeSheet(); U.finishCh = null;
    if (w && el.dataset.copy) copyText(workoutText(w)); else if (w) toast(nApplied ? "Сохранено, программа обновлена" : "Тренировка сохранена");
    if (w) { U.historyDay = null; U.monthOnly = false; U.month = w.d.slice(0, 7); U.tab = "history"; U.sub = { hist: w.id, fresh: true, copied: !!el.dataset.copy, prog: nApplied }; } else U.tab = "train";
    render(false); window.scrollTo(0, 0);
  },
  closeSheet: function () { closeSheet(); },
  addEx: function () {
    pickExSheet(function (id) { A().ex.push(buildEx(adhocItem(id), A().day)); persist(); render(); setTimeout(function () { window.scrollTo(0, document.body.scrollHeight); }, 30); }, "Добавить упражнение");
  },
  exPicked: function (el) { var cb = U.sheetCtx && U.sheetCtx.cb; closeSheet(); if (cb) cb(el.dataset.id); },
  exMenu: function (el) {
    var i = +el.dataset.i, x = A().ex[i];
    U.sheetCtx = { i: i };
    openSheet("<h2>" + esc(EX(x.e).name) + '</h2><div class="stack"><button class="btn block" data-act="plates" data-i="' + i + '">' + I.plate + ' Калькулятор блинов</button><button class="btn block" data-act="exSwap" data-i="' + i + '">Заменить упражнение</button><button class="btn block" data-act="exMove" data-i="' + i + '" data-m="-1">↑ Выше</button><button class="btn block" data-act="exMove" data-i="' + i + '" data-m="1">↓ Ниже</button><button class="btn block" data-act="exEdit" data-id="' + x.e + '">Настройки упражнения</button><button class="btn block" data-act="exOpen" data-id="' + x.e + '">История и калькулятор</button><button class="btn danger block" data-act="exRemove" data-i="' + i + '">Убрать из тренировки</button></div>');
  },
  exSwap: function (el) {
    var i = +el.dataset.i;
    pickExSheet(function (id) { var old = A().ex[i], it = clone(old.it); it.ex = id; delete it.startW; var nx = buildEx(it, A().day); nx.fromT = old.fromT; nx.swapFrom = old.swapFrom || (old.fromT ? old.e : null); A().ex[i] = nx; persist(); render(); }, "Заменить на");
  },
  exMove: function (el) { var i = +el.dataset.i, m = +el.dataset.m, a = A().ex, j = i + m; if (j < 0 || j >= a.length) return; var t = a[i]; a[i] = a[j]; a[j] = t; a[j].moved = true; closeSheet(); persist(); flip(".ex-card", function () { render(); }); },
  exRemove: function (el) { A().ex.splice(+el.dataset.i, 1); closeSheet(); persist(); render(); },
  rmEdit: function (el) { U.rmEdit = +el.dataset.i; render(); var inp = $("rmIn"); if (inp) { inp.focus(); inp.select(); } },
  rmCancel: function () { U.rmEdit = null; render(); },
  rmApply: function (el) { var v = parseNum(val("rmIn")); if (!(v > 0)) { toast("Впиши 1ПМ больше нуля"); return; } setRM(+el.dataset.i, fromU(v)); U.rmEdit = null; persist(); render(); },
  gcfg: function (el) {
    var x = A().ex[+el.dataset.i], c = x.cfg, f = el.dataset.f;
    c[f] = f === "ext" ? el.dataset.v === "1" : +el.dataset.v;
    if (f === "lv") x.sets.forEach(function (z) { if (!z.done && z.k !== 1) z.w = gripLb(c.lv); });
    persist(); render();
  },
  rmStep: function (el) {
    var i = +el.dataset.i, x = A().ex[i], cur = x.rm || (exRM(x) || {}).v;
    if (!(cur > 0)) return;
    scaleRM(i, fromU(Math.round((toU(cur) + (S.unit === "kg" ? 0.5 : 1) * +el.dataset.d) * 10) / 10));
    U.tick = { k: "rm" + i, d: +el.dataset.d };
    persist(); render();
  },
  rmReset: function (el) { resetPlan(+el.dataset.i); persist(); render(); },
  rpe: function (el) { rpeSheet(+el.dataset.i, +el.dataset.j, false); },
  rpePick: function (el) {
    var c = U.sheetCtx, s = A().ex[c.i].sets[c.j];
    s.rpe = el.dataset.v === "" ? null : +el.dataset.v;
    closeSheet();
    if (c.after) markDone(c.i, c.j); else { if (s.done && s.k !== 1 && s.w > 0) { var pr = allTimeBest(A().ex[c.i].e, A().editOf); s.pr = pr > 0 && e1(s.w, s.r, s.rpe == null ? 10 : s.rpe) > pr + 0.05; } if (s.done && s.k === 2) backAdjust(c.i); if (s.done && s.k !== 1) bodyRetarget(A().ex[c.i]); persist(); render(); }
  },
  done: function (el) {
    var i = +el.dataset.i, j = +el.dataset.j, s = setOf(el);
    unlockAudio();
    if (s.done) { s.done = false; s.pr = false; persist(); render(); return; }
    if (EX(A().ex[i].e).kind === "body" && !(s.w > 0)) { toast("Впиши вес тела в карточке"); return; }
    if (s.w == null || s.w < 0) { toast("Впиши вес. Для упражнения без веса укажи 0"); return; }
    if (s.r == null || s.r === "") s.r = s.tr || null;
    if (!(s.r > 0)) { toast("Впиши повторы"); return; }
    if (S.set.askRpe && s.k !== 1 && s.rpe == null) { rpeSheet(i, j, true); return; }
    markDone(i, j);
  },
  setMenu: function (el) {
    var i = +el.dataset.i, j = +el.dataset.j, s = setOf(el);
    U.sheetCtx = { i: i, j: j };
    openSheet('<h2>Подход</h2><div class="stack"><div class="seg"><button data-act="setKind" data-k="1" aria-pressed="' + (s.k === 1) + '">Разминка</button><button data-act="setKind" data-k="0" aria-pressed="' + (s.k === 0) + '">Рабочий</button><button data-act="setKind" data-k="2" aria-pressed="' + (s.k === 2) + '">Топ-сет</button></div><button class="btn danger block" data-act="setDel">Удалить подход</button></div>');
  },
  setKind: function (el) { var c = U.sheetCtx, s = A().ex[c.i].sets[c.j]; s.k = +el.dataset.k; closeSheet(); persist(); render(); },
  setDel: function () { var c = U.sheetCtx; A().ex[c.i].sets.splice(c.j, 1); closeSheet(); persist(); render(); },
  addSet: function (el) {
    var x = A().ex[+el.dataset.i], last = null;
    x.sets.forEach(function (s) { if (s.k !== 1) last = s; });
    x.sets.push(last ? { k: 0, w: last.w, tr: last.tr, lo: last.lo, hi: last.hi, trpe: last.trpe, r: null, rpe: null, done: false } : { k: 0, w: null, tr: x.it.lo, trpe: x.it.rpeHi, r: null, rpe: null, done: false });
    persist(); render();
  },
  addWarm: function (el) {
    var x = A().ex[+el.dataset.i], n = 0; x.sets.forEach(function (s) { if (s.k === 1) n++; });
    var fwk = null; x.sets.forEach(function (s) { if (s.k !== 1 && fwk == null) fwk = s.w; });
    var bodyW = EX(x.e).kind === "body";
    x.sets.splice(n, 0, { k: 1, w: bodyW ? (x.bw > 0 ? Math.min(x.bw, fwk || x.bw) : null) : fwk ? rnd(fwk * 0.6, EX(x.e)) : null, tr: bodyW ? 3 : 8, r: null, rpe: null, done: false });
    persist(); render();
  },
  noteToggle: function (el) { var x = A().ex[+el.dataset.i]; x.showNote = !x.showNote; render(); },
  bwMode: function (el) { bodyMode(A().ex[+el.dataset.i], el.dataset.v === "1"); persist(); render(); },
  hintApply: function (el) { var z = setOf(el); z.w = +el.dataset.w; z.manW = false; if (z.tr0 != null) z.tr = z.tr0; persist(); render(); },
  restSheet: function (el) { restSheet(+el.dataset.i); },
  restPick: function (el) {
    var c = U.sheetCtx, v = el.dataset.v === "custom" ? (nval("restMin") || 0) * 60 + (nval("restSec") || 0) : +el.dataset.v;
    if (!(v > 0)) { toast("Время больше нуля"); return; }
    if (c.i >= 0) {
      var x = A().ex[c.i]; x.it.rest = v;
      var sv = $("restSave");
      if (!sv || sv.getAttribute("aria-checked") === "true") { var d = dayOf(A().day); if (d) d.items.forEach(function (it) { if (it.ex === x.e) it.rest = v; }); }
    } else if (c.i === -1) { if (S.timer) { S.timer.end = Date.now() + v * 1000; S.timer.dur = v; S.timer.fired = false; bridge("notify", { at: S.timer.end, title: "Отдых окончен", body: S.timer.label }); } }
    else if (c.i === -3) S.set.warmRest = v; else S.set.rest = v;
    closeSheet(); persist(); render();
  },
  restNow: function (el) { var x = A().ex[+el.dataset.i]; closeSheet(); startRest(x.it.rest || S.set.rest, EX(x.e).name); persist(); },
  restAdj: function (el) { adjustRest(+el.dataset.d); },
  restClear: function () { clearRest(); persist(); },
  flip: function (el) { el.setAttribute("aria-checked", el.getAttribute("aria-checked") !== "true"); },
  toggleSet: function (el) { S.set[el.dataset.k] = !S.set[el.dataset.k]; persist(); render(); },
  unit: function (el) { S.unit = el.dataset.u; persist(); render(); },
  formulaSheet: function () { formulaSheet(); },
  formulaPick: function (el) { S.formula = el.dataset.f; closeSheet(); persist(); render(); },
  /* history */
  openDate: function (el) {
    U.historyDay = el.dataset.d; U.month = U.historyDay.slice(0, 7); U.monthOnly = false;
    U.scroll.history = 0;
    ACT.tab({ dataset: { t: "history" } });
  },
  monthShift: function (el) {
    var d = dateOf((U.month || today().slice(0, 7)) + "-01");
    d.setMonth(d.getMonth() + +el.dataset.n);
    U.month = isoOf(d).slice(0, 7);
    U.historyDay = null; U.monthOnly = true;
    render(false); window.scrollTo(0, 0);
  },
  monthOnly: function () { U.historyDay = null; U.monthOnly = !U.monthOnly; render(false); window.scrollTo(0, 0); },
  calendarDay: function (el) {
    U.historyDay = U.historyDay === el.dataset.d ? null : el.dataset.d;
    U.monthOnly = !U.historyDay;
    render(false); window.scrollTo(0, 0);
  },
  allDates: function () { U.monthOnly = false; U.historyDay = null; U.month = null; render(false); window.scrollTo(0, 0); },
  histOpen: function (el) { U.scroll["subhistory"] = window.scrollY; U.sub = { hist: el.dataset.id }; render(false); window.scrollTo(0, 0); },
  histCopy: function (el) { var w = S.workouts.filter(function (z) { return z.id === el.dataset.id; })[0]; if (w) copyText(workoutText(w)); },
  histEdit: function (el) {
    if (S.active) { toast("Сначала заверши текущую тренировку"); return; }
    var w = S.workouts.filter(function (z) { return z.id === el.dataset.id; })[0]; if (!w) return;
    var day = dayOf(w.day);
    S.active = { id: w.id, editOf: w.id, d: w.d, day: w.day, t0: w.t0 || Date.now(), t1: w.t1, ex: w.ex.map(function (e) {
      var it = null; if (day) day.items.forEach(function (x) { if (x.ex === e.e && !it) it = clone(x); });
      it = it || adhocItem(e.e);
      return { e: e.e, it: it, note: e.n || "", rm: null, rec: null, prev: null, bw: e.bw || null, bwSrc: e.bw ? "wo" : null, bwD: w.d, asst: e.bw > 0 && e.s.some(function (s) { return s[3] !== 1 && s[0] < e.bw - 0.05; }), cfg: e.cfg ? clone(e.cfg) : (EX(e.e).kind === "grip" ? cfgFromW(e.s[e.s.length - 1][0]) : undefined), sets: e.s.map(function (s) { return { k: s[3], w: s[0], r: s[1], rpe: s[2], tr: s[1], trpe: it.rpeHi, done: true }; }) };
    }) };
    if (w.cardio) S.active.cardio = clone(w.cardio);
    U.tab = "train"; U.sub = null; persist(); render(false); window.scrollTo(0, 0);
  },
  histDel: function (el) {
    var id = el.dataset.id;
    if (U.confirm !== "del" + id) { U.confirm = "del" + id; render(); return; }
    S.workouts = S.workouts.filter(function (z) { return z.id !== id; }); U.confirm = null; U.sub = null; persist(); render(false); toast("Тренировка удалена");
  },
  /* progress */
  exOpen: function (el) { closeSheet(); U.scroll["subprogress"] = window.scrollY; U.tab = "progress"; U.sub = { ex: el.dataset.id }; U.calcEdit = null; U.calcRmEdit = null; delete U.calcRm[el.dataset.id]; render(false); window.scrollTo(0, 0); },
  period: function (el) { U.span = +el.dataset.days; render(); },
  metric: function (el) { U.metric = el.dataset.key; render(); },
  chartsOpen: function () { U.scroll["subprogress"] = window.scrollY; U.sub = { charts: 1 }; render(false); window.scrollTo(0, 0); },
  chM: function (el) { U.ch.m = el.dataset.v; render(); },
  chRg: function (el) { U.ch.rg = el.dataset.v; render(); },
  bodyOpen: function () { U.scroll["subprogress"] = window.scrollY; U.sub = { body: 1 }; render(false); window.scrollTo(0, 0); },
  calcRow: function (el) {
    var id = el.dataset.id, r = +el.dataset.r;
    if (U.calcEdit && U.calcEdit.id === id && U.calcEdit.r === r) U.calcEdit = null;
    else { U.calcEdit = { id: id, r: r }; var a0 = U.calc[id]; U.calcRpe = a0 && a0.r === r ? a0.rpe : 10; }
    render(); var inp = $("calcIn"); if (inp) { inp.focus(); inp.select(); }
  },
  calcRpe: function (el) { U.calcRpe = +el.dataset.v; var bs = el.parentNode.querySelectorAll("button"); for (var k = 0; k < bs.length; k++) bs[k].setAttribute("aria-pressed", bs[k] === el); },
  calcCancel: function () { U.calcEdit = null; render(); },
  calcStep: function (el) {
    var id = el.dataset.id, c = calcCtx(id), d = +el.dataset.d; if (!(c.v > 0)) return;
    var v = fromU(Math.round((toU(c.v) + (S.unit === "kg" ? 0.5 : 1) * d) * 10) / 10); if (!(v > 0)) return;
    if (Math.abs(v - c.auto) < 0.01) delete U.calcRm[id]; else U.calcRm[id] = v;
    U.tick = { k: "calc", d: d }; render();
  },
  calcReset: function (el) { var id = el.dataset.id, c = calcCtx(id); delete U.calcRm[id]; U.tick = { k: "calc", d: c.man > 0 ? -1 : 1 }; render(); },
  calcRmEdit: function (el) { U.calcRmEdit = el.dataset.id; U.calcEdit = null; render(); var inp = $("calcRmIn"); if (inp) { inp.focus(); inp.select(); } },
  calcRmCancel: function () { U.calcRmEdit = null; render(); },
  calcRmApply: function (el) {
    var id = el.dataset.id, v = parseNum(val("calcRmIn")); if (!(v > 0)) { toast("Впиши 1ПМ больше нуля"); return; }
    var c = calcCtx(id), lb = fromU(v);
    if (c.auto != null && Math.abs(lb - c.auto) < 0.01) delete U.calcRm[id]; else U.calcRm[id] = lb;
    U.calcRmEdit = null; U.tick = { k: "calc", d: lb >= (c.v || 0) ? 1 : -1 }; render();
  },
  calcToWo: function (el) {
    var id = el.dataset.id, c = calcCtx(id); if (c.ai < 0 || !(c.v > 0)) return;
    var x = A().ex[c.ai], ex = EX(id), first = function () { var w = null; x.sets.forEach(function (z) { if (w == null && !z.done && z.k !== 1) w = z.w; }); return w; };
    var w0 = first(), was = c.live;
    if (!scaleRM(c.ai, c.v)) return;
    var w1 = first();
    delete U.calcRm[id]; delete U.calc[id]; U.calcEdit = null;
    U.tab = "train"; U.sub = null; S.uiTab = "train"; persist(); render(false);
    showExercise(c.ai, false);
    toast("1ПМ " + fw(was) + " → " + fwu(c.v) + (w0 != null && w1 != null && Math.abs(w1 - w0) > 0.01 ? " · подходы " + fw(w0) + " → " + fwu(w1) : " · веса те же: шаг " + fw(stepLb(ex)) + " " + uN()));
  },
  calcApply: function (el) { var v = parseNum(val("calcIn")); if (!(v > 0)) { toast("Впиши вес"); return; } U.calc[el.dataset.id] = { w: fromU(v), r: U.calcEdit.r, rpe: U.calcRpe }; delete U.calcRm[el.dataset.id]; U.calcEdit = null; U.tick = { k: "calc", d: 1 }; render(); },
  rmoSet: function (el) { var e = EX(el.dataset.id); e.rmo = { v: +el.dataset.v, d: today(), t: Date.now() }; persist(); render(); toast("Следующая тренировка посчитается от " + fwu(e.rmo.v)); },
  rmoClear: function (el) { delete EX(el.dataset.id).rmo; persist(); render(); },
  bodyAdd: function () { bodySheet(null); },
  bodyEdit: function (el) { bodySheet(el.dataset.d); },
  bodySave: function () {
    var d = val("bdD") || today(), kg = nval("bdKg"), fat = nval("bdFat"), wa = nval("bdW");
    if (!(kg > 0) && !(wa > 0)) { toast("Впиши вес или талию"); return; }
    var old = U.sheetCtx.bodyD;
    S.body = S.body.filter(function (b) { return b.d !== old && b.d !== d; });
    var b = { d: d }; if (kg > 0) b.kg = kg; if (fat > 0) b.fat = fat; if (wa > 0) b.waist = wa;
    S.body.push(b); closeSheet(); persist(); render();
  },
  bodyDel: function () { var d = U.sheetCtx.bodyD; if (U.confirm !== "body" + d) { U.confirm = "body" + d; bodySheet(d); return; } S.body = S.body.filter(function (b) { return b.d !== d; }); U.confirm = null; closeSheet(); persist(); render(); },
  cardioToggle: function () { U.cardioOpen = !U.cardioOpen; render(); },
  jumpEx: function (el) { showExercise(+el.dataset.i, true); },
  /* food */
  sumTop: function () {
    window.scrollTo({top:0,behavior:matchMedia("(prefers-reduced-motion: no-preference)").matches ? "smooth" : "instant"});
  },
  foodMode: function (el) {
    U.selectedFood = el.dataset.mode === "selected";
    U.foodQ = "";
    render();
  },
  foodSort: function () { U.foodSort = !U.foodSort; render(); },
  foodMv: function (el) {
    var a = S.food.items, i = +el.dataset.i, m = el.dataset.m, j = m === "top" ? 0 : i + +m;
    if (j < 0 || j >= a.length || j === i) return;
    var it = a.splice(i, 1)[0]; a.splice(j, 0, it);
    persist(); flip(".food-row.sort", function () { $("foodList").innerHTML = foodListHtml(); });
  },
  por: function (el) { var id = el.dataset.id, p = S.food.day.por, v = Math.max(0, (+(p[id] || 0)) + +el.dataset.d); if (v) p[id] = v; else delete p[id]; if (!S.food.day.d) S.food.day.d = today(); persist(); render(); },
  foodEdit: function (el) { foodSheet(el.dataset.id); },
  foodNew: function () { foodSheet(null); },
  foodSave: function () {
    var name = val("fdName").trim(); if (!name) { $("fdErr").textContent = "Впиши название"; return; }
    var o = { name: name, kcal: nval("fdK") || 0, p: nval("fdP") || 0, f: nval("fdF") || 0, c: nval("fdC") || 0, fib: nval("fdFib") || 0 };
    var id = U.sheetCtx.foodId;
    if (id) Object.assign(S.food.items.filter(function (x) { return x.id === id; })[0], o);
    else { o.id = uid("f"); S.food.items.push(o); U.selectedFood = false; U.foodQ = name; }
    closeSheet(); persist(); render();
  },
  foodDel: function () { var id = U.sheetCtx.foodId; if (U.confirm !== "food" + id) { U.confirm = "food" + id; foodSheet(id); return; } S.food.items = S.food.items.filter(function (x) { return x.id !== id; }); delete S.food.day.por[id]; U.confirm = null; closeSheet(); persist(); render(); },
  goals: function () { goalsSheet(); },
  goalsSave: function () { S.food.goals = { kcal: nval("gK") || 0, p: nval("gP") || 0, f: nval("gF") || 0, c: nval("gC") || 0, fib: nval("gFib") || 0 }; if (val("gCut")) S.nutr.cutStart = val("gCut"); if (nval("gMaint") > 0) S.nutr.maint = nval("gMaint"); closeSheet(); persist(); render(); },
  kcalAdj: function (el) { S.food.goals.kcal = Math.max(800, S.food.goals.kcal + +el.dataset.v); persist(); render(); toast("Цель: " + S.food.goals.kcal + " ккал"); },
  brkStart: function () { S.nutr.brk = { from: today(), to: addDays(today(), 13), prevKcal: S.food.goals.kcal }; S.food.goals.kcal = S.nutr.maint; persist(); render(); toast("Пауза до " + dShort(S.nutr.brk.to)); },
  brkEnd: function () { var B = S.nutr.brk; if (!B) return; S.food.goals.kcal = B.prevKcal; S.nutr.breaks.push({ from: B.from, to: today() }); S.nutr.brk = null; persist(); render(); },
  bodyQuick: function () { bodySheet(null); },
  saveDay: function () { saveDaySheet(); },
  saveDayGo: function (el) {
    var d = val("sdDate"), t = foodTotals(S.food.day.por);
    if (!d) { toast("Укажи дату"); return; }
    if (S.food.log.some(function (x) { return x.d === d; })) {
      var allow = $("allowReplace");
      if (!allow || allow.dataset.date !== d) { dayWarning(); allow = $("allowReplace"); }
      if (!allow.checked) { toast("Подтверди замену записи за " + dShort(d)); allow.focus(); return; }
    }
    S.food.log = S.food.log.filter(function (x) { return x.d !== d; });
    S.food.log.push({ d: d, kcal: Math.round(t.kcal), p: Math.round(t.p * 10) / 10, f: Math.round(t.f * 10) / 10, c: Math.round(t.c * 10) / 10, fib: Math.round(t.fib * 10) / 10 });
    if (el.dataset.reset) { S.food.day = { d: null, por: {} }; U.selectedFood = false; U.foodQ = ""; }
    else S.food.day.d = d;
    closeSheet(); persist(); render(); toast("День " + dShort(d) + " сохранён");
  },
  newDay: function () { ACT.resetPor(); },
  resetPor: function () {
    openSheet('<h2>Сбросить порции?</h2><div class="stack"><div class="note">Несохранённые порции исчезнут. Записи в журнале останутся.</div><button class="btn primary" data-act="saveDay">Сначала сохранить</button><button class="btn danger" data-act="clearPortions">Сбросить без сохранения</button><button class="btn" data-act="closeSheet">Отмена</button></div>');
  },
  clearPortions: function () {
    S.food.day = { d: null, por: {} }; U.selectedFood = false; U.foodQ = "";
    closeSheet(); persist(); render();
  },
  foodLog: function () { U.scroll["subfood"] = window.scrollY; U.sub = { log: 1 }; render(false); window.scrollTo(0, 0); },
  logDel: function (el) { var d = el.dataset.d; if (U.confirm !== "log" + d) { U.confirm = "log" + d; render(); return; } S.food.log = S.food.log.filter(function (x) { return x.d !== d; }); U.confirm = null; persist(); render(); },
  /* more */
  programOpen: function () { U.sub = { program: 1 }; render(false); window.scrollTo(0, 0); },
  exListOpen: function () { U.sub = { exlist: 1 }; render(false); window.scrollTo(0, 0); },
  dayRename: function (el) { var d = dayOf(el.dataset.d); U.sheetCtx = { d: d.id }; openSheet('<h2>Название дня ' + d.id + '</h2><div class="stack">' + fld("dayName", "Название", d.name, "text") + '<button class="btn primary block" data-act="dayRenameGo">Сохранить</button></div>'); },
  dayRenameGo: function () { var n = val("dayName").trim(); if (n) dayOf(U.sheetCtx.d).name = n; closeSheet(); persist(); render(); },
  itemEdit: function (el) { itemSheet(el.dataset.d, +el.dataset.i); },
  itemAdd: function (el) { itemSheet(el.dataset.d, null); },
  itemSave: function () {
    var c = U.sheetCtx, d = dayOf(c.d), isNew = c.i == null, it = isNew ? {} : d.items[c.i];
    var n = function (id, def) { var v = nval(id); return isFinite(v) ? v : def; };
    it.ex = val("itEx");
    it.sets = Math.max(1, Math.round(n("itSets", 3))); it.lo = Math.max(1, Math.round(n("itLo", 8))); it.hi = Math.max(it.lo, Math.round(n("itHi", it.lo)));
    it.rpeLo = n("itRl", 8); it.rpeHi = Math.max(it.rpeLo, n("itRh", it.rpeLo)); it.rest = Math.max(10, Math.round(n("itRest", S.set.rest)));
    var wv = nval("itWarm"); if (isFinite(wv)) it.warm = Math.max(0, Math.round(wv)); else delete it.warm;
    var sc = val("itScheme");
    if (sc === "topback") {
      it.scheme = "topback";
      it.top = it.top || { lo: 3, hi: 5, rpeLo: 8, rpeHi: 8.5, rest: 180 };
      if ($("tLo")) { it.top.lo = n("tLo", 3); it.top.hi = n("tHi", 5); it.top.rpeLo = n("tRl", 8); it.top.rpeHi = n("tRh", 8.5); var tsw = nval("tStart"); if (tsw > 0) it.top.startW = tsw; else delete it.top.startW; it.top.rest = n("tRest", 180); it.backPct = n("tPct", 90) / 100; }
      it.backPct = it.backPct || 0.9;
    } else { delete it.scheme; delete it.top; delete it.backPct; var sw0 = nval("itStart"); if (sw0 > 0) it.startW = sw0; else delete it.startW; }
    var g = val("itGroup"); if (g) it.group = g; else delete it.group;
    it.last10 = $("itL10").getAttribute("aria-checked") === "true"; if (!it.last10) delete it.last10;
    it.optional = $("itOpt").getAttribute("aria-checked") === "true"; if (!it.optional) delete it.optional;
    if (isNew) d.items.push(it);
    closeSheet(); persist(); render();
  },
  itemMv: function (el) { var d = dayOf(el.dataset.d), i = +el.dataset.i, j = i + +el.dataset.m; if (j < 0 || j >= d.items.length) return; var t = d.items[i]; d.items[i] = d.items[j]; d.items[j] = t; persist(); render(); },
  itemSwap: function (el) { var d = dayOf(el.dataset.d), i = +el.dataset.i; pickExSheet(function (id) { d.items[i].ex = id; delete d.items[i].startW; persist(); render(); toast("Заменено в «" + d.name + "»"); }, "Заменить «" + EX(d.items[i].ex).name + "» на"); },
  itemMove: function (el) { var c = U.sheetCtx, d = dayOf(c.d), j = c.i + +el.dataset.m; if (j < 0 || j >= d.items.length) return; var t = d.items[c.i]; d.items[c.i] = d.items[j]; d.items[j] = t; closeSheet(); persist(); render(); },
  itemDel: function () { var c = U.sheetCtx; if (U.confirm !== "it" + c.d + c.i) { U.confirm = "it" + c.d + c.i; itemSheet(c.d, c.i); return; } dayOf(c.d).items.splice(c.i, 1); U.confirm = null; closeSheet(); persist(); render(); },
  exEdit: function (el) { U.sheetCtx = {}; exSheet(el.dataset.id); },
  exNew: function (el) { var then = el.dataset.then === "pick" ? U.sheetCtx && U.sheetCtx.cb : null; U.sheetCtx = { then: then }; exSheet(null); },
  exSave: function () {
    var name = val("exName").trim(); if (!name) { $("exErr").textContent = "Впиши название"; return; }
    var id = U.sheetCtx.exId, then = U.sheetCtx.then, e = id ? S.ex[id] : { id: uid("e"), mus: {} };
    e.name = name; e.kind = val("exKind"); e.stepLb = nval("exStepLb") >= 0 ? nval("exStepLb") : 5; e.stepKg = nval("exStepKg") >= 0 ? nval("exStepKg") : 2.5;
    e.iso = $("exIso").getAttribute("aria-checked") === "true"; e.elbow = $("exElbow").getAttribute("aria-checked") === "true";
    e.load = { type: val("exLoad"), base: nval("exBase") >= 0 ? nval("exBase") : 0 };
    if (e.load.type === "bar" && !e.load.base) e.load.base = 45;
    e.note = val("exNote").trim();
    var m = val("exMus"), sm = val("exSec"), mus = {};
    if (sm) mus[sm] = 0.5;
    if (m) mus[m] = 1;
    if (m || sm) e.mus = mus;
    var dS = nval("exDS"), dL = nval("exDL"), dH = nval("exDH"), dR = nval("exDR");
    if (dS > 0 && dL > 0) e.def = { sets: Math.round(dS), lo: Math.round(dL), hi: Math.max(Math.round(dL), Math.round(dH) || Math.round(dL)), rest: dR > 0 ? Math.round(dR) : 120 };
    S.ex[e.id] = e; closeSheet(); persist(); render();
    if (!id && then) then(e.id);
  },
  exDel: function () {
    var id = U.sheetCtx.exId;
    var used = S.workouts.some(function (w) { return w.ex.some(function (e) { return e.e === id; }); }) || S.days.some(function (d) { return d.items.some(function (it) { return it.ex === id; }); }) || (S.active && S.active.ex.some(function (x) { return x.e === id; }));
    if (used) { $("exErr").textContent = "Упражнение есть в истории или программе: удалить нельзя. Его можно переименовать."; return; }
    if (U.confirm !== "ex" + id) { U.confirm = "ex" + id; exSheet(id); return; }
    delete S.ex[id]; U.confirm = null; closeSheet(); persist(); render();
  },
  plates: function (el) { U.plateCtx = null; platesSheet(+el.dataset.i); },
  plW: function (el) { U.plateCtx.w = U.plateCtx.w0 = +el.dataset.w; platesSheet(U.plateCtx.i); },
  plStep: function (el) { var c = U.plateCtx, v = roundU(toU(c.w), 0) + +el.dataset.d; if (v <= 0) return; c.w = fromU(Math.round(v * 100) / 100); platesSheet(c.i); },
  plApply: function () {
    var c = U.plateCtx, x = A().ex[c.i], n = 0;
    var same = plTargets(x, c.w0);
    if (!same.length) { var nx = x.sets.filter(function (s) { return !s.done; })[0]; if (nx) same = [nx]; }
    same.forEach(function (s) { s.w = c.w; delete s.wx; s.manW = true; n++; });
    c.w0 = c.w; persist(); closeSheet(); render(); toast(fw(c.w) + " → " + n + " " + plural(n, "подход", "подхода", "подходов"));
  },
  plGo: function () { var v = parseNum(val("plIn")); if (v > 0) { U.plateCtx.w = fromU(v); platesSheet(U.plateCtx.i); } },
  plType: function (el) { var c = U.plateCtx; c.type = el.dataset.t; c.base = c.type === "bar" ? (S.unit === "kg" ? fromU(20) : 45) : 0; platesSheet(c.i); },
  plBase: function (el) { U.plateCtx.base = +el.dataset.b; platesSheet(U.plateCtx.i); },
  plBaseGo: function () { var v = parseNum(val("plBaseIn")); if (v >= 0) { U.plateCtx.base = fromU(v); platesSheet(U.plateCtx.i); } },
  plToggle: function (el) { var inv = S.plates[S.unit], p = el.dataset.p; inv[p] = !inv[p]; persist(); platesSheet(U.plateCtx.i); },
  plSave: function (el) { var x = A().ex[+el.dataset.i], e = EX(x.e); e.load = { type: U.plateCtx.type, base: Math.round(U.plateCtx.base * 1000) / 1000, sides: U.plateCtx.type === "bar" ? 2 : (U.plateCtx.sides || 2) }; persist(); toast("Запомнил для «" + e.name + "»"); render(); },
  plSides: function (el) { U.plateCtx.sides = +el.dataset.v; platesSheet(U.plateCtx.i); },
  importOpen: function () { U.imp = null; U.impTxt = ""; importSheet(); },
  importCheck: function () { U.impTxt = val("impTxt"); try { U.imp = parseImport(U.impTxt); importSheet(); } catch (e) { U.imp = null; importSheet(e.message); } },
  importBack: function () { U.imp = null; importSheet(); },
  importApply: function () { applyImport(U.imp); U.imp = null; U.impTxt = ""; closeSheet(); persist(); render(); toast("Программа обновлена"); },
  progCopy: function () { copyText(programExport()); },
  dlStart: function () { S.deload.active = { from: today(), to: addDays(today(), 6) }; S.deload.snooze = null; persist(); render(); toast("Разгрузка до " + dShort(S.deload.active.to)); },
  dlSnooze: function () { S.deload.snooze = addDays(today(), 7); persist(); render(); },
  dlEnd: function () { S.deload.last = today(); S.deload.active = null; persist(); render(); },
  dlEvery: function (el) { S.deload.every = +el.dataset.v; persist(); render(); },
  backup: function () { bridge("backup", {}); if (!window.SilaWeb) toast("Копия сохраняется…"); },
  web: function (el, ev) { if (window.SilaWeb) window.SilaWeb.act(el.dataset.w, el, ev); },
  copyAll: function () { copyText(JSON.stringify(S)); },
  restore: function () { openSheet('<h2>Восстановить из копии</h2><div class="stack"><div class="note">Вставь текст копии (JSON). Текущие данные заменятся.</div><div class="field"><textarea id="rsTxt" aria-label="Копия"></textarea></div><div class="note" id="rsErr" style="color:var(--accent)"></div><button class="btn primary block" data-act="restoreGo">' + (U.confirm === "rs" ? "Точно заменить все данные?" : "Восстановить") + "</button></div>"); },
  restoreGo: function () {
    var t = val("rsTxt"), o; try { o = JSON.parse(t); } catch (e) { $("rsErr").textContent = "Это не похоже на копию: текст не читается."; return; }
    if (!valid(o)) { $("rsErr").textContent = "В тексте нет данных приложения."; return; }
    if (U.confirm !== "rs") { U.confirm = "rs"; $("rsErr").textContent = ""; var b = document.querySelector('[data-act="restoreGo"]'); if (b) b.textContent = "Точно заменить все данные?"; return; }
    S = o; migrate(); U.confirm = null; closeSheet(); persist(); render(false); toast("Данные восстановлены");
  }
};

/* ============================== chart touch ============================== */
function lcShow(svg, clientX) {
  var pts; try { pts = JSON.parse(svg.getAttribute("data-pts")); } catch (e) { return; }
  if (!pts || !pts.length) return;
  var rc = svg.getBoundingClientRect(), W = +svg.dataset.w, L = +svg.dataset.l, R = +svg.dataset.r, T = +svg.dataset.t;
  var x = (clientX - rc.left) / rc.width * W, bi = 0;
  pts.forEach(function (p, i) { if (Math.abs(p[0] - x) < Math.abs(pts[bi][0] - x)) bi = i; });
  var p = pts[bi], g = svg.querySelector(".lc-tip"); if (!g) return;
  g.style.display = ""; var ll = svg.querySelector(".lc-last"); if (ll) ll.style.display = "none";
  var q = function (c) { return g.querySelector(c); };
  q(".lc-vl").setAttribute("x1", p[0]); q(".lc-vl").setAttribute("x2", p[0]);
  q(".lc-pt").setAttribute("cx", p[0]); q(".lc-pt").setAttribute("cy", p[1]);
  q(".lc-t1").textContent = p[2]; q(".lc-t2").textContent = p[3]; q(".lc-t3").textContent = p[4];
  var lines = p[4] ? 3 : 2, bw = 12, bh = lines === 3 ? 50 : 36;
  ["lc-t1", "lc-t2", "lc-t3"].forEach(function (c) { var t = q("." + c); try { bw = Math.max(bw, t.getComputedTextLength() + 16); } catch (e) {} });
  var bx = p[0] + 10; if (bx + bw > W - R) bx = p[0] - 10 - bw; if (bx < L) bx = Math.max(2, Math.min(W - R - bw, p[0] - bw / 2));
  var by = p[1] - bh - 10; if (by < T - 10) by = p[1] + 12;
  var b = q(".lc-bx"); b.setAttribute("x", bx); b.setAttribute("y", by); b.setAttribute("width", bw); b.setAttribute("height", bh);
  q(".lc-t1").setAttribute("x", bx + 8); q(".lc-t1").setAttribute("y", by + 14);
  q(".lc-t2").setAttribute("x", bx + 8); q(".lc-t2").setAttribute("y", by + 30);
  q(".lc-t3").setAttribute("x", bx + 8); q(".lc-t3").setAttribute("y", by + 44);
  document.querySelectorAll("svg.lc").forEach(function (o) { if (o !== svg) lcHide(o); });
}
function lcHide(svg) { var g = svg.querySelector(".lc-tip"); if (g) g.style.display = "none"; var ll = svg.querySelector(".lc-last"); if (ll) ll.style.display = ""; }
var lcDrag = null;
document.addEventListener("pointerdown", function (ev) {
  var svg = ev.target.closest ? ev.target.closest("svg.lc") : null;
  if (!svg) { document.querySelectorAll("svg.lc").forEach(lcHide); return; }
  lcDrag = svg; lcShow(svg, ev.clientX);
});
document.addEventListener("pointermove", function (ev) { if (lcDrag) lcShow(lcDrag, ev.clientX); });
["pointerup", "pointercancel"].forEach(function (n) { document.addEventListener(n, function () { lcDrag = null; }); });

/* ============================== events ============================== */
document.addEventListener("click", function (ev) {
  var el = ev.target.closest ? ev.target.closest("[data-act]") : null;
  if (!el) return;
  var f = ACT[el.dataset.act];
  if (f) { ev.preventDefault(); f(el, ev); }
});
document.addEventListener("touchstart", unlockAudio, { passive: true });
$("backdrop").addEventListener("click", function () { closeSheet(); });
document.addEventListener("input", function (ev) {
  var el = ev.target, k = el.dataset && el.dataset.in; if (!k) return;
  if (k === "w" || k === "r") {
    var s = setOf(el), v = parseNum(el.value);
    if (k === "w") {
      var xb = A().ex[+el.dataset.i];
      if (EX(xb.e).kind === "body") { if (!(xb.bw > 0)) { toast("Сначала впиши вес тела"); return; } s.w = xb.bw + (isFinite(v) ? (xb.asst ? -Math.abs(fromU(v)) : fromU(v)) : 0); }
      else s.w = isFinite(v) ? fromU(v) : null;
      delete s.wx; s.manW = true;
      var ii = +el.dataset.i, jj = +el.dataset.j, rh = repFollow(ii, jj), box = $("rh-" + ii + "-" + jj), ri = el.parentNode && el.parentNode.querySelector('input[data-in="r"]');
      if (box) box.innerHTML = repHintHtml(rh);
      if (ri) ri.placeholder = s.tr || "";
    } else s.r = isFinite(v) ? Math.round(v) : null;
    persist();
  } else if (k === "note") { A().ex[+el.dataset.i].note = el.value; persist(); }
  else if (k === "cardio") { var c = A().cardio = A().cardio || {}, kk = el.dataset.k; c[kk] = kk === "min" ? parseMin(el.value) : (isFinite(parseNum(el.value)) ? parseNum(el.value) : null); persist(); }
  else if (k === "por") {
    var v2 = parseNum(el.value), id = el.dataset.id, row = el.closest(".food-row");
    if (v2 > 0) S.food.day.por[id] = v2; else delete S.food.day.por[id];
    if (!S.food.day.d) S.food.day.d = today();
    persist();
    row.classList.toggle("on", v2 > 0);
    if (U.selectedFood) row.querySelector("small").textContent = dishLine(S.food.items.find(function (it) { return it.id === id; }), v2 > 0 ? v2 : 0);
    $("foodSum").firstChild.outerHTML = foodSumHtml();
    document.querySelector(".mini-food").innerHTML = miniFood();
  }
  else if (k === "foodQ") { U.foodQ = el.value; $("foodList").innerHTML = foodListHtml(); }
  else if (k === "exQ") { $("exPickList").innerHTML = exPickList(el.value); }
});
document.addEventListener("change", function (ev) {
  var el = ev.target, k = el.dataset && el.dataset.in;
  if (k === "chartEx") { U.ch.ex = el.value; render(); }
  if (k === "chartMus") { U.ch.mus = el.value; render(); }
  if (el.id === "sdDate") dayWarning();
  if (k === "por") {
    var n = S.food.day.por[el.dataset.id] || 0;
    el.value = num(n, 2);
    // Do not replace the focused list during a tap on another field or stepper.
    if (!n && U.selectedFood) setTimeout(function () {
      if (el.isConnected && !S.food.day.por[el.dataset.id]) {
        el.closest(".food-row").remove();
        if (!$("foodList").children.length) $("foodList").innerHTML = foodListHtml();
      }
    }, 180);
  }
  if (k === "bw") { bodySetWeight(+el.dataset.i, parseNum(el.value)); persist(); render(); }
  if (el.id === "itScheme") { var c = U.sheetCtx; itemSheet(c.d, c.i, el.value); }
});
document.addEventListener("keydown", function (ev) {
  if (ev.key !== "Enter") return;
  var id = ev.target && ev.target.id;
  if (id === "rmIn") { ev.preventDefault(); ACT.rmApply({ dataset: { i: U.rmEdit } }); }
  else if (id === "calcIn") { ev.preventDefault(); ACT.calcApply({ dataset: { id: U.calcEdit.id } }); }
  else if (id === "calcRmIn") { ev.preventDefault(); ACT.calcRmApply({ dataset: { id: U.calcRmEdit } }); }
  else if (id === "plIn") { ev.preventDefault(); ACT.plGo(); }
  else if (ev.target.dataset && (ev.target.dataset.in === "w" || ev.target.dataset.in === "r" || ev.target.dataset.in === "bw")) { ev.preventDefault(); ev.target.blur(); }
});
document.addEventListener("focusin", function (ev) { var el = ev.target; if (el && el.tagName === "INPUT" && el.dataset && (el.dataset.in === "w" || el.dataset.in === "r" || el.dataset.in === "bw" || el.dataset.in === "por")) { setTimeout(function () { try { el.select(); } catch (e) {} }, 0); } });
document.addEventListener("visibilitychange", function () { if (!document.hidden) { renderTimer(); } });

setInterval(function () {
  if (S.timer) renderTimer();
  var t = $("woTime"); if (t && S.active && !S.active.editOf) t.textContent = mmss((Date.now() - S.active.t0) / 1000);
}, 500);

(function () {
  if (!S.mig.pullupDayB || S.mig.pullupLive) return;
  S.mig.pullupLive = true;
  var a = S.active, dB = dayOf("B"), it = dB ? dB.items.filter(function (z) { return z.ex === "pullup"; })[0] : null;
  if (a && !a.editOf && a.day === "B" && it && !a.ex.some(function (x) { return x.e === "pullup"; })) {
    a.ex.forEach(function (x, i) { if (x.e === "pulldown" && x.fromT && !x.sets.some(function (s) { return s.done; })) { var nx = buildEx(it, "B"); nx.fromT = true; a.ex[i] = nx; } });
  }
  persist();
})();
window.__S = function () { return S; };
window.__ui = { openSheet: openSheet, closeSheet: closeSheet, toast: toast, render: render, valid: valid, today: today, dShort: dShort, version: VERSION, esc: esc,
  getS: function () { return S; }, setS: function (o) { S = o; migrate(); persist(); render(false); },
  parseImport: parseImport, applyImport: applyImport, persist: persist, ITEM_KEYS: ITEM_KEYS };
window.__U = U;
render(false);
})();
