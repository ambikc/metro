"""Drive station labels and track interactions on the public map."""
from playwright.sync_api import sync_playwright
from urllib.request import urlopen
import sys

live='--live' in sys.argv
base='https://metro.ambarish.io/' if live else 'http://localhost:4188/'
assets={}
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
    for width in (390,1180):
        page=browser.new_page(viewport=dict(width=width,height=844),has_touch=True,reduced_motion='reduce')
        page.set_default_timeout(12000)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        def route(request):
            url=request.request.url.split('?')[0]
            assert url.startswith(base)
            if not live:return request.continue_()
            if url not in assets:
                with urlopen(url,timeout=45) as f:assets[url]=(f.read(),f.headers['Content-Type'])
            body,mime=assets[url]
            request.fulfill(body=body,content_type=mime)
        page.route('**/*',route)
        page.add_init_script("""const proto=CanvasRenderingContext2D.prototype, draw=proto.fillText
            window.labelsDrawn=[]
            proto.fillText=function(text,x,y,...args){
                if(this.canvas.id==='featureLayer')window.labelsDrawn.push({text,x,y})
                return draw.call(this,text,x,y,...args)
            }""")
        page.goto(base+'?city=bengaluru&renderer=canvas')
        page.wait_for_selector('#annotations .hub:visible')
        def choose(label):
            station=label.get_attribute('data-station')
            if width<600:label.tap()
            else:label.click()
            return station
        hub=choose(page.locator('#annotations .hub:visible').first)
        page.wait_for_selector('#stationActions:visible')
        assert page.is_hidden('#tools')
        assert page.locator('#list [data-station="'+hub+'"]').inner_text() in page.inner_text('article strong')
        page.mouse.move(1,1)
        tip=page.locator('.station-tip')
        tip.wait_for(state='visible')
        box=tip.bounding_box()
        # A station hint can sit beside a vertical rail or above a horizontal one.
        assert box['x']>=0 and box['x']+box['width']<=width,box
        for tag in ['article','footer','header','aside']:
            r=page.locator(tag).bounding_box()
            assert (box['x']+box['width']<=r['x'] or r['x']+r['width']<=box['x']
                    or box['y']+box['height']<=r['y'] or r['y']+r['height']<=box['y']),tag
        page.click('#inside')
        assert page.locator('#toolBody select').input_value()==hub
        assert page.inner_text('#toolName')=='Interchange X-Ray'
        page.click('#tools form button')
        page.click('article button')
        if page.inner_text('#camera')=='Cinema':page.click('#camera')
        labels=page.locator('#annotations [data-station]:not(.hub):visible')
        a=choose(labels.first)
        page.wait_for_selector('#stationActions:visible')
        assert page.is_hidden('#tools')
        page.click('#startHere')
        page.wait_for_selector('#tools[data-mode=stories] .choosingEnd')
        assert 'Choose B' in page.inner_text('#mapCaption')
        page.wait_for_timeout(600)
        x,y=page.evaluate("""()=>{
            const start=document.querySelector('[data-pick]').innerText
            const label=labelsDrawn.slice(-5).reverse().find(({x,y,text})=>
                !start.includes(text)&&document.elementFromPoint(x,y-4)?.id==='featureLayer')
            return [label.x,label.y-4]
        }""")
        page.mouse.click(x,y)
        page.wait_for_selector('.choosingEnd',state='detached')
        b=page.locator('#toolBody .fields select').nth(1).input_value()
        assert b!=a
        assert page.locator('#toolBody .fields select').evaluate_all('els=>els.map(e=>e.value)')==[a,b]
        assert not page.locator('[data-variant=last]').count()
        for variant in ['person','stories']:
            page.click('[data-variant='+variant+']')
            assert page.locator('#toolBody .fields select').evaluate_all('els=>els.map(e=>e.value)')==[a,b]
        page.click('#tools form button')
        page.click('article button')
        page.reload()
        page.wait_for_selector('#annotations .hub:visible')
        # Use actual pixels on Bengaluru's Green Line, clear of the controls.
        points=page.locator('#geography').evaluate("""canvas=>{
            const {width:w,height:h}=canvas,data=canvas.getContext('2d').getImageData(0,0,w,h).data
            const result=[]
            for(let y=235;y<h-210;y+=4)for(let x=10;x<w-10;x+=2){
                const i=(x+y*w)*4
                if(data[i]<30&&data[i+1]>120&&data[i+2]>=75&&data[i+2]<125&&
                    document.elementFromPoint(x,y)===canvas)result.push([x,y])
            }
            return result
        }""")
        for x,y in points[::max(1,len(points)//55)]:
            page.mouse.move(x,y)
            page.wait_for_timeout(80)
            tip=page.locator('#flowTip')
            if not tip.is_visible():continue
            label=tip.inner_text()
            page.mouse.move(1,1)
            page.touchscreen.tap(x,y)
            if tip.is_visible() and label==tip.inner_text() and 'estimated' in label:break
        else:raise AssertionError('Missing matching track counts')
        print(width,'X-Ray, two-station journey and track flow passed')
        assert not errors,errors
        page.close()
