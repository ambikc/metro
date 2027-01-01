import {createHash} from 'node:crypto'
import {reviewed} from './scripts/current-release.js'
import {averages,reviewAverage} from './scripts/averages.js'
import {readFileSync,existsSync} from 'node:fs'
import {defineConfig} from 'vite'

// Build from explicit allowlists. Never expose a folder of mixed-rights inputs.
const privateSources={
  bengaluru:{dates:['2025-08-12','2025-08-13','2025-08-14'],note:'DATA-SOURCES'},
  taipei:{dates:['2022-03-01','2022-03-02','2022-03-03'],note:'TAIPEI'},
  bay:{dates:['2026-03-03','2026-03-04','2026-03-05'],note:'BART'}
}
export default defineConfig(({mode})=>{
  const online=mode==='pages'
  const cities=online?Object.keys(averages):mode==='world'?Object.keys(privateSources):[mode in privateSources?mode:'bengaluru']
  const files=[['LICENSE.txt','LICENSE.md']]
  const manifest={},profiles={},generated=new Map()
  const notes={bay:'PUBLIC-BART',komuter:'MALAYSIA',utara:'MALAYSIA',taipei:'TAIPEI',madrid:'MADRID',switzerland:'SWITZERLAND'}
  for(const id of cities){
    if(!online){
      manifest[id]=privateSources[id].dates
      for(const date of manifest[id])files.push([date+'.json','public/'+date+'.json'])
      const note=privateSources[id].note
      files.push([note+'.txt','docs/'+note+'.md'])
      continue
    }
    const ext=id==='taipei'?'.bin':'.json'
    const path='private/quarter/'+id+ext
    const {bytes,data}=reviewAverage(id,path)
    generated.set(path,bytes)
    const sample=data.samples?.[0]
    if(sample)profiles[id]={[sample.id]:sample.label}
    manifest[id]=[sample?.id??data.date]
    files.push([id+'/'+(sample?'profiles.json':data.date+ext),path])
  }
  if(online)files.push(['_headers','_headers'])
  if(online)for(const icon of ['share/fork-1010.svg','share/fork-1010-180.png'])files.push([icon,icon])
  if(online)for(const card of ['fork-card-v2','fork-square-v2','fork-x-v2']){
    const path='share/'+card+'.png'
    files.push([path,path])
  }
  if(online)for(const note of new Set(cities.map(id=>notes[id])))files.push([note+'.txt','docs/'+note+'.md'])
  if(online){
    for(const id of ['bengaluru','hyderabad','chennai','delhi','mumbai'])reviewed(id,'src/india.ts')
    files.push(['INDIA.txt','docs/INDIA.md'])
  }
  const connections=online?readFileSync('private/malaysia/connections.json','utf8'):'{}'
  if(online&&createHash('sha256').update(connections).digest('hex')!=='3c213e290bfb8cda3e7dfc06e9bc04df8939138550f3419529659b40d07cdae2')
    throw Error('Unreviewed timetable')
  return {
    define:{__KTMB_TIMETABLE__:connections},
    base:'./',
    publicDir:false,
    build:{rollupOptions:online?{input:['index.html','film.html']}:undefined,license:{fileName:'THIRD-PARTY.txt'},outDir:online?'private/dist-pages':mode==='world'?'private/dist-world':
      mode==='taipei'?'dist-taipei':mode==='bay'?'private/dist-bay':'dist'},
    server:{host:'127.0.0.1',fs:{deny:['**/.env*','**/*.pem','**/*.crt','**/.git/**','**/private/**','**/public/**','**/dist*/**']}},
    plugins:[{
      name:'metro-datasets',
      // Pixi's CSP adapter replaces runtime shader code generation.
      transform(code,id){
        if(online&&id.endsWith('/scene.ts'))return "import 'pixi.js/unsafe-eval'\n"+code
      },
      transformIndexHtml(html,ctx){
        if(ctx.path.endsWith("/film.html"))return html
        if(ctx.bundle)html=html.replace('dependencies have separate terms.', '<a href="./THIRD-PARTY.txt">dependencies</a> have separate terms.')
        if(online)html=html.replace('data-cities',"data-online data-profiles='"+encodeURIComponent(JSON.stringify(profiles)).replaceAll("'","%27")+"' data-cities")
          .replaceAll('Bengaluru','Bay Area').replace('2025-08-12',averages.bay.last)
          .replace('>IST<','>PST<').replace(/BMRCL via Vonter[^<]+/,'BART · USDOT BTS')
        if(mode==='taipei')html=html.replaceAll('Bengaluru','Taipei').replace('2025-08-12','2022-03-01')
          .replace('>IST<','>UTC+8<').replace(/BMRCL via Vonter[^<]+/,'Taipei Rapid Transit Corporation · Open Government Data License 1.0')
        return html.replace('data-cities=""', "data-cities='"+JSON.stringify(manifest)+"'")
      },
      configureServer(server){
        for(const [name,source] of files)server.middlewares.use('/'+name,(_,res)=>{
          res.setHeader('Content-Type',name.endsWith('.bin')?'application/octet-stream':name.endsWith('json')?'application/json':'text/plain; charset=utf-8')
          if(!existsSync(source)){res.statusCode=404;res.end();return}
          res.end(generated.get(source)??readFileSync(source))
        })
      },
      generateBundle(){
        for(const [fileName,source] of files){
          if(!existsSync(source)){
            if(cities.length>1||cities[0]!=='bengaluru')this.error('Missing '+source)
            continue
          }
          const data=generated.get(source)??readFileSync(source)
          if(!fileName.endsWith('/profiles.json')&&fileName.endsWith('.json')&&fileName.split('/').pop()!==JSON.parse(data.toString()).date+'.json')this.error('Date mismatch')
          this.emitFile({type:'asset',fileName,source:data})
        }
      }
    }]
  }
})
