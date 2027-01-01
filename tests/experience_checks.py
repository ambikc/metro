"""Check the three menus and Share, watch modes and changes to service on the public build."""
import sys
from urllib.request import urlopen
from playwright.sync_api import sync_playwright
base='https://metro.ambarish.io/' if '--live' in sys.argv else 'http://localhost:4188/'
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/chromium')
    assets={}
    for width,city,reduced in [(390,'bengaluru',True),(1280,'bay',False),(360,'london',True)]:
        errors=[]
        p=b.new_page(viewport=dict(width=width,height=824),reduced_motion='reduce' if reduced else 'no-preference')
        p.set_default_timeout(15000)
        p.on('pageerror',lambda e:errors.append(str(e)))
        def check(r):
            url=r.request.url
            if not url.startswith(base):
                errors.append(url)
                return r.abort()
            if '--live' not in sys.argv:return r.continue_()
            url=url.split('?')[0]
            if url not in assets:
                with urlopen(url,timeout=45) as f:assets[url]=(f.read(),f.headers['Content-Type'])
            content,mime=assets[url]
            r.fulfill(body=content,content_type=mime)
        p.route('**/*',check)
        p.goto(base+'?city='+city)
        p.wait_for_selector('#watch:visible')
        def shot(state):
            if '--shots' in sys.argv:p.screenshot(path='/tmp/experience-'+city+'-'+state+'.png')
        def close():
            p.click('#tools form button')
            p.wait_for_selector('#featureLayer',state='detached')
        shot('home')
        p.click('#watch')
        p.click('[data-tool=wake]')
        p.wait_for_selector('.watchPlayer')
        p.wait_for_timeout(1100)
        shot('wake')
        if not reduced:
            assert p.inner_text('.watchTop time')!='08:00'
            p.click('[data-play]')
        else:assert p.inner_text('[data-play]')=='Play'
        p.click('[data-peak]')
        assert p.inner_text('[data-play]')=='Play'
        p.click('[data-variant=heartbeat]')
        p.wait_for_selector('.watchDetail')
        p.wait_for_timeout(850)
        shot('heartbeat')
        p.click('[data-restart]')
        assert p.inner_text('[data-play]')=='Pause'
        close()
        p.click('#experiment')
        p.wait_for_selector('#tools[data-mode=what]')
        p.locator('#toolBody .fields select').nth(1).select_option('-2')
        assert 'Suspended' in p.inner_text('#mapCaption')
        action=p.get_by_role('combobox',name='Change',exact=True)
        assert action.locator('option').all_text_contents()==['Close station','Suspend line','Link two stations','Draw a new line']
        p.get_by_role('button',name='Advanced · Capacity & queues').click()
        assert 'waiting' in p.inner_text('#mapCaption')
        assert action.is_hidden() and p.locator('#toolBody .fields select').nth(1).is_hidden()
        p.get_by_role('button',name='Back to network changes').click()
        assert action.is_visible() and 'Suspended' in p.inner_text('#mapCaption')
        shot('experiment')
        p.locator('#toolBody .fields select').nth(1).select_option('-4')
        for i in (1,2):
            p.locator('#toolBody .fields select').nth(2).select_option(index=i)
        assert '3 stations' in p.inner_text('#mapCaption')
        p.get_by_text('Undo stop',exact=True).click()
        assert '2 stations' in p.inner_text('#mapCaption')
        close()
        p.click('#share')
        p.wait_for_selector('#tools[data-mode=film]')
        close()
        p.click('#explore')
        assert p.locator('[data-tool]').first.get_attribute('data-tool')=='lens'
        close()
        assert not errors,errors
        print(city,'navigation, watch playback, scenarios OK')
        p.close()
