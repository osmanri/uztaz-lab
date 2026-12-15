"""Check initial rendering with local resources. Run from repo root with localhost:8150."""
from pathlib import Path
from shutil import which
import json
from playwright.sync_api import sync_playwright

base='http://localhost:8150'
failures=[]
with sync_playwright() as w:
    browser=w.chromium.launch(executable_path=which('chromium'),args=['--no-sandbox'])
    for lang,width in [('ru',390),('kk',1280)]:
        context=browser.new_context(service_workers='block',viewport={'width':width,'height':844},reduced_motion='reduce')
        context.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base+'/') else r.abort())
        page=context.new_page()
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)[:120]))
        page.on('dialog',lambda d:d.dismiss())
        for path in sorted(Path('app').glob('*.html')):
            errors.clear()
            try:
                response=page.goto(f'{base}/{path}?lang={lang}',wait_until='load',timeout=18000)
                page.evaluate('document.fonts.ready')
                result=page.evaluate("""() => ({
                    overflow:Math.max(0,document.documentElement.scrollWidth-innerWidth),
                    blank:document.body.innerText.trim().length===0,
                    language:document.documentElement.lang
                })""")
                result['status']=response.status
            except Exception as exc:
                result={'failure':str(exc)[:100]}
            if errors or result.get('status')!=200 or result['blank'] or result['overflow']:
                failures.append((path.stem,lang))
            print(json.dumps(dict(tool=path.stem,lang=lang,width=width,errors=errors,**result),ensure_ascii=False),flush=True)
        context.close()
    browser.close()
if failures:
    raise SystemExit(f'Check tools: {failures}')
