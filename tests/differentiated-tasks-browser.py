"""T43: common skill and real local fallback with synthetic editable classroom content."""
import os
import re
import shutil
import subprocess
import sys
import json
import hashlib
import tempfile
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

ROUTE='/app/differentiated-tasks.html'
SOURCE_SHA=hashlib.sha256((Path(__file__).resolve().parents[1]/ROUTE.lstrip('/')).read_bytes()).hexdigest()


def cache_report(page):
    return page.evaluate("""async ([path,expected])=>{
      const result={path:location.pathname, online:navigator.onLine, controller:navigator.serviceWorker?.controller?.scriptURL};
      try {
        const pages=await caches.open('ul-pages');
        const files=await caches.open('ul-files');
        const response=await pages.match(new URL(path,location.origin).href);
        const meta=await (await caches.open('ul-meta')).match('/__ul-offline-status');
        const status=meta?await meta.json():{};
        const hash=response && await crypto.subtle.digest('SHA-256',await response.arrayBuffer());
        result.hash=hash && Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('');
        result.exact=result.hash===expected;
        result.extra=status.extra; result.busy=status.busy;
        result.localAssets=(await Promise.all([
          '/assets/js/brand.js?v=27','/assets/js/i18n.js?v=60','/assets/css/font-awesome.min.css'
        ].map(u=>files.match(u)))).every(Boolean);
      } catch(e) { result.error=String(e); }
      return result;
    }""",[ROUTE,SOURCE_SHA])


def prepare_real_cache(page):
    # Require actual candidate HTML and the local files, not just stale status metadata.
    page.wait_for_function("""async ([path,expected])=>{
      if (!navigator.serviceWorker.controller || !navigator.onLine) return false;
      const pages=await caches.open('ul-pages');
      const files=await caches.open('ul-files');
      const meta=await (await caches.open('ul-meta')).match('/__ul-offline-status');
      if (!meta) return false;
      const state=await meta.json();
      if (!state.extra || state.busy) return false;
      const source=await pages.match(new URL(path,location.origin).href);
      if (!source) return false;
      const hash=await crypto.subtle.digest('SHA-256',await source.arrayBuffer());
      if (Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('')!==expected) return false;
      return (await Promise.all([
        '/assets/js/brand.js?v=27','/assets/js/i18n.js?v=60','/assets/css/font-awesome.min.css'
      ].map(url=>files.match(url)))).every(Boolean);
    }""",arg=[ROUTE,SOURCE_SHA],timeout=45000)

DRAFT='ustazlab_diff_draft_v1'
SAVED='ustazlab_diff_tasks'


