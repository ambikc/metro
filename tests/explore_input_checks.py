"""Drive Explore using only visible station labels, a mouse and touch."""
import argparse
from urllib.request import urlopen
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument('--live', action='store_true')
base = 'https://metro.ambarish.io/' if parser.parse_args().live else 'http://localhost:4188/'

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    for width,height,view in [(1180,800,'map'),(390,820,'schematic')]:
        page = browser.new_page(viewport=dict(width=width,height=height),has_touch=True,reduced_motion="reduce")
        page.set_default_timeout(15000)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        def route(r):
            if not r.request.url.startswith(base):
                errors.append(r.request.url)
                return r.abort()
            if base.startswith('http:'):
                return r.continue_()
            with urlopen(r.request.url.split('?')[0],timeout=30) as response:
                r.fulfill(body=response.read(),status=response.status,content_type=response.headers['Content-Type'])
        page.route('**/*',route)
        page.add_init_script("""
          const proto=CanvasRenderingContext2D.prototype
          const clear=proto.clearRect, draw=proto.fillText
          proto.clearRect=function(...args){
            if(this.canvas.id==='featureLayer')window.stops=[]
            return clear.apply(this,args)
          }
          proto.fillText=function(name,x,y,...rest){
            if(this.canvas.id==='featureLayer'&&name.length>2)stops.push([name,x,y-4])
            return draw.call(this,name,x,y,...rest)
          }
        """)
        page.goto(base+'?city=bay&view='+view+'&explore=map&tool=stories')
        def settle():
            page.evaluate('()=>new Promise(end=>requestAnimationFrame(()=>requestAnimationFrame(()=>end(true))))')
        def names():
            settle()
            return page.evaluate("""stops.filter(([name,x,y])=>y>52 &&
                document.elementFromPoint(x,y)?.id==='featureLayer')""")
        def touch(stop):
            name,x,y=stop
            if width<600:
                page.touchscreen.tap(x,y)
            else:
                page.mouse.click(x,y)
            settle()
            return name
        def fit():
            page.click('#mapNavigation button:last-child')
            settle()
        def tool(key):
            if key=='destinations':
                # Switch from route demand to destination demand in place.
                page.click('[data-variant=destinations]')
            else:
                page.click('#tools form button')
                page.wait_for_selector('#featureLayer',state='detached')
                if key in ('pulse','compare'):
                    page.goto(base+'?city=bay&view='+view+'&tool='+key)
                elif key=='what':
                    page.click('#experiment')
                elif key in ('ride','history'):
                    page.click('#watch')
                    page.click('[data-tool=history]' if key=='history' else '[data-tool=stories]')
                    if key=='ride':
                        page.click('[data-variant=ride]')
                else:
                    page.click('#explore')
                    page.click('[data-tool='+key+']')
            page.wait_for_selector('#tools[open][data-mode='+key+']')
            fit()

        fit()
        before=names()
        center=round((page.locator('#tools').bounding_box()['x'] or width)/2)
        page.mouse.move(center-20,165)
        page.mouse.down()
        page.mouse.move(center+20,185,steps=4)
        page.mouse.up()
        dragged=names()
        assert dragged!=before
        page.mouse.wheel(0,-150)
        page.wait_for_timeout(250)
        zoomed=names()
        assert zoomed!=dragged
        cdp=page.context.new_cdp_session(page)
        for phase,d in [('touchStart',45),('touchMove',65),('touchEnd',0)]:
            fingers=[dict(x=center+i*d,y=170,id=j) for j,i in enumerate([-1,1])] if d else []
            cdp.send('Input.dispatchTouchEvent',dict(type=phase,touchPoints=fingers))
        assert names()!=zoomed
        assert not page.locator('.choosingEnd').count()
        fit()
        a=touch(names()[0])
        assert a in page.inner_text('#mapCaption'),(a,page.inner_text('#mapCaption'))
        b=touch(next(stop for stop in names() if stop[0]!=a))
        assert page.locator('.fields select').evaluate_all('els=>els.map(e=>e.selectedOptions[0].text)')==[a,b],(a,b,page.inner_text("#mapCaption"),page.locator(".fields select option:checked").all_text_contents())
        tool('rivers')
        station=touch(names()[0])
        assert station in page.inner_text('#mapCaption')
        assert page.input_value('#riverSegment')!='-1'
        for hour in (0,2):
            page.select_option('#riverHour',index=hour)
            n=sum(int(s.replace(',','')) for s in page.locator('.riverDirection b').all_inner_texts())
            assert f'{n:,} estimated crossings' in page.inner_text('#mapCaption')
        for key in ['destinations','pulse','what','compare','ride','history']:
            tool(key)
            station=touch(names()[-1])
            if key in ('destinations','pulse','what'):
                assert page.locator('.fields select').first.evaluate('e=>e.selectedOptions[0].text')==station,key
            elif key!='history':
                assert station in page.inner_text('#mapCaption'),key
            else:
                assert page.inner_text('[data-year]').isdigit() and station in page.inner_text('#mapCaption')
        assert not errors,errors
        print(width,'direct station input, gesture isolation and directional sums passed')
        page.close()
