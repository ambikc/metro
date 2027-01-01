"""Signed-out smoke tests for the two production previews on loopback."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright


def check(browser, city, port, width, height, credit):
    page = browser.new_page(viewport=dict(width=width, height=height), reduced_motion='reduce')
    errors, requests = [], []
    base = f'http://localhost:{port}/'
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('request', lambda req: requests.append(req.url))
    page.goto(base)
    page.wait_for_function('!!window.renderFrame', timeout=60000)
    assert page.locator('#play').inner_text() == 'Play'
    assert page.locator('h1').inner_text() == city
    assert credit in page.locator('#credit').inner_text()
    page.get_by_text('Data & method').click()
    assert page.locator('#method').is_visible()
    if city == 'Taipei':
        assert '372 fewer' in page.locator('#sources').inner_text()
        assert page.locator('#attribution a').first.get_attribute('href') == 'https://data.gov.tw/license'
        sources = page.request.get(base+'TAIPEI.txt').text()
        assert '128506' in sources and '128641' in sources
    assert 'pixi.js' in page.request.get(base+'THIRD-PARTY.txt').text()
    page.keyboard.press('Escape')
    if city=='Bengaluru':
        assert page.locator('#list button').count()==83
        frames=[]
        for i in (12,13,14):
            day=f'2025-08-{i}'
            page.locator('#date').fill(day)
            page.wait_for_selector('#play:visible')
            page.evaluate('document.activeElement.blur()')
            frames.append(page.evaluate('document.querySelector("canvas").toDataURL()'))
            assert page.locator('#date').input_value()==day
            assert day in requests[-1] or any(day+'.json' in u for u in requests)
            page.click('#stations')
            page.locator('#list button',has_text='Majestic').click()
            data=json.loads(Path('public/'+day+'.json').read_text())
            idx=next(j for j,n in enumerate(data['names']) if 'Majestic' in n)
            for key in ('entries','exits'):
                assert format(data[key][idx],',') in page.locator('#flows').inner_text()
            page.click('article button')
        assert len(set(frames))==3
    if city == 'Taipei':
        assert [u for u in requests if u.endswith('.json')] == [base+'2022-03-01.json']
        assert page.locator('#annotations [data-station]:visible').count() > 10
        page.click('#labels')
        assert not page.locator('#annotations [data-station]:visible').count()
        page.click('#labels')
        page.locator('#annotations [data-station]:visible').first.click()
        assert page.locator('article').is_visible()
        page.click('article button')
        # Exercise every directory action and check each focus card.
        data = json.loads(Path('public/2022-03-01.json').read_text())
        assert page.locator('#list button').count() == len(data['names']) == 119
        page.evaluate("""d=>{
            for (const [i,button] of [...document.querySelectorAll('#list button')].entries()){
                document.querySelector('#stations').click()
                button.click()
                const panel=document.querySelector('article')
                if(panel.hidden||!panel.innerText.includes(d.names[i])||
                   !panel.innerText.includes(d.codes[i])||
                   !panel.innerText.includes(d.origins[i].toLocaleString('en-US'))||
                   !panel.innerText.includes(d.exits[i].toLocaleString('en-US')))
                    throw Error('Wrong station '+i)
            }
        }""", {k:data[k] for k in ('names','codes','origins','exits')})
        page.click('article button')
        def map_shot():
            page.mouse.move(1, 1)
            page.evaluate('document.activeElement.blur()')
            return page.locator('canvas').screenshot()
        shots = []
        for i, gap in enumerate([372,576,603], 1):
            day = f'2022-03-0{i}'
            if i>1:
                page.locator('#date').fill(day)
                page.wait_for_selector('#play:visible')
                assert page.url.endswith('?date='+day)
            assert str(gap)+' fewer' in page.locator('#sources').text_content()
            shots.append(map_shot())
        assert len(set(shots))==3
        page.reload()
        page.wait_for_selector('#play:visible')
        assert page.locator('#date').input_value() == '2022-03-03'
        assert map_shot() == shots[-1]
        page.locator('#date').fill('2022-03-04')
        page.get_by_text('No data for this date.', exact=False).wait_for()
        assert not page.locator('canvas').is_visible()
        page.click('#dates button:first-child')
        page.wait_for_selector('#play:visible')
        assert map_shot() == shots[0]
        assert not any('2022-03-04.json' in u for u in requests)
    page.locator('input[type=range]').fill('930')
    assert page.locator('time').inner_text() == '15:30'
    page.keyboard.press('o')
    page.keyboard.press('h')
    assert not page.locator('footer').is_visible()
    assert not page.locator('#annotations').is_visible()
    page.locator('canvas').click()
    page.keyboard.press('Space')
    assert page.get_by_role('button', name='Pause').is_visible()
    page.evaluate('renderFrame(9)')
    shot = page.screenshot()
    page.evaluate('renderFrame(24)')
    assert shot != page.screenshot()
    page.evaluate('renderFrame(9)')
    assert shot == page.screenshot()
    assert not errors, errors
    assert all(u.startswith(base) for u in requests), requests
    if city=='Taipei':
        data['hours'].remove(9)
        page.route('**/*.json', lambda route: route.fulfill(json=data))
        page.reload()
        page.get_by_text('Missing hourly observations.', exact=False).wait_for()
        page.unroute('**/*.json')
    page.route('**/*.json', lambda route: route.fulfill(status=404, body=''))
    page.reload()
    page.get_by_text('No local ridership data for this date.' if city=='Taipei' else 'No local ridership data.', exact=False).wait_for()
    page.close()
    print(city, 'OK', flush=True)


if __name__=='__main__':
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path='/usr/bin/chromium',
                                    args=['--enable-unsafe-swiftshader'])
        check(browser, 'Taipei', 4175, 390, 844, 'Open Government Data License')
        check(browser, 'Bengaluru', 4173, 1280, 800, 'ODbL')
        browser.close()
