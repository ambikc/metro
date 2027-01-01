"""End-to-end feature checks on the reviewed Pages build."""
import sys
from urllib.request import urlopen
from playwright.sync_api import sync_playwright
live='--live' in sys.argv
base='https://metro.ambarish.io/' if live else 'http://localhost:4188/'
assets={}
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
    page=browser.new_page(reduced_motion='reduce',viewport=dict(width=390,height=844))
    errors=[]
    page.on('pageerror',lambda err:errors.append(str(err)))
    def check(r):
        url=r.request.url.split('?')[0]
        if not url.startswith(base):
            errors.append(url)
            return r.abort()
        if not live:return r.continue_()
        if url not in assets:
            with urlopen(url,timeout=40) as f:assets[url]=(f.read(),f.headers['Content-Type'])
        body,mime=assets[url]
        r.fulfill(body=body,content_type=mime)
    page.route('**/*',check)
    def visit(city,key):
        page.goto(base+'?city='+city+'&tool='+key)
        page.wait_for_selector('#tools[data-mode='+key+']')
        assert not errors,errors
    def check_view(name):
        assert page.locator('#tools').evaluate('e=>e.scrollWidth<=e.clientWidth+1'),name
        if '--shots' in sys.argv:page.screenshot(path='/tmp/more-'+name+'.png')
        assert not errors,errors
        print(name,'OK')
    visit('bengaluru','twin')
    page.wait_for_selector('[data-twin-play]:enabled')
    assert page.locator('.twinSide canvas').count()==2
    assert page.locator('.twinNumbers').first.inner_text()
    page.locator('[data-twin-peak]').last.click()
    check_view('twin')
    page.set_viewport_size(dict(width=1260,height=850))
    for other in ['hyderabad','london','tokyo','paris','taipei','komuter','utara','shanghai','bay']:
        page.get_by_label('Right network').select_option(other)
        page.wait_for_selector('[data-twin-play]:enabled',timeout=60000)
        assert page.inner_text('.twinStatus')=='',other
        assert page.get_by_label('Right network').input_value()==other
        print('Compared',other)
    visit('bay','person')
    page.wait_for_selector('.personPlayer:visible')
    page.locator('.personChapters button').nth(1).click()
    page.wait_for_timeout(320)
    check_view('person')
    page.set_viewport_size(dict(width=375,height=812))
    visit('bengaluru','what')
    page.get_by_role('button',name='Advanced · Capacity & queues').click()
    value=page.locator('.capacity input[type=number]')
    value.fill('50000');value.press('Tab')
    assert '0 vs 0 waiting' in page.inner_text('.capacity strong')
    value.fill('10');value.press('Tab')
    page.get_by_text('Peak queue',exact=True).click()
    assert ' 0 vs 0 waiting' not in page.inner_text('.capacity strong')
    check_view('queue')
    visit('hyderabad','reach')
    page.locator('#toolBody select').nth(1).select_option('60')
    assert '60 min' in page.inner_text('#toolBody h3')
    check_view('reach')
    for city in ['komuter','utara']:
        visit(city,'last')
        assert 'Leave by' in page.inner_text('#toolBody')
        seek=page.get_by_label('Scheduled journey playback')
        seek.fill('1000')
        assert 'Arrive at' in page.inner_text('#mapCaption')
        page.get_by_label('Evening departure time').press('End')
        assert 'Missed' in page.inner_text('#mapCaption')
        check_view(city)
    visit('bengaluru','history')
    page.click('.expansion summary')
    assert 'Kempapura' in page.inner_text('.expansion')
    check_view('history')
    visit('bengaluru','dna')
    page.click('button:has-text("Invert paper")')
    with page.expect_download() as save:page.click('#tools a[download][href]')
    assert save.value.path().stat().st_size>10000
    check_view('poster')
    visit('bengaluru','film')
    page.get_by_label('Format').select_option('landscape')
    page.get_by_label('Film title').fill('Morning in Bengaluru')
    assert page.locator('#tools canvas').evaluate('e=>e.width===1920&&e.height===1080')
    check_view('film')
