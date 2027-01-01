"""Check public map and schematic controls on desktop and touch Chromium.

Run python3 tests/polish_checks.py --port 4190 --screenshots against a Pages preview.
Failures always save a screenshot under private/polish. Use --city for spot checks.
"""
import argparse
from pathlib import Path

from playwright.sync_api import sync_playwright

CITIES = ('bay','komuter','utara','taipei','madrid','switzerland','bengaluru','hyderabad','chennai','delhi','mumbai')
THEMES = ('calm', 'simple', 'retro', 'futuristic')
OUTPUT = Path('private/polish')

# Compare browser layout boxes in CSS pixels. Allow subpixel centering and
# rounding differences, but report controls that obscure one another.
CHECK = """async schematic => {
    await document.fonts.ready
    await new Promise(resolve => requestAnimationFrame(resolve))
    const issues = []
    if (visualViewport.scale < .999) issues.push('viewport scaled down')
    const get = selector => document.querySelector(selector)
    const activeView = get('#views button[aria-pressed=true]')
    if (!activeView || getComputedStyle(activeView).backgroundColor !== getComputedStyle(get('#views')).color)
        issues.push('selected view lost its background')
    const bounds = element => element.getBoundingClientRect()
    const visible = element => element.offsetWidth && getComputedStyle(element).visibility === 'visible'
    const controls = [...document.querySelectorAll(
        'header button, aside button, #experiences button, footer button, footer input, #clock, #legend, #credit, footer p'
    )].filter(visible)
    const name = e => e.id || e.getAttribute('aria-label') || e.tagName
    if (!visible(get(schematic ? '#diagram' : '#geography'))) issues.push('missing canvas')
    for (const id of ['watch','explore','experiment','stations','labels','info','theme','share',
                      'cityPicker','period','mapView','schemaView','play','camera','hide']) {
        if (!visible(get('#'+id))) issues.push('missing '+id)
    }
    if (schematic && (!visible(get('#minus')) || !visible(get('#plus')))) issues.push('missing zoom')
    controls.forEach((e, i) => {
        const a = bounds(e)
        if (a.left < -1 || a.right > innerWidth+1 || a.top < -1 || a.bottom > innerHeight+1)
            issues.push(name(e)+' outside viewport')
        if (e.matches('button') && (e.scrollWidth > e.clientWidth+1 || e.scrollHeight > e.clientHeight+1))
            issues.push(name(e)+' clipped')
        for (const f of controls.slice(i+1)) {
            const b = bounds(f)
            if (Math.min(a.right,b.right)-Math.max(a.left,b.left)>1 &&
                Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)
                issues.push(name(e)+' overlaps '+name(f))
        }
    })
    const card = get('article')
    if (visible(card)) {
        const a=bounds(card)
        for (const selector of ['footer','header','aside']) {
            const b=bounds(get(selector))
            if (Math.min(a.right,b.right)>Math.max(a.left,b.left)+1 &&
                Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top)+1)
                issues.push('station detail overlaps '+selector)
        }
    }
    const spread = values => Math.max(...values)-Math.min(...values)
    for (const selector of ['#experiences button','#views button','nav button,nav input','aside button','#navigate button']) {
        const items = [...document.querySelectorAll(selector)].filter(visible)
        if (items.length < 2) continue
        const boxes = items.map(bounds)
        const row = spread(boxes.map(a=>a.y+a.height/2)) <= 1
        const column = spread(boxes.map(a=>a.x+a.width/2)) <= 1
        if (!row && !(selector==='aside button' && column)) issues.push(selector+' centers differ')
        if (spread(items.filter(e=>e.matches('button')).map(e=>bounds(e).height)) > 1)
            issues.push(selector+' heights differ')
    }
    if (spread([...get('#experiences').children].map(e=>bounds(e).width)) > 1)
        issues.push('uneven experience tabs')
    return issues
}"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port', type=int, default=4190)
    parser.add_argument('--city', choices=CITIES, action='append')
    parser.add_argument('--screenshots', action='store_true')
    args = parser.parse_args()
    OUTPUT.mkdir(parents=True, exist_ok=True)
    failures = []
    checked = 0
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
        for width, height, touch in [(1280, 800, False), (390, 844, True)]:
            page = browser.new_page(viewport=dict(width=width, height=height), is_mobile=touch,
                                    has_touch=touch, reduced_motion='reduce', device_scale_factor=1)
            page.set_default_timeout(60000)
            page.on('pageerror', lambda e: failures.append(str(e)))
            activate = page.tap if touch else page.click
            for city in args.city or CITIES:
                page.goto(f'http://127.0.0.1:{args.port}/?city={city}&renderer=canvas')
                page.wait_for_selector('#play:visible')
                assert page.get_attribute('#cityPicker', 'value') == city
                # Alternate order so each palette needs only one view switch.
                schematic = False
                for theme in THEMES:
                    activate('#theme')
                    activate(f'[data-skin={theme}]')
                    assert page.get_attribute('html', 'data-theme') == theme
                    for switch in (False, True):
                        if switch:
                            schematic = not schematic
                            activate('#schemaView' if schematic else '#mapView')
                        view = 'schematic' if schematic else 'map'
                        key = f'{city}-{width}-{theme}-{view}'
                        issues = page.evaluate(CHECK, schematic)
                        if issues or args.screenshots:
                            page.screenshot(path=OUTPUT / f'{key}.jpg', quality=88)
                        if issues:
                            failures.append(f'{key} {issues}')
                            print(failures[-1], flush=True)
                        checked += 1
                print(city, width, 'complete', flush=True)
            if touch:
                # Reuse the same live canvas across rotations, with long names
                # and a station detail card competing for the footer space.
                page.goto(f'http://127.0.0.1:{args.port}/?city=komuter&renderer=canvas')
                page.wait_for_selector('#play:visible')
                page.tap('#stations')
                page.locator('#list button').first.tap()
                for w,h in [(667,375),(320,568),(568,320),(390,844)]:
                    page.set_viewport_size(dict(width=w,height=h))
                    page.wait_for_function('innerWidth === '+str(w))
                    page.wait_for_selector('article:visible')
                    issues = page.evaluate(CHECK, False)
                    if issues:
                        failures.append(f'rotated {w} {issues}')
                        page.screenshot(path=OUTPUT / f'rotated-{w}.jpg')
                    checked += 1
                page.tap('article button')
                page.tap('#period')
                page.wait_for_selector('#quick button:visible')
                assert page.is_hidden('#date')
                assert page.locator('#quick button').count()==1
                assert page.locator('#quick button').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
            page.close()
        browser.close()
    assert not failures, '\n'.join(failures)
    print(checked, 'layouts passed')


if __name__ == '__main__':
    main()
