"""Visual state fixture with real Chromium. No real AI/network/payment calls."""
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import os
ROOT=Path(__file__).resolve().parents[1]
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
 p=b.new_page(viewport={'width':800,'height':600},reduced_motion='reduce')
 p.set_content("""<button id="done" class="an an-status" data-state="done">Done</button><button id="fail" class="an an-status" data-state="fail">Error</button><button id="busy" class="an an-status" data-state="busy">Busy</button><button id="ai" class="an an-ai" aria-busy="true">AI</button><button id="correct" class="an an-ripple ok">Correct</button><button id="wrong" class="an an-ripple bad">Wrong</button><button id="fav" class="an an-follow on" aria-pressed="true">Favorite</button><button id="hidden" class="an an-white" hidden>Hidden</button><button id="none" class="an an-white d-none">Hidden 2</button>""")
 p.add_style_tag(path=str(ROOT/'assets/css/an-buttons.css'))
 states={'done':('rgb(22, 101, 52)','rgb(20, 83, 45)','"✓"'),'fail':('rgb(185, 28, 28)','rgb(153, 27, 27)','"!"'),'busy':('rgb(29, 78, 216)','rgb(30, 64, 175)','""'),'ai':('rgb(243, 239, 255)','rgb(233, 226, 251)','""'),'correct':('rgb(22, 101, 52)','rgb(20, 83, 45)','none'),'wrong':('rgb(185, 28, 28)','rgb(153, 27, 27)','none'),'fav':('rgb(225, 235, 255)','rgb(213, 228, 255)','none')}
 for ident,(normal,hover,icon) in states.items():
  p.mouse.move(1,1)
  loc=p.locator('#'+ident)
  assert loc.evaluate('e=>getComputedStyle(e).backgroundColor')==normal
  assert loc.evaluate('e=>getComputedStyle(e,"::before").content')==icon
  loc.hover()
  assert loc.evaluate('e=>getComputedStyle(e).backgroundColor')==hover
  loc.focus()
  assert loc.evaluate('e=>getComputedStyle(e).outlineStyle')=='solid'
  print('PASS',ident,normal,hover,icon)
 expect(p.locator('#hidden')).to_be_hidden();expect(p.locator('#none')).to_be_hidden()
 print('PASS hidden states stay hidden')
 b.close()
