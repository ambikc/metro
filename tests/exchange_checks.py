"""Verify both gate colors and exact counts in two views, then exercise Today and the archive."""
import sys
from urllib.request import urlopen
from playwright.sync_api import sync_playwright
base='https://metro.ambarish.io/' if '--live' in sys.argv else 'http://localhost:4188/'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium')
 p=b.new_page(viewport=dict(width=390,height=844),reduced_motion='reduce')
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 def check(r):
  assert r.request.url.startswith(base)
  if '--live' not in sys.argv:return r.continue_()
  with urlopen(r.request.url,timeout=40) as f:r.fulfill(body=f.read(),content_type=f.headers['Content-Type'])
 p.route('**/*',check)
 p.add_init_script('''const ctx=CanvasRenderingContext2D.prototype, draw=ctx.arc
 window.marks={}
 ctx.arc=function(...a){
  if(this.canvas.id) (marks[this.canvas.id]??=new Set()).add(this.fillStyle)
  return draw.apply(this,a)
 }''')
 p.goto(base+'?city=bengaluru&renderer=canvas')
 p.wait_for_selector('#play:visible')
 assert p.is_hidden('#quick') and 'Today' not in p.inner_text('#period')
 p.click('#stations')
 p.locator('#list button').filter(has_text='Banashankari').first.click()
 for surface in ['geography','diagram']:
  if surface=='diagram':p.click('#schemaView')
  p.evaluate("""()=>{let s=document.querySelector('nav input');s.step='any';s.value='540.19';s.dispatchEvent(new Event('input'))}""")
  assert p.inner_text('#exchange strong')=='Banashankari',p.inner_text('#exchange')
  assert p.inner_text('.boarding')=='In 33' and p.inner_text('.leaving')=='Out 92'
  for theme in ['simple','retro','futuristic','calm']:
   p.evaluate('window.marks={}')
   p.click('#theme')
   p.click('[data-skin='+theme+']')
   blue,green=('#59d6ff','#79f58b') if theme=='futuristic' else ('#006caa','#08752f')
   p.wait_for_function("([s,b,g])=>marks[s]?.has(b)&&marks[s].has(g)",arg=[surface,blue,green])
   assert p.locator('.leaving').evaluate("e=>getComputedStyle(e,'::before').borderRadius==='50%'")
  for t in (540.36,540.68,540.79):
   p.evaluate("""t=>{let s=document.querySelector('nav input');s.value=t;s.dispatchEvent(new Event('input'))}""",t)
   assert p.inner_text('#exchange strong')=='Banashankari'
   assert p.inner_text('.boarding')=='In 33' and p.inner_text('.leaving')=='Out 92'
  p.click('#exchange')
  assert '33 boarding · 92 exiting' in p.inner_text('#arrivals')
  p.keyboard.press('Escape')
  print(surface,'colors and Banashankari count OK',flush=True)
 p.click('article button');p.click('#mapView')
 p.click('#period');p.wait_for_selector('#quick:visible');p.click('#quick button:last-child')
 p.wait_for_selector('#play:visible')
 assert '2025-08-11' in p.url
 p.click('#estimate');p.wait_for_selector('#play:visible')
 assert 'date=' not in p.url and p.is_hidden('#quick')
 assert 'Today’s estimate' in p.inner_text('footer p')
 assert not errors,errors
 print('Today, archive and return passed')
