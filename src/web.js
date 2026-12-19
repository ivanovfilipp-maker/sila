/* «Сила» — home-screen web app layer: storage, offline, push timer, automatic backups. */
(function () {
"use strict";
var KEY = "sila-app-v2", CFGK = "sila-web", DEF_SERVER = "__SERVER__";
var IS_TEST = !!window.__TEST__;
function dflt() { return { server: DEF_SERVER.indexOf("__") === 0 ? "" : DEF_SERVER, code: "", vapid: "", push: false, wake: true, fill: true, last: null, lastErr: null, lastExport: null, suspect: null, force: false, role: "", name: "", welcomed: false }; }
var cfg = dflt();
try { cfg = Object.assign(dflt(), JSON.parse(localStorage.getItem(CFGK) || "{}")); } catch (e) {}
function saveCfg() { var t = JSON.stringify(cfg); try { localStorage.setItem(CFGK, t); } catch (e) {} idbPut("cfg", t); }
function ui() { return window.__ui; }
function toast(t) { if (ui()) ui().toast(t); }
function rerender() { if (ui()) ui().render(); }
function esc(t) { return String(t == null ? "" : t).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
function standalone() { return !!(window.navigator.standalone || (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches)); }
function ago(ts) {
  if (!ts) return "никогда";
  var m = Math.round((Date.now() - ts) / 60000);
  if (m < 1) return "только что"; if (m < 60) return m + " мин назад";
  var h = Math.round(m / 60); if (h < 24) return h + " ч назад";
  var d = Math.round(h / 24); return d + " дн. назад";
}
function hm(ts) { var d = new Date(ts); return d.toLocaleDateString("ru-RU", { day: "numeric", month: "short" }) + ", " + d.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" }); }
function plural(n, a, b, c) { var m = n % 10, h = n % 100; return m === 1 && h !== 11 ? a : m >= 2 && m <= 4 && (h < 10 || h >= 20) ? b : c; }

/* ---------- IndexedDB mirror (second copy on the phone, also read by the service worker) ---------- */
var dbp = null;
function db() {
  if (!dbp) dbp = new Promise(function (res, rej) {
    if (!window.indexedDB) return rej(new Error("no idb"));
    var r = indexedDB.open("sila", 1);
    r.onupgradeneeded = function () { r.result.createObjectStore("kv"); };
    r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); };
  });
  return dbp;
}
function idbPut(k, v) { return db().then(function (d) { return new Promise(function (res) { var t = d.transaction("kv", "readwrite"); t.objectStore("kv").put(v, k); t.oncomplete = res; t.onerror = res; t.onabort = res; }); }).catch(function () {}); }
function idbGet(k) { return db().then(function (d) { return new Promise(function (res) { var t = d.transaction("kv", "readonly"), q = t.objectStore("kv").get(k); q.onsuccess = function () { res(q.result); }; q.onerror = function () { res(null); }; }); }).catch(function () { return null; }); }

/* ---------- server ---------- */
function connected() { return !!(cfg.server && cfg.code); }
function api(path, body, ms) {
  var ctl = window.AbortController ? new AbortController() : null, tm = ctl ? setTimeout(function () { ctl.abort(); }, ms || 10000) : null;
  return fetch(cfg.server + path, { method: body ? "POST" : "GET", headers: { Authorization: "Bearer " + cfg.code, "Content-Type": "text/plain;charset=UTF-8" }, body: body ? JSON.stringify(body) : undefined, signal: ctl ? ctl.signal : undefined, cache: "no-store" })
    .then(function (r) { return r.json().catch(function () { return { ok: false, error: "HTTP " + r.status }; }).then(function (j) { j.status = r.status; return j; }); })
    .finally(function () { if (tm) clearTimeout(tm); });
}
function newCode() {
  var al = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", b = crypto.getRandomValues(new Uint8Array(16)), s = "";
  for (var i = 0; i < 16; i++) { s += al[b[i] % al.length]; if (i % 4 === 3 && i < 15) s += "-"; }
  return s;
}
function normUrl(u) { u = String(u || "").trim(); if (!u) return ""; if (!/^https?:\/\//i.test(u)) u = "https://" + u; return u.replace(/\/+$/, ""); }
function unb64u(s) { s = String(s).replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "="; var b = atob(s), o = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) o[i] = b.charCodeAt(i); return o; }

var bkT = null, bkDirty = false, bkBusy = false, lastBkSent = 0, finished = false, netWarned = false;
function scheduleBackup() {
  if (!connected()) return;
  bkDirty = true; clearTimeout(bkT);
  var S = ui() && ui().getS(), active = S && S.active;
  var delay = finished ? 800 : active ? Math.max(20000, 300000 - (Date.now() - lastBkSent)) : 8000;
  bkT = setTimeout(doBackup, delay);
}
function doBackup() {
  if (!connected() || bkBusy) return Promise.resolve();
  var data = null; try { data = localStorage.getItem(KEY); } catch (e) {}
  if (!data) return Promise.resolve();
  bkBusy = true; bkDirty = false; finished = false; lastBkSent = Date.now();
  return api("/backup", { data: data, day: ui().today(), ver: ui().version, force: cfg.force || undefined }, 45000).then(function (r) {
    if (r.ok && r.suspect) { cfg.suspect = { best: r.best, here: r.workouts, t: Date.now() }; saveCfg(); rerender(); }
    else if (r.ok) { cfg.last = { ts: r.ts || Date.now(), w: r.workouts }; cfg.lastErr = null; cfg.force = false; if (cfg.suspect) { cfg.suspect = null; } saveCfg(); }
    else { cfg.lastErr = { ts: Date.now(), e: r.error || "ошибка" }; saveCfg(); }
  }).catch(function () { cfg.lastErr = { ts: Date.now(), e: "нет связи" }; saveCfg(); bkDirty = true; })
    .finally(function () { bkBusy = false; });
}

/* ---------- bridge from the app ---------- */
function bridge(cmd, data, S) {
  if (cmd === "save") {
    try {
      var j = JSON.stringify(S); idbPut("state", j);
      var okLs = false; try { okLs = localStorage.getItem(KEY) === j; } catch (e) {}
      try { if (okLs) localStorage.removeItem("sila-ls-stale"); else localStorage.setItem("sila-ls-stale", "1"); } catch (e) {}
    } catch (e) {}
    scheduleBackup(); return;
  }
  if (cmd === "finished") { finished = true; return; }
  if (cmd === "notify") {
    idbPut("timer", JSON.stringify(data));
    if (connected() && cfg.push) api("/timer", { at: data.at, title: data.title, body: data.body, id: String(data.at) }, 8000).then(function (r) { if (r && r.ok) netWarned = false; else warnNet(); }).catch(warnNet);
    return;
  }
  if (cmd === "cancel") { idbPut("timer", null); if (connected() && cfg.push) api("/cancel", {}, 8000).catch(function () {}); return; }
  if (cmd === "backup") { exportFile(); return; }
}
function warnNet() { if (netWarned) return; netWarned = true; toast("Нет связи с сервером — сигнал отдыха будет только в приложении"); }

/* ---------- files ---------- */
function exportFile() {
  var S = ui().getS(), name = "Сила-копия-" + ui().today() + ".json", text = JSON.stringify(S);
  var asciiName = "Sila-backup-" + ui().today() + ".json";
  var done = function () { cfg.lastExport = Date.now(); saveCfg(); rerender(); };
  var file = null; try { file = new File([text], name, { type: "application/json" }); } catch (e) {}
  if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
    navigator.share({ files: [file], title: name }).then(function () { done(); toast("Копия сохранена"); }).catch(function (e) { if (!e || e.name !== "AbortError") download(text, asciiName, done); });
  } else download(text, asciiName, done);
}
function download(text, name, done) {
  var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "application/json" })); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000); done(); toast("Файл копии скачан");
}
function pickFile() {
  var inp = document.createElement("input"); inp.type = "file"; inp.accept = ".json,application/json,text/plain"; inp.style.display = "none";
  inp.onchange = function () {
    var f = inp.files && inp.files[0]; inp.remove(); if (!f) return;
    var rd = new FileReader();
    rd.onload = function () { previewImport(String(rd.result || ""), "файле «" + f.name + "»", false); };
    rd.onerror = function () { toast("Не удалось прочитать файл"); };
    rd.readAsText(f);
  };
  document.body.appendChild(inp); inp.click();
}
function summary(o) {
  var ws = (o.workouts || []).slice().sort(function (a, b) { return a.d < b.d ? -1 : 1; }), last = ws[ws.length - 1];
  return { w: ws.length, f: ((o.food || {}).log || []).length, ex: Object.keys(o.ex || {}).length, body: (o.body || []).length, last: last ? last.d : null, active: !!o.active };
}
var pending = null;
function previewImport(text, where, fromServer) {
  var o; try { o = JSON.parse(text); } catch (e) { toast("Это не копия «Силы»: текст не читается"); return; }
  if (!ui().valid(o)) { toast("В " + where + " нет данных приложения"); return; }
  pending = { o: o, fromServer: fromServer };
  var a = summary(o), b = summary(ui().getS()), row = function (t, x, y) { return '<div class="row-between"><span>' + t + '</span><span class="num"><b>' + x + '</b> <span class="muted">сейчас ' + y + "</span></span></div>"; };
  ui().openSheet('<h2>Загрузить данные?</h2><div class="stack"><div class="note">Что в ' + esc(where) + ":</div>" +
    row("Тренировки", a.w, b.w) + row("Последняя тренировка", a.last ? ui().dShort(a.last) : "—", b.last ? ui().dShort(b.last) : "—") + row("Дни питания", a.f, b.f) + row("Упражнения", a.ex, b.ex) + row("Замеры тела", a.body, b.body) +
    (a.active ? '<div class="note">В копии есть незавершённая тренировка — она тоже загрузится.</div>' : "") +
    (a.w < b.w ? '<div class="warnbox">В копии меньше тренировок, чем сейчас в приложении.</div>' : "") +
    '<button class="btn primary block" data-act="web" data-w="importGo">Заменить данные</button><button class="btn block" data-act="closeSheet">Отмена</button></div>');
}
function importGo() {
  if (!pending) return;
  var o = pending.o, n = summary(o);
  ui().closeSheet(); ui().setS(o); pending = null;
  cfg.suspect = null; cfg.force = true; saveCfg();
  setTimeout(function () {
    var c = summary(ui().getS());
    toast(c.w === n.w && c.f === n.f ? "Загружено и проверено: " + c.w + " " + plural(c.w, "тренировка", "тренировки", "тренировок") + ", " + c.f + " дн. питания" : "Внимание: загрузилось не всё — напиши Claude");
    if (connected()) doBackup();
  }, 600);
}

