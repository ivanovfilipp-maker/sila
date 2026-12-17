# «Сила» — instructions for AI coding agents (Codex, Claude, any other)

The owner (Fil) talks in **Russian**; the app UI is in Russian. He is not a programmer: explain changes in plain Russian,
and never ask him to run commands. Weights are in **lb**. The app is used daily — his training and nutrition history
lives in it, so **never lose or corrupt stored data**.

## What this is
A home-screen web app (PWA) for iPhone: workouts with RPE, progression and 1RM estimates, deloads, nutrition log,
progress charts, backups. Served by GitHub Pages from `docs/`. A Cloudflare Worker (`server/`) does exact-time
rest-timer push notifications, automatic backups and multi-user accounts.

- Site: https://ivanovfilipp-maker.github.io/sila/
- Server: https://sila.ivanov-filipp.workers.dev (`/info` is public)

## Layout
| Path | What |
|---|---|
| `src/app.js` | The app: state, planner, workout screen, history, progress, nutrition, sheets, actions. Sections are marked `/* ===== name ===== */`. |
| `src/web.js` | Web layer (`window.SilaWeb`): storage (localStorage + IndexedDB mirror), offline, push timer, automatic backups, export/import, server connection, users & invites, iPhone Duo screen fit. |
| `src/style.css` | All styles. Narrow layout by default; two-pane layout at `@media (min-width: 700px)` (iPhone Duo inner screen). |
| `src/shell.html` | Page skeleton; the build inserts style and scripts at `/*@STYLE@*/`, `/*@WEB@*/`, `/*@APP@*/`. |
| `src/seed.json` | Starting data for a fresh install (program and exercises only, no personal history). |
| `src/sw.js` | Service worker template (`__CACHE__` is filled by the build). |
| `build.js` | `node build.js` → `docs/index.html` + `docs/sw.js`. No dependencies. |
| `check.js` | `node check.js` → syntax checks + verifies `docs/` matches `src/`. CI runs it on every push and PR. |
| `docs/` | What GitHub Pages serves. `index.html` and `sw.js` are **generated — never edit by hand**. Icons and manifest are edited here directly. |
| `server/` | Cloudflare Worker + Durable Objects (`worker.js`, `push.js`, `wrangler.toml`). Deployed automatically by `.github/workflows/server.yml` on push to `main` when `server/**` changes. |

## How to make a change
1. Edit files in `src/` (or `server/`).
2. Bump `var VERSION = "x.y.z";` at the top of `src/app.js` (the user checks it in «Ещё» to see the update arrived; the service-worker cache name depends on it).
3. Run `node build.js`, then `node check.js` — both must pass.
4. Commit `src/` **and** `docs/` together, one change per commit/PR, message starting with the version: `1.9.1: what changed`.
5. Prefer a pull request; the owner merges it. After merge Pages updates in ~1 minute; the user reopens the app.

## Rules that protect the user's data
- State lives in `localStorage["sila-app-v2"]` (mirrored to IndexedDB) as one object `S` with `v: 2`. Do **not** rename keys or change `v`.
- Any change to the shape of stored data goes into `migrate()` in `src/app.js`, guarded by a one-time flag `S.mig.<name>`, and must keep old data readable. Never delete or rewrite history (`S.workouts`, `S.body`, `S.food.log`) except in a migration the owner asked for.
- Weights are stored in lb; kg is display/import only.
- `S.workouts[]` items: `{ id, d: "YYYY-MM-DD", day, t0, ex: [{ e: exerciseId, s: [[weight, reps, rpe, kind], ...] }] }`; set kind `1` = warm-up, `2` = top set, `0` = working. Bodyweight exercises (`kind: "body"`, pull-ups) also store the body weight of that day in `bw` on the exercise entry; their set weight is body weight + added weight.
- Program: `S.days[]` (`{ id, name, items[] }`), `S.order`, exercises in `S.ex` (`{ name, kind, stepLb, iso, mus, load, ... }`). The JSON “program block” format (`"sila": 1`) and its rules are documented in `programExport()` / `parseImport()` in `src/app.js` — keep it backward compatible: the owner pastes blocks written by AI chats.
- Server: one Durable Object per account (owner = `main`, invited users = `u:<hash>`). Do not change storage keys or the auth scheme (`Authorization: Bearer <recovery code>`, stored as SHA-256) without a migration. Never log or store recovery codes in plain text.
- No external libraries, CDNs, analytics or trackers. Everything works offline.

## Secrets — never ask for them, never put them in the repo
Recovery codes, the Cloudflare API token, GitHub tokens. Cloudflare credentials live only in GitHub Actions secrets.

## Testing
There is no automated UI test suite in the repo. After a UI change, open `docs/index.html` in a browser
(Chromium/WebKit), check the changed screen at 390×844 (phone) and 951×669 (iPhone Duo inner screen), and
check there are no console errors. Data in the browser is separate from the user's phone, so testing is safe.
