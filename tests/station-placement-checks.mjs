// Run against the actual Pages build, including its inline and packed networks.
import assert from 'node:assert/strict'
import {readdirSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {networkOnly} from '../src/india.ts'
import {networkTracks} from '../src/tracks.ts'
import {stationPlacement} from '../src/station-placement.ts'
const root='private/dist-pages/'
const cities=Object.keys(JSON.parse(readFileSync('data/current/catalog.json')))
let stops=0
for(const city of cities){
  const dir=root+city+'/'
  const data=()=>{
    if(['bengaluru','hyderabad'].includes(city))return networkOnly(city)
    const file=readdirSync(dir).find(name=>/\.(bin|json)$/.test(name))
    const raw=readFileSync(dir+file)
    return JSON.parse(file.endsWith('.bin')?gunzipSync(raw).toString().split('\n',1)[0]:raw)
  }
  const {lines,coords,names}=data()
  if(coords)for(const line of lines){
    line.path=line.ids.map(i=>coords[i])
    line.indices=line.ids.map((_,i)=>i)
  }
  const tracks=networkTracks(lines),paths=tracks.map(t=>t.p)
  for(const id of names.keys()){
    const k=lines.findIndex(l=>l.ids.includes(id)),t=tracks[k]
    const stop=t.pose(t.stops[lines[k].ids.indexOf(id)])
    for(const [w,h,width,top,header] of [[1280,800,410,420,245],[680,800,410,420,255],[390,844,308,450,255],[320,568,248,240,204]]){
      const {x,y,left}=stationPlacement(paths,stop,w,h,{top,width,height:h-top},header)
      assert(left>=0&&left+width<=w&&x>=24&&x<=w-24&&y>=header+24&&y<=h-24,city+' '+id)
      assert(Math.max(left-x,x-left-width,top-y)>=24,city+' '+id+' at '+w)
    }
    stops++
  }
  console.log(city,names.length)
}
console.log(stops,'stops checked at four sizes')

// Mirroring a diagonal approach should move the controls to the opposite side.
function side(dx){
  const line=[[-dx,-1000],[0,0],[dx,1000]]
  return stationPlacement([line],{x:0,y:0},1280,800,{top:420,width:410,height:355},245).left
}
assert(side(950)<200&&side(-950)>700)