/* ---------- server setup ---------- */
function connectSheet(err, u0, c0) {
  ui().openSheet('<h2>Подключить сервер</h2><div class="stack"><div class="note">Сервер — твой бесплатный Cloudflare Worker. Он присылает сигнал конца отдыха на заблокированный экран и хранит копии данных за 30 дней.</div>' +
    '<div class="field"><label for="srvUrl">Адрес сервера</label><input id="srvUrl" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="https://sila.имя.workers.dev" value="' + esc(u0 != null ? u0 : cfg.server) + '"></div>' +
    '<div class="field"><label for="srvCode">Код восстановления</label><input id="srvCode" autocapitalize="characters" autocorrect="off" spellcheck="false" placeholder="Пусто — создам новый" value="' + esc(c0 != null ? c0 : cfg.code) + '"></div>' +
    '<div class="note" style="color:var(--accent)" id="srvErr">' + esc(err || "") + '</div><button class="btn primary block" data-act="web" data-w="connectGo">Подключить</button></div>');
}
function connectGo() {
  var u = normUrl(document.getElementById("srvUrl").value), code = String(document.getElementById("srvCode").value || "").trim().toUpperCase();
  var e = document.getElementById("srvErr"), btn = document.querySelector('[data-w="connectGo"]');
  if (!u) { e.textContent = "Введи адрес сервера."; return; }
  if (code && code.replace(/-/g, "").length < 12) { e.textContent = "Код слишком короткий — проверь его."; return; }
  if (btn) btn.textContent = "Проверяю…"; e.textContent = "";
  var old = { server: cfg.server, code: cfg.code };
  fetch(u + "/info", { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (info) {
    if (!info || info.app !== "sila") throw new Error("По этому адресу не сервер «Силы».");
    if (info.claimed && !code) throw new Error("Сервер уже занят. Введи свой код восстановления. Если тебя пригласили — закрой это окно и нажми «У меня приглашение».");
    cfg.server = u; cfg.code = code || newCode(); cfg.vapid = info.vapid;
    return api("/claim", {}).then(function (r) {
      if (!r.ok) throw new Error(r.status === 403 ? "Код не подходит к этому серверу." : "Сервер ответил ошибкой: " + (r.error || r.status));
      cfg.role = r.role || "owner"; cfg.name = r.name || ""; cfg.welcomed = true; saveCfg();
      if (r.fresh) { rerender(); codeSheet(true); doBackup().then(rerender); return; }
      return api("/backups").then(function (b) {
        var lt = (b.list || []).filter(function (x) { return x.slot === "latest"; })[0], here = summary(ui().getS()).w;
        if (lt && lt.workouts > here) { restoreSheet(b.list, "На сервере " + lt.workouts + " " + plural(lt.workouts, "тренировка", "тренировки", "тренировок") + ", в приложении " + here + ". Восстанови последнюю копию."); }
        else { ui().closeSheet(); toast("Сервер подключён"); rerender(); doBackup().then(rerender); }
      });
    });
  }).catch(function (x) {
    cfg.server = old.server; cfg.code = old.code;
    var m = x && x.name === "TypeError" ? "Не удалось связаться с сервером. Проверь адрес и интернет." : (x && x.message) || "Ошибка";
    connectSheet(m, u, code);
  });
}
function codeSheet(fresh) {
  ui().openSheet('<h2>' + (fresh ? "Запиши код восстановления" : "Код восстановления") + '</h2><div class="stack"><div class="code-big num">' + esc(cfg.code) + '</div>' +
    '<div class="note">Сохрани его в «Заметках» или «Паролях». С этим кодом все данные можно вернуть с сервера, даже если удалить иконку или сменить телефон. Без кода сервер чужого не пустит — и тебя тоже.</div>' +
    '<button class="btn primary block" data-act="web" data-w="codeCopy">Скопировать код</button><button class="btn block" data-act="closeSheet">Готово</button></div>');
}
function pushOn() {
  if (!standalone()) { toast("Сигнал работает только в приложении с экрана «Домой»"); return; }
  if (!("Notification" in window) || !navigator.serviceWorker || !window.PushManager) { toast("Эта версия iOS не поддерживает уведомления веб-приложений"); return; }
  if (!cfg.vapid) { toast("Сначала подключи сервер"); return; }
  Notification.requestPermission().then(function (p) {
    if (p !== "granted") throw new Error("Уведомления запрещены. Включи: Настройки → Уведомления → Сила.");
    return navigator.serviceWorker.ready;
  }).then(function (reg) {
    return reg.pushManager.getSubscription().then(function (s) { return s || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: unb64u(cfg.vapid) }); });
  }).then(function (sub) { return api("/sub", { sub: sub.toJSON() }); }).then(function (r) {
    if (!r.ok) throw new Error("Сервер не принял подписку: " + (r.error || r.status));
    cfg.push = true; saveCfg(); rerender(); toast("Сигнал включён. Проверь: «Проверить сигнал»");
  }).catch(function (e) { toast(e && e.message ? e.message : "Не удалось включить сигнал"); });
}
function restoreSheet(list, lead) {
  var lbl = function (x) { return x.slot === "latest" ? "Последняя копия" : x.slot === "suspect" ? "Отложенная (с короткой историей)" : "Конец дня " + ui().dShort(x.day); };
  var h = '<h2>Восстановить с сервера</h2><div class="stack">' + (lead ? '<div class="warnbox">' + esc(lead) + "</div>" : "");
  if (!list.length) h += '<div class="empty">На сервере пока нет копий</div>';
  list.forEach(function (x) { h += '<button class="list-row" data-act="web" data-w="restoreSlot" data-slot="' + esc(x.slot) + '"><div class="grow"><b>' + esc(lbl(x)) + "</b><small>" + hm(x.ts) + " · " + x.workouts + " " + plural(x.workouts, "тренировка", "тренировки", "тренировок") + " · " + x.food + " дн. питания</small></div></button>"; });
  ui().openSheet(h + "</div>");
}
function restoreList() {
  if (!connected()) { connectSheet(); return; }
  toast("Загружаю список копий…");
  api("/backups").then(function (r) { if (!r.ok) throw new Error(r.error); restoreSheet(r.list || [], cfg.suspect ? "Последняя автокопия из приложения содержала меньше тренировок, чем на сервере, поэтому сервер её отложил." : ""); })
    .catch(function () { toast("Нет связи с сервером"); });
}
function restoreSlot(slot) {
  toast("Загружаю копию…");
  api("/backup?slot=" + encodeURIComponent(slot), null, 45000).then(function (r) { if (!r.ok) throw new Error(r.error); previewImport(r.data, "копии с сервера", true); })
    .catch(function () { toast("Не удалось загрузить копию"); });
}

