"""R24 paired cold/warm catalogue input in both languages at 320/390/1280.
Q03_BEFORE=/path/to/before Q03_AFTER=/path/to/after Q03_OUT=/tmp/out CHROME=… python tests/r24-catalog-paired-profiles.py
Loopback Chromium only; no external site, profile, or user data.
"""
from pathlib import Path
from time import monotonic,sleep
from functools import partial
from threading import Thread,Lock
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from statistics import median
import os,re,json,platform
from playwright.sync_api import sync_playwright
out=Path(os.environ['Q03_OUT']);out.mkdir(parents=True,exist_ok=True)
builds={k:Path(os.environ['Q03_'+k.upper()]).resolve() for k in ('before','after')}
profiles=[(lang,width) for lang in ('ru','kk') for width in (320,390,1280)]
requested=set(os.getenv('Q03_PROFILES','').split(',')) - {''}
assert requested <= {f'{lang}-{width}' for lang,width in profiles}
if requested:profiles=[(lang,width) for lang,width in profiles if f'{lang}-{width}' in requested]
assert profiles
routes=[(f'{lang}-{width}','/for-teachers/app/','#catalogSearchInput') for lang,width in profiles]
headless_args=['--no-sandbox','--no-proxy-server','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']
def cpu():
    a=[int(i) for i in Path('/proc/stat').read_text().splitlines()[0].split()[1:9]]
    return sum(a),a[3]+a[4]
def emit(f,v):
    with f.open('a') as fp:fp.write(json.dumps(v,ensure_ascii=False)+'\n')
class Handler(SimpleHTTPRequestHandler):
    def log_message(self,*_):pass
    def copyfile(self,src,dest):
        try:
            while data:=src.read(65536):
                dest.write(data)
                with self.server.lock:self.server.sent+=len(data)
        except (BrokenPipeError,ConnectionResetError):pass
class Server(ThreadingHTTPServer):
    daemon_threads=True
    def handle_error(self,*_):pass
def warm(p,v):
    until=monotonic()+120
    while monotonic()<until:
        if p.evaluate("""async v=>{let m=await(await caches.open('ul-meta')).match('/__ul-offline-status');if(!m)return false;let s=await m.json();return navigator.serviceWorker.controller&&s.version===v&&!s.busy&&s.failed.every(x=>/^https?:/.test(x))}""",v):return
        p.wait_for_timeout(100)
    raise AssertionError('unprepared local cache '+v)
allrows=[];sha={};srvs={};threads=[]
samples=out/'samples.jsonl'
if samples.exists():raise RuntimeError('existing observations; choose empty Q03_OUT')
for k,path in builds.items():
    sha[k]=re.search(r'^const VERSION = "([^"]+)"',(path/'sw.js').read_text(),re.M).group(1)
    assert (path/'for-teachers/app/index.html').is_file()
    s=Server(('127.0.0.1',0),partial(Handler,directory=str(path)));s.sent=0;s.lock=Lock()
    th=Thread(target=s.serve_forever,daemon=True);th.start();threads.append(th);srvs[k]=s
