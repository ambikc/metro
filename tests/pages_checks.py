"""Check the public edition on loopback or verify actual GitHub Pages responses."""
import argparse
import gzip
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
from pathlib import Path
from urllib.request import urlopen
from playwright.sync_api import sync_playwright

ROOT = Path('private/dist-pages')
parser = argparse.ArgumentParser()
parser.add_argument('--live',action='store_true')
args = parser.parse_args()
base = 'https://metro.ambarish.io/' if args.live else 'http://localhost:4188/'


def inspect(path):
    with urlopen(base+path,timeout=45) as response:
        assert response.status==200 and response.geturl()==base+path
        data = response.read()
        assert (ROOT/(path.split('?')[0] or 'index.html')).read_bytes()==data, path
        return data,response.headers['Content-Type']


files = [str(p.relative_to(ROOT)) for p in ROOT.rglob('*') if p.is_file()]
assert len([p for p in files if p.endswith('.json') and not p.endswith('/profiles.json')])==17
profiles=['london','paris','tokyo','madrid','helsinki']
assert sorted(p for p in files if p.endswith('/profiles.json'))==[c+'/profiles.json' for c in sorted(profiles)]
archive=[p for p in files if p.endswith('.bin')]
assert len(archive)==361 and all(p.startswith('taipei/') for p in archive)
assert not any(('2025-' in p and p not in archive) or p in ('day.json','BART.txt','DATA-SOURCES.txt') for p in files)
with ThreadPoolExecutor(5) as pool:
    verified = dict(zip(files,pool.map(inspect,files)))
