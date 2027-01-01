"""Browser regression tests for Map and Schematic. Requires production previews."""
import argparse
import json
from hashlib import sha256
from urllib.request import urlopen
from playwright.sync_api import sync_playwright

args=argparse.ArgumentParser()
args.add_argument('--live',action='store_true')
args.add_argument('--private',action='store_true')
options=args.parse_args()
assert not (options.live and options.private)
base='https://metro.ambarish.io/' if options.live else (
    'http://localhost:4173/' if options.private else 'http://localhost:4188/')

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--enable-unsafe-swiftshader'])
    page=browser.new_page(viewport=dict(width=1280,height=800),reduced_motion='reduce')
    errors=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.on('request',lambda r:errors.append(r.url) if not r.url.startswith(base) else None)
    if options.live:
        def verify(r):
            assert r.request.url.startswith(base)
            with urlopen(r.request.url,timeout=30) as f:
                r.fulfill(status=f.status,body=f.read(),content_type=f.headers['Content-Type'])
        page.route('**/*',verify)

    def frame():
        return sha256(page.locator('#diagram').evaluate('e=>e.toDataURL()').encode()).digest()

    page.goto(base)
    page.wait_for_selector('#play:visible')
    cities=json.loads(page.locator('body').get_attribute('data-cities'))
    for index,(city,dates) in enumerate(cities.items()):
        if index:
            with page.expect_navigation():
                page.click('#cityPicker')
                page.click('#cityList [data-city='+city+']')
            page.wait_for_selector('#play:visible')
        assert page.locator('#play').inner_text()=='Play'
        page.locator('nav input').fill('842')
        page.click('#stations')
        page.locator('#list button').first.click()
        saved=page.locator('article').inner_text()
        page.click('#schemaView')
        assert page.locator('#diagram').is_visible()
        assert page.locator('article').inner_text()==saved
        assert page.locator('time').inner_text()=='14:02'
        page.click('#mapView')
        assert page.locator('article').inner_text()==saved
        assert page.locator('time').inner_text()=='14:02'
        page.click('article button')
        page.click('#schemaView')
        assert 'view=schematic' in page.url
        page.reload()
        page.wait_for_selector('#diagram:visible')
        assert page.locator('#schemaView').get_attribute('aria-pressed')=='true'
        if not options.private:
            page.click('#period')
            page.wait_for_selector('#play:visible')
        shots=set()
        if city=='taipei' and len(dates)>3:dates=dates[:3]+[dates[3],dates[-1]]
        for i,d in enumerate(dates):
            if city=='taipei':
                page.locator('#date').fill(d)
                page.wait_for_selector('#play:visible')
            elif i or page.locator('#quick button[aria-current=true]').get_attribute('value')!=d:
                page.locator('#quick button').nth(i).click()
                page.wait_for_selector('#play:visible')
            if city in ['london','tokyo']:
                assert page.locator('#quick button[aria-current=true]').get_attribute('value')==d
            else:assert page.locator('#date').input_value()==d
            assert page.locator('#diagram').is_visible()
            shots.add(frame())
        assert len(shots)==len(dates),(city,'identical dates')
        before=frame()
        page.click('#labels')
        assert before!=frame()
        page.click('#labels')
        assert before==frame()
        page.click('#plus')
        assert frame()!=before
        page.click('#minus')
        page.click('#camera')
        assert page.locator('#travel').is_disabled()
        page.click('#camera')
        page.set_viewport_size(dict(width=390,height=844))
        page.wait_for_timeout(350)
        page.locator('#travel').fill('275')
        still=frame()
        page.wait_for_timeout(180)
        assert still==frame()
        page.locator('#diagram').focus()
        page.keyboard.press('ArrowRight')
        assert still!=frame()
        page.click('#play')
        page.wait_for_function("document.querySelector('time').innerText === '09:01'", timeout=6000)
        page.click('#play')
        assert page.locator('time').inner_text()!='09:00'
        page.keyboard.press('h')
        assert page.locator('footer').is_hidden()
        page.locator('#diagram').click()
        assert page.locator('footer').is_visible()
        page.click('#mapView')
        page.set_viewport_size(dict(width=1280,height=800))
        assert page.locator('#geography').is_visible()
        assert not errors,errors
        print(city,len(dates),'dates, view switch, selection, zoom, pan, animation OK',flush=True)
