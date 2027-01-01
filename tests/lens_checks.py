"""Check Rush Hour Lens in the Pages build, or in signed-out public responses."""
import sys
from urllib.request import urlopen
from playwright.sync_api import sync_playwright

live = '--live' in sys.argv
base = 'https://metro.ambarish.io/' if live else 'http://localhost:4188/'
assets = {}
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    for width in (390, 1280):
        mobile = width < 600
        page = browser.new_page(viewport=dict(width=width, height=844), has_touch=mobile,
                                reduced_motion='reduce' if mobile else 'no-preference')
        page.set_default_timeout(20000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))

        def route(request):
            url = request.request.url.split('?')[0]
            if not url.startswith(base):
                errors.append(url)
                return request.abort()
            if not live:
                return request.continue_()
            if url not in assets:
                with urlopen(url, timeout=45) as f:
                    assets[url] = f.read(), f.headers['Content-Type']
            content, mime = assets[url]
            request.fulfill(body=content, content_type=mime)

        page.route('**/*', route)
        page.goto(base+'?city=bay&tool=lens')
        panel = page.locator('#tools[data-mode=lens]')
        picker = panel.locator('select')
        picker.wait_for()
        page.wait_for_timeout(950)
        if '--shots' in sys.argv:
            page.screenshot(path=f'/tmp/lens-{width}.png')
        assert panel.evaluate('e=>e.scrollWidth<=e.clientWidth+1')
        left = panel.bounding_box()['x']
        top = panel.bounding_box()['y']
        assert top > 0 if mobile else left > 0
        canvas = page.locator('#featureLayer')
        before = canvas.evaluate('e=>e.toDataURL()')
        if mobile:
            page.touchscreen.tap(width/2, top/2)
        else:
            page.mouse.move(left*.36, 410)
            page.mouse.click(left*.36, 410)
        release = panel.get_by_text('Release pin', exact=True)
        release.wait_for()
        release.click()
        picker.select_option(index=2)
        release.wait_for()
        panel.locator('input[type=range]').fill('17')
        assert '17:00' in page.inner_text('#mapCaption')
        panel.locator('[data-play]').click()
        assert '100% of peak' in panel.inner_text()
        page.wait_for_timeout(900)
        assert before != canvas.evaluate('e=>e.toDataURL()')
        page.click('#foldPanel')
        assert panel.bounding_box()['y'] > top if mobile else panel.bounding_box()['x'] > left
        page.click('#foldPanel')
        page.click('#tools form button')
        canvas.wait_for(state='detached')
        assert not errors, errors
        print(width, 'Lens, pin, hour, peak and controls passed')
        page.close()
