"""T40: user catalog → AAC board, real Chromium UI; speech backend fixtures don't test audible output."""
from pathlib import Path
import importlib.util
from urllib.parse import urlsplit
from playwright.sync_api import expect
s=importlib.util.spec_from_file_location('common',Path(__file__).with_name('timeline-and-map-browser.py'))
common=importlib.util.module_from_spec(s);s.loader.exec_module(common)
MOCK="""(() => {
 const f=window.aacVoiceFixture={list:[],said:[],stops:0};
 const api=new EventTarget();
 api.getVoices=()=>f.list; api.cancel=()=>{f.stops++;}; api.speak=u=>{f.said.push(u);};
 Object.defineProperty(window,'speechSynthesis',{configurable:true,value:api});
 Object.defineProperty(window,'SpeechSynthesisUtterance',{configurable:true,value:class {constructor(text){this.text=text;}}});
})();"""

def verify(initial,lang,offline):
    origin=urlsplit(initial.url);origin=f'{origin.scheme}://{origin.netloc}'
    cat=initial.context.new_page();cat.goto(origin+'/for-teachers/app/?lang='+lang)
    cat.locator('#catalogSearchInput').fill('AAC')
    navs=[]
    def record(r):
        if r.request.resource_type=='document' and urlsplit(r.url).path=='/app/aac-board.html':navs.append(r.from_service_worker)
    cat.context.on('response',record)
    with cat.expect_popup() as x:cat.locator('[data-id="aac-board"] a[href="/app/aac-board.html"]').press('Enter')
    page=x.value;page.wait_for_load_state()
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    p=page.locator
    def activate(selector):
        b=p(selector)
        if page.evaluate('navigator.maxTouchPoints>0'):b.tap(timeout=4000)
        else:b.press('Enter')
    def card(which):return '[data-card-id="c_'+which+'"]'
    words={'ru':['Мама','Помогите, пожалуйста','Я хочу пить воду'],'kk':['Анашым','Маған көмектесіңізші','Мен су ішкім келеді']}
    missing='қазақша дауыс қолжетімсіз' if lang=='kk' else 'голос на этом устройстве недоступен'
    try:
        if offline: assert navs and navs[-1] and not page.evaluate('navigator.onLine')
        expect(p('html')).to_have_attribute('lang',lang)
        expect(p('#btnSpeakPhrase')).to_be_disabled();expect(p('#btnStopSpeech')).to_be_disabled()
        assert p('#aacCardsGrid button').count()==24
        # All symbols, especially water/soup, actually render from a local font, not a CDN.
        page.evaluate("document.fonts.ready")
        assert p('#aacCardsGrid .aac-card-icon-wrap i').evaluate_all("""xs=>xs.every(e=>{
          const t=getComputedStyle(e,'::before').content;return t && !['none','normal','""'].includes(t);
        })""")
        def layout():
            return p('#aacCardsGrid').evaluate("""g=>[...g.children].map(e=>[
              e.dataset.cardId,Math.round(e.getBoundingClientRect().left-g.getBoundingClientRect().left),
              Math.round(e.getBoundingClientRect().top-g.getBoundingClientRect().top)])""")
        assert page.evaluate("""[...document.fonts].some(f=>f.family.includes('Awesome') && String(f.weight)==='900' && f.status==='loaded')""")
        top=lambda:p('#aacCardsGrid').evaluate('g=>Math.round(g.getBoundingClientRect().top+scrollY)')
        anchor=top();before=layout()
        for which in ['mom','help','water']: activate(card(which))
        assert layout()==before
        assert abs(top()-anchor)<=1,('grid moved on phrase entry',anchor,top())
        expect(p('#phraseText')).to_have_text(' '.join(words[lang]))
        assert p('.strip-mini-card').count()==3
        activate('#mini_card_1')
        expect(p('#mini_card_1')).to_be_focused()
        expected=words[lang][0]+' '+words[lang][2]
        expect(p('#phraseText')).to_have_text(expected)
        activate(card('water'));activate('#btnBackspace');expect(p('#phraseText')).to_have_text(expected)
        activate('#btnSpeakPhrase')
        local=page.evaluate("""l=>!!window.speechSynthesis?.getVoices().find(v=>v.localService && v.lang.toLowerCase().split(/[-_]/)[0]===l)""",lang)
        if not local:expect(p('#voiceStatus')).to_contain_text(missing)
        expect(p('#phraseText')).to_have_text(expected)
        activate('.cat-btn[data-cat="food"]');expect(p('#aacCardsGrid .aac-card')).to_have_count(4)
        expect(p('#phraseText')).to_have_text(expected)
        p('#selectBoard').select_option('board_food');expect(p('#phraseText')).to_have_text(expected)
        other='ru' if lang=='kk' else 'kk'
        activate('.lang-btn[data-lang="'+('kz' if other=='kk' else 'ru')+'"]')
        expect(p('html')).to_have_attribute('lang',other)
        expect(p('#phraseText')).to_have_text(words[other][0]+' '+words[other][2])
        activate('.lang-btn[data-lang="'+('kz' if lang=='kk' else 'ru')+'"]')
        activate('#btnClearSentence');expect(p('dialog')).to_be_visible();page.keyboard.press('Escape')
        expect(p('#phraseText')).to_have_text(expected)
        activate('#btnClearSentence');p('dialog [data-v="1"]').press('Enter')
        expect(p('.strip-mini-card')).to_have_count(0);expect(p('#btnSpeakPhrase')).to_be_disabled()
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        assert not errors,errors
        # Deterministic absence, wrong language and online-only voices; local voice start/end,
        # replacement, delayed failure from a cancelled item, and Stop are tested via API events.
        cat.context.add_init_script(MOCK)
        page.reload()
        page.evaluate("""l=>{aacVoiceFixture.list=[{lang:l==='kk'?'ru-RU':'kk-KZ',localService:true},{lang:l,localService:false}];}""",lang)
        activate(card('water'));expect(p('#voiceStatus')).to_contain_text(missing)
        assert page.evaluate('aacVoiceFixture.said.length')==0
        expect(p('#phraseText')).to_have_text(words[lang][2])
        page.evaluate("""l=>{aacVoiceFixture.list=[{lang:l==='kk'?'kk-KZ':'ru-RU',localService:true}];speechSynthesis.dispatchEvent(new Event('voiceschanged'));}""",lang)
        assert page.evaluate('aacVoiceFixture.said.length')==0
        activate('#btnSpeakPhrase');expect(p('#btnStopSpeech')).to_be_enabled()
        assert page.evaluate('aacVoiceFixture.said.at(-1).text')==words[lang][2]
        page.evaluate("aacVoiceFixture.said.at(-1).onstart()")
        activate(card('mom'));page.evaluate("aacVoiceFixture.said.at(-2).onerror()")
        expect(p('#btnStopSpeech')).to_be_enabled()
        activate('#btnStopSpeech');expect(p('#btnStopSpeech')).to_be_disabled()
        expect(p('#btnSpeakPhrase')).to_be_focused()
        stopped=p('#voiceStatus').inner_text();page.evaluate("aacVoiceFixture.said.at(-1).onend()");expect(p('#voiceStatus')).to_have_text(stopped)
        assert page.evaluate('aacVoiceFixture.stops')>=2
        activate('#btnSpeakPhrase');page.evaluate("aacVoiceFixture.said.at(-1).onerror()")
        expect(p('#btnStopSpeech')).to_be_disabled()
        expect(p('#voiceStatus')).to_contain_text('мүмкін болмады' if lang=='kk' else 'Не удалось')
        expect(p('#phraseText')).to_have_text(words[lang][2]+' '+words[lang][0])
        activate('#btnSpeakPhrase');page.evaluate("aacVoiceFixture.said.at(-1).onend()");expect(p('#btnStopSpeech')).to_be_disabled()
        # An engine-free browser must use the same silent text fallback, not a substitute chime.
        page.evaluate("Object.defineProperty(window,'speechSynthesis',{configurable:true,value:undefined})")
        activate('#btnSpeakPhrase');expect(p('#voiceStatus')).to_contain_text(missing)
        expect(p('#phraseText')).to_have_text(words[lang][2]+' '+words[lang][0])
        assert not errors,errors
        return 'catalog, stable 24 icons, order/repeats/removal, text/locale/board, clear/cancel, voice unavailable + simulated Stop/error'
    finally:
        cat.context.remove_listener('response',record);page.close();cat.close()

if __name__=='__main__':raise SystemExit(common.run_checks([('T40','/app/aac-board.html',verify)]))
