"""End-to-end offline checks. Requires playwright Python and a WebGL2 browser.
Set CHROMIUM_BINARY to use an installed Chromium. For Firefox on Linux
use a graphical display (hardware or software GL). No web server required.
"""
import json, os, sys, time, statistics, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
dest = Path(os.getenv("VLAB_TEST_OUT", root / "evidence"))
dest.mkdir(exist_ok=True, parents=True)

def suite(engine):
    results,errors,network = [],[],[]
    def check(title, condition):
        assert condition, title
        results.append(title)
        print(engine, "PASS", title, flush=True)
    def log_error(e):
        errors.append(str(e))
        print(engine, str(e)[:250], flush=True)
    with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
        if engine == "firefox":
            browser = pw.firefox.launch(headless=not bool(os.getenv("DISPLAY")),firefox_user_prefs={
                "webgl.force-enabled":True, "webgl.allow-software":True})
        else:
            browser = pw.chromium.launch(headless=True,executable_path=os.getenv("CHROMIUM_BINARY"),
                args=["--use-angle=swiftshader","--enable-unsafe-swiftshader"])
        ctx=browser.new_context(viewport={"width":1280,"height":760},accept_downloads=True,offline=True)
        t=ctx.new_page()
        t.on("pageerror",log_error)
        t.on("request",lambda r:network.append(r.url) if r.url.startswith(("http:","https:")) else None)
        t.on("console",lambda msg:log_error(msg.text) if msg.type=="error" else None)
        t.set_default_timeout(32000)
        def q(a):
            return t.locator('[data-act="'+a+'"]:visible').first
        def click(a):
            q(a).click()
        def press(k):
            t.keyboard.press(k)
        def idle():
            t.evaluate("()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())))")
        def shot(name):
            if engine != "firefox": return
            idle()
            t.screenshot(path=str(dest/(name+'.jpg')),quality=91)
        def state():
            return t.evaluate("()=>JSON.parse(localStorage.getItem('virtulab.session.v1'))")
        def export(kind):
            with t.expect_download() as info: click(kind)
            path=Path(tmp)/(kind+".json")
            info.value.save_as(path)
            return json.loads(path.read_text())
        def act_many(steps):
            # Programmatic clicks use the same DOM handlers for repeated doses.
            t.evaluate("""steps=>steps.forEach(a=>{
                const el=document.querySelector('#panel [data-act="'+a+'"]');
                if(!el) throw new Error('missing '+a); el.click()
            })""",steps)
            idle()
        t.goto((root/"index.html").as_uri())
        t.locator('#loader').wait_for(state='hidden')
        idle()
        check("offline boot and WebGL 2",t.evaluate("!!document.querySelector('canvas').getContext('webgl2')"))
        check("Arabic RTL landing",t.locator('html').get_attribute("dir")=="rtl" and 'EXT' in t.locator('#location').inner_text())
        shot('01-entrance')
        # Walk continuously into the main door. Do not call the internal move function.
        t.keyboard.down('w')
        try:
            t.wait_for_function("()=>document.querySelector('#hot').innerText.includes('باب')",timeout=75000)
            t.wait_for_function("()=>JSON.parse(localStorage.getItem('virtulab.session.v1')).world.pose[1]<20.55",timeout=75000)
        finally:
            t.keyboard.up('w')
        idle()
        pos=state()['world']['pose']
        check("closed door collision while walking",20.33<pos[1]<20.55)
        press('e');idle()
        check("open entrance via E",state()['world']['open'].get('D-ADM'))
        t.keyboard.down('ArrowUp')
        try:t.wait_for_function("()=>document.querySelector('#location').innerText.includes('ADM')",timeout=45000)
        finally:t.keyboard.up('ArrowUp')
        idle()
        check("walk inside",any(e['type']=='walk' and e['target']=='ADM' for e in state()['events']))
        click("go:ADM") if q('go:ADM').count() else press("m")
        if t.locator('#panel').is_visible():click('go:ADM')
        press('q');click('interact:D-ADM');click('close')
        check("close entrance from inside",state()['world']['open']['D-ADM']==False)
        idle();shot("02-lobby")
        t.mouse.move(510,380);t.mouse.down();t.mouse.move(588,321,steps=3);t.mouse.up();idle()
        check("drag changes yaw and pitch",abs(state()['world']['pose'][2])>.05 and state()['world']['pose'][3]>0)
        press("m");t.locator('[data-layer="1"]').check();t.locator('[data-layer="9"]').check()
        check("map shows 20 units and two layers",t.locator('#plan g[data-act]').count()==20 and t.locator('#plan polyline').count()==2)
        shot("03-map")
        t.fill('#filter','STO')
        check("inventory search",t.locator('.roomlist [data-act="go:STO"]:visible').count()>=4)
        def go(code):
            if not t.locator('#panel').is_visible():press("m")
            click("go:"+code);idle()
        def walk_until(check_js):
            t.keyboard.down("w")
            try:t.wait_for_function(check_js, timeout=75000)
            finally:t.keyboard.up("w")
            idle()
        go("STO-N")
        check("STO-N viewpoint in corridor", "COR" in t.inner_text("#location"))
        press("q");click("interact:D-STO-N");click("close");idle();shot("09-store-entrance")
        walk_until("()=>JSON.parse(localStorage.getItem('virtulab.session.v1')).world.pose[1]>16.3")
        check("walk through north store door, past racks, cabinet and counter", "STO" in t.inner_text("#location") and state()['world']['pose'][1]>16.3)
        go("BAL-S");shot("10-intake-scale")
        check("stand in front of balance in SMP", "SMP" in t.inner_text("#location") and "ميزان الاستقبال" in t.inner_text("#hot"))
        press("q");click("interact:BAL-S")
        check("identify balance",state()['events'][-1]['target']=='BAL-S')
        click("close");go("WST");press("q");shot("11-nearby-waste")
        items=t.locator('#content [data-act^="interact:"]').evaluate_all("a=>a.map(b=>b.dataset.act).sort()")
        check("WST Q only local bins",items==['interact:W-01','interact:W-02','interact:W-03'] and not t.locator('#content [data-act^="go:"],#content [data-act^="object:"]').count() and 'عينة الماء' not in t.inner_text("#content"))
        ev=state()["events"][-1]
        check("Q snapshot with pose and local distances",ev["type"]=="proximity" and ev["location"]=="WST" and len(ev["pose"])==4 and all(o["m"]<=3.42 for o in ev["after"]["visible"]))
        click('interact:W-02');click('close')
        go("MB-ENTRY");press("q");click("interact:D-MB");click("close")
        walk_until("()=>document.querySelector('#location').innerText.includes('MB')")
        check("walk from corridor through MB door",state()['world']['open']['D-MB'] and 'MB' in t.inner_text('#location'))
        go('MB');shot('12-microbiology')
        walk_until("()=>JSON.parse(localStorage.getItem('virtulab.session.v1')).world.pose[0]>27")
        check("walk into east annex without hitting former wall",state()["world"]["pose"][0]>27 and "MB" in t.inner_text("#location"))
        go('MB-OPT1');press('q');click('interact:MB-OPT1');click('observe:4')
        check("optical field observation",state()["events"][-1]["after"]=={"count":4,"expected":4})
        shot("13-observation");click('close')
        go('MB-REG');press('q');click('interact:MB-REG')
        check("local record of synthetic observation",'MB-OPT1' in t.inner_text("#content"))
        click('close');press('m')
        click("go:STO");press('q')
        check('cabinet closed conceals flask',q('interact:flask').count()==0)
        click('interact:cabinet');click('interact:drawer')
        check('objects visible in open cabinet and drawer',q('interact:flask').count()==1 and q('interact:pipette').count()==1)
        click("close");shot('04-store')
        press('q');click('interact:pipette');click('interact:tray')
        check('pipette returned',state()['world']['items']['pipette'][0]=='tray')
        click('interact:drawer');click('interact:flask');click('close')
        check('flask held',state()['world']['hand']=='flask')
        click('map');click('go:PRE');press('q');click('interact:PRE');click('close')
        check('object carried between rooms and placed',state()['world']['items']['flask'][0]=='PRE' and state()['world']['hand'] is None)
        t.reload();t.locator('#loader').wait_for(state='hidden');idle()
        check('restore after reload',state()['world']['items']['flask'][0]=='PRE' and state()['world']['open']['cabinet'] and not state()['world']['open']['drawer'] and 'PRE' in t.locator('#location').inner_text())
        press('Home');idle()
        check('safe return',state()['world']['pose'][:2]==[0,30])
        press('p')
        t.locator('[data-set="lang"]').select_option('1')
        check('French interface',t.locator('html').get_attribute('lang')=='fr' and 'Réglages' in t.inner_text('header'))
        t.locator('[data-set="lang"]').select_option('2')
        check('English interface',t.locator('html').get_attribute('lang')=='en' and t.locator('html').get_attribute('dir')=='ltr')
        t.locator('[data-set="lang"]').select_option('0')
        t.locator('[data-set="quality"]').select_option('0');click('night');click('close');idle()
        check('night and low quality',state()['world']['night'] and t.evaluate("JSON.parse(localStorage.getItem('virtulab.settings.v1')).quality") == 0)
        press('p');click('night');t.locator('[data-set="quality"]').select_option("1");click('close')
        press('r');click('station:SMP');click('inspect');click('receive:accept')
        check('inspect and register',state()['intake']=='accept' and state()['checked']>0)
        shot('05-intake')
        click('dispatch');click('station:CHM');click('close');idle()
        check('dispatch and arrive at bench',state()['world']['items']['sample'][0]=='CHM' and 'CHM' in t.inner_text('#location'))
        shot('06-laboratory')
        click('lab');click('ppe')
        def aliquot(k):
            act_many(['op:'+k+':50','op:buffer','op:indicator','op:mix'])
        aliquot('control')
        act_many(['op:dose:5','op:dose:5','op:measure'])
        check('reference titration',state()['lab']['results'][-1]['result']==200.18)
        before=state()["lab"]
        click('method:DIL-01');t.fill('#v3','30');click('calculate')
        check("shared bench dilution exercise","30 mg/L" in t.inner_text("#calculation") and state()["events"][-1]["after"]["correct"])
        shot('14-bench-activities')
        click('method:VOL-01');click('calculate')
        check("1 to 1 titration with initial reading",state()["events"][-1]["after"]["expected"]==5 and "12.5 mL" in t.inner_text("#calculation"))
        t.fill("#v3","0.5");click("calculate")
        check("reject reversed readings",t.locator("#toast").is_visible() and not t.inner_text("#calculation"))
        click("method:TH-01")
        check("same physical bench preserves hardness state",before==state()['lab'] and state()["events"][-1]["target"]=="CHM-B01")
        for i in range(2):
            click('op:empty');aliquot('sample')
            act_many(['op:dose:5']*2+['op:dose:1']*3+['op:dose:0.5'])
            check('violet approach '+str(i+1),'بنفسجي' in t.inner_text('.measure'))
            act_many(['op:dose:0.1']*4+['op:measure'])
        check('blue replicated endpoint','أزرق' in t.inner_text('.measure') and len(state()['lab']['results'])==3)
        shot('07-titration')
        click('report');t.select_option('#choice','issue');t.fill('#memo','QC + A/B');click('decide')
        d=state()['decisions'][-1]
        check('release after self-assessment',d['issued'] and d['mean']==278.25 and d['verdict']=='sound')
        shot('08-evaluation')
        t.locator('#content [data-act^="evidence:"]').first.click()
        check('evidence opens the original event',t.locator('pre').count()==1 and 'refs' in t.inner_text('pre'))
        click('last')
        j=export('export')
        check('activity JSON downloaded',j['decisions'][-1]['issued'] and 'hidden' not in j and 'settings' not in j)
        click('close');press('p');backup=export('backup')
        check('backup downloaded',backup['hidden']['sample']>0 and backup['events'])
        click('scenario');t.select_option('#case','T02');click('reset');click('inspect');click('receive:reject')
        click('report');t.select_option('#choice','reject');click('decide')
        check('T02 rejection with evidence',state()['decisions'][-1]['verdict']=='sound' and not state()['decisions'][-1]['issued'])
        click('close');press('p');t.once("dialog",lambda d:d.accept())
        t.locator('#import').set_input_files(str(Path(tmp)/'backup.json'))
        t.wait_for_function("""()=>JSON.parse(localStorage.getItem('virtulab.session.v1')).events.at(-1).target==='backup'""")
        check('restore original after second scenario',state()['session']==backup['session'] and state()['decisions'][-1]['issued'])
        press('j');click('report');t.select_option('#choice','issue');t.fill('#reported','27.8');click('decide')
        check('manual transcription fault prevents release',not state()['decisions'][-1]['issued'] and state()['decisions'][-1]['valid'])
        click('close');press('p');click('diagnostics');t.fill('#remark','Renderer check')
        data=export('diag')
        check('technical JSON separate and valid',all(data['checks'].values()) and data['notes']==['Renderer check'] and 'decisions' not in data and 'QC + A/B' not in json.dumps(data))
        click('close')
        press('p');click('scenario');t.select_option('#case','T03');click('reset')
        act_many(['inspect','receive:accept','dispatch','station:CHM','ppe'])
        aliquot('control')
        act_many(['op:dose:5','op:dose:5'])
        check('fault changes colour at nominal dose','أحمر' in t.inner_text('.measure'))
        act_many(['op:dose:1','op:dose:0.1','op:dose:0.05','op:measure','report','decide'])
        check('defective instrument identified from QC',any(m['rule']=='rigFault' for m in state()['decisions'][-1]['messages']))
        click('close');press('l');act_many(['op:empty','op:replace'])
        aliquot('control');act_many(['op:dose:5','op:dose:5','op:measure'])
        check('spare burette restores control reading',state()['lab']['results'][-1]['result']==200.18 and state()['lab']['rig']==2)
        click('close')
        press('p');t.locator('[data-set=static]').check();click('close');pos=state()['world']['pose']
        press('ArrowLeft');t.keyboard.down('w');t.wait_for_timeout(180);t.keyboard.up('w');idle()
        check('fixed motion mode',pos==state()['world']['pose'])
        press('p');t.locator('[data-set=static]').uncheck();click('close')
        check('no runtime errors',not errors and not data['errors'])
        check('no external requests',not network)
        # Evaluate repeated frames during continuous turning. Idle frames are not measured.
        press('Home');idle()
        t.keyboard.down('ArrowRight')
        try:
            times=t.evaluate("""async()=>{let ts=[];for(let i=0;i<20;i++)ts.push(await new Promise(r=>requestAnimationFrame(r)));return ts}""")
        finally:t.keyboard.up('ArrowRight')
        durations=[b-a for a,b in zip(times,times[1:])]
        report=dict(engine=engine,version=browser.version,viewport=[1280,760],quality='balanced',offline=True,assertions=results,
                    errors=errors,external_requests=network,load_ms=data['loadMs'],frames_ms=[round(v,2) for v in durations],
                    median_frame_ms=round(statistics.median(durations),2),mean_fps=round(1000/statistics.mean(durations),2),
                    bench_draw_calls=data['drawCalls'],bench_triangles=data['triangles'],memory=data['memory'])
        (dest/(engine+'.json')).write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
        print("DONE",engine,len(results),report["mean_fps"],flush=True)
        browser.close()
if __name__=="__main__":
    for engine in sys.argv[1:] or ['firefox','chromium']:
        suite(engine)

