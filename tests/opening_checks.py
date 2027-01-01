"""Measure visible trains and passenger dots on the opening frame of every city."""
import argparse
import gzip
import json
import subprocess
from urllib.request import urlopen
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument('--live', action='store_true')
parser.add_argument('--port', type=int, default=4188)
args = parser.parse_args()
base = 'https://metro.ambarish.io/' if args.live else f'http://localhost:{args.port}/'


def station_positions(city, responses):
    """Resolve actual Canvas marks back to station IDs on parallel services."""
    lines = None
    if responses:
        assert len(responses) == 1
        raw = responses[0].body()
        if raw.startswith(b'\x1f\x8b'):
            raw = gzip.decompress(raw).split(b'\n', 1)[0]
        data = json.loads(raw)
        lines = data['lines']
        if 'coords' in data:
            # Profiles store shared coordinates instead of per-line shapes.
            for line in lines:
                line['path'] = [data['coords'][i] for i in line['ids']]
                line['indices'] = list(range(len(line['ids'])))
    else:
        assert city in ('bengaluru', 'hyderabad', 'chennai', 'delhi', 'mumbai')
    script = """
        import fs from 'node:fs'
        import {networkTracks} from './src/tracks.ts'
        import {networkOnly} from './src/india.ts'
        const lines=JSON.parse(fs.readFileSync(0))??networkOnly(process.argv[1]).lines
        const positions=networkTracks(lines).flatMap((t,k)=>t.stops.map((s,j)=>{
            const {x,y}=t.pose(s)
            return [lines[k].ids[j],x,y]
        }))
        console.log(JSON.stringify(positions))
    """
    return json.loads(subprocess.check_output(
        ['node', '--input-type=module', '-e', script, city], input=json.dumps(lines).encode()))


def visible_stations(marks, positions):
    # Require every visible station circle to match a real platform. A stop
    # shared by two offset tracks can have two different screen positions.
    stations = set()
    for x, y in marks:
        distance, station = min(((x-u)**2 + (y-v)**2, i) for i, u, v in positions)
        assert distance < .01, ('unmatched station mark', x, y)
        stations.add(station)
    return len(stations)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    page = browser.new_page(viewport={'width':1280, 'height':800}, reduced_motion='reduce',has_touch=True)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.set_default_timeout(60000)
    if args.live:
        def verify(route):
            assert route.request.url.startswith(base)
            with urlopen(route.request.url, timeout=30) as response:
                route.fulfill(status=response.status, body=response.read(), content_type=response.headers['Content-Type'])
        page.route('**/*', verify)

    # Inspect actual Pixi carriage sprites and passenger circles. Ignore marks
    # under the mobile controls. Counts here are draw calls, not ridership.
    page.add_init_script("""
        const ctx=CanvasRenderingContext2D.prototype
        const {arc,drawImage,setTransform}=ctx
        window.nodes=[];window.cars=window.dots=0
        function visible(c,x,y){
          const p=new DOMPoint(x,y).matrixTransform(c.getTransform())
          return p.x>0 && p.x<innerWidth && p.y>180 && p.y<innerHeight-180
        }
        ctx.setTransform=function(a,b,c,d,x,y){
          if(this.canvas.id==='geography' && !b && !c && a===d && a>0 && (x||y))window.scale=a,window.camera=[a,x,y]
          return setTransform.apply(this,arguments)
        }
        ctx.drawImage=function(img,...a){
          const [x,y,w,h]=a.slice(-4)
          if(this.canvas.id==='geography' && img.width===200 && img.height===96 &&
             this.globalAlpha>.2 && visible(this,x+w/2,y+h/2))cars++
          return drawImage.apply(this,arguments)
        }
        ctx.arc=function(x,y,r,start,end){
          if(this.canvas.id==='geography' && end===Math.PI*2){
            const p=new DOMPoint(x,y).matrixTransform(this.getTransform())
            if(p.x>=Math.min(35,innerWidth*.08) && p.x<=innerWidth-Math.min(35,innerWidth*.08) &&
               p.y>=(innerWidth<700?236:174) && p.y<=innerHeight-(innerWidth<700?192:166))
              nodes.push([x,y])
          }
          if(this.canvas.id==='geography' && end===7 && this.globalAlpha>.2 && visible(this,x,y))dots++
          return arc.apply(this,arguments)
        }
    """)
    responses=[]
    page.on('response',lambda r:responses.append(r) if r.url.endswith(('.json','.bin')) else None)
    for city in 'komuter utara bay taipei madrid switzerland bengaluru hyderabad chennai delhi mumbai'.split():
        for w in [390,1280]:
            page.set_viewport_size(dict(width=w,height=844))
            responses.clear()
            page.goto(base+'?city='+city+'&renderer=canvas')
            page.wait_for_selector('#play:visible')
            assert page.inner_text('#play')=='Play'
            scale,cars,dots,marks=page.evaluate('[scale,cars,dots,nodes]')
            positions=station_positions(city,responses)
            n=visible_stations(marks,positions)
            names=page.locator('#annotations [data-station]:visible').count()
            page.click('#camera')
            full=page.evaluate('camera')
            ratio=scale/full[0]
            frames=page.evaluate('''[0,1,3,5,7.5,7.75,10.25,12.75,18.75,21.25,23.75,24,29,35,40].map(t=>{
                window.renderFrame(t)
                return window.camera
            })''')
            assert frames[0][0]==scale
            assert all(a[0]>b[0] for a,b in zip(frames[:4],frames[1:5]))
            assert all(full[0]<frames[i][0]<frames[7][0] for i in (4,5,10,11,14))
            for i in (4,10):
                assert frames[i][0]==frames[i+1][0] and frames[i]!=frames[i+1]
            assert frames[7]==frames[8] and frames[12]==frames[13] and frames[7]!=frames[12]
            assert full[0]<frames[6][0]<frames[7][0] and full[0]<frames[9][0]<frames[8][0]
            print(city,w,n,'stations',names,'labels',cars,'cars',dots,'dots',round(ratio,1),'x',flush=True)
            assert n==3
            # Three stops cover a larger fraction of a short metro.
            minimum=4.5 if len({i for i,_,_ in positions})<=30 else 5
            assert ratio>minimum and cars>0 and dots>0
            assert not errors,errors
