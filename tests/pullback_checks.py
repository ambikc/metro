"""Verify actual visibility during the opening animation and after user input."""
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
    for width in (1280,390):
        page=browser.new_page(viewport=dict(width=width,height=844),has_touch=True,is_mobile=width<500)
        page.goto('http://localhost:4188/?city=bay&renderer=canvas')
        page.wait_for_selector('body.clear-map',state='attached',timeout=20000)
        check="""value=>['header','aside','#experiences','.replay-stack','#annotations'].every(
          selector=>Number(getComputedStyle(document.querySelector(selector)).opacity)===value)"""
        assert page.evaluate(check,0)
        if width>500:
            page.mouse.move(590,420)
            assert page.evaluate(check,1)
            page.mouse.wheel(0,160)
            page.wait_for_selector('body.clear-map',state='attached')
            assert page.evaluate(check,0)
            page.mouse.move(591,420)
        else:
            page.touchscreen.tap(30,425)
        assert page.evaluate(check,1)
        print(width,'controls restored')
        page.close()
    browser.close()
