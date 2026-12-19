"""Optional browser regression checks. Run after node check.js with Python Playwright.
Example: python tests/duo.py chromium webkit
Uses only a temporary loopback origin, synthetic data and new browser profiles.
"""
import json
import os
import sys
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
PHONE = {"width": 390, "height": 844}
DUO = {"width": 951, "height": 669}


class Server(SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.server.drop_pages and self.path in ("/", "/index.html"):
            self.server.dropped += 1
            self.send_error(503)
            return
        if self.path == "/previous.html" and os.getenv("SILA_BASE_HTML"):
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.end_headers()
            self.wfile.write(Path(os.environ["SILA_BASE_HTML"]).read_bytes())
            return
        super().do_GET()

    def log_message(self, *args):
        pass


@contextmanager
def serve():
    handler = partial(Server, directory=ROOT / "docs")
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
        server.drop_pages = False
        server.dropped = 0
        worker = Thread(target=server.serve_forever, daemon=True)
        worker.start()
        try:
            yield "http://127.0.0.1:%s/" % server.server_port, server
        finally:
            server.shutdown()
            worker.join()


def check_layout(page):
    problems = page.evaluate("""() => {
        const els = document.querySelectorAll('body, #app, .set, .set-h, .food-sum, .food-row, .card, .ex-card, .wrap, .macro, .sheet.open, .timer, .hist-item, .tabs, .stat, .ex-top, .log-row');
        return Array.from(els).filter(e => e.scrollWidth > e.clientWidth + 2)
          .map(e => [e.className, e.scrollWidth - e.clientWidth, e.innerText.slice(0,40)]);
    }""")
    assert not problems, (page.viewport_size, problems[:4])


def test_upgrade(browser, base):
    # Pass a previously built 1.9.0 docs/index.html via SILA_BASE_HTML.
    page = browser.new_page(viewport=PHONE, service_workers="block")
    page.add_init_script("window.__TEST__=true")
    page.goto(base + "previous.html")
    page.wait_for_function("!!window.__ui")
    assert page.evaluate("__ui.version") == "1.9.0"
    page.evaluate("""() => {
        const s=__S(), d=__ui.today();
        s.body=[{d,kg:91.5,waist:97}];
        s.workouts=[{id:'prev',day:'A',d,ex:[{e:'bench',s:[[180,9,8,0]]}]}];
        s.food.log=[{d,kcal:1700,p:170,f:52,c:140,fib:23}];
        __ui.render(false);
    }""")
    page.locator('[data-act="start"][data-d]').first.click()
    page.locator('[data-in="w"]').first.fill("46")
    page.wait_for_function("localStorage.getItem('sila-app-v2') === JSON.stringify(__S())")
    before = page.evaluate("__S()")
    page.goto(base)
    page.wait_for_function("!!window.__ui")
    assert page.evaluate("__S()") == before
    assert page.locator('[data-in="w"]').first.input_value() == "46"
    page.context.close()
    print("PASS  1.9.0 state including active exercise is unchanged after upgrade")


def test_motion(browser, base):
    page = browser.new_page(viewport=DUO, reduced_motion="no-preference", is_mobile=True,
                            has_touch=True, service_workers="block")
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.set_default_timeout(4500)
    page.goto(base)
    art = page.locator(".weight-art")
    art.wait_for()
    assert art.evaluate("e=>getComputedStyle(e).animationName") == "lift-in"
    page.wait_for_function("getComputedStyle(document.querySelector('.weight-art')).opacity==='1'")
    page.emulate_media(reduced_motion="reduce")
    assert art.evaluate("e=>getComputedStyle(e).animationName") == "none"
    page.emulate_media(reduced_motion="no-preference")
    page.locator('[data-act="start"][data-d="A"]').tap()
    page.locator('[data-act="jumpEx"][data-i="2"]').tap()
    page.wait_for_selector('.session-map [data-i="2"][aria-current]')
    check_layout(page)
    assert not errors, errors
    page.context.close()
    print("PASS  animations, reduced motion and exercise jump")


def test_cover(browser, base):
    # 1398 x 2034 screenshot at 3x, with a 252 physical pixel status column.
    cover = {"width": 466, "height": 678}
    page = browser.new_page(viewport=cover, screen=cover,
                            is_mobile=True, has_touch=True, reduced_motion="reduce",
                            color_scheme="dark", service_workers="block")
    page.set_default_timeout(4500)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    # iOS initially excludes the column. Simulate that one measurement, letting
    # the real browser handle layout/taps in its full 466 × 678 viewport.
    page.add_init_script("""window.__FORCE_FIT=true;
        const original = Object.getOwnPropertyDescriptor(window, 'innerWidth');
        Object.defineProperty(window,'innerWidth',{configurable:true,get(){
            if (document.querySelector('meta[name=viewport]')?.content.startsWith('width=466')) {
                if (original) Object.defineProperty(window,'innerWidth',original);
                else delete window.innerWidth;
                return 466;
            }
            return 382;
        }});
        localStorage.setItem('sila-web',JSON.stringify({welcomed:true,lastExport:Date.now()}));""")
    page.goto(base)
    page.wait_for_selector("html.has-col")
    assert page.evaluate("document.querySelector('meta[name=viewport]').content.includes('width=466')")
    page.wait_for_timeout(850)
    loc = page.locator

    def tab(section):
        loc('.tabs [data-t="' + section + '"]').tap()
        check_layout(page)

    def edge(selector):
        return loc(selector).first.evaluate("e=>e.getBoundingClientRect().right")

    def check_corner():
        assert abs(edge(".tabs") - 452) < 1
        assert loc(".colshade").count() == 0

    for scheme in ["dark", "light"]:
        page.emulate_media(color_scheme=scheme)
        tab("train")
        loc('[data-act=pickDay][data-d=B]').tap()
        assert edge(".day-picker") <= 368.5 and edge(".date-stamp") <= 368.5
        assert abs(edge(".hero") - 452) < 1 and abs(edge(".plan") - 452) < 1
        assert edge(".launch-btn") >= 434
        check_corner()
        # Scroll the right ends of both cards through the former clock overlay.
        for selector in [".launch-btn", ".plan-row summary"]:
            assert loc(selector).first.evaluate("""el => {
                window.scrollBy(0, el.getBoundingClientRect().top - 102);
                const r = el.getBoundingClientRect();
                const y = r.top + r.height / 2;
                return y < 236 && el.contains(document.elementFromPoint(410, y));
            }"""), selector
        page.evaluate("window.scrollTo(0,0)")
        for section in ["history","progress","food","more"]:
            tab(section)
            check_corner()
        loc('[data-act=web][data-w=fill]').scroll_into_view_if_needed()
        assert abs(edge(".tabs") - 452) < 1
    tab("train")
    loc('[data-act=start][data-d=B]').tap()
    assert edge(".session-map") <= 368.5 and abs(edge(".wo-stream") - 452) < 1
    check_corner()
    loc('[data-act=woMenu]').tap()
    assert loc("#sheet").bounding_box()["y"] >= 236
    loc('[data-act=closeSheet]').tap()
    page.set_viewport_size(DUO)
    page.wait_for_selector("body.wide-session")
    page.wait_for_selector("html:not(.has-col)")
    check_layout(page)
    assert not errors, errors
    page.context.close()
    print("PASS  folded Duo status area, full width controls, scrolling and unfolding")


def test_dishes(browser, base):
    page = browser.new_page(viewport=PHONE, is_mobile=True, has_touch=True, service_workers="block",
                            reduced_motion="reduce")
    page.set_default_timeout(4000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(base)
    page.wait_for_function("!!window.__ui")
    loc = page.locator
    loc('.tabs [data-t=food]').tap()

    def ids():
        return page.evaluate("__S().food.items.map(i=>i.id)")

    def point(index):
        box = loc("#foodList .nm").nth(index).bounding_box()
        return (round(box["x"] + 30), round(box["y"] + box["height"]/2))

    def align():
        page.evaluate("scrollBy(0,document.querySelector('#foodList').getBoundingClientRect().top-150)")

    def hold(index):
        page.mouse.move(*point(index))
        page.mouse.down()
        loc(".dish-preview").wait_for()

    before = ids()
    align()
    loc("#foodList .nm").first.tap()
    loc("#sheet.open").wait_for()
    loc("#sheet [data-act=closeSheet]").first.tap()
    align()
    hold(0)
    page.mouse.move(*point(2))
    page.mouse.up()
    assert ids()[:3] == [before[1],before[2],before[0]]
    assert not loc("#sheet.open").count()
    page.reload()
    page.wait_for_function("!!window.__ui")
    assert ids()[2] == before[0]
    align()
    hold(2)
    page.mouse.move(*point(0))
    page.mouse.up()
    assert ids() == before
    hold(0)
    y = page.evaluate("scrollY")
    page.mouse.move(92, 756)
    page.wait_for_function("y=>scrollY>y+30", arg=y)
    page.keyboard.press("Escape")
    page.mouse.up()
    assert ids() == before and not loc(".dish-preview").count()

    # The two chosen dishes are separated by an unselected one.
    page.evaluate("""() => {const f=__S().food; f.day={d:__ui.today(),por:{[f.items[0].id]:1,[f.items[2].id]:2}};
        __ui.render(false); scrollTo(0,0)}""")
    loc('[data-act=foodMode][data-mode=selected]').tap()
    saved = page.evaluate("__S().food.day")
    hold(1)
    page.mouse.move(*point(0))
    page.mouse.up()
    assert ids() == [before[2],before[1],before[0]] + before[3:]
    assert page.evaluate("__S().food.day") == saved
    loc('[data-act=foodSort]').tap()
    align()
    hold(0)
    page.mouse.move(*point(1))
    page.mouse.up()
    assert ids()[:3] == [before[1],before[2],before[0]]
    loc('[data-act=foodSort]').tap()
    loc('[data-act=foodMode][data-mode=all]').tap()
    align()

    if browser.browser_type.name == "chromium":
        # Native touch dispatch exercises the scroll/long-press arbitration.
        client = page.context.new_cdp_session(page)

        def touch(kind, pos=None):
            points = [] if pos is None else [{"x":pos[0],"y":pos[1]}]
            client.send("Input.dispatchTouchEvent", {"type":"touch"+kind,"touchPoints":points})

        order = ids()
        touch("Start",point(0))
        loc(".dish-preview").wait_for()
        touch("Move",point(2))
        touch("End")
        page.wait_for_timeout(150)
        assert ids() == order[1:3]+[order[0]]+order[3:]
        assert not loc("#sheet.open").count()
        order = ids()
        touch("Start",point(0))
        loc(".dish-preview").wait_for()
        touch("Move",point(2))
        touch("Cancel")
        assert ids() == order and not loc(".dish-preview").count()
        y = page.evaluate("scrollY")
        touch("Start",point(3))
        touch("Move",point(2))
        touch("Move",point(1))
        touch("End")
        page.wait_for_function("y=>scrollY>y+10", arg=y)
        assert ids() == order and page.evaluate("__S().food.day") == saved
    assert not errors, errors
    page.context.close()
    print("PASS  dish hold, reorder, auto-scroll, cancel, filtered slots, portions and reload")


def test_app(browser, base, server):
    errors = []
    page = browser.new_page(viewport=PHONE, color_scheme="dark", has_touch=True,
                            is_mobile=True, reduced_motion="reduce", timezone_id="America/Los_Angeles")
    page.set_default_timeout(4500)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("request", lambda r: errors.append(r.url) if r.url.startswith("http") and not r.url.startswith(base) else None)
    page.goto(base)
    page.wait_for_function("!!window.__ui")
    loc = page.locator

    def tab(name):
        loc('.tabs [data-t="' + name + '"]').click()

    def act(name, selector=""):
        loc('[data-act="' + name + '"]' + selector).first.click()

    def state():
        return page.evaluate("__S()")

    def reload():
        page.reload()
        page.wait_for_function("!!window.__ui")

    for key in ["B", "C", "A"]:
        act("pickDay", f'[data-d="{key}"]')
        assert loc(".plan-row").count() > 0
        check_layout(page)
    loc(".plan-row summary").first.click()
    assert loc(".plan-detail").first.is_visible()
    tab("history")
    assert loc(".hist-item").count() == 0
    tab("progress")
    assert loc(".trends .empty").is_visible()
    tab("more")
    act("appearance", '[data-mode="light"]')
    reload()
    assert loc("html").get_attribute("data-theme") == "light"
    act("appearance", '[data-mode="auto"]')
    assert loc("html").get_attribute("data-theme") == "dark"
    print("PASS  empty journal, plans and appearance")

    # Dates are relative to the browser's local day, including month boundaries.
    page.evaluate("""() => {
        const d = n => {
          const date = new Date();
          date.setDate(date.getDate() + n);
          return [date.getFullYear(), String(date.getMonth()+1).padStart(2,'0'), String(date.getDate()).padStart(2,'0')].join('-');
        };
        const s = __S();
        s.workouts = [-8,-6,-1,0].map((n,i) => ({ id:'mock'+i, d:d(n), day:'A',
          ex:[{ e:'bench', s:[[45,8,null,1],[180+i*5,8,8,0],[170,8,9,0]] }]}));
        s.body = [{d:d(-3),kg:90,waist:98},{d:d(0),kg:89,waist:97}];
        s.food.day = {d:d(0),por:{}};
        s.food.log = [-7,-6,0].map((n,i) => ({d:d(n),kcal:1400+i*100,p:140+i*10,f:55,c:110,fib:20}));
        __ui.persist(); __ui.render(false);
    }""")
    prior = state()
    tab("history")
    act("calendarDay", ".today")
    assert loc(".hist-item").count() == 1
    act("histOpen")
    act("histEdit")
    for j in range(3):
        act("done", f'[data-i="0"][data-j="{j}"]')
    act("finish")
    assert loc("#sheet.open").is_visible() and not loc('[data-act="finishSave"]').count()
    act("closeSheet")
    act("woMenu")
    act("woCancel")
    act("woCancel")
    assert state()["workouts"] == prior["workouts"]
    tab("history")
    act("monthShift", '[data-n="-1"]')
    act("monthShift", '[data-n="1"]')
    act("allDates")
    assert loc(".hist-item").count() == 4

    tab("progress")
    for key, value in [("sets", 6), ("volume", 8640), ("kg", 89.5), ("waist", 97.5), ("kcal", 1550), ("p", 155)]:
        act("metric", f'[data-key="{key}"]')
        result = loc(".trends .ch-val").inner_text()
        assert float(result.split()[0]) == value, (key, result, value)
        loc(".trends .lc").tap()
        assert loc(".lc-tip").first.is_visible()
    assert loc(".delta").inner_text().startswith("+15 ")
    for span in [30, 90, 7]:
        act("period", f'[data-days="{span}"]')
        check_layout(page)
    act("chartsOpen")
    assert loc('[data-in="chartEx"]').input_value() == "bench"
    act("chM", '[data-v="kc"]')
    act("chRg", '[data-v="30"]')
    check_layout(page)
    act("back")
    print("PASS  calendar, chart tooltips, prior period, six metrics and three ranges")

    tab("food")
    act("por", '[data-id="f1"][data-d="0.5"]')
    act("foodMode", '[data-mode="selected"]')
    assert loc(".food-row").count() == 1
    loc('[data-in="por"]').first.fill("1,5")
    loc('[data-in="por"]').first.blur()
    assert loc(".food-row .nm small").inner_text().startswith("170 ккал")
    assert loc(".ring b").inner_text() == "170"
    act("resetPor")
    act("closeSheet")
    assert state()["food"]["day"]["por"] == {"f1": 1.5}
    act("saveDay")
    check_layout(page)
    act("saveDayGo")
    assert state()["food"]["log"] == prior["food"]["log"]
    loc("#allowReplace").check()
    act("saveDayGo", ":not([data-reset])")
    assert state()["food"]["log"][-1]["kcal"] == 170
    assert state()["food"]["log"][:-1] == prior["food"]["log"][:-1]
    act("foodMode", '[data-mode="all"]')
    loc('[data-in="foodQ"]').fill("протеин")
    assert loc(".food-row").count() == 2
    loc('[data-in="foodQ"]').fill("")
    page.evaluate("window.scrollTo(0,950)")
    loc(".mini-food.show").wait_for()
    assert "170" in loc(".mini-food").inner_text()
    act("sumTop")
    page.wait_for_function("window.scrollY===0")
    act("foodLog")
    check_layout(page)
    act("back")
    print("PASS  portions, search, filtering, reset cancellation, explicit overwrite")

    tab("train")
    act("pickDay", '[data-d="A"]')
    act("start", '[data-d="A"]')
    act("cardioToggle")
    loc("#cd_mi").fill("1.25")
    act("cardioToggle")
    act("jumpEx", '[data-i="1"]')
    page.wait_for_function("document.querySelector('[data-i=\"1\"][data-act=jumpEx]').hasAttribute('aria-current')")
    inp = loc('[data-in="w"][data-i="1"]').first
    inp.fill("65")
    page.set_viewport_size(DUO)
    page.wait_for_selector("body.wide-session")
    assert inp.input_value() == "65"
    assert loc(".session-map [aria-current]").get_attribute("data-i") == "1"
    act("jumpEx", '[data-i="0"]')
    first_weight = loc('[data-in="w"][data-i="0"]').first
    weight = first_weight.input_value()
    first_weight.fill("")
    act("done", '[data-i="0"][data-j="0"]')
    assert not state()["active"]["ex"][0]["sets"][0]["done"]
    first_weight.fill(weight)
    act("done", '[data-i="0"][data-j="0"]')
    reload()  # no delay before navigation
    assert state()["active"]["ex"][0]["sets"][0]["done"]
    assert state()["active"]["cardio"]["mi"] == 1.25
    assert state()["active"]["ex"][1]["sets"][0]["w"] == 65
    assert loc(".session-map strong").inner_text().startswith("1 /")
    assert loc(".timer").is_visible()
    assert loc(".timer").bounding_box()["x"] + loc(".timer").bounding_box()["width"] < loc(".wo-stream").bounding_box()["x"]
    act("restAdj", '[data-d="15"]')
    act("restClear")
    act("jumpEx", '[data-i="1"]')
    act("done", '[data-i="1"][data-j="0"]')
    act("rpePick", '[data-v="8"]')
    act("restClear")
    assert state()["active"]["ex"][1]["sets"][0]["rpe"] == 8
    for width, height, column in [(951,669,98),(844,600,0),(720,600,0),(669,951,0),(360,740,0),(390,844,0),(951,669,0)]:
        page.set_viewport_size({"width":width,"height":height})
        page.evaluate("w => document.documentElement.style.setProperty('--col',w+'px')", column)
        page.wait_for_function("() => document.querySelector('.wo-stream').offsetWidth>0")
        check_layout(page)
        right = loc(".wo-stream").evaluate("el=>el.getBoundingClientRect().right")
        assert right <= width - column + 1, (width, column, right)
    act("finish")
    act("finishSave", ":not([data-copy])")
    reload()
    saved = state()
    assert saved["workouts"][:-1] == prior["workouts"]
    assert saved["workouts"][-1]["cardio"]["mi"] == 1.25
    assert saved["workouts"][-1]["ex"][1]["s"][0][:3] == [65,9,8]
    assert saved["body"] == prior["body"]
    print("PASS  exercise jump, folding, reload, timer, RPE, workout save, history integrity")

    for viewport in [PHONE, DUO]:
        page.set_viewport_size(viewport)
        for section in ["train","history","progress","food","more"]:
            tab(section)
            check_layout(page)
    with page.expect_download() as dl:
        act("web",'[data-w="export"]')
    backup = dl.value.path()
    original = json.loads(backup.read_text())
    assert original["workouts"] == saved["workouts"]
    with page.expect_file_chooser() as fc:
        act("web",'[data-w="import"]')
    fc.value.set_files(backup)
    act("web",'[data-w="importGo"]')
    assert state() == original
    print("PASS  five tabs on both screens and JSON backup round trip")
    page.evaluate("navigator.serviceWorker.ready.then(r => !!r.active)")
    page.wait_for_function("!!navigator.serviceWorker.controller")
    server.drop_pages = True  # both engines must actually use the service worker fallback
    response = page.reload()
    page.wait_for_function("!!window.__ui")
    assert server.dropped and response.from_service_worker and response.status == 200
    assert state()["workouts"] == saved["workouts"]
    assert not errors, errors
    print("PASS  cached reopen during page outage, no console errors")
    page.context.close()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        for engine in sys.argv[1:] or ["chromium", "webkit"]:
            target = getattr(playwright, engine)
            browser = target.launch(executable_path=os.getenv(engine.upper() + "_BIN") or target.executable_path)
            print(engine, browser.version)
            try:
                with serve() as (url, server):
                    if os.getenv("SILA_BASE_HTML"):
                        test_upgrade(browser, url)
                    test_dishes(browser, url)
                    test_cover(browser, url)
                    test_motion(browser, url)
                    test_app(browser, url, server)
            finally:
                browser.close()
