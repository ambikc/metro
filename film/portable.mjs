// Inline the same renderer and reviewed data for a self-contained file:// page.
// Bare module IDs allow Pixi's cyclic imports to resolve without a server.
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {posix} from 'node:path'
import {filmFiles} from './capture.mjs'

const {files,license:thirdParty}=await filmFiles('all')
files.set('film/studio.js',readFileSync('film/studio.js','utf8'))
const packed={}
for(const [path,data] of files){
  if(!Buffer.isBuffer(data))continue
  packed[path]=data.toString('base64')
  files.delete(path)
}
const imports={}
for(const [path,source] of files){
  const code=source
    .replaceAll('await fetch(', 'await globalThis.filmFetch(')
    .replaceAll(/__vite__mapDeps\(\[[\d,]+\]\)/g,'[]')
    .replaceAll(/(from\s*|import\(?)(['"`])(\.{1,2}\/[^'"`]+\.(?:ts|js))\2/g,(_,prefix,quote,file)=>{
      const id=posix.join(posix.dirname(path),file)
      if(!files.has(id))throw Error('Unknown import '+id)
      return prefix+quote+'metro/'+id+quote
    })
  imports['metro/'+path]='data:text/javascript;base64,'+Buffer.from(code).toString('base64')
}
imports['pixi.js']=imports['metro/assets/pixi.js']
const license=readFileSync('LICENSE.md','utf8')+'\n'+thirdParty
// Only the standalone generator offers the music mix.
const controls=`<label><input id="music" type="checkbox" checked> Include calm instrumental</label>
<audio src="./film/morning.wav" preload="none" controls loop aria-label="Preview the soundtrack" style="width:100%;margin-top:8px;height:36px"></audio>
`
const html=readFileSync('film.html','utf8')
  .replace('Make a silent','Make a')
  .replace('<button type="button"',controls+'<button type="button"')
  .replace('./film/morning.wav','data:audio/wav;base64,'+readFileSync('film/morning.wav').toString('base64')).replace('<script type="module" src="./film/studio.js"></script>',()=>
  '<script>const data='+JSON.stringify(packed)+';globalThis.filmFetch=async path=>new Response(Uint8Array.from(atob(data[path.slice(2)]),c=>c.charCodeAt(0)))</script>'+
  '<script type="importmap">'+JSON.stringify({imports})+'</script>\n<script type="module">import "metro/film/studio.js"</script>\n'+
  '<template id="licenses">'+license.replaceAll('&','&amp;').replaceAll('<','&lt;')+'</template>')
mkdirSync('exports',{recursive:true})
writeFileSync('exports/Morning-trains.html',html)
