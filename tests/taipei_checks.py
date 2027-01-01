"""Replay the recent archive, coverage gaps and network change in Chromium."""
from playwright.sync_api import sync_playwright
from urllib.request import urlopen
import sys

live='--live' in sys.argv
base='https://metro.ambarish.io/' if live else 'http://localhost:4188/'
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
        import gzip,json
        from datetime import date,timedelta
        requests=[]
        page.on('request',lambda r:requests.append(r.url))
        page.goto(base+'?city=taipei&date=2026-10-31&renderer=canvas')
        page.wait_for_selector('#play:visible')
        assert len([u for u in requests if u.endswith('.bin')])==1
        calendar=json.loads(page.locator('body').get_attribute('data-cities'))['taipei']
        held=['2025-12-31','2026-01-01','2026-06-29','2026-06-30']
        dates=[(date(2025,11,1)+timedelta(days=i)).isoformat() for i in range(365)]
        assert calendar[3:]==[d for d in dates if d not in held]
        for d in ['2026-10-31','2026-08-30','2026-08-29','2026-03-03','2025-11-01','2022-03-02']:
            if d!=page.input_value('#date'):page.fill('#date',d)
            page.wait_for_selector('#play:visible')
            assert page.input_value('#date')==d and d in page.url
            assert page.locator('#list button').count()==119+(d>='2026-08-30')
            if d.startswith('2022'):continue
            url=base+'taipei/'+d+'.bin'
            raw=assets[url][0] if live else urlopen(url).read()
            data=json.loads(gzip.decompress(raw).split(b'\n',1)[0])
            assert f"{data['mirrored']:,}" in page.inner_text('#summary')
            page.click('#info')
            assert f"{data['official']:,}" in page.inner_text('#sources')
            page.keyboard.press('Escape')
            page.click('#stations')
            page.locator('#list button').filter(has_text=data['names'][data['unavailableExits'][0]]).last.click()
            assert 'Exit counts unavailable' in page.inner_text('#flows')
            page.click('article button')
        for d in held:
            page.fill('#date',d)
            page.wait_for_selector('text=No data for this date')
            assert not any(d+'.bin' in u for u in requests)
        page.click('#dates button:last-child')
        page.wait_for_selector('#play:visible')
        assert page.input_value('#date')=='2026-10-31'
        page.click('#schemaView')
        page.wait_for_selector('#diagram:visible')
        assert not errors,errors
        print(width,'Taipei verified')
        page.close()
