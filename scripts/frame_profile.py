"""Run sequentially against idle local production previews. No video capture."""
import sys
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/chromium',
                                args=['--enable-unsafe-swiftshader'])
    print(browser.version, flush=True)
    pages='--pages' in sys.argv
    targets=[(4188,w,h,c) for c in ['bay','shanghai'] for w,h in [(1280,800),(390,844)]] if pages else [
        (4173,1280,800,'bengaluru'),(4175,390,844,'taipei')]
    for port, width, height, city in targets:
        page = browser.new_page(viewport=dict(width=width,height=height),
                                device_scale_factor=1, reduced_motion='reduce')
        page.add_init_script("""window.stats={};
        for(const k of ['drawElements','drawArrays','texImage2D','texSubImage2D']){
          const proto=WebGL2RenderingContext.prototype, fn=proto[k];
          proto[k]=function(...args){
            stats[k]=(stats[k]||0)+1;
            return fn.apply(this,args)
          }
        }""")
        page.goto(f'http://localhost:{port}/?city={city}&renderer='+ ('webgl' if 'webgl' in sys.argv else 'auto'))
        page.wait_for_function('!!window.renderFrame')
        print(page.title(),width,height,page.evaluate(
            '''document.querySelector("canvas").getContext("2d") ? "canvas" : "gpu"'''),flush=True)
        for start in (0,18):
            print(start, page.evaluate("""async start=>{
                const dt=[],cpu=[];
                const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)];
                let prev;
                for(let i=-6;i<40;i++){
                  const now=await new Promise(requestAnimationFrame);
                  if(i===0)window.stats={};
                  const t=performance.now();
                  renderFrame(start+(i+6)/60);
                  if(i>=0){dt.push(now-prev);cpu.push(performance.now()-t)}
                  prev=now
                }
                return {median:median(dt),p95:dt[37],submit:median(cpu),...stats}
            }""",start),flush=True)
        page.close()
