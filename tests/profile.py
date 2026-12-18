"""CPU renderer observations. Hold a turn key and time 60 animation intervals."""
from pathlib import Path
import json,os,statistics,sys
from playwright.sync_api import sync_playwright
base=Path(__file__).resolve().parents[1]
out=Path(os.getenv("VLAB_TEST_OUT",base/"evidence"))
with sync_playwright() as pw:
    for k in sys.argv[1:] or ("firefox","chromium"):
        br=pw.firefox.launch(headless=not bool(os.getenv("DISPLAY")),firefox_user_prefs={"webgl.force-enabled":True,"webgl.allow-software":True}) if k=='firefox' else pw.chromium.launch(executable_path=os.getenv('CHROMIUM_BINARY'),args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        pg=br.new_page(viewport={"width":1280,"height":760},offline=True)
        pg.on('pageerror',lambda e: print(str(e)))
        pg.goto((base/'index.html').as_uri())
        pg.locator('#loader').wait_for(state='hidden')
        def click(a): pg.locator('[data-act="'+a+'"]:visible').first.click()
        bench={}
        for q in [1,0]:
            pg.keyboard.press('p')
            pg.locator('[data-set=quality]').select_option(str(q))
            click('close')
            pg.keyboard.press('m');click('go:CHM')
            pg.wait_for_timeout(800)
            pg.keyboard.down('ArrowRight')
            try:
                times=pg.evaluate("""async()=>{const ts=[]; for(let i=0;i<65;i++)ts.push(await new Promise(r=>requestAnimationFrame(r)));return ts.slice(4)}""")
            finally:
                pg.keyboard.up('ArrowRight')
            dt=[b-a for a,b in zip(times,times[1:])]
            bench[['low','balanced'][q]]=dict(ms=[round(v,2) for v in dt],fps=round(1000/statistics.mean(dt),2),medianMs=round(statistics.median(dt),2),p95Ms=round(sorted(dt)[56],2))
            print(k,q,bench[['low','balanced'][q]]['fps'],flush=True)
        (out/(k+'-motion.json')).write_text(json.dumps(bench,indent=2)+'\n')
        if k=='firefox':
            ids=pg.evaluate("""()=>{const p=document.querySelector('#bar [data-act=map]');p.click();let ids=[...document.querySelectorAll('#plan g[data-act^="go:"]')].map(x=>x.dataset.act);return ids}""")
            assert len(ids)==20
            for i,kid in enumerate(ids):
                if i>0:pg.keyboard.press('m')
                click(kid)
                assert kid.split(':')[1] in pg.inner_text('#location')
            print("tested 20 room arrivals",flush=True)
            tab=br.new_page(viewport={"width":1240,"height":948})
            tab.set_content('<!doctype html><meta charset="utf-8"><style>body{margin:0}</style>'+(base/'docs/LABORATORY_LAYOUT.svg').read_text())
            tab.screenshot(path=str(out/'layout-check.png'))
        br.close()