obs="""(()=>{let lt=[],ls=[];const a=new PerformanceObserver(l=>lt.push(...l.getEntries())),b=new PerformanceObserver(l=>ls.push(...l.getEntries()));a.observe({type:'longtask',buffered:true});b.observe({type:'layout-shift',buffered:true});
window.addEventListener('input',e=>{if(!e.isTrusted||window.q03)return;const ms=performance.now(),nav=performance.getEntriesByType('navigation')[0],xs=performance.getEntriesByType('resource').filter(x=>x.responseEnd<=ms);lt.push(...a.takeRecords());ls.push(...b.takeRecords());lt=lt.filter(x=>x.startTime+x.duration<=ms);ls=ls.filter(x=>!x.hadRecentInput&&x.startTime<=ms);
window.q03={ms:+ms.toFixed(1),dcl:+nav.domContentLoadedEventEnd.toFixed(1),response:+nav.responseEnd.toFixed(1),bytes:xs.reduce((z,x)=>z+x.transferSize,nav.transferSize),longest:Math.round(Math.max(0,...lt.map(x=>x.duration))),longCount:lt.length,cls:+ls.reduce((z,x)=>z+x.value,0).toFixed(4),requestedHeavy:xs.filter(x=>/pyodide|python.*\\.wasm|pdf\\.worker|\\/vendor\\/pdf|pdf\\.min\\.mjs/i.test(x.name)).map(x=>new URL(x.name).pathname)}},true)})()"""
try:
 with sync_playwright() as w:
    b=w.chromium.launch(executable_path=os.environ['CHROME'],args=headless_args)
    meta={'versions':sha,'chromium':b.version,'cpu_count':os.cpu_count(),'start_load':os.getloadavg(),'cpu_factor':4,'network':{'page_latency_ms':20,'download_megabits_s':20,'upload_megabits_s':5,'origin':'loopback','remote':'DNS blocked'},'viewport':'320x844 / 390x844 / 1280x850','sha':{k:os.getenv('Q03_'+k.upper()+'_SHA') for k in builds},'arch':platform.machine(),'profiles':[kind for kind,_,_ in routes]}
    done=set()
    if prior:=os.getenv('Q03_PRIOR_RUN'):
        prior=Path(prior)
        prior_meta=json.loads((prior/'environment.json').read_text())
        for field in ('sha','versions','chromium','cpu_factor','network','viewport','arch'):
            assert prior_meta[field]==meta[field], field
        assert prior_meta.get('profiles',meta['profiles'])==meta['profiles']
        assert all(meta['sha'].values()), 'Git identities are required to resume'
        prior_rows=[json.loads(line) for line in (prior/'samples.jsonl').read_text().splitlines()]
        kept=[]
        for i in range(5):
            for j,(kind,_,_) in enumerate(routes):
                group=[r for r in prior_rows if r['round']==i and r['route']==kind]
                order=('before','after') if (i+j)%2==0 else ('after','before')
                if [(r['build'],r['phase']) for r in group] == [(k,phase) for k in order for phase in ('cold','warm')]:
                    assert all(r['sw']==(r['phase']=='warm') for r in group)
                    done.add((i,kind)); kept.extend(group)
        for r in kept:
            emit(samples,r);allrows.append(r)
        for r in prior_rows:
            if (r['round'],r['route']) not in done:emit(out/'interrupted-observations.jsonl',r)
        meta['resumed_complete_pairs']=len(done)
    (out/'environment.json').write_text(json.dumps(meta,indent=2))
    for i in range(5):
        # Rotate profiles; each fixed profile reverses build order on the next round.
        for kind,path,sel in routes[i%len(routes):]+routes[:i%len(routes)]:
            if (i,kind) in done:continue
            lang,ws=kind.split('-'); width=int(ws)
            while (out/'PAUSE').exists():sleep(1)
            for build in (('before','after') if (i+profiles.index((lang,width)))%2==0 else ('after','before')):
                s=srvs[build];o=f'http://127.0.0.1:{s.server_port}'
                c=b.new_context(viewport={'width':width,'height':844 if width<1280 else 850},is_mobile=width<1280,has_touch=width<1280,reduced_motion='reduce')
                c.add_init_script(obs);p=c.new_page();p.set_default_navigation_timeout(75000);cd=c.new_cdp_session(p)
                cd.send('Emulation.setCPUThrottlingRate',{'rate':4});cd.send('Network.enable')
                cd.send('Network.emulateNetworkConditions',{'offline':False,'latency':20,'downloadThroughput':2500000,'uploadThroughput':625000,'connectionType':'wifi'})
                try:
                    for phase in ('cold','warm'):
                        t0,idle0=cpu();load0=os.getloadavg()[0];heavy=[];p.on('request',lambda r,results=heavy:results.append(r.url) if re.search(r'pyodide|python.*\.wasm|pdf\.worker|/vendor/pdf|pdf\.min\.mjs',r.url,re.I) else None)
                        with s.lock:sb=s.sent
                        r=p.goto(o+path+'?lang='+lang+'&q03='+phase+str(i),wait_until='domcontentloaded')
                        value={'ru':('дроби','графики'),'kk':('бөлшек','график')}[lang][phase=='warm']
                        p.wait_for_function("lang=>document.documentElement.lang.split('-')[0]===lang",arg=lang,timeout=10000)
                        p.locator(sel).fill(value)
                        assert p.locator(sel).input_value()==value
                        m=p.evaluate('window.q03');assert m and r.ok and r.from_service_worker==(phase=='warm')
                        t1,idle1=cpu()
                        with s.lock:sent=s.sent-sb
                        m.update(round=i,build=build,route=kind,phase=phase,originBodyBytesAtObservation=sent,sw=r.from_service_worker,heavyRequestsByObservation=len(heavy),load1m=round(load0,3),hostBusyPct=round(100*(1-(idle1-idle0)/max(1,t1-t0)),1))
                        emit(samples,m);allrows.append(m)
                        print(i,build,kind,phase,m['ms'],m['bytes'],m['longest'],flush=True)
                        if phase=='cold':warm(p,sha[build]);p.wait_for_timeout(250)
                finally:c.close()
    b.close()
finally:
 for s in srvs.values():s.shutdown();s.server_close()
 for t in threads:t.join()
summary=[]
for kind,_,_ in routes:
 for phase in ('cold','warm'):
    stats={build:{key:median([r[key] for r in allrows if r['route']==kind and r['phase']==phase and r['build']==build]) for key in ['ms','dcl','response','bytes','originBodyBytesAtObservation','longest','longCount','cls','heavyRequestsByObservation','hostBusyPct']} for build in builds}
    summary.append({'route':kind,'phase':phase,'medians':stats,'change_pct':round(100*(stats['after']['ms']/stats['before']['ms']-1),1),'paired_ms':round(median(next(r['ms'] for r in allrows if (r['route'],r['phase'],r['build'],r['round'])==(kind,phase,'after',i))-next(r['ms'] for r in allrows if (r['route'],r['phase'],r['build'],r['round'])==(kind,phase,'before',i)) for i in range(5)),1)})
(out/'medians.json').write_text(json.dumps(summary,indent=2))
