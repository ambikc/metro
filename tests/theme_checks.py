"""Check persistent appearance and keyboard controls in the public production build."""
from urllib.request import urlopen
import argparse
from playwright.sync_api import sync_playwright

parser=argparse.ArgumentParser()
parser.add_argument('--live',action='store_true')
base='https://metro.ambarish.io/' if parser.parse_args().live else 'http://localhost:4188/'

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--enable-unsafe-swiftshader'])
    page=browser.new_page(viewport=dict(width=375,height=812),reduced_motion='reduce')
    errors=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    def route(r):
        assert r.request.url.startswith(base)
        if base.startswith('http:'):
            r.continue_()
        else:
            with urlopen(r.request.url,timeout=30) as f:
                r.fulfill(status=f.status,body=f.read(),content_type=f.headers['Content-Type'])
    page.route('**/*',route)
    page.goto(base+'?city=madrid')
    page.wait_for_selector('#play:visible')
    assert page.locator('html').get_attribute('data-theme')=='calm'
    for view,canvas in [('map','#geography'),('schema','#diagram')]:
        page.click('#'+view+'View')
        rendered=set()
        for key in ('simple','retro','calm','futuristic'):
            page.locator('#theme').press('Enter')
            page.locator('[data-skin='+key+']').press('Enter')
            assert page.locator('html').get_attribute('data-theme')==key
            assert page.locator('#theme').evaluate('b=>document.activeElement===b')
            assert page.locator('time').inner_text()=='09:00'
            # Compare rendered pixels with no labels or UI in the sample.
            rendered.add(page.locator(canvas).screenshot())
        assert len(rendered)==4
    page.reload()
    page.wait_for_selector('#play:visible')
    assert page.locator('html').get_attribute('data-theme')=='futuristic'
    assert page.is_hidden('#quick')
    page.click('#period')
    page.wait_for_selector('#play:visible')
    for w,h in [(320,568),(844,390),(1024,768),(1280,800)]:
        page.set_viewport_size(dict(width=w,height=h))
        assert page.locator('#quick').is_visible()
        assert page.evaluate('document.querySelector("header").getBoundingClientRect().right < document.querySelector("aside").getBoundingClientRect().left')
    page.emulate_media(reduced_motion='no-preference')
    page.click('#theme')
    page.click('[data-skin=retro]')
    page.wait_for_function('document.documentElement.dataset.theme==="retro"')
    assert not errors,errors
    print('Four themes, map and schematic, keyboard, reduced motion and persistence OK')
