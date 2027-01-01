"""Check Explore and map dragging through the Pages entry point."""
from urllib.request import urlopen
from playwright.sync_api import sync_playwright
import argparse

parser=argparse.ArgumentParser()
parser.add_argument('--live',action='store_true')
base='https://metro.ambarish.io/' if parser.parse_args().live else 'http://localhost:4188/'
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--enable-unsafe-swiftshader'])
    p=browser.new_page(reduced_motion='reduce',accept_downloads=True)
    p.set_default_timeout(12000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    def route(r):
        assert r.request.url.startswith(base)
        if base.startswith('http:'):
            r.continue_()
        else:
            with urlopen(r.request.url.split('?')[0],timeout=30) as f:
                r.fulfill(status=f.status,body=f.read(),content_type=f.headers['Content-Type'])
    p.route('**/*',route)
    def open_tool(key):
        if key in ('pulse','compare'):
            # Retired from the menus, but existing bookmarks must still work.
            p.goto(base+'?city='+city+'&tool='+key)
            # A deep link rebuilds the full network profile in a worker.
            p.wait_for_selector('#tools[open]',timeout=45000)
        elif key=='what':
            p.click('#experiment')
        elif key=='film':
            p.click('#share')
        else:
            parent={'ride':'stories','destinations':'rivers'}.get(key,key)
            p.click('#watch' if parent in ('stories','history') else '#explore')
            p.click('[data-tool='+parent+']')
            if parent!=key:
                p.click('[data-variant='+key+']')
        p.wait_for_selector('#tools[open][data-mode='+key+']')
        if key in ('ride','destinations'):
            assert p.locator('[data-variant='+key+']').get_attribute('aria-pressed')=='true'
        assert p.locator('#tools').evaluate('e=>e.scrollWidth<=e.clientWidth+1'),key
    def close():
        p.click('#tools form button')
        p.wait_for_function('!document.querySelector("#toolBody").childElementCount')
    for city,w in [('bay',1180),('bengaluru',390),('hyderabad',375),('taipei',390),('shanghai',980),('komuter',1280),('utara',360),('london',375),('paris',1280),('tokyo',390),('madrid',1280),('helsinki',390)]:
        p.set_viewport_size(dict(width=w,height=844))
        p.goto(base+'?city='+city)
        p.wait_for_selector('#play:visible')
        assert p.evaluate('document.querySelector("header").getBoundingClientRect().right < document.querySelector("aside").getBoundingClientRect().left'),city
        def image():
            return p.locator('#geography').evaluate('e=>e.toDataURL()')
        frame=image()
        p.mouse.move(w*.5,400)
        p.mouse.down()
        p.mouse.move(w*.7,470,steps=4)
        p.mouse.up()
        assert p.inner_text('#camera')=='Recenter' and image()!=frame
        p.click('#camera')
        assert image()==frame
        open_tool('ride')
        p.locator('.rides button').first.click()
        assert 'Next' in p.inner_text('article')
        assert 'boarded' in p.inner_text('#modeled') and 'got off' in p.inner_text('#modeled')
        assert 'estimated riders' in p.inner_text('#demand')
        p.click('#schemaView')
        assert p.inner_text('#camera')=='End ride'
        p.click('#play')
        p.wait_for_timeout(1150)
        p.click('#play')
        p.click('#camera')
        assert p.locator('article').is_hidden()
        p.click('#mapView')
        open_tool('stories')
        assert p.locator('[data-rider]').count()==1
        assert p.locator('[data-chapters] button').count()>1
        p.locator('[data-chapters] button').last.click()
        assert p.locator('[aria-label="Origin"]').input_value()!=p.locator('[aria-label="Destination"]').input_value()
        close()
        open_tool('rivers')
        assert p.locator('#riverSegment option').count()>1
        p.locator('#riverHour').select_option(index=2)
        p.locator('#riverSegment').select_option(index=1)
        assert p.inner_text('[data-stats]')
        if city in ('bengaluru','hyderabad'):
            assert 'Illustrative' in p.inner_text('[data-basis]')
        close()
        open_tool('what')
        first=p.locator('.fields select').first.input_value()
        p.get_by_role('combobox',name='Change',exact=True).select_option(label='Link two stations')
        choice=p.get_by_role('combobox',name='Link to',exact=True)
        assert choice.locator('option[value="'+first+'"]').evaluate('e=>e.disabled')
        choice.select_option('1' if first=='0' else '0')
        assert 'shortened' in p.inner_text('#tools')
        close()
        open_tool('history')
        if city in ('bay','bengaluru','hyderabad'):
            p.locator('[data-years] button').last.click()
            assert p.inner_text('[data-year]')==('2025' if city=='bengaluru' else '2020')
        if city in ('london','paris','tokyo'):
            p.locator('[data-years] button').last.click()
            assert p.inner_text('[data-year]')==dict(london='2021',paris='2026',tokyo='2020')[city]
        close()
        if city in ('bengaluru','hyderabad'):
            open_tool('rivers')
            assert not p.locator('[data-variant=destinations]').count()
            close()
            p.goto(base+'?city='+city+'&tool=destinations')
            p.wait_for_selector('#play:visible')
            assert not p.locator('#tools[open]').count()
        else:
            for key in ['destinations','pulse','compare']:
                open_tool(key)
                assert p.locator('.ranks').count()>=1
                if key=='compare':
                    assert p.locator('.atlas svg').count()==2
                    p.get_by_text('Play paired hours').click()
                    if city=='bay':
                        p.wait_for_function('document.querySelector(".fields select").value==="9"')
                if key=='destinations':
                    p.locator('.fields select').last.select_option('9')
                    assert p.locator('.atlas circle').count()==p.locator('#list button').count()
                if key=='pulse':
                    assert p.locator('.bars button').count()>=24
                close()
        open_tool('film')
        if city=='bay':
            p.get_by_text('Record clip').click()
            with p.expect_download(timeout=25000) as saved:
                p.locator('#toolBody a[download]').click(timeout=25000)
            assert saved.value.path().stat().st_size>10000
        close()
        assert not errors,errors
        print(city,'passed',flush=True)
    for city,key in [('bengaluru','ride'),('bay','destinations'),('hyderabad','history')]:
        p.goto(base+'?city='+city+'&tool='+key)
        p.wait_for_selector('#tools[open][data-mode='+key+']')
        assert p.locator('#tools .back').is_visible()
        close()
        assert 'tool=' not in p.url
    assert not errors,errors
    print('Feature links passed')
