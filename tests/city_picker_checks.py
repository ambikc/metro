"""Test the downward city list, keyboard, touch and all four palettes."""
from playwright.sync_api import sync_playwright
from urllib.request import urlopen
import sys

live='--live' in sys.argv
base='https://metro.ambarish.io/' if live else 'http://localhost:4188/'
order='bengaluru chennai delhi hyderabad mumbai switzerland bay komuter madrid utara taipei'.split()
assets={}
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
    for width in (390,1180):
        page=browser.new_page(viewport=dict(width=width,height=844),has_touch=True,reduced_motion='reduce')
        page.set_default_timeout(12000)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        def route(request):
            url=request.request.url.split('?')[0]
            assert url.startswith(base)
            if not live:return request.continue_()
            if url not in assets:
                with urlopen(url,timeout=45) as f:assets[url]=(f.read(),f.headers['Content-Type'])
            body,mime=assets[url]
            request.fulfill(body=body,content_type=mime)
        page.route('**/*',route)
        page.goto(base+'?city=bay&renderer=canvas')
        page.wait_for_selector('#play:visible')
        trigger=page.locator('#cityPicker')
        menu=page.locator('#cityList')
        for name in ['simple','retro','futuristic','calm']:
            page.click('#theme')
            page.click('[data-skin='+name+']')
            if width<600:trigger.tap()
            else:trigger.click()
            menu.wait_for()
            assert menu.locator('[role=option]').evaluate_all('items=>items.map(i=>i.dataset.city)')==order
            assert menu.locator('[aria-selected=true]').get_attribute('data-city')=='bay'
            assert menu.evaluate("e=>getComputedStyle(e).backgroundColor")==dict(simple="rgb(255, 255, 255)",retro="rgb(255, 237, 201)",futuristic="rgb(11, 19, 36)",calm="rgb(255, 250, 240)")[name]
            for height in (844,315,844):
                page.set_viewport_size(dict(width=width,height=height))
                page.wait_for_timeout(100)
                a,b=trigger.bounding_box(),menu.bounding_box()
                assert b['y']>=a['y']+a['height']-1 and b['y']+b['height']<=height and b['x']+b['width']<=width,(a,b)
                page.keyboard.press('End')
                assert menu.get_attribute('aria-activedescendant')=='metro-taipei'
                page.keyboard.press('Home')
                assert menu.get_attribute('aria-activedescendant')=='metro-bengaluru'
            page.keyboard.press('End')
            page.keyboard.press('Escape')
            trigger.click()
            assert menu.locator('.active').count()==1
            assert menu.locator('.active').get_attribute('data-city')=='bay'
            page.keyboard.press('Escape')
            assert trigger.evaluate('e=>e===document.activeElement')
        trigger.click()
        trigger.click()
        assert menu.is_hidden()
        trigger.press('ArrowDown')
        page.keyboard.type('tai')
        assert menu.get_attribute('aria-activedescendant')=='metro-taipei'
        with page.expect_navigation():page.keyboard.press('Enter')
        page.wait_for_selector('#play:visible')
        assert trigger.get_attribute('value')=='taipei'
        trigger.tap()
        with page.expect_navigation():menu.locator('[data-city=madrid]').tap()
        page.wait_for_selector('#play:visible')
        assert trigger.get_attribute('value')=='madrid'
        page.goto(base+('film' if live else 'film.html')+'?city=bay')
        page.wait_for_selector('#city option',state='attached')
        assert page.locator('#city option').evaluate_all('items=>items.map(i=>i.value)')==order
        assert page.input_value('#city')=='bay'
        assert not errors,errors
        print(width,'city picker passed')
        page.close()