/* ---------- users: the owner invites, an invited person joins with a code on their own phone ---------- */
var SITE = "https://ivanovfilipp-maker.github.io/sila/";
function isOwner() { return connected() && cfg.role === "owner"; }
function nW(n) { return n + " " + plural(n, "тренировка", "тренировки", "тренировок"); }
function myProgram() {   // the owner's program for a new person: no weights, no history, replaces theirs entirely
  var S = ui().getS(), K = ui().ITEM_KEYS, used = {}, ex = {};
  var days = S.days.map(function (d) { return { id: d.id, name: d.name, items: d.items.map(function (it) {
    var o = {}; K.forEach(function (k) { if (it[k] != null && k !== "startW") o[k] = JSON.parse(JSON.stringify(it[k])); });
    if (o.top) delete o.top.startW; used[it.ex] = 1; return o; }) }; });
  Object.keys(used).forEach(function (k) { var e = S.ex[k]; if (!e) return; var o = {}; ["name", "kind", "stepLb", "stepKg", "iso", "elbow", "mus", "load", "note", "def"].forEach(function (f) { if (e[f] != null) o[f] = JSON.parse(JSON.stringify(e[f])); }); ex[k] = o; });
  return JSON.stringify({ sila: 1, replace: true, unit: "lb", order: S.order.slice(), days: days, ex: ex, note: "Программа от " + (cfg.name || "владельца") });
}
function usersSheet(msg) {
  ui().openSheet('<h2>Пользователи</h2><div class="stack"><div class="note">' + esc(msg || "Загружаю…") + "</div></div>");
  api("/users").then(function (r) {
    if (r.status === 404) { cfg.role = "user"; saveCfg(); rerender(); ui().closeSheet(); toast("Приглашать может только владелец сервера"); return; }
    if (!r.ok) throw new Error(r.error);
    var h = '<h2>Пользователи</h2><div class="stack"><div class="note">У каждого свой телефон, свой код восстановления и свои копии на сервере. Тренировки и питание не смешиваются.</div>';
    if (!r.users.length && !r.invites.length) h += '<div class="empty">Пока никого. Нажми «Пригласить».</div>';
    if (r.users.length) h += '<section class="card flat">' + r.users.map(function (u) {
      return '<div class="list-row"><div class="grow" style="min-width:0"><b>' + esc(u.name) + "</b><small>" + (u.latest ? "Копия " + ago(u.latest.ts) + " · " + nW(u.latest.workouts) : "Копий ещё нет") + " · с " + new Date(u.t).toLocaleDateString("ru-RU", { day: "numeric", month: "short" }) + '</small></div><button class="pill" style="flex:none;white-space:nowrap" data-act="web" data-w="userDel" data-id="' + esc(u.id) + '" data-n="' + esc(u.name) + '">Удалить</button></div>';
    }).join("") + "</section>";
    if (r.invites.length) h += '<div class="label">Ждут входа</div><section class="card flat">' + r.invites.map(function (v) {
      return '<div class="list-row"><div class="grow" style="min-width:0"><b>' + esc(v.name) + ' · <span class="num">' + esc(v.invite) + "</span></b><small>Действует до " + hm(v.exp) + (v.prog ? " · с твоей программой" : "") + '</small></div><button class="pill" style="flex:none" data-act="web" data-w="invShare" data-inv="' + esc(v.invite) + '" data-n="' + esc(v.name) + '">Отправить</button><button class="pill" style="flex:none" data-act="web" data-w="invDel" data-inv="' + esc(v.invite) + '">✕</button></div>';
    }).join("") + "</section>";
    h += '<button class="btn primary block" data-act="web" data-w="inviteNew">Пригласить</button></div>';
    ui().openSheet(h);
  }).catch(function () { ui().openSheet('<h2>Пользователи</h2><div class="stack"><div class="warnbox">Нет связи с сервером.</div><button class="btn block" data-act="web" data-w="users">Повторить</button></div>'); });
}
function inviteSheet(err, n0, mode0, p0) {
  var mode = mode0 || "mine";
  ui().openSheet('<h2>Пригласить</h2><div class="stack">' +
    '<div class="field"><label for="invName">Имя</label><input id="invName" autocorrect="off" placeholder="Например, Аня" value="' + esc(n0 || "") + '"></div>' +
    '<div class="label">Программа для нового пользователя</div>' +
    '<div class="chips"><button class="chip" data-act="web" data-w="invMode" data-m="mine" aria-pressed="' + (mode === "mine") + '">Копия моей</button><button class="chip" data-act="web" data-w="invMode" data-m="paste" aria-pressed="' + (mode === "paste") + '">Вставить блок от Claude</button></div>' +
    (mode === "mine" ? '<div class="note">Дни и упражнения как у тебя, но без твоих весов и истории: стартовые веса человек подберёт сам. Потом свою программу можно загрузить у себя на телефоне.</div>'
      : '<div class="field"><label for="invProg">Блок программы</label><textarea id="invProg" rows="6" placeholder="{ &quot;sila&quot;: 1, ... }">' + esc(p0 || "") + '</textarea></div><div class="note">Программа заменит стартовую целиком.</div>') +
    '<div class="note" style="color:var(--accent)">' + esc(err || "") + '</div><button class="btn primary block" data-act="web" data-w="inviteGo" data-m="' + mode + '">Создать приглашение</button><button class="btn block" data-act="web" data-w="users">Назад</button></div>');
}
function inviteGo(mode) {
  var name = String(document.getElementById("invName").value || "").trim(), prog = "";
  if (!name) { inviteSheet("Введи имя — так ты отличишь пользователей.", name, mode); return; }
  if (mode === "paste") {
    var raw = document.getElementById("invProg").value;
    try { var o = ui().parseImport(raw); o.replace = true; prog = JSON.stringify(o); } catch (e) { inviteSheet(e.message, name, mode, raw); return; }
  } else prog = myProgram();
  api("/invite", { name: name, prog: prog }, 20000).then(function (r) {
    if (!r.ok) throw new Error(r.error === "too many users" ? "Достигнут предел: 20 пользователей." : "Сервер ответил: " + (r.error || r.status));
    invitedSheet(r.invite, r.name, r.exp);
  }).catch(function (e) { inviteSheet(e && e.name === "TypeError" ? "Нет связи с сервером." : e.message, name, mode); });
}
function inviteText(inv, name) {
  return "Приглашение в приложение для тренировок «Сила»" + (name ? " для: " + name : "") + ".\n\n" +
    "1. Открой ссылку в Safari: " + SITE + "#invite=" + inv + "\n" +
    "2. Нажми «Поделиться» → «На экран „Домой“».\n" +
    "3. Открой «Силу» с иконки и нажми «У меня приглашение».\n" +
    "4. Введи код: " + inv + "\n\nКод одноразовый и действует 7 дней.";
}
function invitedSheet(inv, name, exp) {
  ui().openSheet('<h2>Приглашение для: ' + esc(name) + '</h2><div class="stack"><div class="code-big num">' + esc(inv) + '</div>' +
    '<div class="note">Отправь код и ссылку человеку. Он установит приложение на свой телефон и введёт код — у него появится свой аккаунт, свой код восстановления и своя история. Код одноразовый' + (exp ? ", действует до " + hm(exp) : "") + ".</div>" +
    '<button class="btn primary block" data-act="web" data-w="invShare" data-inv="' + esc(inv) + '" data-n="' + esc(name) + '">Отправить приглашение</button><button class="btn block" data-act="web" data-w="users">Готово</button></div>');
}
function invShare(inv, name) {
  var t = inviteText(inv, name);
  if (navigator.share) navigator.share({ text: t }).catch(function (e) { if (!e || e.name !== "AbortError") { copy(t); } });
  else copy(t);
}
function copy(t) { try { navigator.clipboard.writeText(t); toast("Скопировано"); } catch (e) { toast("Не удалось скопировать"); } }
function invFromUrl() { var m = /invite=([A-Za-z0-9-]{8,9})/.exec(location.hash || ""); return m ? m[1].toUpperCase() : ""; }
function joinSheet(err, i0, confirmWipe) {
  var S = ui().getS(), n = (S.workouts || []).length;
  ui().openSheet('<h2>У меня приглашение</h2><div class="stack"><div class="note">Введи код из приглашения. На этом телефоне появится твой собственный аккаунт: своя программа, свои тренировки и копии на сервере.</div>' +
    '<div class="field"><label for="invCode">Код приглашения</label><input id="invCode" autocapitalize="characters" autocorrect="off" spellcheck="false" placeholder="XXXX-XXXX" value="' + esc(i0 != null ? i0 : invFromUrl()) + '"></div>' +
    (n ? '<div class="warnbox">На этом телефоне уже ' + nW(n) + ". Они будут удалены отсюда" + (connected() ? " (копии на сервере останутся у их владельца)" : "") + ". Если это твои данные — не продолжай.</div>" : "") +
    '<div class="note" style="color:var(--accent)">' + esc(err || "") + '</div><button class="btn primary block" data-act="web" data-w="joinGo" data-c="' + (n ? (confirmWipe ? "2" : "1") : "2") + '">' + (n && !confirmWipe ? "Продолжить" : "Присоединиться") + '</button><button class="btn block" data-act="closeSheet">Отмена</button></div>');
}
function joinGo(step) {
  var inv = String(document.getElementById("invCode").value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (inv.length !== 8) { joinSheet("Код из 8 знаков, например K7Q2-9XMA.", inv); return; }
  inv = inv.slice(0, 4) + "-" + inv.slice(4);
  if (step === "1") { joinSheet("Точно удалить тренировки с этого телефона? Нажми ещё раз.", inv, true); return; }
  var srv = cfg.server || (DEF_SERVER.indexOf("__") === 0 ? "" : DEF_SERVER);
  if (!srv) { joinSheet("В этой сборке не задан сервер.", inv); return; }
  var btn = document.querySelector('[data-w="joinGo"]'); if (btn) btn.textContent = "Подключаю…";
  var old = { server: cfg.server, code: cfg.code, vapid: cfg.vapid };
  fetch(srv + "/info", { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (info) {
    if (!info || info.app !== "sila" || !(info.version >= 2)) throw new Error("Сервер ещё не обновлён — попроси владельца подождать пару минут.");
    cfg.server = srv; cfg.code = newCode(); cfg.vapid = info.vapid;
    return api("/join", { invite: inv }, 20000);
  }).then(function (r) {
    if (!r.ok) throw new Error(r.status === 404 ? "Приглашение не найдено, уже использовано или истекло. Попроси новое." : "Сервер ответил: " + (r.error || r.status));
    var S = JSON.parse(JSON.stringify(ui().getS()));
    S.workouts = []; S.body = []; S.food.log = []; S.active = null; S.timer = null; delete S.lastImport;
    Object.keys(S.ex).forEach(function (k) { delete S.ex[k].nextW; });
    ui().setS(S);
    var progOk = true;
    if (r.prog) { try { ui().applyImport(ui().parseImport(r.prog)); ui().persist(); } catch (e) { progOk = false; } }
    cfg.role = "user"; cfg.name = r.name || ""; cfg.welcomed = true; cfg.force = true; cfg.last = null; cfg.lastErr = null; cfg.suspect = null; cfg.push = false;
    try { localStorage.setItem(KEY, JSON.stringify(ui().getS())); } catch (e) {}   // the first copy must already be the clean one
    saveCfg(); try { history.replaceState(null, "", location.pathname); } catch (e) {}
    ui().render(false); codeSheet(true); doBackup().then(rerender);
    toast(r.prog ? (progOk ? "Готово: программа загружена" : "Аккаунт создан, но программа не загрузилась — вставь её в «Ещё»") : "Готово: аккаунт создан");
  }).catch(function (x) {
    cfg.server = old.server; cfg.code = old.code; cfg.vapid = old.vapid;
    joinSheet(x && x.name === "TypeError" ? "Не удалось связаться с сервером. Проверь интернет." : (x && x.message) || "Ошибка", inv);
  });
}
function learnRole() {   // installs connected before users existed
  if (!connected() || cfg.role) return;
  api("/claim", {}).then(function (r) { if (r.ok) { cfg.role = r.role || "owner"; cfg.name = r.name || cfg.name; saveCfg(); rerender(); } }).catch(function () {});
}

/* ---------- UI blocks rendered inside the app ---------- */
function cardHtml() {
  var h = '<section class="card"><div class="label">Сервер: сигнал отдыха и автокопии</div>';
  if (!connected()) {
    h += '<div class="note">Не подключён. Без сервера таймер звучит только при открытом приложении, а копии нужно сохранять вручную.</div><button class="btn block" data-act="web" data-w="join">У меня приглашение</button><button class="btn primary block" data-act="web" data-w="connect">Подключить сервер</button>';
  } else {
    var st = cfg.last ? "Автокопия: " + ago(cfg.last.ts) + " · " + cfg.last.w + " " + plural(cfg.last.w, "тренировка", "тренировки", "тренировок") : "Автокопия: ещё не было";
    if (cfg.lastErr && (!cfg.last || cfg.lastErr.ts > cfg.last.ts)) st += ' · <span style="color:var(--accent)">последняя попытка: ' + esc(cfg.lastErr.e) + "</span>";
    h += '<div class="note">' + st + "</div>";
    h += '<div class="toggle"><div><b>Сигнал на заблокированном экране</b><small>' + (cfg.push ? "Включён · нужен интернет в зале" : standalone() ? "Выключен" : "Открой приложение с экрана «Домой»") + '</small></div><button class="switch" role="switch" data-act="web" data-w="push" aria-checked="' + !!cfg.push + '" aria-label="Сигнал на заблокированном экране"></button></div>';
    h += '<div class="btns"><button class="btn" data-act="web" data-w="test"' + (cfg.push ? "" : " disabled") + '>Проверить сигнал</button><button class="btn" data-act="web" data-w="backupNow">Копия сейчас</button></div>';
    h += '<div class="btns"><button class="btn" data-act="web" data-w="restoreList">Восстановить</button><button class="btn" data-act="web" data-w="code">Мой код</button></div>';
    h += '<button class="btn block" data-act="web" data-w="connect" style="opacity:.8">Сменить сервер</button>';
  }
  h += "</section>";
  if (connected()) h += '<section class="card"><div class="label">Аккаунт</div><div class="note">' + (cfg.role === "user" ? "Ты пользователь" + (cfg.name ? " «" + esc(cfg.name) + "»" : "") + ". Твои данные хранятся отдельно от других." : cfg.role === "owner" ? "Ты владелец сервера. Можно пригласить других: у каждого будет свой аккаунт, своя программа и своя история." : "Проверяю…") + "</div>" +
    (cfg.role === "owner" ? '<button class="btn block" data-act="web" data-w="users">Пользователи и приглашения</button>' : "") + "</section>";
  h += '<section class="card"><div class="label">Копия в «Файлы»</div><div class="note">Последняя: ' + ago(cfg.lastExport) + ". Выбери iCloud Drive или Google Drive. Сохраняй раз в неделю — это копия на случай, если сервер недоступен.</div>" +
    '<div class="btns"><button class="btn" data-act="web" data-w="export">Сохранить в Файлы</button><button class="btn" data-act="web" data-w="import">Открыть файл копии</button></div>' +
    '<div class="btns"><button class="btn" data-act="copyAll">Скопировать данные</button><button class="btn" data-act="restore">Вставить текст копии</button></div></section>';
  h += '<section class="card">' + '<div class="toggle"><div><b>Не гасить экран на тренировке</b><small>Экран не выключается, пока идёт тренировка. Блокировать можно как обычно</small></div><button class="switch" role="switch" data-act="web" data-w="wake" aria-checked="' + !!cfg.wake + '" aria-label="Не гасить экран"></button></div>' +
    '<div class="toggle"><div><b>На весь экран</b><small>На внешнем экране iPhone Duo расширяет карточки и меню под часами. Выключи, если индикаторы мешают.</small></div><button class="switch" role="switch" data-act="web" data-w="fill" aria-checked="' + !!cfg.fill + '" aria-label="На весь экран"></button></div></section>';
  return h;
}
function bannerHtml() {
  var S = ui().getS(), n = (S.workouts || []).length;
  if (cfg.suspect) return '<div class="warnbox"><b>На сервере история полнее.</b> Там ' + cfg.suspect.best + " " + plural(cfg.suspect.best, "тренировка", "тренировки", "тренировок") + ', здесь ' + cfg.suspect.here + '. Автокопия приостановлена, чтобы ничего не затереть. <button class="pill" data-act="web" data-w="restoreList">Восстановить</button> <button class="pill" data-act="web" data-w="keepLocal">Оставить как здесь</button></div>';
  if (!n && !connected() && !cfg.welcomed) {
    var inv = invFromUrl();
    if (!standalone()) return '<div class="warnbox"><b>Установи приложение.</b> Нажми «Поделиться» → «На экран „Домой“» и открой «Силу» с иконки.' + (inv ? ' Затем «У меня приглашение» и код <b class="num">' + esc(inv) + "</b>." : "") + "</div>";
    return '<section class="card"><div class="label">Первый запуск</div><div class="note">Тебя пригласили — введи код. Переносишь свои данные — подключи сервер своим кодом восстановления или открой файл копии в «Ещё».</div><div class="btns"><button class="btn primary" data-act="web" data-w="join">У меня приглашение</button><button class="btn" data-act="web" data-w="connect">Мой код</button></div><button class="btn block" data-act="web" data-w="welcomed" style="opacity:.8">Скрыть</button></section>';
  }
  if (!n) return "";
  var day = 864e5;
  if (connected()) {
    var lastOk = cfg.last ? cfg.last.ts : 0;
    if (cfg.lastErr && cfg.lastErr.ts > lastOk && Date.now() - lastOk > 2 * day) return '<div class="warnbox"><b>Автокопия не отправляется</b> ' + (lastOk ? "с " + hm(lastOk) : "") + " (" + esc(cfg.lastErr.e) + '). <button class="pill" data-act="web" data-w="backupNow">Повторить</button></div>';
    return "";
  }
  if (!cfg.lastExport || Date.now() - cfg.lastExport > 7 * day) return '<div class="warnbox"><b>Сохрани копию.</b> ' + (cfg.lastExport ? "Последняя — " + ago(cfg.lastExport) + "." : "Копий ещё не было.") + ' <button class="pill" data-act="web" data-w="export">Сохранить в Файлы</button></div>';
  return "";
}
function act(w, el) {
  if (w === "connect") connectSheet();
  else if (w === "connectGo") connectGo();
  else if (w === "code") codeSheet(false);
  else if (w === "codeCopy") { try { navigator.clipboard.writeText(cfg.code); } catch (e) {} toast("Код скопирован"); }
  else if (w === "push") { if (cfg.push) { cfg.push = false; saveCfg(); rerender(); } else pushOn(); }
  else if (w === "test") { api("/timer", { at: Date.now() + 5000, title: "Проверка сигнала", body: "Сигнал работает — так придёт конец отдыха", id: "test" }).then(function (r) { toast(r.ok ? "Заблокируй экран — сигнал через 5 секунд" : "Сервер ответил ошибкой"); }).catch(function () { toast("Нет связи с сервером"); }); }
  else if (w === "backupNow") { toast("Отправляю копию…"); doBackup().then(function () { rerender(); toast(cfg.lastErr && (!cfg.last || cfg.lastErr.ts > cfg.last.ts) ? "Не удалось: " + cfg.lastErr.e : cfg.suspect ? "Копия отложена: на сервере история полнее" : "Копия на сервере"); }); }
  else if (w === "restoreList") restoreList();
  else if (w === "restoreSlot") restoreSlot(el.dataset.slot);
  else if (w === "keepLocal") { cfg.suspect = null; cfg.force = true; saveCfg(); doBackup().then(rerender); }
  else if (w === "export") exportFile();
  else if (w === "import") pickFile();
  else if (w === "importGo") importGo();
  else if (w === "wake") { cfg.wake = !cfg.wake; saveCfg(); rerender(); }
  else if (w === "users") usersSheet();
  else if (w === "inviteNew") inviteSheet();
  else if (w === "invMode") { var nm = document.getElementById("invName"); inviteSheet("", nm ? nm.value : "", el.dataset.m); }
  else if (w === "inviteGo") inviteGo(el.dataset.m);
  else if (w === "invShare") invShare(el.dataset.inv, el.dataset.n);
  else if (w === "invDel") api("/invite/del", { invite: el.dataset.inv }).then(function () { usersSheet(); });
  else if (w === "userDel") { if (el.dataset.sure) api("/user/del", { id: el.dataset.id }).then(function (r) { toast(r.ok ? "Пользователь удалён" : "Не удалось"); usersSheet(); }); else { el.dataset.sure = "1"; el.textContent = "Точно? Удалит и копии"; } }
  else if (w === "join") joinSheet();
  else if (w === "joinGo") joinGo(el.dataset.c);
  else if (w === "welcomed") { cfg.welcomed = true; saveCfg(); rerender(); }
  else if (w === "fill") { cfg.fill = !cfg.fill; saveCfg(); fitReset(); if (cfg.fill) setTimeout(fitDuo, 350); rerender(); }
}

/* ---------- screen wake lock during a workout ---------- */
var lock = null, lockReq = false;
function wakeTick() {
  var S = ui() && ui().getS(), want = !!(cfg.wake && S && S.active && !document.hidden);
  if (want && !lock && !lockReq && navigator.wakeLock) {
    lockReq = true;
    navigator.wakeLock.request("screen").then(function (l) { lock = l; l.addEventListener("release", function () { lock = null; }); }).catch(function () {}).finally(function () { lockReq = false; });
  } else if (!want && lock) { try { lock.release(); } catch (e) {} lock = null; }
}

/* ---------- iPhone Duo: run the background under the status column ----------
   iOS lays a home-screen web app out narrower than the screen and leaves the status column black, reporting no
   safe-area inset for it. A numeric viewport makes the page span the full width; content keeps clear via --col. */
var VP0 = null, fitKey = "", fitOn = false, fitT = null;
function vpMeta() { return document.querySelector('meta[name="viewport"]'); }
function scrKey() { var o = screen.orientation ? screen.orientation.type : String(window.orientation); return screen.width + "x" + screen.height + ":" + o; }
function envRight() {
  var d = document.createElement("div"); d.style.cssText = "position:fixed;visibility:hidden;padding-right:env(safe-area-inset-right,0px)";
  document.documentElement.appendChild(d); var v = parseFloat(getComputedStyle(d).paddingRight) || 0; d.remove(); return v;
}
function fitReset() {
  var m = vpMeta(); if (m && VP0) m.setAttribute("content", VP0);
  document.documentElement.style.removeProperty("--col"); document.documentElement.classList.remove("has-col"); fitOn = false;
}
function fitDuo() {
  try {
    var m = vpMeta(); if (!m) return; if (!VP0) VP0 = m.getAttribute("content");
    fitKey = scrKey();
    if (!cfg.fill || !(standalone() || window.__FORCE_FIT) || fitOn) return;
    var inset = envRight();
    if (inset > 0) {
      // Some versions expose the status column directly, without a viewport override.
      if (inset >= 60 && inset <= 120) document.documentElement.classList.add("has-col");
      return;
    }
    var iw = window.innerWidth, ih = window.innerHeight, full = 0;
    [screen.width, screen.height].forEach(function (v) { var g = v - iw; if (g >= 60 && g <= 120) full = v; });
    if (!full) return;
    var gap = full - iw;
    m.setAttribute("content", "width=" + full + ", initial-scale=1, maximum-scale=1, viewport-fit=cover");   // width only: a numeric height made fixed bars drift off while scrolling
    fitOn = true;
    document.documentElement.style.setProperty("--col", gap + "px"); document.documentElement.classList.add("has-col");
    setTimeout(function () { if (fitOn && Math.abs(window.innerWidth - full) > 2) fitReset(); }, 700);   // the system ignored it: back to normal
  } catch (e) { try { fitReset(); } catch (x) {} }
}
/* self-check: if the visual viewport ever separates from the layout one (zoomed or panned), fixed bars would drift: give up the fill for good */
var vvT = null;
function vvBad() { var v = window.visualViewport; if (!v) return false; return Math.abs(v.offsetTop) > 1.5; }
function vvCheck() {
  clearTimeout(vvT);
  vvT = setTimeout(function () {
    if (!fitOn || !vvBad()) return;
    fitReset(); cfg.fill = false; saveCfg();
    try { window.scrollTo(0, window.scrollY); window.__ui.toast("Полноэкранный режим выключен из-за смещения страницы"); window.__ui.render(); } catch (e) {}
  }, 450);
}
function fitWatch() {
  window.addEventListener("scroll", vvCheck, { passive: true });
  if (window.visualViewport) { window.visualViewport.addEventListener("scroll", vvCheck); window.visualViewport.addEventListener("resize", vvCheck); }
  var again = function () { clearTimeout(fitT); fitT = setTimeout(function () { if (scrKey() !== fitKey || !fitOn) { fitReset(); setTimeout(fitDuo, 350); } }, 250); };
  window.addEventListener("resize", again); window.addEventListener("orientationchange", again);
  setInterval(function () { if (scrKey() !== fitKey) again(); }, 1500);
}

/* ---------- boot ---------- */
function after() {
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}
  if (!IS_TEST && navigator.serviceWorker) navigator.serviceWorker.register("./sw.js").then(function (r) { try { r.update(); } catch (e) {} }).catch(function () {});
  fitDuo(); fitWatch(); learnRole();
  setInterval(wakeTick, 2000);
  document.addEventListener("visibilitychange", function () { wakeTick(); if (document.hidden && bkDirty && connected()) { clearTimeout(bkT); doBackup(); } });
  window.addEventListener("online", function () { if (bkDirty) scheduleBackup(); });
  if (connected()) setTimeout(function () { if (cfg.lastErr || !cfg.last || Date.now() - cfg.last.ts > 864e5) doBackup(); }, 4000);
}
function boot(start) {
  var ls = null, stale = false; try { ls = localStorage.getItem(KEY); stale = !!localStorage.getItem("sila-ls-stale"); } catch (e) {}
  var go = function () { start(); after(); };
  if (ls && !stale) { go(); return; }
  // localStorage empty: fall back to the IndexedDB mirror before showing the app
  Promise.race([Promise.all([idbGet("state"), idbGet("cfg")]), wait(1500).then(function () { return [null, null]; })]).then(function (v) {
    if (v[0]) { try { window.__BOOT = JSON.parse(v[0]); } catch (e) {} }
    if (v[1]) { try { cfg = Object.assign(dflt(), JSON.parse(v[1])); localStorage.setItem(CFGK, v[1]); } catch (e) {} }
    go();
  });
}
window.SilaWeb = { boot: boot, bridge: bridge, cardHtml: cardHtml, bannerHtml: bannerHtml, act: act, _cfg: function () { return cfg; }, _doBackup: doBackup };
})();
