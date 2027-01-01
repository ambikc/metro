"""Check train motion on the large map and in a decoded six-second export."""
import argparse
import subprocess
from tempfile import TemporaryDirectory
from pathlib import Path
from playwright.sync_api import sync_playwright

parser=argparse.ArgumentParser()
parser.add_argument('--live',action='store_true')
parser.add_argument('--city',default='bay')
args=parser.parse_args()
base='https://metro.ambarish.io/' if args.live else 'http://localhost:4188/'
with sync_playwright() as pw, TemporaryDirectory() as tmp:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
    for width,ratio in [(1280,'landscape'),(390,'portrait')]:
        page=browser.new_page(viewport=dict(width=width,height=844),has_touch=True,
                              is_mobile=width<500,reduced_motion='reduce')
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        # Capture carriage sprites as the close-up is copied into the clip.
        page.add_init_script("""{
            const proto=CanvasRenderingContext2D.prototype, original=proto.drawImage
            window.positions=new Set()
            let cars=[]
            proto.drawImage=function(img,...a){
                if(this.canvas.id==='geography' && img.width===200 && img.height===96){
                    const m=this.getTransform()
                    cars.push([Math.round(m.e),Math.round(m.f)])
                }
                if(img.id==='geography' && this.canvas.closest('.filmPreview')){
                    if(cars.length)positions.add(JSON.stringify(cars))
                }
                return original.call(this,img,...a)
            }
            const clear=proto.clearRect
            proto.clearRect=function(...args){
                if(this.canvas.id==='geography')cars=[]
                return clear.apply(this,args)
            }
        }""")
        page.goto(base+'?city='+args.city+'&renderer=canvas')
        page.click('#share')
        page.select_option('select[aria-label=Format]',ratio)
        assert page.inner_text('#toolName')=='Cinematic'
        assert not page.locator('#tools [data-variant]').count()
        station=page.get_by_label('Station',exact=True)
        assert station.locator('option:checked').inner_text().startswith('Busiest · ')
        default=station.input_value()
        clock=page.get_by_label('Local time')
        initial=clock.input_value()
        clock.fill('21:00')
        station.select_option(index=1)
        name=station.locator('option:checked').inner_text()
        assert page.get_by_label('Film title').input_value()==name
        assert name in page.inner_text('#mapCaption')
        peak=clock.input_value()
        assert peak!='21:00'
        chosen=station.input_value()
        clock.fill('13:45')
        link=page.locator('#morningFilm').evaluate('a=>a.href')
        assert link.endswith('?city='+args.city+'&station='+chosen+'&time=13:45')
        station.select_option(default)
        assert clock.input_value()==initial
        assert page.get_by_label('Film title').input_value()
        page.wait_for_function('positions.size >= 4')
        page.evaluate('positions.clear()')
        page.get_by_text('Record clip',exact=True).click()
        with page.expect_download(timeout=35000) as event:
            page.locator('.filmPreview a[download]').click(timeout=35000)
        file=Path(tmp)/'clip.webm'
        event.value.save_as(file)
        # The camera stays centered on the station while trains move.
        # Decode only the map, excluding titles, controls and credits.
        frames=subprocess.check_output(['ffmpeg','-loglevel','error','-i',str(file),'-vf',
            'fps=2,crop=iw:ih*0.5:0:ih*0.25,scale=360:240','-pix_fmt','gray','-f','rawvideo','-'])
        n=360*240
        changed=[sum(abs(a-b)>40 for a,b in zip(frames[:n],frames[i:i+n])) for i in range(n,len(frames),n)]
        positions=page.evaluate('positions.size')
        print(ratio,len(changed)+1,'decoded frames,',max(changed),'changed pixels,',positions,'map train layouts',flush=True)
        assert len(changed)>=7 and max(changed)>30 and positions>=4 and not errors,errors
        page.goto(link)
        page.wait_for_selector('#station:enabled')
        assert page.input_value('#station')==chosen and page.input_value('#time')=='13:45'
        page.select_option('#station',default)
        assert page.input_value('#time')==initial
        page.select_option('#station',chosen)
        assert page.input_value('#time')==peak
        page.fill('#time','18:15')
        page.select_option('#format','x')
        assert page.input_value('#time')=='18:15'
        assert not errors,errors
        page.close()
    browser.close()
