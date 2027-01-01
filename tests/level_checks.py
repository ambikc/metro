"""Exercise the reviewed station grades, operator links and platform summaries."""
import sys
from playwright.sync_api import sync_playwright

base = 'https://metro.ambarish.io/' if '--live' in sys.argv else 'http://localhost:4188/'
cases = {
    'bay': ('Embarcadero', 'Underground', 2),
    'bengaluru': ('Majestic', 'Underground', 2),
    'chennai': ('Porur Junction', 'Station guide', 2),
    'delhi': ('Kashmere Gate', 'Elevated and underground', 3),
    'hyderabad': ('Ameerpet', 'Elevated', 2),
    'komuter': ('Batu Kentonmen', 'At ground level', 2),
    'utara': ('Alor Setar', 'platform tracks', 0),
    'taipei': ('大安', 'Station map', 3),
    'switzerland': ('Basel SBB', 'Indoor plan', 2),
    'madrid': ('Acacias / Embajadores', 'Entrances', 0),
    'mumbai': ('Diamond Garden', 'Line 2B · Elevated', 2),
}
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    for width in (360, 1280):
        mobile = width < 600
        page = browser.new_page(viewport=dict(width=width, height=800), is_mobile=mobile,
                                has_touch=mobile, reduced_motion='reduce')
        page.set_default_timeout(20000)
        activate = page.tap if mobile else page.click
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        for city, (name, text, paths) in cases.items():
            page.goto(base+'?city='+city+'&renderer=canvas')
            page.wait_for_selector('#play:visible')
            activate('#stations')
            target = page.locator('#list button').filter(has_text=name).first
            target.tap() if mobile else target.click()
            card = page.locator('#stationLevel')
            card.wait_for()
            for theme in ('calm','simple','retro','futuristic'):
                activate('#theme')
                activate(f'[data-skin={theme}]')
                assert page.get_attribute('html','data-theme') == theme
                assert text in card.inner_text(), (city, card.inner_text())
                assert card.locator('svg path').count() == paths, city
                assert card.evaluate("""e=>e.scrollWidth<=e.clientWidth+1 &&
                    [...e.querySelectorAll('a')].every(a=>a.protocol==='https:' &&
                    a.relList.contains('noopener') && a.target==='_blank')""")
                assert page.locator('article').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
                assert not errors, errors
                if '--screenshots' in sys.argv:
                    page.screenshot(path=f'private/polish/level-{city}-{width}-{theme}.jpg')
            if city in ('bengaluru','delhi'):
                activate('#inside')
                info = page.locator('#tools .station-level')
                info.wait_for()
                assert text in info.inner_text()
            print(width,city,'passed',flush=True)
        page.close()
    browser.close()
