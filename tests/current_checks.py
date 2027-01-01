"""Exercise the measured and fully modeled Pages release on loopback or signed out with --live."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import date
import gzip
import json
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
from urllib.request import urlopen

from playwright.sync_api import sync_playwright

ROOT = Path('private/dist-pages')
EXPECTED = {
    'bay': ('2026-11-30', 50, 185336),
    'komuter': ('2026-11-30', 58, 19481),
    'utara': ('2026-11-30', 23, 18126),
    'taipei': ('2026-11-30', 120, 2170768),
    'madrid': ('2026-10', 240, 1906880),
    'switzerland': ('2026-Q3',1710,1506087),
}
PROFILES = {'madrid','switzerland'}
FILES = {city: city + '/' + ('profiles.json' if city in PROFILES else
         record + ('.bin' if city == 'taipei' else '.json'))
         for city, (record, _, _) in EXPECTED.items()}
parser = argparse.ArgumentParser()
parser.add_argument('--port', type=int, default=4188)
parser.add_argument('--live', action='store_true')
parser.add_argument('--desktop', action='store_true', help='Use a 1280px desktop instead of 390px touch')
args = parser.parse_args()
base = 'https://metro.ambarish.io/' if args.live else f'http://localhost:{args.port}/'


def inspect(path):
    url = base + ({'index.html':'?city=bay', 'film.html':'film'}.get(path, path) if args.live else path)
    with urlopen(url, timeout=60) as response:
        assert response.status == 200 and response.geturl() == url, path
        body = response.read()
        assert body == (ROOT/path).read_bytes(), path
        return body, response.headers['Content-Type']


catalog = json.loads(Path('data/averages.json').read_text())
assert catalog.keys() == EXPECTED.keys()
for city, source in catalog.items():
    assert date.fromisoformat(source['stations']) >= date(2026, 7, 1), city
    assert (source['first'],source['last']) == (('2026-07-01','2026-09-30') if city=='switzerland' else ('2026-08-01','2026-10-31') if city=='madrid' else ('2026-09-01','2026-11-30'))

files = [p.relative_to(ROOT).as_posix() for p in ROOT.rglob('*') if p.is_file() and p.name != '_headers']
assert {p for p in files if p.endswith(('.json', '.bin'))} == set(FILES.values()), files
assert not {'BART.txt', 'DATA-SOURCES.txt'}.intersection(files)
with ThreadPoolExecutor(5) as pool:
    verified = dict(zip(files, pool.map(inspect, files)))
assert verified['LICENSE.txt'][0] == Path('LICENSE.md').read_bytes()
assert b'pixi.js' in verified['THIRD-PARTY.txt'][0]
for city, path in FILES.items():
    record, size, total = EXPECTED[city]
    raw = verified[path][0]
    if city == 'taipei':
        raw = gzip.decompress(raw).split(b'\n', 1)[0]
    data = json.loads(raw)
    assert len(data['names']) == size, city
    if city in PROFILES:
        sample, = data['samples']
        assert sample['id'] == record and sample['modeled'], city
        assert sum(sample['entries']) == total, city
    else:
        assert data['date'] == record and set(range(8, 22)) <= set(data['hours']), city
        if city == 'taipei':
            assert data['official'] == 2172951 and sum(data['origins']) == total
            assert len(data['unavailableExits']) == 11
        else:
            assert sum(row[3] for row in data['trips']) == total, city
MODELS = {'bengaluru':88, 'hyderabad':56, 'chennai':51, 'delhi':253, 'mumbai':75}
assert verified['INDIA.txt'][0] == Path('docs/INDIA.md').read_bytes()
ALL = {**EXPECTED, **{c:('model-2026-12',n,n*5000) for c,n in MODELS.items()}}
print(len(files), 'release files verified', flush=True)

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    page = browser.new_page(viewport=dict(width=1280 if args.desktop else 390, height=844),
                            is_mobile=not args.desktop, has_touch=not args.desktop,
                            reduced_motion='reduce', service_workers='block')
    page.set_default_timeout(90000)
    errors, requests = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))

    def route(r):
        req = r.request
        path = req.url[len(base):].split('?')[0] or 'index.html'
        if req.method != 'GET' or not req.url.startswith(base) or path not in verified:
            errors.append(req.url)
            r.abort()
            return
        if path.endswith(('.json', '.bin')):
            requests.append(path)
        if args.live:
            # Use signed-out HTTPS responses checked by urllib with the system CA.
            body, mime = verified[path]
            r.fulfill(body=body, content_type=mime)
        else:
            r.continue_()

    page.route('**/*', route)
    activate = page.click if args.desktop else page.tap
    for city, (record, size, total) in ALL.items():
        start = len(requests)
        if city == 'bay':
            page.goto(base+'?renderer=canvas')
        else:
            activate('#cityPicker')
            with page.expect_navigation():
                activate(f'#cityList [data-city={city}]')
        page.wait_for_selector('#play:visible')
        assert not errors, errors
        assert requests[start:] == ([] if city in MODELS else [FILES[city]]), (city, requests[start:])
        assert page.get_attribute('#cityPicker', 'value') == city
        manifest = json.loads(page.get_attribute('body', 'data-cities'))
        assert manifest == {key: [EXPECTED[key][0]] for key in FILES}, manifest
        options = page.locator('#cityList [role=option]')
        assert sorted(options.evaluate_all('els=>els.map(e=>e.dataset.city)')) == sorted(ALL)
        assert page.locator('#list button').count() == size, city
        assert page.is_hidden('#quick') and page.is_hidden('#date')
        assert '2026' in page.inner_text('#period') and 'Today' not in page.inner_text('#period')
        for menu in ('#quick', '#dates'):
            assert page.locator(menu+' button').evaluate_all('els=>els.map(e=>e.value)') == [record], city
        for href in page.locator('a[href*="date="]').evaluate_all('els=>els.map(e=>e.href)'):
            assert parse_qs(urlsplit(href).query).get('date') == [record], href

        summary, footer = page.inner_text('#summary'), page.inner_text('footer p')
        if city=='switzerland':
            assert 'Partial coverage' in summary and 'Partial coverage' in footer
        if city in MODELS:
            assert 'Fully modeled' in summary and 'No observed counts' in footer
            assert 'Dec 2026 model' in page.inner_text('#period')
        else:
            assert f'{total:,}' in summary and 'Estimated flows' in summary and 'Estimated passenger flows' in footer, (summary, footer)
            assert ('Jul–Sep' if city=='switzerland' else 'Aug–Oct' if city=='madrid' else 'Sep–Nov') in page.inner_text('#period')
        activate('#period')
        assert page.is_hidden('#date') and page.locator('#quick button[aria-current=true]').count() == 1
        assert page.is_hidden('#estimate')
        activate('#period')
        activate('#info')
        assert str(total) in page.inner_text('#counts').replace(',',''), (city, page.inner_text('#counts'))
        assert page.locator('#attribution a').count(), city
        page.keyboard.press('Escape')

        # Use the public directory so every topology can exercise a real stop.
        activate('#stations')
        target = page.locator('#list button').first
        name = target.inner_text()
        activate('#list button:first-child')
        assert page.is_visible('article') and page.is_hidden('#tools'), city
        assert page.inner_text('article strong') in name, (city, name)
        counts = page.inner_text('#modeled')
        assert all(word in counts for word in ('Estimated', 'boarded', 'got off')), counts
        hour = page.inner_text('#exits')
        assert '09:00' in hour, (city, hour)
        if city in PROFILES:
            assert 'estimated starts' in hour and 'estimated starts' in page.inner_text('#flows'), city
        else:
            assert 'Estimated' in hour, hour
        activate('#schemaView')
        assert page.is_visible('#diagram') and page.inner_text('article strong') in name
        activate('article button')
        activate('#play')
        page.wait_for_function("document.querySelector('time').innerText !== '09:00'")
        activate('#play')
        activate('#mapView')
        assert page.is_visible('#geography') and page.is_hidden('article')
        assert not errors, errors
        print(city, record, summary, 'OK', flush=True)

    start=len(requests)
    page.goto(base+'?city=paris')
    page.wait_for_selector('#dates button:visible')
    assert 'approved replay' in page.inner_text('section') and len(requests)==start

    # Retired links must not trigger requests for retired datasets.
    start = len(requests)
    page.goto(base+'?city=taipei&date=2022-03-01')
    page.wait_for_selector('#dates button:visible')
    assert page.is_hidden('#play') and len(requests) == start
    assert page.locator('#dates button').evaluate_all('els=>els.map(e=>e.value)') == ['2026-11-30']
    assert not errors, errors
    browser.close()
    print('All 11 networks, current date controls, station cards and playback passed.')
