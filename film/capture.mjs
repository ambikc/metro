import {build} from 'vite'
import {createServer} from 'node:http'
import {spawn} from 'node:child_process'
import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {stripTypeScriptTypes} from 'node:module'
import {homedir} from 'node:os'
import {datasets} from './networks.js'
import {randomUUID} from 'node:crypto'

// Build one self-contained renderer from the locked local dependency.
export async function filmFiles(city){
  const [bundle]=await build({
    configFile:false,publicDir:false,logLevel:'error',
    build:{write:false,license:{fileName:'THIRD-PARTY.txt'},
      lib:{entry:'film/pixi.js',formats:['es'],fileName:()=> 'pixi.js'},
      rolldownOptions:{output:{codeSplitting:false}}}
  })
  const renderer=bundle.output.find(item=>item.type==='chunk'&&item.isEntry)
  const license=bundle.output.find(item=>item.fileName==='THIRD-PARTY.txt')
  if(!renderer||!license||renderer.dynamicImports.length)throw Error('Incomplete offline renderer')
  const files=new Map([['assets/pixi.js',renderer.code]])
  for(const name of ['taipei-archive','profiles','analysis','scene','india','india-lines','india-model','engine','themes','tracks','platform','cinematic','opening','hover','ride','demand','lanes']){
    files.set(name+'.ts',stripTypeScriptTypes(readFileSync('src/'+name+'.ts','utf8')))
  }
  for(const [id,path] of Object.entries(datasets)){
    if(city===id||city==='all')files.set(path,readFileSync('data/film/'+path))
  }
  files.set('src/city-order.ts',stripTypeScriptTypes(readFileSync('src/city-order.ts','utf8')))
  files.set('film/junction.js',readFileSync('film/junction.js','utf8'))
  files.set('film/networks.js',readFileSync('film/networks.js','utf8'))
  files.set('film/camera.js',readFileSync('film/camera.js','utf8').replaceAll("from '../src/","from '../"))
  return {files,license:license.source}
}
export async function capture(tmp,preview,city){
  const {files}=await filmFiles(city)
  files.set('',`<!doctype html><meta charset="utf-8"><script type="importmap">{"imports":{"pixi.js":"./assets/pixi.js"}}</script>
    <canvas></canvas><div id="grain"></div><main><div id="annotations"></div></main>
    <script type="module">import('./film/camera.js').then(m=>m.record(${preview===true},${JSON.stringify(city)})).catch(e=>fetch('error',{method:'POST',body:e.stack||String(e)}))</script>`)
  const prefix='/'+randomUUID()+'/'
  const server=createServer()
  const binary=process.env.CHROME??[
    homedir()+'/Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  ].find(existsSync)
  if(!binary)throw Error('Set CHROME to a local Chrome executable')
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve))
  const base='http://127.0.0.1:'+server.address().port
  let browser,timer
  try{
    await new Promise((resolve,reject)=>{
      const reset=()=>{clearTimeout(timer);timer=setTimeout(()=>reject(Error('Frame capture stalled')),90000)}
      reset()
      server.on('request',async(req,res)=>{
        const name=req.url.split('?')[0].slice(prefix.length)
        if(!req.url.startsWith(prefix))return res.writeHead(404).end()
        if(files.has(name))return res.writeHead(200,{'Content-Type':name?'text/javascript':'text/html'}).end(files.get(name))
        if(req.method!=='POST'||req.headers.origin!==base)return res.writeHead(403).end()
        try{
          const chunks=[]
          for await(const chunk of req)chunks.push(chunk)
          const bytes=Buffer.concat(chunks)
          if(name==='error')throw Error(bytes.toString())
          if(name==='done')resolve()
          else if(/^(x|portrait)-\d{1,3}\.jpg$|^(cover(-(?:portrait|x)-[ab])?|preview-\d+)\.png$/.test(name))writeFileSync(tmp+'/'+name,bytes)
          else throw Error('Unexpected frame '+name)
          if(name.endsWith('-0.jpg')||name.endsWith('00.jpg'))console.log(name)
          reset()
          res.end()
        }catch(e){reject(e);res.writeHead(500).end()}
      })
      browser=spawn(binary,['--headless','--no-first-run','--disable-background-networking','--disable-gpu','--window-size=540,960','--force-device-scale-factor=2','--user-data-dir='+process.cwd()+'/'+tmp+'/profile',base+prefix+'?renderer=canvas'],{stdio:['ignore','ignore','inherit']})
      browser.on('error',reject).on('exit',code=>reject(Error('Browser exited '+code)))
    })
  }finally{clearTimeout(timer);browser?.kill();server.close();server.closeAllConnections()}
}
