"""End-to-end PH-01 check using the compiled interface and virtual specimens only."""
import json
import os
from pathlib import Path
import sys
import tempfile
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
out = Path(os.getenv("VLAB_TEST_OUT", root / "evidence"))
out.mkdir(parents=True, exist_ok=True)

def run(pw, engine):
    if engine == "firefox":
        browser = pw.firefox.launch(headless=not bool(os.getenv("DISPLAY")),
             firefox_user_prefs={"webgl.force-enabled": True, "webgl.allow-software": True})
    else:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_BINARY"),
             args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    t = browser.new_page(viewport=dict(width=1280,height=760), offline=True, accept_downloads=True)
    t.set_default_timeout(18000)
    errors, requests, checks = [], [], []
    t.on("pageerror", lambda e: errors.append(str(e)))
    t.on("request", lambda r: requests.append(r.url) if r.url.startswith(("http:","https:")) else None)
    def check(name, value):
        assert value, name
        checks.append(name)
        print(engine, name, flush=True)
    def click(key):
        t.locator('[data-act="'+key+'"]:visible').first.click()
    def state():
        return t.evaluate("()=>JSON.parse(localStorage.getItem('virtulab.session.v1'))")
    def capture(name):
        if engine=="firefox":
            t.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
            t.screenshot(path=str(out/(name+".jpg")),quality=92)
    def portion(kind):
        click("ph:rinse")
        click("ph:"+kind)
        t.locator("#phMonitor[data-status=stable]").wait_for()
        click("ph:read")
    def start():
        t.goto((root/"index.html").as_uri())
        t.locator("#loader").wait_for(state="hidden")
    start()
    t.keyboard.press("r")
    for action in ("station:SMP","inspect","receive:accept","dispatch","station:CHM","ppe","op:control:25","op:water"):
        click(action)
    unfinished=state()["lab"]["flask"]
    click("station:PH-01")
    check("Instrument shortcut saves the unfinished titration",state()["lab"]["flask"]==unfinished)
    check("Local PH panel",t.locator(".phPanel").count()==1 and "PH-01" in t.inner_text("header"))
    click("ph:b7")
    check("Rinse evidence required",state()["ph"]["last"]["code"]=="rinseFirst")
    click("ph:rinse")
    t.evaluate("""()=>{for(const k of ['b7','read'])document.querySelector('[data-act="ph:'+k+'"]').click()}""")
    check("Early click preserved",state()["ph"]["last"]["code"]=="unstable")
    t.locator("#phMonitor[data-status=stable]").wait_for()
    click("ph:read")
    check("Reference potential and no pH before fit",len(state()["ph"]["points"])==1 and t.inner_text(".phValue")=="—")
    portion("b10")
    check("Calibration and stable graph",state()["ph"]["fit"]["efficiency"]==99.05 and t.locator('polyline').first.get_attribute('points') is not None)
    capture("26-ph-calibration")
    portion("check")
    check("Independent verification",state()["ph"]["check"]["valid"])
    portion("sample")
    check("A single measured portion consumes 25 mL",state()["lab"]["stock"]["sample"]==475)
    click("ph:read")
    check("Reading cannot be duplicated",state()["ph"]["last"]["code"]=="sealed")
    click("ph:issue")
    check("Missing pair prevented release",state()["ph"]["report"]["reason"]=="duplicate" and not state()["ph"]["report"]["issued"])
    t.reload()
    t.locator("#loader").wait_for(state="hidden")
    t.keyboard.press("m")
    t.fill("#filter","PH-01")
    click("go:PH-01")
    t.keyboard.press("q")
    check("PH-01 is reachable by map and nearby list",t.locator('[data-act="interact:PH-01"]').count()==1)
    click("interact:PH-01")
    check("Calibration, check and first sample restored",len(state()["ph"]["pair"])==1 and state()["ph"]["check"]["valid"])
    portion("sample")
    click("ph:issue")
    s=state()
    check("Release with two independent portions",s["ph"]["report"]["issued"] and s["ph"]["report"]["mean"]==8.35)
    check("TH stock and flask remain consistent",s["lab"]["stock"]["sample"]==450 and s["lab"]["flask"]==unfinished)
    capture("27-ph-sample")
    t.set_viewport_size(dict(width=390,height=800))
    check("Narrow PH panel",t.locator("#content").evaluate("e=>e.scrollWidth<=e.clientWidth+1"))
    t.set_viewport_size(dict(width=1280,height=760))
    click("journal");click("paired")
    check("Paired report keeps the pending method separate","8.35" in t.inner_text(".dual") and "دون قرار" in t.inner_text(".dual"))
    click("journal")
    with tempfile.TemporaryDirectory() as temp:
        with t.expect_download() as f:click("export")
        packet=Path(temp)/"activity.json"
        f.value.save_as(packet)
        data=json.loads(packet.read_text(encoding="utf-8"))
        check("pH observations and reference events exported",len(data["summary"]["ph"]["samples"])==2 and len(data["summary"]["ph"]["decisions"])==2)
        check("No hidden equipment state in activity","hidden" not in data and "ph" not in data)
        check("Corrections extracted from events",[v["code"] for v in data["summary"]["observations"]]==["stabilized","blocked","reissued"])
        click("replay")
        check("Replay opens at the last PH decision","E"+str(s["ph"]["report"]["id"])+" " in t.inner_text(".rp-now"))
        t.locator(".learning summary").click()
        capture("28-feedback")
        ref=t.locator(".learning button").last.inner_text()
        t.locator(".learning button").last.click()
        check("Feedback jumps to referenced event",ref+" " in t.inner_text(".rp-now"))
        t.locator("[data-filter]").select_option("denied")
        check("Recorded refusals match both counter and filter", [v["reason"] for v in data["summary"]["attempts"]]==["rinseFirst","unstable","sealed"]
              and t.locator(".rp-kpis bdi").last.inner_text()=="3" and t.locator("[data-scrub]").get_attribute("max")=="2")
        t.locator("[data-filter]").select_option("potentiometry")
        check("PH-only timeline",t.locator('[data-scrub]').get_attribute("max")==str(data["summary"]["tally"]["potentiometry"]-1))
        original=state()
        data["summary"]["observations"]=[]
        packet.write_text(json.dumps(data),encoding="utf-8")
        t.locator("[data-read]").set_input_files(packet)
        t.wait_for_function("()=>document.querySelector('.rp-top').innerText.includes('للقراءة')")
        check("Read-only feedback recomputed from source events",t.locator(".learning div").count()==3 and state()==original)
    click("close")
    t.keyboard.press("F8");click("pilot:14")
    check("Drift preset independently fails with good slope","0.05" in t.inner_text(".phVerdict"))
    click("ph:hold")
    capture("29-ph-block")
    t.locator("#phService summary").click()
    click("ph:replace")
    check("Replacement starts with clean evidence",t.locator(".phReport").count()==0 and "—" in t.inner_text(".phSummary"))
    click("tour");click("pilot:15");click("paired")
    check("Two distinct results in the prepared report","8.35" in t.inner_text(".dual") and "CaCO₃" in t.inner_text(".dual"))
    capture("30-paired")
    if engine=="chromium":
        pdf=t.pdf(format="A4",margin={"top":"14mm","bottom":"14mm","left":"12mm","right":"12mm"})
        assert pdf.count(b"/Type /Page\n")==1, "Expected a single A4 sheet"
    click("tourExit")
    check("Original training survived all presets",state()["lab"]==s["lab"] and state()["ph"]==s["ph"])
    for lang,name in [("1","Potentiométrie"),("2","Potentiometry")]:
        t.keyboard.press("p")
        t.locator('[data-set=lang]').select_option(lang)
        click("close");t.keyboard.press("l")
        check("PH interface "+lang,name in t.inner_text("header") and t.locator(".phValue").count()==1)
        click("close")
    check("Offline run without exceptions",not errors and not requests)
    blob=dict(engine=engine,version=browser.version,offline=True,assertions=checks,errors=errors,external_requests=requests)
    (out/(engine+"-ph.json")).write_text(json.dumps(blob,indent=2)+"\n",encoding="utf-8")
    print("DONE",engine,len(checks),flush=True)
    browser.close()

with sync_playwright() as pw:
    for engine in sys.argv[1:] or ("firefox","chromium"):
        run(pw,engine)
