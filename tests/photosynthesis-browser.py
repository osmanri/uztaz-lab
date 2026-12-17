"""T39: controlled light comparison with a classroom model; no biological measurements."""
from pathlib import Path
import importlib.util,math,os,re,sys
from playwright.sync_api import expect
here=Path(__file__).resolve().parent
root=Path(os.environ.get('T39_CHECKOUT',here.parent))
spec=importlib.util.spec_from_file_location('h39',root/'tests/timeline-and-map-browser.py')
h=importlib.util.module_from_spec(spec);spec.loader.exec_module(h)
route='/app/photosynthesis-simulator.html'
def rate(light,co2=400,temp=25,water=80,chl=100):
    # Independent arithmetic from the displayed model convention, not an experimental reference value.
    capture=1.25*light/(light+25)*chl/100
    carbon=1.2*co2/(co2+200)
    moisture=1.18*water/(water+18)
    thermal=math.exp(-.5*((temp-28)/(11 if temp<=28 else 7))**2) if 0<temp<48 else 0
    return round(100*min(capture,carbon,moisture)*thermal,1)
def sim(page,lang,offline):
    p=page.locator; touch=page.evaluate('navigator.maxTouchPoints>0')
    if offline and touch and p('#ulOffline button').is_visible():p('#ulOffline button').tap()
    def act(q):
        if touch:q.tap()
        else:q.press('Enter')
    def fit():
        assert p('html').evaluate('e=>e.scrollWidth<=innerWidth+1'),page.evaluate("""[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1).slice(0,12).map(e=>[e.id,e.className,e.getBoundingClientRect().right])""")
    v=lambda s:p('#'+s).inner_text()
    if touch:
        # The tall app header must not cover the actual comparison when the pupil scrolls to it.
        assert p('header').first.evaluate("(e)=>getComputedStyle(e).position!=='sticky'")
    light=p('#sliderLight')
    act(p('#btnResetAll'));fit()
    assert p('html').get_attribute('lang')==lang
    expect(p('#compareLightGuide')).to_contain_text('жарық' if lang=='kk' else 'свет')
    expect(p('#modelFixed')).to_contain_text('400 ppm')
    inputs=lambda:[p('#slider'+s).input_value() for s in ['Light','Co2','Temp','Water','Chl']]
    assert inputs()==['80','400','25','80','100']
    default=rate(80);assert float(v('valRate'))==default
    assert 'мг' not in p('.lab-metrics-bar').inner_text() and 'mg' not in p('.lab-metrics-bar').inner_text()
    for k in ['Light','Co2','Temp','Water','Chl']:
        q=p('#slider'+k)
        assert q.get_attribute('aria-labelledby')=='name'+k
        assert q.bounding_box()['height']>=44
    # Actual keyboard interaction at both low light and plateau. Pointer + keyboard paths both remain usable.
    light.press('Home')
    assert float(v('valRate'))==0 and p('#simScene').evaluate("e=>e.classList.contains('night-mode')")
    assert v('numLight')=='0%' and inputs()[1:]==['400','25','80','100']
    for _ in range(20):page.keyboard.press('ArrowRight')
    assert not p('#simScene').evaluate("e=>e.classList.contains('night-mode')")
    assert inputs()==['20','400','25','80','100']
    low=rate(20)
    assert float(v('valRate'))==low and f'{default:.1f}' in v('modelRateA') and f'{low:.1f}' in v('modelRateB')
    assert f'{low-default:.1f}' in v('modelDelta'),v('modelDelta')
    assert 'CO₂' not in v('modelChanged') and 'хлорофилл' in v('modelFixed').lower()
    expect(p('#modelVerdict')).to_contain_text('Тек жарық' if lang=='kk' else 'только свет')
    p('#modelMethod').press('Enter')
    expect(p('#modelAssumptions')).to_be_visible();expect(p('#modelAssumptions')).to_contain_text('28 °C')
    expect(p('#modelLimit')).to_contain_text('өлшем емес' if lang=='kk' else 'не измерение')
    p('#modelMethod').press('Space')
    act(p('#btnAnchorLight'))
    assert '0.0' in v('modelDelta') and f'{low:.1f}' in v('modelRateA')
    light.press('End');assert float(v('valRate'))==rate(100)
    assert f'+{rate(100)-low:.1f}' in v('modelDelta')
    p('#sliderCo2').press('Home')
    assert float(v('valRate'))==0 and 'CO₂' in v('modelChanged') and '100%' in v('modelChanged')
    expect(p('#modelVerdict')).to_contain_text('жеке әсерін' if lang=='kk' else 'нельзя выделить')
    response=page.reload()
    if offline:assert response.from_service_worker
    assert inputs()==['100','0','25','80','100']
    assert f'{low:.1f}' in v('modelRateA') and '0.0' in v('modelRateB')
    # Dark preset, reset from night, counters unrelated to normalized instantaneous rate.
    p('#btnDayNight').press('Enter')
    assert light.input_value()=='0'
    p('#btnResetSliders').press('Enter')
    assert inputs()==['80','400','25','80','100'] and float(v('valRate'))==default
    assert not p('#simScene').evaluate("e=>e.classList.contains('night-mode')")
    assert '0.0' in v('modelDelta')
    light.press('End')
    assert float(v('valRate'))==default and '0.0' in v('modelDelta')
    expect(p('#modelVerdict')).to_contain_text('Тек жарық' if lang=='kk' else 'только свет')
    # Deliberately set a non-grid-sample light value; verify plotted point from actual canvas pixels.
    light.press('Home')
    for _ in range(19):page.keyboard.press('ArrowRight')
    expected=rate(19)
    assert float(v('valRate'))==expected
    p('[data-tab=factors]').press('Enter');fit()
    expect(p('#chartAnnotation')).to_contain_text('19%')
    expect(p('#chartAnnotation')).to_contain_text('400 ppm')
    found=p('#analysisChartCanvas').evaluate("""c=>{let w=c.width,h=c.height,buf=c.getContext('2d').getImageData(0,0,w,h).data,xs=[],ys=[];
        for(let i=0;i<buf.length;i+=4)if(buf[i]===166&&buf[i+1]===41&&buf[i+2]===68&&buf[i+3]===255){xs.push(i/4%w);ys.push(Math.floor(i/4/w));}
        if(!xs.length)throw Error('missing graph marker pixels');
        return [(Math.min(...xs)+Math.max(...xs)+1)/2,(Math.min(...ys)+Math.max(...ys)+1)/2,w,h];}""")
    x,y,w,H=found
    assert abs((x-60)/(w-100)*100-19)<.6 and abs((H-50-y)/(H-90)*100-expected)<.6,(found,expected)
    p('[data-tab=lab]').press('Enter')
    p('#btnRecordQuick').press('Enter')
    p('[data-tab=experiments]').press('Enter');fit()
    last=p('#expTableBody tr').last
    expect(last).to_contain_text(f'{expected:g}');expect(last).to_contain_text('19%')
    p('button[data-preset=darkness]').press('Enter')
    assert inputs()[0]=='0' and float(v('valRate'))==0
    act(p('#btnResetAll'));assert float(v('valRate'))==default
    p('#sliderChl').press('Home')
    assert float(v('valRate'))==0 and 'хлорофилл' in v('limitingTitle').lower()
    p('#sliderTemp').press('End');assert float(v('valRate'))==0
    expect(p('#limitingDesc')).to_contain_text('0.000')
    act(p('#btnResetAll'));assert float(v('valRate'))==default
    for key in ['Light','Co2','Water','Chl']:p('#slider'+key).press('End')
    p('#sliderTemp').press('Home')
    for _ in range(28):page.keyboard.press('ArrowRight')
    assert float(v('valRate'))==100 and v('valPercent')=='100%',(inputs(),v('valRate'))
    act(p('#btnResetAll'));assert float(v('valRate'))==default
    return '0/19/20/80/100% light, normalized rate/delta/plateau & constants, mixed-factor warning, real graph pixels, reset, saved A/B'
if __name__=='__main__':
    candidate=os.environ.get('T39_CANDIDATE')
    if candidate:
        tr=h.Quiet.translate_path
        h.Quiet.translate_path=lambda self,path:candidate if path.partition('?')[0]==route else tr(self,path)
    sys.exit(h.run_checks([('T39',route,sim)]))
