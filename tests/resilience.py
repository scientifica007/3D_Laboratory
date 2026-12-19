"""Exercise repeated prepared visits and a storage failure in a disposable browser."""
import json
import os
from pathlib import Path
import sys

from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
out = Path(os.getenv("VLAB_TEST_OUT", root / "evidence"))
out.mkdir(parents=True, exist_ok=True)


def run(pw, engine):
    if engine == "firefox":
        browser = pw.firefox.launch(
            headless=not bool(os.getenv("DISPLAY")),
            firefox_user_prefs={"webgl.force-enabled": True, "webgl.allow-software": True},
        )
    else:
        browser = pw.chromium.launch(
            executable_path=os.getenv("CHROMIUM_BINARY"),
            args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
        )
    page = browser.new_page(offline=True, accept_downloads=True, viewport=dict(width=1366, height=768))
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda r: errors.append(r.url) if r.url.startswith(("http:", "https:")) else None)

    def click(act):
        page.locator('[data-act="' + act + '"]:visible').first.click()

    def training():
        return page.evaluate("()=>localStorage.getItem('virtulab.session.v1')")

    page.goto((root / "index.html").as_uri())
    page.locator("#loader").wait_for(state="hidden")
    page.keyboard.press("m")
    click("go:CHM")
    page.keyboard.press("j")
    click("close")
    initial = training()
    assert initial
    page.keyboard.press("F8")
    for turn in range(4):
        # First pass advances automatically. Revisit each rated case on later passes.
        page.evaluate("""turn => {
            function choose(key) {
                const el = [...document.querySelectorAll('[data-act="' + key + '"]')]
                    .find(x => x.getClientRects().length);
                if (!el || el.disabled) throw Error(key);
                el.click();
            }
            for (let n=0; n<12; n++) {
                if (turn || n===0) choose('pilot:'+n);
                choose('rate:ok');
            }
            if (document.querySelectorAll('.tourCell.ok').length !== 12) throw Error('count');
        }""", turn)
        assert training() == initial

    # Only review writes in the temporary page are affected, no disk is filled.
    page.evaluate("""() => {
        const set = Storage.prototype.setItem;
        Storage.prototype.setItem = function(k,v) {
            if (k.startsWith('virtulab.panel.')) throw new DOMException('full','QuotaExceededError');
            return set.call(this,k,v);
        };
    }""")
    click("pilot:10")
    click("rate:revise")
    assert page.locator(".tourFoot .warn").count() == 1
    with page.expect_download() as download:
        click("tourExport")
    report = json.loads(download.value.path().read_text(encoding="utf-8"))
    assert not report["environment"]["storage"]
    assert report["totals"]["revise"] == 1 and report["totals"]["reviewed"] == 12
    assert report["entries"]["block"]["rating"] == "revise"
    assert len(report["entries"]) == 12
    assert all(v["previousVisits"] >= 3 for v in report["entries"].values())
    assert initial == training()
    click("tourExit")
    assert initial == training()
    page.reload()
    page.locator("#loader").wait_for(state="hidden")
    page.keyboard.press("F8")
    # The download contains the last edit. The local copy keeps its last successful state.
    assert page.locator(".tourCell.ok").count() == 12
    assert json.loads(training())["session"] == json.loads(initial)["session"]
    assert not errors, errors
    data = dict(engine=engine, version=browser.version, synthetic=True, successfulVisits=48,
                quotaWarning=True, latestEditExported=True, previousSaveRecovered=True,
                mainSaveUnchanged=True, runtimeErrors=0, externalRequests=0)
    (out / (engine + "-storage.json")).write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
    print(engine, "Repeated visits, warning, export and recovery passed", flush=True)
    browser.close()


with sync_playwright() as pw:
    for engine in sys.argv[1:] or ("firefox", "chromium"):
        run(pw, engine)
