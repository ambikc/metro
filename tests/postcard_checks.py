"""Record and inspect an actual silent Living Postcard in Chromium."""
import json
import subprocess
import sys
from urllib.request import urlopen

from playwright.sync_api import sync_playwright

live = '--live' in sys.argv
base = 'https://metro.ambarish.io/' if live else 'http://localhost:4188/'
errors = []
assets = {}


def route(request):
    url = request.request.url
    if not url.startswith(base):
        errors.append(url)
        return request.abort()
    if not live:
        return request.continue_()
    url = url.split('?')[0]
    if url not in assets:
        with urlopen(url, timeout=45) as response:
            assets[url] = response.read(), response.headers['Content-Type']
    body, mime = assets[url]
    request.fulfill(body=body, content_type=mime)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    page = browser.new_page(viewport=dict(width=1100, height=850), reduced_motion='reduce')
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('**/*', route)
    page.goto(base + '?city=bengaluru&tool=postcard')
    panel = page.locator('#toolBody')
    art = panel.locator('canvas.artprint')
    art.wait_for()
    assert panel.get_by_text('Play', exact=True).is_visible()
    start, end = panel.locator('select').all()
    end.select_option(start.input_value())
    assert art.is_hidden()
    end.select_option('1' if start.input_value() == '0' else '0')
    record = panel.get_by_text('Record postcard', exact=True)
    record.click()
    assert start.is_disabled()
    panel.get_by_text('Cancel recording', exact=True).click()
    assert start.is_enabled()
    record.click()
    save = panel.locator('a[download]')
    save.wait_for(timeout=25000)
    with page.expect_download() as result:
        save.click()
    path = result.value.path()
    probe = subprocess.check_output([
        'ffprobe', '-v', 'error', '-show_entries',
        'stream=codec_type,codec_name,width,height:packet=pts_time', '-of', 'json', str(path)
    ])
    info = json.loads(probe)
    stream, = info['streams']
    assert stream['codec_type'] == 'video' and stream['width'] == stream['height'] == 1080
    times = [float(packet['pts_time']) for packet in info['packets']]
    assert len(times) > 12 and 7 < max(times) - min(times) < 9, (len(times), times[-1])
    if '--shots' in sys.argv:
        art.screenshot(path='/tmp/postcard.png')
    page.click('#tools form button')
    art.wait_for(state='detached')
    assert not errors, errors
    print('Living Postcard · silent 1080×1080', stream['codec_name'], len(times), 'frames',
          round(max(times) - min(times), 2), 'seconds')
    browser.close()
