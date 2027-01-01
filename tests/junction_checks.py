"""Count the actual carriage sprites during simultaneous station calls."""
import sys
from urllib.request import urlopen
from playwright.sync_api import sync_playwright

live='--live' in sys.argv
base='https://metro.ambarish.io/' if live else 'http://localhost:4188/'
cache={}
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
    p=browser.new_page(reduced_motion='reduce',viewport=dict(width=950,height=820))
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    def route(r):
        url=r.request.url.split('?')[0]
        assert url.startswith(base)
        if not live:return r.continue_()
        if url not in cache:
            with urlopen(url,timeout=40) as f:cache[url]=(f.read(),f.headers['Content-Type'])
        body,mime=cache[url]
        r.fulfill(body=body,content_type=mime)
    p.route('**/*',route)
    p.add_init_script("""const ctx=CanvasRenderingContext2D.prototype,draw=ctx.drawImage
    window.cars=[]
    ctx.drawImage=function(source,...args){
      if(this.canvas.id==='geography' && source.width===200 && source.height===96){
        const m=this.getTransform()
        window.cars.push([m.e,m.f,this.globalAlpha])
      }
      return draw.call(this,source,...args)
    }""")
    def seek(t):
        return p.evaluate("""t=>{
          window.cars=[]
          const s=document.querySelector('nav input')
          s.value=t;s.dispatchEvent(new Event('input'))
          return cars.filter(([x,y])=>Math.hypot(x-innerWidth/2,y-innerHeight/2)<210)
        }""",t)
    for city,stop in [('bengaluru','Majestic'),('hyderabad','Ameerpet')]:
        p.goto(base+'?city='+city+'&renderer=canvas')
        p.click('#stations')
        p.locator('#list button').filter(has_text=stop).first.click()
        for frame in range(12):
            cars=seek(535.65+frame/20)
            if '--shots' in sys.argv and frame==7:p.screenshot(path='/tmp/junction-'+city+'.png')
            assert len([c for c in cars if c[2]>.99])>=12,(city,frame,cars)
        x,y,_=cars[-1]
        p.mouse.click(x,y)
        assert p.inner_text('#camera')=='End ride'
        for frame in range(12):
            cars=seek(535.65+frame/20)
            assert len([c for c in cars if c[2]>.99])>=12,(city,frame,cars)
        assert not errors,errors
        print(stop,'overview and ride passed')