def differentiated(page, lang, offline):
    p=page.locator
    kk=lang=='kk'
    touch=page.evaluate('navigator.maxTouchPoints>0')
    activate=lambda id:p('#'+id).tap() if touch else p('#'+id).press('Enter')
    button=lambda id:p('#'+id)
    draft=lambda:page.evaluate('(k)=>JSON.parse(localStorage.getItem(k))',DRAFT)
    saved=lambda:page.evaluate('(k)=>JSON.parse(localStorage.getItem(k))',SAVED)
    requests=[]
    page.on('request',lambda req:requests.append((req.method,req.url)))
    old=[{'id':'old-synthetic','topic':'OLD_SYNTHETIC_TEMPLATE_T43'}]
    page.evaluate("([key,value])=>localStorage.setItem(key,JSON.stringify(value))",[SAVED,old])

    def choose(id,force=False):
        activate(id)
        if force:
            dialog=p('dialog[open]')
            expect(dialog.locator('button[data-v="0"]')).to_be_focused()
            dialog.locator('button[data-v="1"]').press('Enter')
    expect(button('diffMain')).to_have_attribute('lang',lang)
    expect(p('.lang-switch-app')).to_have_count(0)
    expect(p('#ulBrand img')).to_have_attribute('src','/images/logo.svg?v=7')
    page.wait_for_function('document.querySelector("#ulBrand img")?.naturalWidth>0')
    expect(button('diffPrivacy')).to_contain_text('браузер')
    persisted_topic='Алдын ала сақталған оқу тақырыбы' if kk else 'Учебная тема из прежнего сеанса'
    persisted_prompt=('Ені 2 см. Ұзындығы 4 см. Периметрін тап. COLD_DRAFT_T43' if kk else
                      'Ширина 2 см. Длина 4 см. Найди периметр. COLD_DRAFT_T43')
    if offline:
        # This content was actually authored during a disconnect in the prior,
        # now closed browser process. Assert restore before modifying any fields.
        expect(button('diffDraftStatus')).to_have_attribute('data-state','restored')
        expect(button('diffNetworkStatus')).to_have_attribute('data-state','offline')
        expect(button('inputCustomTopic')).to_have_value(persisted_topic)
        expect(button('selectGrade')).to_have_value('4')
        expect(button('promptLevelA')).to_have_text(persisted_prompt)
    if draft() and draft()['edited']:
        choose('btnPresetMath',True)
    else:
        choose('btnPresetMath')
    common_goal=('Тіктөртбұрыштың ұзындығы мен ені бойынша периметрін есептеу.' if kk else
                 'Вычислять периметр прямоугольника по его длине и ширине.')
    expect(button('objectiveContentText')).to_have_text(common_goal)
    for level,answer in zip('ABC',(12,18,20)):
        expect(button('promptLevel'+level)).to_contain_text(re.compile('периметр',re.I))
        expect(button('keyLevel'+level)).to_contain_text(f'= {answer} см')
        expect(button('cardLevel'+level)).to_have_attribute('aria-describedby','diffCommonObjectiveLabel objectiveContentText')
        expect(button('cardLevel'+level).locator('.level-badge')).to_have_text((level+' нұсқасы' if kk else 'Вариант '+level))
    assert p('#tieredGrid .level-badge i').evaluate_all('nodes=>nodes.map(e=>e.className)')==['fas fa-file-alt']*3
    expect(button('cueTextLevelA')).to_contain_text('□')
    expect(button('cueTextLevelB')).not_to_contain_text('□')
    expect(button('promptLevelC')).to_contain_text('тексер' if kk else 'Проверь ответ')
    assert len({button('cueTextLevel'+letter).inner_text() for letter in 'ABC'})==3
    assert all(term not in p('#tieredGrid').inner_text() for term in ('Продвинутый','Базовый','Жоғары','Орташа'))

    # Demonstrate the other actual built-in examples use one recognizable skill as well.
    for preset,goal,prompts in [
      ('btnPresetGrammar','септігін' if kk else 'падеж', ['септігін' if kk else 'падеж']*3),
      ('btnPresetBio','бастапқы заттары' if kk else 'исходные вещества',['шарт' if kk else 'услови']*3),
      ('btnPresetHistory','саудасындағы рөлін' if kk else 'караванной торговле',['саудадағы рөлін' if kk else 'роль города',
         'саудадағы рөлін' if kk else 'роль города','саудадағы рөлін' if kk else 'торговую роль города'])]:
        choose(preset)
        expect(button('objectiveContentText')).to_contain_text(goal)
        for level, token in zip('ABC',prompts):
            expect(button('promptLevel'+level)).to_contain_text(token)
    choose('btnPresetMath')

    # A real browser network loss must not touch existing textbook edits or their keys.
    if not offline:
        prepare_real_cache(page)
        page.context.set_offline(True)
    expect(button('diffNetworkStatus')).to_have_attribute('data-state','offline')
    expect(button('diffNetworkStatus')).to_contain_text('Байланыс жоқ' if kk else 'Нет соединения')
    activate('btnManualSet')
    expect(button('promptLevelA')).to_be_focused()
    expect(button('diffActionStatus')).to_contain_text('Қолмен өңдеу' if kk else 'Ручное редактирование')

    topic='Шағын бақтың периметрі' if kk else 'Периметр маленького сада'
    prompt=('Ұзындығы 4 см, ені 2 см. Периметрді тап. <4+2> T43_LINE' if kk else
            'Длина 4 см, ширина 2 см. Найди периметр. <4+2> T43_LINE')
    original_key='TEACHER_SECRET_T43'
    rubric='TEACHER_RUBRIC_T43 12 см'
    button('inputCustomTopic').fill(topic)
    button('selectGrade').select_option('4')
    button('promptLevelA').fill(prompt)
    button('keyLevelA').fill(original_key)
    button('rubricLevelA').fill(rubric)
    button('cueTextLevelA').fill(('Қосу үлгісі' if kk else 'Схема сложения')+'\nA43_LINE')
    expect(button('diffDraftStatus')).to_have_attribute('data-state','saved')
    assert draft()['task']['topic']==topic and draft()['task']['grade']==4
    assert draft()['task']['levels']['a']['prompt']==prompt
    assert '\n' in draft()['task']['levels']['a']['cue']
    no_action_saved=saved()
    assert no_action_saved==old

    # Cancel a destructive replacement and confirm no inputs were lost.
    activate('btnPresetHistory')
    dialog=p('dialog[open]')
    expect(dialog.locator('button[data-v="0"]')).to_be_focused()
    page.keyboard.press('Escape')
    expect(dialog).to_have_count(0)
    expect(button('btnPresetHistory')).to_be_focused()
    expect(button('inputCustomTopic')).to_have_value(topic)
    expect(button('promptLevelA')).to_have_text(prompt)
    p('.lang-btn[data-lang="'+('ru' if kk else 'kz')+'"]').press('Enter')
    expect(button('inputCustomTopic')).to_have_value(topic)
    expect(button('promptLevelA')).to_have_text(prompt)
    p('.lang-btn[data-lang="'+('kz' if kk else 'ru')+'"]').press('Enter')
    if not offline:
        # The editor has now worked with no connection. Resume connectivity and
        # perform an ordinary reload; the separately reopened cold case proves
        # restoration directly from a real offline service-worker navigation.
        page.context.set_offline(False)
        expect(button('diffNetworkStatus')).to_have_attribute('data-state','online')
        resp=page.reload(wait_until='domcontentloaded',timeout=15000)
        assert resp.ok,resp.status
        expect(button('diffMain')).to_be_visible()
        expect(button('diffDraftStatus')).to_have_attribute('data-state','restored')
    else:
        expect(button('diffNetworkStatus')).to_have_attribute('data-state','offline')
    expect(button('inputCustomTopic')).to_have_value(topic)
    expect(button('selectGrade')).to_have_value('4')
    expect(button('promptLevelA')).to_have_text(prompt)
    expect(button('cueTextLevelA')).to_contain_text('A43_LINE')
    assert button('promptLevelA').evaluate('e=>e.children.length')==0

    # Storage failure is explicit and never prevents continuing the in-memory edit.
    page.evaluate("""key=>{
      window.t43OriginalSetItem=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v) {if(k===key) throw new Error('Synthetic quota failure'); return window.t43OriginalSetItem.call(this,k,v);};
    }""",DRAFT)
    button('inputCustomTopic').fill(topic+' 1')
    expect(button('diffDraftStatus')).to_have_attribute('data-state','error')
    expect(button('inputCustomTopic')).to_have_value(topic+' 1')
    assert draft()['task']['topic']==topic
    page.evaluate('Storage.prototype.setItem=window.t43OriginalSetItem; delete window.t43OriginalSetItem')
    button('inputCustomTopic').fill(topic)
    expect(button('diffDraftStatus')).to_have_attribute('data-state','saved')

    # Empty input can be retained as a draft but cannot produce a misleading saved pupil set.
    button('objectiveContentText').fill('')
    activate('btnSaveSet')
    expect(button('objectiveContentText')).to_be_focused()
    expect(button('objectiveContentText')).to_have_attribute('aria-invalid','true')
    assert saved()==old
    page.emulate_media(media='print')
    expect(button('tieredGrid')).to_be_hidden(); expect(button('diffPrintBlocked')).to_be_visible()
    page.emulate_media(media='screen')
    button('objectiveContentText').fill(common_goal)
    activate('btnSaveSet')
    expect(button('diffActionStatus')).to_contain_text('браузер')
    assert len(saved())==2 and saved()[0]==old[0] and saved()[1]['topic']==topic and saved()[1]['grade']==4
    assert saved()[1]['levels']['a']['prompt']==prompt

    # Print rules apply even from a mobile viewport and exclude teacher-only material.
    page.emulate_media(media='print')
    expect(button('tieredGrid')).to_be_visible(); expect(button('diffPrintBlocked')).to_be_hidden()
    expect(button('keyLevelA')).to_be_hidden(); expect(button('rubricLevelA')).to_be_hidden()
    out=os.environ.get('T43_OUTPUT_DIR')
    if out:
        base=Path(out); base.mkdir(parents=True,exist_ok=True)
        pdf=base/f'{lang}-{page.viewport_size["width"]}-{int(offline)}.pdf'
        page.pdf(path=str(pdf),prefer_css_page_size=True,print_background=True)
        if shutil.which('pdftotext'):
            text=subprocess.check_output(['pdftotext','-layout',str(pdf),'-'],text=True)
            assert 'T43_LINE' in text and topic in text and 'A43_LINE' in text,text
            assert original_key not in text and rubric not in text,text
    page.emulate_media(media='screen')
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    if out:
        button('diffTaskContext').scroll_into_view_if_needed()
        page.screenshot(path=str(base/f'{lang}-{page.viewport_size["width"]}-{int(offline)}.png'))
    assert button('btnManualSet').bounding_box()['height']>=44 or not touch
    assert all(method=='GET' and urlsplit(url).hostname=='127.0.0.1' for method,url in requests),requests

    # Clear and cancel; then deliberately pick the built-in exercise to leave the next cold run ready.
    activate('btnClearDraft')
    dialog=p('dialog[open]')
    page.keyboard.press('Escape')
    expect(dialog).to_have_count(0); expect(button('inputCustomTopic')).to_have_value(topic)
    activate('btnClearDraft')
    dialog.locator('button[data-v="1"]').press('Enter')
    expect(button('inputCustomTopic')).to_be_focused();expect(button('inputCustomTopic')).to_have_value('')
    expect(button('objectiveContentText')).to_have_text('')
    assert len(saved())==2
    choose('btnPresetMath',True)
    expect(button('objectiveContentText')).to_have_text(common_goal)
    if not offline:
        page.context.set_offline(True)
        expect(button('diffNetworkStatus')).to_have_attribute('data-state','offline')
        button('inputCustomTopic').fill(persisted_topic)
        button('selectGrade').select_option('4')
        button('promptLevelA').fill(persisted_prompt)
        expect(button('diffDraftStatus')).to_have_attribute('data-state','saved')
        page.context.set_offline(False)
        expect(button('diffNetworkStatus')).to_have_attribute('data-state','online')
    return 'one skill in four examples, draft across network loss/reopen, manual entry, error/cancel/repeat and pupil PDF without keys'


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*_):
        pass

    def copyfile(self,source,output):
        try: super().copyfile(source,output)
        except (BrokenPipeError,ConnectionResetError): pass