assert verified['LICENSE.txt'][0]==Path('LICENSE.md').read_bytes()
assert b'Copyright (c) 2026 Ambarish KC' in verified['LICENSE.txt'][0]
assert b'pixi.js' in verified['THIRD-PARTY.txt'][0]
print(len(files),'assets verified',flush=True)

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/chromium',args=['--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport=dict(width=390,height=844), reduced_motion='reduce')
    errors,requests = [],[]
    page.on('pageerror',lambda e: errors.append(str(e)))

    def check_request(route):
        req = route.request
        if not req.url.startswith(base) or req.method!='GET':
            errors.append(req.url)
            route.abort()
            return
        path = req.url[len(base):]
        requests.append(path)
        if args.live:
            # Cloud Chromium lacks the proxy CA. Keep TLS verification in
            # urllib and replay the signed-out bytes with their actual MIME.
            data,kind = verified[path] if path in verified else inspect(path)
            route.fulfill(status=200,content_type=kind,body=data)
        else:
            route.continue_()

    page.route('**/*',check_request)
    page.set_default_timeout(20000)
    page.goto(base)
    page.wait_for_selector('#play:visible')
    cities = json.loads(page.locator('body').get_attribute('data-cities'))
    assert list(cities)==['bay','komuter','utara','shanghai','taipei',*profiles]
    assert sorted(archive)==['taipei/'+date+'.bin' for date in cities['taipei'][3:]]
    assert page.locator('#cityPicker').get_attribute('value')=='bay'
    for i,(city,dates) in enumerate(cities.items()):
        if i:
            with page.expect_navigation():
                page.click('#cityPicker')
                page.click('#cityList [data-city='+city+']')
            page.wait_for_selector('#play:visible')
        assert page.is_hidden('#quick') and 'Today' not in page.inner_text('#period')
        label=page.inner_text('#period')
        if city=='shanghai':assert '2017' in label
        elif city=='tokyo':assert 'FY2024' in label
        elif city=='helsinki':assert '2024' in label
        elif city=='london':assert '2026' in label or '’17' in label
        else:assert '2026' in label
        assert 'Today' not in page.inner_text('footer p') and page.is_hidden('#estimate')
        if city in ('madrid','helsinki'):
            assert 'Estimated flows' in page.inner_text('#summary')
            assert 'Estimated passenger flows' in page.inner_text('footer p')
        page.click('#period')
        page.wait_for_selector('#play:visible')
        states = set()
        if city in profiles:
            file=city+'/profiles.json'
            data=json.loads(verified[file][0])
            assert requests.count(file)==1
            assert dates==[s['id'] for s in data['samples']]
            assert page.locator('#list button').count()==len(data['names'])
            for j,s in enumerate(data['samples']):
                if j or page.locator("#quick button[aria-current=true]").get_attribute("value")!=s["id"]:
                    if city=='paris':page.locator('#date').fill(s['id'])
                    else:page.locator('#quick button').nth(j).click()
                    page.wait_for_selector('#play:visible')
                    assert s['id'] in page.url
                states.add(sha256(page.evaluate('document.querySelector("canvas").toDataURL()').encode()).digest())
                count=sum(s['entries']) if 'entries' in s else sum(x[2] for x in s['pairs'])
                assert f'{count:,}' in page.inner_text('#summary')
                page.click('#info')
                assert s['label'] in page.inner_text('#method')
                assert page.locator('#attribution a').last.get_attribute('href')=='./'+city.upper()+'.txt'
                page.keyboard.press('Escape')
                page.click('#stations')
                page.locator('#list button').first.click()
                assert data['names'][0] in page.inner_text('article strong')
                starts=s['entries'][0] if 'entries' in s else sum(n for a,b,n in s['pairs'] if not a)
                assert f'{starts:,}' in page.inner_text('#flows')
                assert 'estimated starts' in page.inner_text('#exits')
                page.click('article button')
            assert len(states)==len(dates)
            print(city,dates,'OK',flush=True)
            continue
        if city=='taipei':
            dates=dates[:3]+[dates[3],'2026-08-29','2026-08-30',dates[-1]]
        for j,date in enumerate(dates):
            if j or page.input_value('#date')!=date:
                page.locator('#date').fill(date)
                page.wait_for_selector('#play:visible')
                assert date in page.url
            if city=='taipei' and date>'2025':
                file='taipei/'+date+'.bin'
                assert file in requests
                header,cells=gzip.decompress(verified[file][0]).split(b'\n',1)
                d=json.loads(header)
                count=sum(cells[:len(cells)//2])+256*sum(cells[len(cells)//2:])
                assert count==d['mirrored']
            else:
                file = (city+'/' if city!='taipei' else '')+date+'.json'
                assert requests.count(file)==1
                d = json.loads(verified[file][0])
                count = sum(x[3] for x in d['trips'])
            assert f'{count:,}' in page.locator('#summary').inner_text()
            assert page.locator('#date').input_value()==date
            assert page.locator('#list button').count()==len(d['names'])
            states.add(sha256(page.evaluate('document.querySelector("canvas").toDataURL()').encode()).digest())
            page.click('#info')
            assert page.locator('#licenses a').evaluate_all('(links)=>links.map(a=>a.getAttribute("href"))')==['./LICENSE.txt','./THIRD-PARTY.txt']
            assert f'{count:,}' in page.locator('#counts').inner_text()
            assert page.locator('#attribution a').last.get_attribute('href')[2:] in files
            page.keyboard.press('Escape')
            page.click('#stations')
            page.locator('#list button').first.click()
            assert d['names'][0] in page.locator('article strong').inner_text()
            assert f"{d['exits'][0]:,}" in page.locator('#flows').inner_text()
            page.click('article button')
        assert len(states)==len(dates)
        print(city,dates,'OK',flush=True)
    page.goto(base+'?date=2022-03-02')
    page.wait_for_selector('#play:visible')
    assert page.locator('#cityPicker').get_attribute('value')=='taipei'
    page.set_viewport_size(dict(width=1280,height=800))
    page.goto(base+'?city=shanghai&date=2017-05-04')
    page.wait_for_selector('text=No data for this date')
    assert not page.locator('canvas').is_visible()
    page.click('#dates button:first-child')
    page.wait_for_selector('#play:visible')
    page.click('#play')
    page.wait_for_function("document.querySelector('time').innerText === '09:01'", timeout=6000)
    page.click('#play')
    assert page.locator('time').inner_text()!='09:00'
    assert not errors,errors
    print('Signed-out playback, deep links and unavailable dates OK. Same-origin GET only.')
    for city,count,hub,width in [('bengaluru',83,'Majestic',1280),('hyderabad',56,'Ameerpet',390)]:
        page.set_viewport_size(dict(width=width,height=844))
        start=len(requests)
        with page.expect_navigation():
            page.click('#cityPicker')
            page.click('#cityList [data-city='+city+']')
        page.wait_for_selector('#play:visible')
        assert page.locator('#list button').count()==count
        assert page.locator('#play').inner_text()=='Play'
        assert not page.locator('#date:visible,input[type=file]').count()
        assert page.locator('#clock:visible,#legend:visible').count()==2
        assert '25 riders' in page.inner_text('#legend')
        assert ('Peak' if city=='bengaluru' else 'Daily average') in page.inner_text('#period')
        assert page.is_hidden('#quick')
        page.click('#period')
        page.wait_for_selector('#play:visible')
        assert page.locator('#quick button').count()==2
        for k,amount in enumerate(['1,119,815','1,048,031'] if city=='bengaluru' else ['450,000','563,000']):
            page.locator('#quick button').nth(k).click()
            page.wait_for_selector('#play:visible')
            assert amount in page.inner_text('#summary')
            assert 'Estimated flows' in page.inner_text('#summary')
        page.locator('#quick button').first.click()
        assert 'Estimated flows' in page.locator('#summary').inner_text()
        assert 'Estimated riders' in page.locator('footer').inner_text()
        page.click('#info')
        assert 'Wikidata' in page.locator('#method').inner_text()
        assert 'Only the daily totals' in page.locator('#method').inner_text()
        page.keyboard.press('Escape')
        page.click('#stations')
        page.locator('#list button').filter(has_text=hub).first.click()
        assert page.locator('#flows').inner_text().count('Line')==2
        assert 'Estimated daily riders' in page.inner_text('#modeled')
        assert 'Estimated' in page.inner_text('#exits')
        page.click('#schemaView')
        assert hub in page.locator('article').inner_text()
        page.click('article button')
        page.reload()
        page.wait_for_selector('#diagram:visible')
        for canvas in ['#diagram','#geography']:
            if canvas=='#geography':
                page.click('#mapView')
            current=lambda: page.locator(canvas).evaluate('e=>e.toDataURL()')
            first=current()
            page.click('#play')
            page.wait_for_timeout(1100)
            page.click('#play')
            assert current()!=first
        assert not any('.json' in x for x in requests[start:])
        print(city,'Map and Schematic, no ridership requests, station selection and playback OK')
    options=page.locator('#cityList [role=option]')
    assert options.evaluate_all('opts=>opts.map(o=>o.dataset.city)')==[*cities,'bengaluru','hyderabad']
    assert not any('local' in text.lower() for text in options.all_text_contents())
    page.goto(base+'?city=bengaluru&review=local&view=schematic')
    page.wait_for_selector('#diagram:visible')
    assert page.locator('#cityPicker').get_attribute('value')=='bengaluru'
    assert not page.locator('input[type=file]').count()
    page.click('#info')
    assert 'redistribution rights' in page.inner_text('#sources')
    page.keyboard.press('Escape')
    page.click('#cityPicker')
    page.click('#cityList [data-city=bay]')
    page.wait_for_selector('#legend:visible')
    assert page.locator('#cityPicker').get_attribute('value')=='bay'
    print('Twelve unique public options, no local imports, legacy link and passenger example OK')
    assert not errors,errors
