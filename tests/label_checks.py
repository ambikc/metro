"""Observe the first visible frame and real-time zoom in a fresh browser context."""
import argparse
from urllib.request import urlopen
from playwright.sync_api import sync_playwright

parser=argparse.ArgumentParser()
parser.add_argument('--live', action='store_true')
args=parser.parse_args()
base='https://metro.ambarish.io/' if args.live else 'http://localhost:4188/'

# Sample before navigation completes, including any unpositioned label frame.
probe="""(()=>{
  const frames=[]
  window.labelsSeen=frames
  function sample(t){
    const layer=document.querySelector('#annotations')
    if(layer && layer.getBoundingClientRect().width && getComputedStyle(layer).visibility==='visible'){
      const labels={}
      for(const e of layer.querySelectorAll('span[data-station]:not([hidden])')){
        const {x,y,width,height}=e.getBoundingClientRect()
        labels[e.dataset.station]=[x,y,width,height,e.dataset.anchor]
      }
      if(Object.keys(labels).length||frames.length)frames.push([t,labels])
    }
    if(!frames.length||t-frames[0][0]<(matchMedia("(prefers-reduced-motion: reduce)").matches?4800:10000))requestAnimationFrame(sample)
    else window.sampleDone=true
  }
  requestAnimationFrame(sample)
})()"""


def check(frames,reduced):
    start,initial=frames[0]
    # The new opening shows the active platform. Check the dense
    # ten-label minimum separately on the full overview below.
    assert initial and len(frames)>30
    previous={}
    hidden={}
    settled=None
    for t,labels in frames:
        if reduced:
            assert labels==initial,'Reduced motion changed the opening'
        elif t-start>=8100:
            if settled is None:settled=labels
            assert labels==settled,'Changed during overview hold'
        for k in previous.keys()-labels.keys():
            hidden[k]=t
        for i,(x,y,w,h,side) in labels.items():
            assert side is not None and x>0 and y>0,(i,x,y)
            if i in previous:
                assert previous[i][4]==side,('switched station side',i,t-start)
            elif i in hidden:
                assert t-hidden[i]>=180,('flashed back',i,t-start)
            for j,(a,b,c,d,_) in labels.items():
                if j<i:
                    assert not(x<a+c and x+w>a and y<b+d and y+h>b),('overlap',i,j)
        previous=labels
    if not reduced:
        assert previous!=initial,'Zoom never started'
    print(len(frames),'frames,',len(initial),'initial labels, stable anchors and no overlaps',flush=True)


with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--enable-unsafe-swiftshader'])
    for city,w,h,reduced in [('bay',1440,900,False),('taipei',390,844,False),('madrid',390,844,True)]:
        phone=w<600
        page=browser.new_page(viewport=dict(width=w,height=h),has_touch=phone,is_mobile=phone,reduced_motion='reduce' if reduced else 'no-preference')
        if args.live:
            # Use validated HTTPS in environments where Chromium lacks the proxy CA.
            def route(r):
                assert r.request.url.startswith(base)
                with urlopen(r.request.url,timeout=30) as f:
                    r.fulfill(status=f.status,body=f.read(),content_type=f.headers['Content-Type'])
            page.route('**/*',route)
        page.add_init_script(probe)
        page.goto(base+('' if city=='bay' else '?city='+city))
        page.wait_for_function('window.sampleDone')
        print(city,flush=True)
        check(page.evaluate('window.labelsSeen'),reduced)
        # Secondary controls keep their geometry and the first input is
        # actionable. The timeline, attribution, and clock stay readable.
        opacity=lambda selector:page.locator(selector).evaluate('e=>+getComputedStyle(e).opacity')
        for selector in ['#views','#experiences','aside']:
            assert opacity(selector)==(1 if reduced else .4),selector
        for selector in ['footer','nav','#clock','#credit']:
            assert opacity(selector)==1,selector
        activate=page.tap if phone else page.click
        if not reduced:
            activate('#labels')
            assert page.get_attribute('#labels','aria-pressed')=='false'
            assert opacity('aside')==1
            activate('#labels')
            activate('#play')
        page.click('#camera')
        page.set_viewport_size(dict(width=w-12,height=h-10))
        page.wait_for_timeout(400)
        visible='#annotations [data-station]:visible'
        assert page.locator(visible).count()>=10
        page.click('#labels')
        assert not page.locator(visible).count()
        page.click('#labels')
        assert page.locator(visible).count()>=10
        page.click('#period')
        page.wait_for_selector('#play:visible')
        page.locator('#quick button').last.click()
        page.wait_for_selector('#play:visible')
        assert page.locator(visible).count()>=10
        page.close()
