"""Verify the point under the cursor survives wheel and pinch zoom on each canvas."""
import argparse
from math import isclose
from urllib.request import urlopen
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument('--live', action='store_true')
parser.add_argument('--port', type=int, default=4188)
args = parser.parse_args()
base = 'https://metro.ambarish.io/' if args.live else f'http://localhost:{args.port}/'

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    page = browser.new_page(viewport={'width':1280, 'height':800}, reduced_motion='reduce',has_touch=True)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.set_default_timeout(10000)
    if args.live:
        def verify(route):
            assert route.request.url.startswith(base)
            with urlopen(route.request.url, timeout=30) as response:
                route.fulfill(status=response.status, body=response.read(), content_type=response.headers['Content-Type'])
        page.route('**/*', verify)

    # Observe the last screen transform actually used to render each train layer.
    page.add_init_script("""
      window.framesSeen = {};
      const proto = CanvasRenderingContext2D.prototype;
      const original = proto.setTransform;
      proto.setTransform = function(a,b,c,d,x,y) {
        const name = this.canvas.id;
        if (name && a>0 && a===d && !b && !c && (x || y))
          window.framesSeen[name] = [a,x,y+this.canvas.getBoundingClientRect().top];
        return original.apply(this,arguments);
      };
    """)
    page.goto(base+'?city=hyderabad&renderer=canvas')
    page.wait_for_selector('#play:visible')
    cdp = page.context.new_cdp_session(page)

    def frame():
        return page.evaluate('name => window.framesSeen[name]', name)

    def anchored(before, after, point):
        for j, v in enumerate(point):
            expected = (v-before[j+1])/before[0]*after[0]+after[j+1]
            assert abs(expected-v)<1, (name,before,after,point,expected)

    for name in ['geography','diagram']:
        if name=='diagram':
            page.click('#schemaView')
        box = page.locator('#'+name).bounding_box()
        point = (735, int(box['y']+box['height']*.5))
        page.mouse.move(*point)
        before = frame()
        page.mouse.wheel(0,-100)
        page.wait_for_function("([name,z])=>framesSeen[name][0]>z", arg=[name,before[0]])
        after = frame()
        anchored(before,after,point)
        page.locator('#'+name).dispatch_event('wheel',dict(clientX=point[0], clientY=point[1], deltaY=-10, ctrlKey=True))
        assert frame()[0]>after[0]
        anchored(after,frame(),point)
        last = frame()
        page.locator('#'+name).dispatch_event('wheel',dict(clientX=point[0], clientY=point[1], deltaY=30, shiftKey=True))
        assert frame()[1]<last[1] and frame()[0]==last[0]
        last = frame()
        for phase, width in [('touchStart',50),('touchMove',75),('touchEnd',0)]:
            points = [dict(x=point[0]+side*width,y=point[1],id=i) for i,side in enumerate([-1,1])] if width else []
            cdp.send('Input.dispatchTouchEvent',{'type':phase,'touchPoints':points})
        assert isclose(frame()[0]/last[0],1.5,abs_tol=.01), (name,last,frame())
        anchored(last,frame(),point)
        assert page.inner_text('time')=='09:00'
        if name=='geography':
            assert page.inner_text('#camera')=='Recenter'
            page.click('#camera')
            assert frame()==before
        print(name, 'wheel, trackpad pinch, Shift+wheel pan, and two-finger touch passed')
    assert not errors,errors
