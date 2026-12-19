"""Check walkable connections using the real scene. No test access in the shipped app."""
from pathlib import Path
import subprocess, tempfile, os, json,sys
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
out=Path(os.getenv("VLAB_TEST_OUT",root/"evidence"))
out.mkdir(parents=True,exist_ok=True)
with tempfile.TemporaryDirectory() as d, sync_playwright() as p:
    path=Path(d)
    (path/"probe.html").write_text('<!doctype html><meta charset=utf-8><script src="scan.js"></script>')
    subprocess.run([str(root/"node_modules/.bin/esbuild"),"tests/navigation.mjs","--bundle","--outfile="+str(path/"scan.js")],cwd=root,check=True)
    for engine in sys.argv[1:] or ["chromium"]:
        b=p.chromium.launch(executable_path=os.getenv("CHROMIUM_BINARY"),args=['--use-angle=swiftshader','--enable-unsafe-swiftshader']) if engine=="chromium" else p.firefox.launch(headless=not bool(os.getenv("DISPLAY")),firefox_user_prefs={"webgl.force-enabled":True,"webgl.allow-software":True})
        t=b.new_page(offline=True)
        errors=[]
        t.on('pageerror',lambda error: errors.append(str(error)))
        t.goto((path/"probe.html").as_uri(),timeout=90000)
        assert not errors, errors
        results=t.evaluate("()=>window.pathAudit")
        b.close()
        (out/(engine+"-paths.json")).write_text(json.dumps(results,indent=2)+"\n")
        badDoors={k:v for k,v in results["passes"].items() if not v["closed"] or v["depth"]<1.2 or not all(v["controls"])}
        blocked=[k for k,v in {**results["reached"],**results["access"]}.items() if v is None]
        print(engine,results["rooms"],len(results["passes"]),len(results["access"]),results["closedEntered"],len(results["reached"]),badDoors,blocked)
        assert results["rooms"]==20 and not results["closedEntered"] and not blocked and not badDoors

