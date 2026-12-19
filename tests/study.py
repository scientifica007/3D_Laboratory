"""Offline regression for the multi-session reader. All input here is synthetic."""
from pathlib import Path
import json
import hashlib
import sys
import os
import subprocess
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
out = Path(os.getenv("VLAB_TEST_OUT", root / "evidence"))
out.mkdir(parents=True,exist_ok=True)
page_path=root/"REVIEW.html"

def demo():
    source="import {demonstration} from './src/study-demo.mjs'; console.log(JSON.stringify(demonstration()))"
    return json.loads(subprocess.check_output(["node","--input-type=module","-e",source],cwd=root))

def file(name,value):
    raw=value if isinstance(value,str) else json.dumps(value)
    return {"name":name+".json","mimeType":"application/json","buffer":raw.encode()}

def run(p,engine):
    browser=p.firefox.launch(headless=not bool(os.getenv("DISPLAY"))) if engine=="firefox" else p.chromium.launch(executable_path=os.getenv("CHROMIUM_BINARY"))
    t=browser.new_page(viewport={"width":1300,"height":810},offline=True,accept_downloads=True)
    errors=[]
    checks=[]
    def check(label,ok):
        assert ok,label
        checks.append(label)
    t.on("pageerror",lambda e:errors.append(str(e)))
    t.on("request",lambda r:errors.append(r.url) if r.url.startswith(("http:","https:")) else None)
    t.goto(page_path.as_uri())
    t.locator(".stat").first.wait_for(timeout=8000)
    def stats():
        return t.locator(".stat b").all_text_contents()
    def download():
        with t.expect_download() as download:
            t.click("#save")
        return json.loads(download.value.path().read_text())
    check("Labelled example",stats()==["3","3","2","1"] and download()["synthetic"])
    if engine=="firefox":
        t.screenshot(path=out/"31-study.jpg",quality=92,full_page=True)
    t.locator('[data-reason="TH-01/missingQC"]').click()
    check("Control omission filter with links",t.locator(".session").count()==1 and "غياب ضبط سابق" in t.inner_text("#details") and "→" in t.inner_text("#details"))
    t.locator('[data-reason="TH-01/missingQC"]').click()
    check("Clear cause filter",t.locator(".session").count()==3)
    t.select_option("#filter","repair")
    check("Repair filter",t.locator(".session").count()==2)
    t.locator(".session").last.click()
    check("Drilldown to linked observations","E" in t.inner_text("#details") and "استقرار" in t.inner_text("#details"))
    t.select_option("#filter","dual")
    check("Dual-method selection",t.locator(".session").count()==1)
    x,y,z=demo()
    x["events"][1]["before"]["memo"]="private text"
    x["summary"]={"observations":[{"code":"private text"}]}
    shorter={**x,"events":x["events"][:-1]}
    longer={**x,"events":[dict(reversed(list(e.items()))) for e in x["events"]]}
    preset=json.loads(json.dumps(z))
    preset["events"][1]["actor"]="preset"
    a=[file("short",shorter),file("private",longer),file("duplicate",x),file("independent",y),file("broken","{"),file("review",{"format":"virtulab-review-v1"}),file("case",preset)]
    t.locator("#files").set_input_files(a)
    t.wait_for_function("()=>document.querySelector('#notice').textContent.includes('#7')")
    data=download()
    check("Longest matching prefix and order-independent key comparison",stats()==["2","2","2","1"] and data["rows"][0]["file"]==2 and data["excluded"]["duplicates"]==[1,3])
    check("Exclude malformed, review and prepared files",data["excluded"]["invalid"]==[5,6] and data["excluded"]["prepared"]==[7])
    check("Count each session once per known reason",data["reasons"]==[dict(method="TH-01",code="missingQC",sessions=1),dict(method="PH-01",code="duplicate",sessions=1)])
    text=json.dumps(data)
    check("Do not export names, IDs or free text",not data["synthetic"] and all(v not in text for v in ["private","demo-","memo","time","pose","hidden"]))
    check("Reject supplied summaries",data["rows"][0]["notes"][0]["code"]=="confidence" and len(data["rows"][0]["notes"])==5)
    t.emulate_media(media="print")
    check("Printed view excludes filenames",not t.locator("#localName").is_visible())
    t.emulate_media(media="screen")
    t.set_viewport_size({"width":390,"height":790})
    check("Narrow screen without horizontal overflow",t.evaluate("document.documentElement.scrollWidth<=innerWidth"))
    q=json.loads(json.dumps(y))
    q["events"][1]["after"]["label"]="other"
    old={**z,"version":"0.2.0","events":z["events"][:3]}
    t.locator("#files").set_input_files([file("one",y),file("two",q),file("old",old)])
    t.wait_for_function("()=>document.querySelector('#notice').innerText.includes('تعارض')")
    result=download()
    check("Both divergent branches excluded",result["excluded"]["conflicts"]==[[1,2]] and result["totals"]["sessions"]==1)
    check("Legacy missing attempt count stays unknown",result["rows"][0]["attempts"] is None)
    t.locator("#files").set_input_files([file(str(i),z) for i in range(61)])
    t.wait_for_function("()=>document.querySelector('#notice').innerText.includes('تجاوز')")
    check("Batch size limit preserves previous group",result==download())
    t.click("#clear")
    check("Clear discards group",t.locator(".session").count()==0 and t.locator("#save").is_disabled())
    t.click("#sample")
    check("Demo is separate",stats()==["3","3","2","1"] and download()["synthetic"])
    check("Offline without exceptions or external requests",not errors)
    report=dict(synthetic=True,engine=engine,version=browser.version,offline=True,errors=errors,sha256=hashlib.sha256(page_path.read_bytes()).hexdigest(),assertions=checks)
    (out/(engine+"-study.json")).write_text(json.dumps(report,indent=2)+"\n")
    print(engine, len(checks),"offline study checks passed",flush=True)
    browser.close()

if __name__=="__main__":
    if not __debug__:
        raise RuntimeError("Enable assertions")
    with sync_playwright() as p:
        for k in sys.argv[1:] or ("firefox","chromium"):
            run(p,k)

