"""Actual home controls: motion, stable target, reduced motion and cached restart."""
import os, re
from pathlib import Path
from tempfile import TemporaryDirectory
from runpy import run_path
from functools import partial
from http.server import ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parents[1]
h = run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))
server = ThreadingHTTPServer(('127.0.0.1', 0), partial(h['Quiet'], directory=str(root)))
Thread(target=server.serve_forever, daemon=True).start()
origin = f'http://127.0.0.1:{server.server_port}'

def box(card):
    return card.evaluate('e=>{let r=e.getBoundingClientRect();return [r.x+scrollX,r.y+scrollY,r.width,r.height]}')

def css(el, key, pseudo=None):
    return el.evaluate('(e,[k,p])=>getComputedStyle(e,p)[k]', [key,pseudo])

try:
    with sync_playwright() as pw:
        for lang in os.getenv('TEST_LANGS','ru,kk').split(','):
            for width in (390,1280):
                for reduction in ('no-preference','reduce'):
                    with TemporaryDirectory() as profile:
                        for offline in (False,True):
                            ctx=pw.chromium.launch_persistent_context(profile,executable_path=os.environ['CHROME'],
                                viewport={'width':width,'height':844},has_touch=width==390,reduced_motion=reduction,
                                args=['--no-sandbox','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost'])
                            try:
                                ctx.set_offline(offline)
                                p=ctx.new_page()
                                p.set_default_timeout(6000)
                                errors=[]
                                p.on('pageerror', lambda e: errors.append(str(e)))
                                res=p.goto(origin+'/?lang='+lang,wait_until='load')
                                if offline:
                                    assert res.from_service_worker and not p.evaluate('navigator.onLine')
                                expect(p.locator('html')).to_have_attribute('lang',re.compile('^'+lang+'(?:-|$)'))
                                cards=p.locator('.td-act[data-an-glowing-card]')
                                expect(cards).to_have_count(3)
                                assert [css(c,'backgroundImage') for c in cards.all()]==['none']*3
                                assert [css(c,'backgroundColor') for c in cards.all()]==['rgb(255, 255, 255)']*3
                                assert [css(c,'backgroundColor','::before') for c in cards.all()]==['rgb(37, 99, 235)','rgb(34, 197, 94)','rgb(249, 115, 22)']
                                expect(p.locator('#brandStart')).to_have_count(0)
                                card=cards.first
                                art=card.locator('.lesson-art')
                                animated=reduction=='no-preference'
                                assert css(art,'animationName')=='none'
                                assert css(art,'animationIterationCount')=='1'
                                old,shadow=box(card),css(card,'boxShadow')
                                p.keyboard.press('Tab')
                                card.focus()
                                assert card.evaluate('e=>e.matches(":focus-visible")') and css(card,'outlineStyle')=='solid'
                                p.wait_for_timeout(200)
                                assert max(abs(a-b) for a,b in zip(old,box(card)))<.1
                                assert css(card,'transform')=='none' and css(card,'boxShadow')==shadow=='none'
                                assert css(art,'transform')=='none'
                                assert css(card,'transform','::after')=='none'
                                if width==1280:
                                    p.locator('#tdQ').focus()
                                    p.mouse.move(2,2)
                                    p.wait_for_timeout(190)
                                    assert css(card,'boxShadow')==shadow
                                    card.hover()
                                    p.wait_for_timeout(190)
                                    assert box(card)==old and css(card,'boxShadow')==shadow=='none'
                                opener=p.locator('button.td-check')
                                opener.press('Enter')
                                dialog=p.locator('#tdChoose')
                                expect(dialog).to_be_visible()
                                assert css(dialog,'animationName')==('ul-home-dialog' if animated else 'none')
                                p.keyboard.press('Escape')
                                expect(dialog).to_be_hidden()
                                expect(opener).to_be_focused()
                                assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
                                if not offline:
                                    h['wait_for_cache'](p,['/','/for-teachers/app/'])
                                p.locator('#tdQ').fill('таймер')
                                p.locator('.td-search button').press('Enter')
                                expect(p.locator('#catalogSearchInput')).to_have_value('таймер',timeout=30000)
                                assert not errors,errors
                                print('PASS V5',lang,width,reduction,'cold' if offline else 'warm',flush=True)
                            finally:
                                ctx.close()
finally:
    server.shutdown()
    server.server_close()