def run_matrix():
    root=Path(__file__).resolve().parents[1]
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(root)))
    Thread(target=server.serve_forever,daemon=True).start()
    origin=f'http://127.0.0.1:{server.server_port}'
    widths=[int(w) for w in os.getenv('TEST_WIDTHS','320,390,1280').split(',')]
    languages=os.getenv('T43_LANGS','ru,kk').split(',')
    chrome=os.getenv('CHROME') or shutil.which('chromium')
    args=['--no-sandbox','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost']
    failed=[]
    try:
        with sync_playwright() as pw, tempfile.TemporaryDirectory() as profiles:
            for lang in languages:
                for width in widths:
                    profile=Path(profiles)/f'{lang}-{width}'
                    for offline in (False,True):
                        mode='cold' if offline else 'online'
                        with pw.chromium.launch_persistent_context(
                          profile,executable_path=chrome,args=args,viewport={'width':width,'height':844},
                          has_touch=width<=390,reduced_motion='reduce',headless=True
                        ) as context:
                            context.set_offline(offline)
                            page=context.new_page()
                            page.set_default_timeout(11000)
                            errors=[]
                            page.on('pageerror',lambda error:errors.append(str(error)))
                            try:
                                # The cold navigation uses an unseen query to rule out reusing
                                # Chrome's HTTP disk cache instead of the real worker cache.
                                target=origin+ROUTE+'?lang='+lang
                                if offline: target+='&t43_cold='+lang+str(width)
                                response=page.goto(target,wait_until='domcontentloaded',timeout=20000)
                                if offline:
                                    proof={'url':response.url,'from_worker':response.from_service_worker,
                                      'status':response.status,'timing':response.headers.get('server-timing')}
                                    assert response.from_service_worker and response.headers.get('server-timing')=='ul-saved',proof
                                    assert hashlib.sha256(response.body()).hexdigest()==SOURCE_SHA,proof
                                    expect(page.locator('#diffMain')).to_be_visible()
                                else:
                                    prepare_real_cache(page)
                                summary=differentiated(page,lang,offline)
                                if not offline:
                                    prepare_real_cache(page)
                                assert not errors,errors
                                print('PASS T43',lang,width,mode,summary,flush=True)
                            except Exception as error:
                                try: diagnostic=cache_report(page)
                                except Exception as details: diagnostic={'error':str(details)}
                                failed.append((lang,width,mode,str(error),diagnostic))
                                print('FAIL T43',lang,width,mode,str(error),diagnostic,flush=True)
    finally:
        server.shutdown()
        server.server_close()
    print('Failures:',json.dumps(failed,ensure_ascii=False))
    return bool(failed)


if __name__=='__main__':
    sys.exit(run_matrix())
