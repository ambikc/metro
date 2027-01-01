// Run after the Pages build. Check every stop served, including shared
// stations, line ends, loops split into paths and disconnected services.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {networkOnly} from '../src/india.ts'
import {plan} from '../src/lanes.ts'
import {networkTracks} from '../src/tracks.ts'
import {registerRoutes} from '../src/profiles.ts'
import {models} from '../src/india-model.ts'
import {averages} from './averages.js'
import details from '../data/station-details.json' with {type:'json'}
import {stopTrees} from '../src/analysis.ts'

const sizes={bay:50,komuter:58,utara:23,taipei:120,madrid:240,switzerland:1710,
  bengaluru:88,chennai:51,hyderabad:56,delhi:253,mumbai:75}
function load(city){
  if(models[city])return networkOnly(city)
  const folder='private/dist-pages/'+city+'/'
  const date=averages[city].last
  if(city==='taipei'){
    const raw=gunzipSync(readFileSync(folder+date+'.bin'))
    return JSON.parse(raw.subarray(0,raw.indexOf(10)))
  }
  const profile=['switzerland','madrid'].includes(city)
  const day=JSON.parse(readFileSync(folder+(profile?'profiles':date)+'.json'))
  if(profile){
    registerRoutes(day)
    for(const l of day.lines){
      l.indices=l.ids.map((_,i)=>i)
      l.path=l.ids.map(i=>day.coords[i])
    }
  }
  return day
}
assert.deepEqual(Object.keys(sizes).sort(),[...Object.keys(models),...Object.keys(averages)].sort())
for(const [city,size] of Object.entries(sizes)){
  const day=load(city)
  const {names,lines}=day
  assert.equal(names.length,size,city)
  assert.equal(new Set(names).size,size,city)
  const displayed=new Set(names.map((name,i)=>city==='taipei'&&['Y16','BL07'].includes(day.codes[i])?day.codes[i]+' · 板橋':name))
  for(const n of Object.keys(details[city]))assert.ok(displayed.has(n),city+' '+n)
  const {lanes,groups,connections}=plan(day)
  const tracks=networkTracks(lines)
  assert.equal(new Set(lanes.map(l=>l.y)).size,lines.length)
  const visits=names.map(()=>0)
  lines.forEach(({ids,key},line)=>{
    const {x,title,color}=lanes[line],track=tracks[line]
    assert.ok(title&&color,key)
    assert.equal(x.length,ids.length)
    assert.equal(track.stops.length,ids.length)
    assert.equal(new Set(ids).size,ids.length,key)
    const direction=Math.sign(x[1]-x[0])
    for(const [i,id] of ids.entries()){
      const name=names[id]
      assert.ok(name&&name===name.trim()&&!/[\u0000-\u001f\ufffd]/.test(name),city+' '+name)
      assert.ok(groups[id].some(s=>s.line===line&&s.x===x[i]&&s.y===lanes[line].y),name)
      const pos=track.pose(track.stops[i])
      assert.ok(Number.isFinite(pos.x)&&Number.isFinite(pos.y),name)
      if(i){
        assert.equal((x[i]-x[i-1])*direction,176,key)
        assert.ok(track.stops[i]>track.stops[i-1],name)
      }
      visits[id]++
    }
  })
  assert.ok(visits.every(n=>n>0),city)
  assert.equal(connections.length,visits.reduce((a,b)=>a+b-1,0))
  for(const [a,b] of connections)assert.equal(a.id,b.id)
  const tree=stopTrees(day),remaining=new Set(names.keys()),components=[]
  while(remaining.size){
    const {order}=tree(remaining.values().next().value)
    for(const id of order)remaining.delete(id)
    components.push(order.length)
  }
  if(city==='mumbai')assert.deepEqual(components,[69,6])
  else if(city==='switzerland')assert.equal(components.length,9)
  else assert.deepEqual(components,[size],city)
  console.log(city,size,'locations',visits.filter(n=>n>1).length,'shared',lines.length,'service paths')
}
