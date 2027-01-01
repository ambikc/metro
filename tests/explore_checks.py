"""Check animated Explore navigation and the reduced-motion path in Chromium."""
import argparse
from urllib.request import urlopen
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument('--live', action='store_true')
base = 'https://metro.ambarish.io/' if parser.parse_args().live else 'http://localhost:4188/'

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    for width, height, reduced, view in [(1160,820,False,'map'), (375,650,False,'schematic'), (360,740,True,'map')]:
        page = browser.new_page(viewport=dict(width=width,height=height),has_touch=width<600,
                                reduced_motion='reduce' if reduced else 'no-preference')
        page.set_default_timeout(15000)
        errors = []
        page.on('pageerror',lambda e: errors.append(str(e)))
        def check(route):
            if not route.request.url.startswith(base):
                errors.append(route.request.url)
                return route.abort()
            if base.startswith('http:'):
                return route.continue_()
            with urlopen(route.request.url,timeout=30) as r:
                route.fulfill(body=r.read(),status=r.status,content_type=r.headers['Content-Type'])
        page.route('**/*',check)
        page.add_init_script("localStorage.setItem('metro.explore.layout','cards')")
        page.goto(base+'?city=bay&explore=cards&view='+view)
        page.wait_for_selector('#play:visible')
        if not reduced:
            page.click('#play')
        before = page.locator('nav input').input_value()
        assert page.locator('#experiences button').evaluate_all('els=>els.map(e=>e.id)')==['watch','explore','experiment','share']
        assert not page.locator('#exploreStyle,.preview,#create').count()
        def check(key):
            page.wait_for_selector('#tools.dock[data-mode='+key+']')
            page.wait_for_selector('#featureLayer')
            page.locator('#tools').evaluate('e=>Promise.all(e.getAnimations().map(a=>a.finished))')
            dock=page.locator('#tools').bounding_box()
            if width<600:
                assert dock['y']>=height*.5 and abs(dock['width']-width)<1,(key,dock)
            else:
                assert dock['x']>0 and abs(dock['x']+dock['width']-width)<1,(key,dock)
            if key in ('wake','heartbeat','person','xray','lens'):
                page.wait_for_selector('#toolBody input[type=range]')
            if key=='history':
                page.select_option('.compareYear select',index=1)
                page.locator('[data-years] button').last.click()
                assert '1972–2020' in page.inner_text('[data-delta]')
            if key=='heartbeat':
                assert '% of city peak' in page.inner_text('.watchTop')
            assert page.locator('#tools').evaluate('e=>e.scrollWidth<=e.clientWidth+1'),(width,key)
        variants={'wake':['heartbeat'],'stories':['person','ride'],'rivers':['destinations']}
        for group,keys in [('watch',['wake','stories','history']),('explore',['lens','rivers','xray','twin'])]:
            page.click('#'+group)
            assert page.locator('[data-tool]').evaluate_all('a=>a.map(b=>b.dataset.tool)')==keys
            page.wait_for_timeout(500)
            for key in keys:
                button=page.locator('[data-tool='+key+']')
                button.scroll_into_view_if_needed()
                button.focus()
                offset=page.locator('#tools').evaluate('el=>el.scrollTop')
                if width<600:button.tap()
                else:page.keyboard.press('Enter')
                check(key)
                assert not page.locator('[data-variant=last]').count()
                for variant in variants.get(key,[]):
                    page.click('[data-variant='+variant+']')
                    check(variant)
                page.click('.back')
                button.wait_for()
                assert button.evaluate('el=>el===document.activeElement'),key
                assert abs(page.locator('#tools').evaluate('el=>el.scrollTop')-offset)<2,key
            page.keyboard.press('Escape')
            page.wait_for_selector('#tools',state='hidden')
        for group,key in [('experiment','what'),('share','film')]:
            page.click('#'+group)
            check(key)
            if key=='film':
                assert not page.locator('#toolBody [data-variant], #toolBody .back').count()
                assert page.locator('#morningFilm').is_visible()
            page.keyboard.press('Escape')
            page.wait_for_selector('#tools',state='hidden')
        assert page.locator('nav input').input_value()==before
        assert page.locator('#diagram').is_visible()==(view=='schematic')
        for key in ['pulse','compare','reach','dna']:
            page.goto(base+'?city=bay&tool='+key)
            check(key)
        page.goto(base+'?city=komuter&tool=stories')
        page.click('[data-variant=last]')
        check('last')
        assert not errors,errors
        print(width,view,'reduced' if reduced else 'animated','8 experiences, Share, variants and legacy links passed')
        page.close()
