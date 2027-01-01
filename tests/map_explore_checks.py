"""Verify the overview camera, data binding and right-hand map controls."""
import argparse
from urllib.request import urlopen
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument('--live', action='store_true')
base = 'https://metro.ambarish.io/' if parser.parse_args().live else 'http://localhost:4188/'

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    for width,height,view in [(1180,800,'map'),(390,820,'schematic')]:
        page = browser.new_page(viewport=dict(width=width,height=height),has_touch=width<600)
        page.set_default_timeout(15000)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        def route(r):
            if not r.request.url.startswith(base):
                errors.append(r.request.url)
                return r.abort()
            if base.startswith('http:'):
                return r.continue_()
            with urlopen(r.request.url,timeout=30) as response:
                r.fulfill(body=response.read(),status=response.status,content_type=response.headers['Content-Type'])
        page.route('**/*',route)
        page.goto(base+'?city=bay&view='+view)
        page.click('#play')
        instant=page.locator('nav input').input_value()
        page.evaluate('window.originalCanvas=document.querySelector("#geography")')
        page.click('#explore')
        def frame():
            return page.eval_on_selector('#geography','e=>e.toDataURL()')
        def settle():
            page.wait_for_timeout(950)
            assert page.evaluate('originalCanvas===document.querySelector("#geography")')
            assert page.locator('#tools.dock:not(:modal)').is_visible()
            assert page.locator('#geography').is_visible()
            assert page.locator('#featureLayer').count()==1
            assert not page.locator('.preview').count()
            assert page.locator('#tools').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
        settle()
        overview=frame()
        page.click('[data-tool=rivers]')
        page.click('[data-variant=destinations]')
        settle()
        assert overview!=frame()
        first=page.locator('.fields select').first
        first.select_option(index=2 if first.evaluate('el=>el.selectedIndex')!=2 else 3)
        name=first.evaluate('el=>el.selectedOptions[0].textContent')
        assert name in page.inner_text('#mapCaption')
        if width<600:
            touch=page.context.new_cdp_session(page)
            for delta,ratio in [(-80,.74),(80,.49)]:
                grip=page.locator('#foldPanel').bounding_box()
                for action,dy in [('touchStart',0),('touchMove',delta),('touchEnd',None)]:
                    points=[] if dy is None else [dict(x=width/2,y=grip['y']+18+dy)]
                    touch.send('Input.dispatchTouchEvent',dict(type=action,touchPoints=points))
                page.wait_for_timeout(250)
                assert abs(page.locator('#tools').bounding_box()['height']-height*ratio)<2
        page.click('#foldPanel')
        page.wait_for_selector('#tools.compact')
        assert page.locator('#featureLayer').count()==1
        dock=page.locator('#tools').bounding_box()
        assert dock['height']<=55 if width<600 else dock['width']<=55
        page.click('#foldPanel')
        settle()
        assert name in page.inner_text('#mapCaption')
        page.click('#tools form button')
        page.click('#watch')
        page.click('[data-tool=stories]')
        settle()
        assert page.inner_text('#mapCaption')
        page.click('#tools form button')
        page.click('#explore')
        page.click('[data-tool=rivers]')
        settle()
        assert 'crossings' in page.inner_text('#mapCaption')
        page.keyboard.press('Escape')
        page.wait_for_selector('#featureLayer',state='detached')
        assert page.locator('nav input').input_value()==instant
        assert page.locator('#diagram').is_visible()==(view=='schematic')
        assert not errors,errors
        print(width,view,'actual canvas, camera, overlays, panel collapse and return OK')
        page.close()
