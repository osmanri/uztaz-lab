"""Q04: keyboard-only word matching; AX properties and status text, not physical AT speech.
CHROME=/path/to/chromium python tests/word-match-keyboard-ax-browser.py
"""
from pathlib import Path
from functools import partial
from runpy import run_path
from tempfile import TemporaryDirectory
from threading import Thread
from http.server import ThreadingHTTPServer
import os,socket
from playwright.sync_api import sync_playwright,expect
root=Path(__file__).resolve().parents[1];H=run_path(str(root/'tests/timeline-and-map-browser.py'))
pairs=[('Q04-A','Q04-1'),('Q04-B','Q04-2'),('Q04-C','Q04-3')]
def check(p,lang):
 q=p.locator;keys=p.keyboard;theme={'kk':'сәйкес емес','ru':'Не совпало'}
 q('button[data-tab=builder]').press('Enter');q('#builderTitleInput').fill('Q04 synthetic')
 for i,entry in enumerate(pairs):
  tr=q('#builderPairsTbody tr').nth(i)
  tr.locator('.in-left').fill(entry[0]);tr.locator('.in-right').fill(entry[1])
 q('#btnSaveSet').press('Enter')
 q('button[data-mode=drag]').press('Enter')
 assert q('#colLeft button[draggable=true]').count()==3
 status=q('#matchStatus');hud=q('#hudMatched');err=q('#hudErrors')
 def seek(side,i):
  target=pairs[i][int(side=='Right')]
  sel=f'#col{side} button'
  for n in range(160):
   if p.evaluate('([sel,t])=>document.activeElement.matches(sel)&&document.activeElement.textContent===t',[sel,target]):break
   keys.press('Tab')
  else:raise AssertionError('unreachable via Tab '+sel)
  assert p.evaluate("document.activeElement.matches(':focus-visible') && getComputedStyle(document.activeElement).outlineStyle!=='none'")
 def state(sub=None):
  cd=p.context.new_cdp_session(p)
  try:
   dom=cd.send('DOM.getDocument')['root']['nodeId']
   node=cd.send('DOM.querySelector',{'nodeId':dom,'selector':'#matchStatus'})['nodeId']
   backend=cd.send('DOM.describeNode',{'nodeId':node})['node']['backendNodeId']
   ns=cd.send('Accessibility.getFullAXTree')['nodes']
  finally:cd.detach()
  exposed=[n for n in ns if not n.get('ignored')]
  regions=[n for n in exposed if n.get('backendDOMNodeId')==backend and n.get('role',{}).get('value')=='status' and any(x['name']=='live' and x['value'].get('value')=='polite' for x in n.get('properties',[]))]
  txt=' '.join(str(n.get('name',{}).get('value','')) for n in exposed)
  if sub is not None:
   assert len(regions)==1 and any(x['name']=='atomic' and x['value'].get('value') for x in regions[0]['properties']),regions
   byid={n['nodeId']:n for n in ns};stack=[regions[0]];regionText=[]
   while stack:
    item=stack.pop();regionText.append(str(item.get('name',{}).get('value','')))
    stack.extend(byid[k] for k in item.get('childIds',[]) if k in byid)
   assert sub in ' '.join(regionText),(sub,regionText)
  return len(regions),txt
 seek('Left',0);keys.press('Space');expect(status).to_contain_text('Q04-A');state('Q04-A')
 keys.press('Escape');expect(p.locator('#colLeft button',has_text='Q04-A')).to_be_focused();expect(q('#matchCancel')).to_be_disabled()
 seek('Left',0);keys.press('Enter');seek('Right',1);keys.press('Space')
 expect(err).to_have_text('1');expect(hud).to_have_text('0 / 3');expect(status).to_contain_text(theme[lang]);state(theme[lang])
 for i in range(3):
  seek('Left',i);keys.press('Space');seek('Right',i);keys.press('Enter')
  expect(p.locator('#colLeft button',has_text=pairs[i][0])).to_be_disabled()
  expect(hud).to_have_text(f'{i+1} / 3')
  if i<2:state(f'{i+1} / 3')
  if i==0:
   # A second actual Enter after a counted pair must not count it again.
   keys.press('Enter');expect(hud).to_have_text('1 / 3');expect(err).to_have_text('1')
   keys.press('Escape');expect(hud).to_have_text('1 / 3')
 expect(q('#endMatchedVal')).to_have_text('3');expect(q('#endErrorsVal')).to_have_text('1');expect(q('#endAccuracyVal')).to_have_text('75%');expect(q('#btnEndPlayAgain')).to_be_focused()
 expect(status).to_contain_text('75%')
 n,txt=state();assert '75%' in txt and ('Барлық' if lang=='kk' else 'Все пары') in txt
 keys.press('Escape');expect(q('#btnRestartGame')).to_be_focused()
 return '3/3, one mistake 75%, actual Tab+Enter/Space, cancel/return, disabled used pairs, AX live selected/mistake/score; result accessible; no drag'
with sync_playwright() as w,TemporaryDirectory() as tmp:
 for lang in ('ru','kk'):
  s=ThreadingHTTPServer(('127.0.0.1',0),partial(H['Quiet'],directory=str(root)));Thread(target=s.serve_forever,daemon=True).start();addr=s.server_address;url='http://127.0.0.1:'+str(addr[1]);alive=True
  try:
   for cold in (False,True):
    if cold:
     s.shutdown();s.server_close();alive=False
     with socket.socket() as probe:assert probe.connect_ex(addr)!=0
    c=w.chromium.launch_persistent_context(Path(tmp)/lang,executable_path=os.environ['CHROME'],args=['--no-sandbox','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],viewport={'width':1280,'height':844},reduced_motion='reduce')
    try:
     c.set_offline(cold);p=c.new_page();r=p.goto(url+f'/app/word-match.html?lang={lang}&check={"cold" if cold else "warm"}')
     if cold:assert r.from_service_worker and r.headers.get('server-timing')=='ul-saved'
     summary=check(p,lang)
     if not cold:H['wait_for_cache'](p,['/app/word-match.html'])
     print('PASS',lang,'cold-TCP-refused' if cold else 'online',summary,flush=True)
    finally:c.close()
  finally:
   if alive:s.shutdown();s.server_close()
