"""Prepared genuine cold student projection; loopback and synthetic data only."""
import os,sys,re
from pathlib import Path
from runpy import run_path
from http.server import ThreadingHTTPServer
from playwright.sync_api import expect
common=run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))
run=common['run_checks']
class FixtureServer(ThreadingHTTPServer):
    active=None; disconnected=False
    def __init__(self,*a,**kw):super().__init__(*a,**kw);FixtureServer.active=self
    def process_request(self,request,client_address):
        if self.disconnected:self.shutdown_request(request)
        else:super().process_request(request,client_address)
def check(page,lang,offline):
    fixture=FixtureServer.active
    if not offline:common['wait_for_cache'](page,['/lesson/','/student-screen.html','/my/'])
    fixture.disconnected=offline
    try:
        p=page.locator;p('#to-board').press('Enter');expect(p('#expand')).to_be_visible()
        p('#instruction').fill('P07-COLD-SHARED')
        p('#expand').press('Enter')
        expect(p('#p07Surface')).to_be_visible()
        expect(p('#p07Surface')).to_contain_text('P07-COLD-SHARED')
        assert page.evaluate("location.pathname==='/student-screen.html'")
        # A distinct fresh neutral URL must be served while the origin socket drops requests.
        origin=page.url.split('/student-screen.html')[0]
        nav=page.goto(origin+f'/student-screen.html?lang={lang}&freshp07={"cold" if offline else "warm"}')
        if offline: assert nav.from_service_worker and nav.headers.get('server-timing')=='ul-saved'
        expect(p('main h1')).to_have_text('Көрсетілім аяқталды' if lang=='kk' else 'Показ завершён')
        assert 'P07-COLD-SHARED' not in p('body').inner_text()
        assert not p('#p07Surface').count()
        my=page.goto(origin+f'/my/?lang={lang}&freshp07={"cold" if offline else "warm"}')
        if offline:assert my.from_service_worker and my.headers.get('server-timing')=='ul-saved'
        expect(p('#tfReady')).to_have_class(re.compile(r'\btf-ready\b'),timeout=15000)
        return 'student neutral route and actual instructor board state across prepared cold reload'
    finally:fixture.disconnected=False
if __name__=='__main__':
    run.__globals__['ThreadingHTTPServer']=FixtureServer
    sys.exit(run([('P07 cold','/lesson/',check)]))
