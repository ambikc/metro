// Make a private self-contained review file from an isolated world build.
// Do not deploy this file or commit its embedded datasets.
import {build} from 'vite'
import {readFileSync as read,writeFileSync as write} from 'node:fs'
import {gzipSync} from 'node:zlib'
const root='private/dist-world/'
const load=name=>read(root+name,'utf8')
const result=await build({configFile:false,publicDir:false,build:{write:false,lib:{entry:'src/main.ts',formats:['iife'],name:'Metro'},rolldownOptions:{output:{codeSplitting:false}}}})
const code=[result].flat()[0].output.find(item=>item.type==='chunk').code
const html=load('index.html')
const manifest=JSON.parse(html.match(/data-cities='([^']+)'/)[1])
const data={}
for(const date of Object.values(manifest).flat()){
  const json=load(date+'.json')
  if(JSON.parse(json).date!==date)throw Error('Date mismatch')
  data['./'+date+'.json']=gzipSync(json,{level:9}).toString('base64')
}
const notes=['LICENSE','DATA-SOURCES','TAIPEI','BART','THIRD-PARTY'].map(name=>
  '<details><summary>'+name+'</summary><pre style="white-space:pre-wrap;overflow-wrap:anywhere">'+
  load(name+'.txt').replaceAll('&','&amp;').replaceAll('<','&lt;')+'</pre></details>').join('')
const script=`
const packs=${JSON.stringify(data)}
const fetch=async path=>{
  const bytes=Uint8Array.from(atob(packs[path]),ch=>ch.charCodeAt(0))
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Response(stream,{headers:{'Content-Type':'application/json'}})
}
${code}
document.querySelector('#attribution a:last-child').remove()
`
const out=html.replace(/<link rel="stylesheet" crossorigin href="\.\/(assets\/[^"]+)">/,
  (_,name)=>'<style>'+load(name)+'</style>').replace(/<script type="module" crossorigin src="[^"]+"><\/script>/,'')
  .replace(/<p id="licenses">.*?<\/p>/,'<p>Original code © 2026 Ambarish KC · MIT License. Separate data and dependency notices below.</p>')
  .replace('</dialog>',()=>notes+'</dialog>').replace('</body>',()=>'<script type="module">'+script.replaceAll('</script','<\\/script')+'</script></body>')
if(/<script[^>]+src=/.test(out))throw Error('External script')
write('private/Metro-in-Motion.html',out)
