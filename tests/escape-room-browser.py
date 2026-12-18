"""A11/T07: browser pupil/projector game with incorrect and correct classroom puzzle inputs."""
import hashlib
import json
import os
import re
import sys
from pathlib import Path
from http.server import ThreadingHTTPServer
from runpy import run_path
from playwright.sync_api import expect

COMMON=run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))
SOURCE=Path(__file__).resolve().parents[1]/'app/escape-room.html'
CACHE_SHA=hashlib.sha256(SOURCE.read_bytes()).hexdigest()
STORE='ustazlab_escape_room_v1'


def escape_round(page,lang,offline):
    p=page.locator
    kk=lang=='kk'
    touch=page.evaluate('navigator.maxTouchPoints>0')
    tablet=600 < page.viewport_size['width'] <= 1200
    errors=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    base=page.url.split('?')[0]
    # An unseen projector query must load the canonical app from an already prepared real worker.
    if not offline:
        COMMON['wait_for_cache'](page,['/app/escape-room.html'])
    fresh='&t07_cold='+lang+str(page.viewport_size['width']) if offline else ''
    projector=page.goto(base+'?projector=1&lang='+lang+fresh,wait_until='domcontentloaded',timeout=15000)
    if offline:
        assert projector.from_service_worker and projector.headers.get('server-timing')=='ul-saved', (projector.url,projector.headers)
        assert hashlib.sha256(projector.body()).hexdigest()==CACHE_SHA
    expect(p('body')).to_have_class(re.compile(r'\bescape-projector\b'))
    expect(p('#mainNav [data-view=builder]')).to_be_hidden()
    expect(p('#view-builder')).to_be_hidden()
    expect(p('.lang-switch-app')).to_have_count(0)
    expect(p('#ulBrand img')).to_have_attribute('src','/images/logo.svg?v=7')
    page.wait_for_function('document.querySelector("#ulBrand img")?.naturalWidth>0')

    def do(el):
        el.tap() if touch else el.press('Enter')
    def button(sel):do(p(sel))
    def scene_hits():
        for control in p('#roomItemsContainer button, #roomExitDoor').all():
            control.scroll_into_view_if_needed()
            hit=control.evaluate('''el=>{
              const r=el.getBoundingClientRect();
              const x=r.left+r.width/2,y=r.top+r.height/2;
              const target=document.elementFromPoint(x,y);
              return [el===target||el.contains(target),el.dataset.itemId||el.id,target?.className,x,y,r.width,r.height];
            }''')
            assert hit[0] and min(hit[-2:])>=44,hit
            if tablet:
                # Centre-only hit-testing can miss a prop covering the edge of the door.
                detail=control.evaluate('''el=>{
                  const r=el.getBoundingClientRect(),door=document.getElementById('roomExitDoor').getBoundingClientRect();
                  const overlap=el.id==='roomExitDoor'?0:Math.max(0,Math.min(r.right,door.right)-Math.max(r.left,door.left))*
                    Math.max(0,Math.min(r.bottom,door.bottom)-Math.max(r.top,door.top));
                  const clear=[.18,.5,.82].every(x=>[.18,.5,.82].every(y=>
                    el.contains(document.elementFromPoint(r.left+r.width*x,r.top+r.height*y))));
                  return {id:el.dataset.itemId||el.id, overlap, clear};
                }''')
                assert detail['clear'] and detail['overlap']==0,detail
    room1='Хронофизик кабинеті' if kk else 'Кабинет хронофизика'
    room2='Ежелгі өркениеттер залы' if kk else 'Зал древних цивилизаций'
    element=lambda id:p(f'#roomItemsContainer button[data-item-id="{id}"]')
    badge=p('#gamePuzzlesSolvedBadge')
    score=p('#gameScoreBadge')
    feedback=p('#modalFeedbackBanner')
    modal=p('#puzzleModalOverlay')
    hint=p('#btnModalHint')
    door=p('#roomExitDoor')
    safe=element('quantum_safe')
    snapshot=lambda:page.evaluate('(k)=>JSON.parse(window.ULPrivate.local.getItem(k))?.savedGame',STORE)
    def inventory_ids():
        return p('#inventorySlotsRow button').evaluate_all('buttons=>buttons.map(b=>b.dataset.itemId)')
    def code(word):
        field=p('#modalKeypadInput')
        if touch:
            button('#modalInteractiveArea button[data-key=C]')
            for digit in word:button('#modalInteractiveArea button[data-key="'+digit+'"]')
            button('#modalInteractiveArea button[data-key=OK]')
        else:
            field.fill(word);field.press('Enter')
    def wait_room(name):
        expect(p('#currentGameRoomName')).to_contain_text(name)

    button('button[onclick="App.startDefaultScenario()"]')
    wait_room(room1)
    if 600 <= page.viewport_size['width'] <= 1200:
        head=p('.app-header .header-controls')
        for ctl in head.locator('button:visible,a:visible').all():
            ctl.scroll_into_view_if_needed()
            facts=ctl.evaluate('''e=>{const r=e.getBoundingClientRect();return [r.left,r.right,
                e.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)),innerWidth,document.documentElement.scrollWidth];}''')
            assert facts[0]>=-1 and facts[1]<=facts[3]+1 and facts[2] and facts[4]<=facts[3]+1,('HUD',facts)
        sound=p('#btnSoundToggle');icon=p('#soundIcon');before=icon.inner_text()
        sound.press('Enter');expect(icon).not_to_have_text(before);expect(sound).to_be_focused()
        page.keyboard.press('Enter');expect(icon).to_have_text(before)
        page.keyboard.press('Tab');expect(head.locator('button[onclick*=toggleFullscreen]')).to_be_focused()
    scene_hits()
    assert inventory_ids()==[]
    expect(door).to_have_attribute('data-open','false')
    expect(badge).to_have_text('0 / 3')
    do(safe)
    expect(modal).to_be_visible()
    question=p('#modalPromptText')
    expect(question).to_contain_text('тәуелсіздігі' if kk else 'независимости')
    expect(question).not_to_contain_text('1991')
    expect(question).not_to_contain_text('1990')
    expect(p('#modalKeypadInput')).to_be_focused()
    expect(p('#modalKeypadInput')).to_have_value('')
    expect(feedback).to_be_hidden()
    # Native Escape cancels only the dialog and returns focus to the puzzle's visible prop.
    page.keyboard.press('Escape')
    expect(modal).to_be_hidden(); expect(safe).to_be_focused()
    do(safe)
    code('0000')
    expect(feedback).to_have_attribute('data-kind','wrong')
    expect(feedback).to_contain_text('Жауап қате' if kk else 'Неверный ответ')
    expect(feedback).not_to_contain_text('1991')
    expect(badge).to_have_text('0 / 3');expect(score).to_have_text('0')
    assert inventory_ids()==[]
    do(hint)
    expect(feedback).to_have_attribute('data-kind','hint')
    expect(feedback).not_to_contain_text('1991')
    assert snapshot()['hintsUsed']==1
    do(hint)
    assert snapshot()['hintsUsed']==1
    code('1991')
    expect(feedback).to_have_attribute('data-kind','correct')
    expect(score).to_have_text('100');expect(badge).to_have_text('1 / 3')
    expect(p('#modalInteractiveArea button[data-key=OK]')).to_be_disabled()
    assert inventory_ids()==['quartz_resonator']
    expect(door).to_have_attribute('data-open','false')
    assert snapshot()['mistakes']==1
    # The success remains available long enough to read; no deferred action may close a later puzzle.
    page.wait_for_timeout(1550)
    expect(feedback).to_have_attribute('data-kind','correct')
    button('#btnModalX')
    expect(safe).to_be_focused()
    do(element('chrono_diary'))
    expect(p('#modalInteractiveArea .caesar-wheels strong')).to_have_text('Ц С П О П Т')
    expect(question).not_to_contain_text('ХРОНОС')
    expect(p('#modalInteractiveArea')).not_to_contain_text('ХРОНОС')
    expect(modal).to_be_visible()
    expect(p('#modalTextInput')).to_be_focused()
    p('#modalTextInput').fill('ХРОНОС');p('#modalTextInput').press('Enter')
    expect(feedback).to_have_attribute('data-kind','correct')
    expect(score).to_have_text('200')
    button('#btnModalX')
    expect(badge).to_have_text('2 / 3');expect(door).to_have_attribute('data-open','true')
    assert inventory_ids()==['quartz_resonator','bronze_key']
    scene_hits()
    if tablet:door.click()  # real pointer on the unlocked door, without forcing the target
    else:do(door)
    wait_room(room2)
    scene_hits()
    if tablet:
        door.click();expect(p('#toastMsg')).to_contain_text('әзірге жабық' if kk else 'пока закрыт')
        relief=element('golden_warrior_relief');relief.click()
        expect(modal).to_be_visible();expect(question).to_contain_text('қорған' if kk else 'курган')
        button('#btnModalX');expect(relief).to_be_focused()
    expect(badge).to_have_text('0 / 3'); expect(door).to_have_attribute('data-open','false')
    # Next-room prompt is localized, contains no answer, and remains safe on neutral exit.
    do(element('archimedes_lever'))
    expect(question).to_contain_text('иінтірек' if kk else 'рычага',ignore_case=True)
    expect(question).not_to_contain_text(re.compile(r'\b30\b'))
    button('#btnModalX')
    button('#btnGameExit')
    expect(p('#view-lobby')).to_be_visible()
    expect(modal).to_be_hidden();expect(feedback).to_be_empty()
    expect(p('#toastMsg')).to_contain_text('уақытша тоқтатылды' if kk else 'приостановлен')
    expect(p('#btnResumeAdventure')).to_be_focused()
    button('#btnResumeAdventure')
    wait_room(room2); assert inventory_ids()==['quartz_resonator','bronze_key']
    # Reject accidental restart, then accept it and verify the old key is gone.
    button('#btnRestartRound')
    dialog=p('dialog[open]')
    expect(dialog.locator('[data-v="0"]')).to_be_focused()
    page.keyboard.press('Escape')
    expect(p('#btnRestartRound')).to_be_focused()
    assert inventory_ids()==['quartz_resonator','bronze_key']
    wait_room(room2)
    button('#btnRestartRound')
    dialog.locator('[data-v="1"]').press('Enter')
    wait_room(room1);expect(score).to_have_text('0');expect(badge).to_have_text('0 / 3')
    expect(door).to_have_attribute('data-open','false')
    assert inventory_ids()==[]
    assert snapshot()['inventory']==[] and snapshot()['roomIndex']==0 and snapshot()['hintsUsed']==0
    do(door)
    expect(p('#toastMsg')).to_contain_text('әзірге жабық' if kk else 'пока закрыт')
    wait_room(room1)

    # A synthetic legacy save with the former spoiler in persisted scenarioData is migrated.
    button('#btnGameExit')
    page.evaluate("""key=>{
       const old=JSON.parse(window.ULPrivate.local.getItem(key));
       old.savedGame.scenarioData.rooms[0].items.find(i=>i.id==='quantum_safe').puzzle.promptRu='Старый текст ответа: 1991';
       window.ULPrivate.local.setItem(key,JSON.stringify(old));
    }""",STORE)
    # Use a fresh projection query again; this checks the legacy state and bypasses same-URL disk cache.
    restored=page.goto(base+'?projector=1&lang='+lang+'&t07_reload=1'+fresh,wait_until='domcontentloaded',timeout=15000)
    if offline: assert restored.from_service_worker
    button('#btnResumeAdventure')
    wait_room(room1); assert inventory_ids()==[]
    do(safe)
    expect(question).not_to_contain_text('1991')
    expect(question).not_to_contain_text('Старый текст')
    expect(feedback).to_be_hidden()
    bounds=page.evaluate("""()=>{
      return [document.documentElement.scrollWidth,innerWidth,[...document.querySelectorAll('.header-controls,.game-bottom-bar,.game-actions-group,#roomExitDoor')]
        .map(e=>[e.className,Math.round(e.getBoundingClientRect().right),Math.round(e.getBoundingClientRect().width)])];
    }""")
    assert bounds[0]<=bounds[1]+1,bounds
    assert p('#modalInteractiveArea button[data-key=OK]').bounding_box()['height']>=44
    out=os.environ.get('T07_OUTPUT_DIR')
    if out:
        path=Path(out);path.mkdir(parents=True,exist_ok=True)
        page.screenshot(path=str(path/f'{lang}-{page.viewport_size["width"]}-{int(offline)}-projector.png'))
    button('#btnModalX')
    if kk and not offline and page.viewport_size['width']==390:
        # Other translated built-in text puzzles accept the correct local words,
        # not arbitrary guesses or changes to answers authored in the Builder.
        button('#btnGameExit')
        do(p('button[onclick*=mars_mission]'))
        do(element('decompress_panel')); code('200'); expect(feedback).to_have_attribute('data-kind','correct')
        button('#btnModalX'); do(element('tool_chest'))
        do(p('#modalInteractiveArea button')); expect(feedback).to_have_attribute('data-kind','correct');button('#btnModalX')
        do(door);do(element('algae_rack'))
        expect(question).to_contain_text('Микробалдырлар')
        p('#modalTextInput').fill('көмірқышқыл газы');p('#modalTextInput').press('Enter')
        expect(feedback).to_have_attribute('data-kind','correct');button('#btnModalX')
        button('#btnGameExit')
        do(p('button[onclick*=chem_code]'))
        do(element('periodic_table_board'));code('0608');expect(feedback).to_have_attribute('data-kind','correct');button('#btnModalX')
        do(element('chem_scales'));p('#modalTextInput').fill('18');p('#modalTextInput').press('Enter')
        expect(feedback).to_have_attribute('data-kind','correct');button('#btnModalX');do(door);do(element('burette_stand'))
        expect(question).to_contain_text('Мырыш')
        p('#modalTextInput').fill('сутек');p('#modalTextInput').press('Enter')
        expect(feedback).to_have_attribute('data-kind','correct');button('#btnModalX')
    assert not errors,errors
    return 'actual no-spoiler projection, keypad wrong/repeat/score, hint request only, next room, neutral exit/resume, restart and legacy prompt migration'


class FixtureServer(ThreadingHTTPServer):
    active = None
    disconnected = False

    def __init__(self,*args,**kwargs):
        super().__init__(*args,**kwargs)
        FixtureServer.active=self

    def process_request(self,request,client_address):
        # Chromium's emulated offline can leave the service worker's network
        # request context online. A closed fixture socket proves a cold cache hit.
        if self.disconnected:
            self.shutdown_request(request)
        else:
            super().process_request(request,client_address)


def with_physical_cold_fixture(page,lang,offline):
    fixture=FixtureServer.active
    fixture.disconnected=offline
    try:
        return escape_round(page,lang,offline)
    finally:
        fixture.disconnected=False


if __name__=='__main__':
    run=COMMON['run_checks']
    run.__globals__['ThreadingHTTPServer']=FixtureServer
    sys.exit(run([('T07','/app/escape-room.html',with_physical_cold_fixture)]))
