"""Master D05. Real Chromium touch/keyboard, with a shortened viewport modelling a phone keyboard."""
from hashlib import sha256
from http.server import ThreadingHTTPServer
from pathlib import Path
from runpy import run_path
from urllib.parse import urlsplit
import os
import re
import sys
import traceback
from playwright.sync_api import expect

COMMON = run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))
SOURCE = Path(__file__).resolve().parents[1]/'sor-analysis/index.html'


class FixtureServer(ThreadingHTTPServer):
    active = None
    disconnected = False

    def __init__(self,*args,**kwargs):
        super().__init__(*args,**kwargs)
        FixtureServer.active = self

    def process_request(self,request,client_address):
        if self.disconnected: self.shutdown_request(request)
        else: super().process_request(request,client_address)


def check_grid(page,lang,offline):
    q = page.locator
    width = page.viewport_size['width']
    small = width<=390
    kk = lang=='kk'
    outward = []
    fixture = FixtureServer.active
    fixture.disconnected = offline
    page.on('request',lambda r:outward.append(r.url) if r.method!='GET' or urlsplit(r.url).path.startswith('/api/') else None)

    def act(selector):
        el=q(selector)
        if small: el.tap()
        else: el.press('Enter')

    def snapshot(prefix='an'):
        return q(f'#{prefix}Sheet tbody tr').evaluate_all("rows=>rows.map(r=>[...r.querySelectorAll('input')].map(e=>e.value))")

    def paste(offset, rows, expect_confirmation=None, prefix='an'):
        actions=[]
        def answer(d):
            actions.append(d.message)
            if expect_confirmation: d.accept()
            else: d.dismiss()
        page.on('dialog',answer)
        field=q(f'#{prefix}Sheet tbody tr').first.locator('input').nth(offset)
        field.focus()
        try:
            # Worksheet clipboard data is synthetic, but the page receives a real Paste event.
            field.evaluate("""(el,text)=>{const d=new DataTransfer();d.setData('text/plain',text);el.dispatchEvent(
              new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:d}));}""", '\n'.join('\t'.join(r) for r in rows))
        finally: page.remove_listener('dialog',answer)
        assert len(actions)==int(expect_confirmation is not None), actions

    def pane_inputs_visible(inp,pane,error=False):
        details=inp.evaluate("""(el,checkError)=>{
            const rect=el.getBoundingClientRect(), view=el.closest('.sg-scroll').getBoundingClientRect(),
              h=el.closest('table').tHead.rows[0].cells[el.closest('td').cellIndex].getBoundingClientRect(),
              gutter=el.closest('tr').cells[0].getBoundingClientRect(),
              x=(rect.left+rect.right)/2,y=(rect.top+rect.bottom)/2;
            const tip=checkError ? document.getElementById(el.getAttribute('aria-describedby')) : null;
            return {inside:rect.left>=gutter.right-1 && rect.top>=h.bottom-1 &&
              rect.right<=view.right+1 && rect.bottom<=view.bottom+1 && y>=0 && y<innerHeight,
              actual:document.elementFromPoint(x,y)===el, errorVisible:!checkError ||
                Boolean(tip?.getBoundingClientRect().bottom<=Math.min(view.bottom,innerHeight)),
              hit:document.elementFromPoint(x,y)?.outerHTML?.slice(0,250),
              y, h:innerHeight, paneY:view.y, field:rect.toJSON(), head:h.toJSON(), gutter:gutter.toJSON()};
        }""",error)
        assert details['inside'] and details['actual'] and details['errorVisible'],details

    try:
        act('.td-check')
        expect(q('#tdChoose')).to_be_visible()
        act('#tdChoose a[href="/sor-analysis"]')
        expect(q('#anSheet .sg-score').first).to_be_visible()
        if offline:
            origin=re.match(r'^https?://[^/]+',page.url)[0]
            response=page.goto(origin+f'/sor-analysis?lang={lang}&d05_cold={width}',wait_until='domcontentloaded')
            assert response.from_service_worker and response.headers.get('server-timing')=='ul-saved',response.headers
            assert not page.evaluate('navigator.onLine') and sha256(response.body()).digest()==sha256(SOURCE.read_bytes()).digest()
        score=q('#anSheet .sg-score').first
        expect(score).to_be_visible()
        q('#anMode').select_option('tasks')
        q('#anSheet .sg-config select').select_option('10')
        first = [[f'A06O-{i+1:02}',*[str(i%4)]*10] for i in range(25)]
        second = [[f'D05S-{i+1:02}',*[str((i+1)%5)]*10] for i in range(25)]
        paste(0,first)
        assert snapshot()==first
        paste(0,second,False)
        assert snapshot()==first
        paste(0,second,True)
        assert snapshot()==second
        act('#anSheet [data-do=undo]')
        # A native touch may deliver its compatibility click just after tap() returns.
        expect(q('#anSheet [data-do=undo]')).to_be_hidden()
        assert snapshot()==first, snapshot()

        pane=q('#anSheet .sg-scroll')
        frame=q('#anSheet .sg-viewport')
        note=q('#anGridScroll')
        expect(note).to_be_visible()
        expect(note).to_contain_text('көлденең' if kk else 'вбок')
        expect(pane).to_have_attribute('aria-describedby','anGridScroll')
        expect(pane).to_have_attribute('tabindex','0')
        expect(pane).to_have_accessible_name('Оқушылардың нәтижелері' if kk else 'Результаты учеников')
        expect(q('#anSheet thead th').nth(11)).to_have_text('№10')
        expect(q('#anSheet tbody tr').last.locator('th')).to_have_attribute('scope','row')
        expect(q('#anSheet tbody tr').last.locator('th')).to_have_text('25')

        pane.evaluate("""el=>{el.scrollIntoView({block:'center',behavior:'instant'});el.scrollTo({left:0,top:0,behavior:'instant'})}""")
        expect(frame).to_have_attribute('data-after','')
        expect(frame).not_to_have_attribute('data-before','')
        pane.focus()
        before_key=pane.evaluate('e=>e.scrollLeft')
        assert before_key==0,before_key
        pane.press('ArrowRight')
        page.wait_for_function("document.querySelector('#anSheet .sg-scroll').scrollLeft>0")
        assert page.evaluate('scrollX')==0
        if small:
            pane.evaluate("e=>e.scrollTo({left:0,top:0,behavior:'instant'})")
            x,y=pane.evaluate("e=>{const b=e.getBoundingClientRect();return [Math.round(b.right-25),Math.round(b.top+65)];}")
            cdp=page.context.new_cdp_session(page)
            try:
                cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y}]})
                for n in range(1,9):
                    cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':x-16*n,'y':y}]})
                cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
            finally: cdp.detach()
            page.wait_for_function("document.querySelector('#anSheet .sg-scroll').scrollLeft>0")
        pane.evaluate("el=>el.scrollTo({left:el.scrollWidth,top:200,behavior:'instant'})")
        expect(frame).to_have_attribute('data-before','')
        expect(frame).not_to_have_attribute('data-after','')
        geometry=pane.evaluate("""el=>{
          const b=el.getBoundingClientRect(), head=el.querySelector('thead tr').cells[0],
            a=head.getBoundingClientRect();
          const row=[...el.querySelector('tbody').rows].find(r=>{const b2=r.cells[0].getBoundingClientRect();
            return b2.top>=a.bottom-1 && b2.bottom<b.bottom-1;});
          const c=row.cells[0], d=c.getBoundingClientRect();
          return {width:el.clientWidth,overflow:el.scrollWidth,headX:a.x,headY:a.y,rowX:d.x,row:c.textContent,
                  x:b.x,y:b.y,headerHit:document.elementFromPoint(a.x+5,a.y+5)===head,
                  rowHit:document.elementFromPoint(d.x+6,d.y+6)===c};
        }""")
        assert geometry['overflow']>geometry['width']+20 and abs(geometry['headX']-geometry['x'])<2
        assert abs(geometry['rowX']-geometry['x'])<2 and abs(geometry['headY']-geometry['y'])<2,geometry
        assert geometry['headerHit'] and geometry['rowHit'] and int(geometry['row'])>1,geometry

        final=q('#anSheet tbody tr:last-child .sg-score').last
        expect(final).to_have_attribute('inputmode','decimal')
        if small:
            # The browser test can shorten the viewport, but cannot summon a physical OS keyboard.
            page.set_viewport_size({'width':width,'height':min(page.viewport_size['height'],480)})
        final.evaluate("e=>e.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'})")
        if small: final.tap()
        else:final.focus()
        expect(final).to_be_focused()
        pane_inputs_visible(final,pane)
        page.keyboard.press('Control+a')
        page.keyboard.insert_text('6')
        expect(final).to_have_value('6')
        expect(final).to_have_attribute('aria-invalid','true')
        expect(final).to_have_attribute('aria-describedby','anGridError-25')
        error=q('#anGridError-25')
        expect(error).to_contain_text('ең жоғары' if kk else 'выше максимума')
        assert final.evaluate("e=>e.nextElementSibling?.id===e.getAttribute('aria-describedby')")
        prior=q('#anSheet tbody tr:last-child .sg-score').nth(8)
        prior.focus();page.keyboard.press('Tab');expect(final).to_be_focused()
        pane_inputs_visible(final,pane)
        q('#anGo').press('Enter');expect(final).to_be_focused()
        expect(q('#anRes')).to_be_hidden()
        pane_inputs_visible(final,pane,True)
        header=q('#anSheet thead th').nth(11)
        header_visible=header.evaluate('''e=>{const r=e.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
          return [hit===e||e.contains(hit), r.y, r.bottom]}''')
        assert header_visible[0],header_visible
        if small:
            # The real transient shell notice must not obscure either the sticky heading or the input.
            message = 'Тексеру күйі' if kk else 'Статус проверки'
            reconnect = 'Интернет қайта қосылды.' if kk else 'Интернет снова есть.'
            page.evaluate('([first,last])=>{window.ULToast(first);window.ULToast(last)}',[reconnect,message])
            notices = q('body > div[role=status]')
            expect(notices.filter(has_text=message)).to_be_visible()
            expect(notices.filter(has_text=reconnect).last).to_be_visible()
            errors = notices.evaluate_all('''(nodes,top)=>nodes.map(x=>x.getBoundingClientRect().bottom).filter(y=>y>top)''',header_visible[1])
            assert not errors, errors
            covered=header.evaluate('''e=>{const r=e.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
              return hit!==e&&!e.contains(hit)}''')
            assert not covered
            pane_inputs_visible(final,pane,True)
        expect(q('#anSheet .sg-notice')).to_contain_text('25')
        if os.environ.get('D05_EVIDENCE'):
            page.screenshot(path=str(Path(os.environ['D05_EVIDENCE'])/f'd05-{lang}-{width}-{int(offline)}-error.png'))
        page.keyboard.press('Control+a')
        page.keyboard.insert_text('0')
        expect(final).not_to_have_attribute('aria-invalid','true')
        expect(final).not_to_have_attribute('aria-describedby','anGridError-25')
        expect(error).to_have_count(0)
        assert snapshot()==first
        q('#anGo').press('Enter')
        expect(q('#anRes')).to_be_visible()
        expect(q('#anCountVal')).to_have_text('25')

        # The shared school grid retains native row headers and the right input offset.
        q('#scSheet tbody input').first.focus()
        paste(0,[[f'7Ә','Синтетикалық пән','',str(i%20)] for i in range(25)],prefix='sc')
        expect(q('#scSheet tbody tr').last.locator('th')).to_have_text('25')
        sc=q('#scSheet tbody tr:last-child .sg-score').last
        sc.fill('21')
        expect(sc).to_have_attribute('aria-describedby','scGridError-25')
        q('#scGo').press('Enter');expect(sc).to_be_focused()
        pane_inputs_visible(sc,q('#scSheet .sg-scroll'),True)
        sc.fill('4')
        expect(q('#scGridError-25')).to_have_count(0)
        q('#scGo').press('Enter')
        expect(q('#scRes')).to_be_visible()
        assert page.locator('html').evaluate('e=>e.scrollWidth<=innerWidth+1 && scrollX===0')
        assert not outward,outward
        return f'inner scroll {geometry["overflow"]}/{geometry["width"]}; pinned row {geometry["row"]}, task 10; 25-row cancel/replace/undo, Tab and local error'
    except Exception:
        traceback.print_exc()
        raise
    finally:
        fixture.disconnected=False


if __name__=='__main__':
    run=COMMON['run_checks']
    wait=COMMON['wait_for_cache']
    run.__globals__['wait_for_cache']=lambda page,paths:wait(page,[*paths,'/sor-analysis/'])
    run.__globals__['ThreadingHTTPServer']=FixtureServer
    sys.exit(run([('D05','/',check_grid)]))
