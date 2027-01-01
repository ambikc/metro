"""Exercise the Pages build in Chromium with and without motion."""
import sys
from playwright.sync_api import sync_playwright

base = 'https://metro.ambarish.io/' if '--live' in sys.argv else 'http://localhost:4188/'
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    for city, mobile in [('bengaluru', True), ('bay', False)]:
        page = browser.new_page(viewport=dict(width=390, height=844) if mobile else dict(width=1100, height=760),
                                reduced_motion='reduce' if mobile else 'no-preference')
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('request', lambda r: errors.append(r.url) if not r.url.startswith(base) else None)
        page.goto(base + '?city=' + city)
        if mobile:
            page.click('#stations')
            page.locator('#list button').filter(has_text='Majestic').first.click()
            page.click('#inside')
        else:
            page.click('#explore')
            page.click('[data-tool=xray]')
        panel = page.locator('#tools[data-mode=xray]')
        picker = panel.locator('select')
        picker.wait_for()
        if mobile:
            assert picker.locator('option:checked').inner_text() == 'Nadaprabhu Kempegowda, Majestic'
            assert panel.get_by_text('Play', exact=True).is_visible()
        else:
            assert 'modeled transfers' in panel.inner_text()
        assert panel.locator('.xrayStats strong').count() == 2
        assert panel.locator('.xrayRoute span').count() == (1 if mobile else 2)
        assert panel.evaluate('p=>p.scrollWidth<=p.clientWidth+1')
        slider = panel.locator('input[type=range]')
        slider.fill('500')
        page.wait_for_timeout(950)
        canvas = page.locator('#featureLayer')
        first = canvas.evaluate('c=>c.toDataURL()')
        slider.fill('240')
        page.wait_for_timeout(350)
        assert first != canvas.evaluate('c=>c.toDataURL()')
        panel.get_by_text('Choose on map', exact=True).click()
        assert slider.is_disabled() and panel.locator('.xrayCard').is_hidden()
        panel.get_by_text('Reopen station', exact=True).click()
        assert panel.locator('.xrayCard').is_visible()
        picker.select_option(index=1)
        panel.get_by_text('Play', exact=True).click()
        before = slider.input_value()
        page.wait_for_timeout(720)
        assert slider.input_value() != before
        panel.locator('form button').first.click()
        canvas.wait_for(state='detached')
        assert not errors, errors
        print(city, 'X-Ray passed')
        page.close()
