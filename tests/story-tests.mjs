import test from 'node:test'
import assert from 'node:assert/strict'
import {journey,suggestions,storyPairs} from '../src/stories.ts'
import {networkOnly} from '../src/india.ts'
import {releases} from '../scripts/releases.js'
import {readFileSync,existsSync} from 'node:fs'

function checkRoute(day,ids){
  const j=journey(day,ids)
  assert.equal(j.beats[0].kind,'board')
  assert.equal(j.beats.at(-1).kind,'alight')
  assert.equal(j.beats.filter(b=>b.kind==='change').length,j.legs.length-1)
  assert.equal(j.beats.filter(b=>b.kind==='ride').length,ids.length-1)
  for(const [i,b] of j.beats.entries()){
    assert.equal(b.start,i?j.beats[i-1].end:0)
    assert.ok(b.end>b.start)
    const stops=day.lines[j.legs[b.leg].line].ids
    assert.ok(stops.includes(ids[b.stop]))
    if(b.kind==='change')assert.ok(day.lines[j.legs[b.leg-1].line].ids.includes(ids[b.stop]))
    if(b.kind==='ride'){
      const dir=stops.indexOf(ids[b.stop+1])-stops.indexOf(ids[b.stop])
      assert.equal(Math.abs(dir),1)
      assert.equal(j.legs[b.leg].toward,stops[dir===1?stops.length-1:0])
    }
  }
}
for(const city of ['bengaluru','hyderabad','chennai'])test(city+' uses real stop sequences without presenting modeled pairs as observations',()=>{
  const day=networkOnly(city)
  day.trips=[[10,0,1,20]]
  const {routes,counts,origin,destination}=suggestions(day,city)
  assert.equal(counts,undefined)
  assert.ok(journey(day,routes[origin][destination]).legs.length>1)
  for(const row of routes)for(const ids of row)if(ids?.length>1)checkRoute(day,ids)
})
test('shared corridors minimize changes and reject disconnected story steps',()=>{
  const day={lines:[{ids:[0,1,2]},{ids:[0,1,2,3]}],names:['A','B','C','D'],trips:[[2,0,3,7],[4,0,3,11],[4,3,0,23]]}
  assert.equal(journey(day,[0,1,2,3]).legs.length,1)
  assert.equal(storyPairs(day,'bay')[0][3],18)
  assert.equal(storyPairs(day,'bay')[3][0],23)
  assert.throws(()=>journey(day,[1,3]))
  assert.throws(()=>journey(day,[1]))
})
for(const [city,{dates}] of Object.entries(releases))for(const date of dates){
  const f='public/'+(city==='taipei'?'':city+'/')+date+'.json'
  test(city+' '+date+' journey example matches direction and full included daily total',{skip:!existsSync(f)},()=>{
    const day=JSON.parse(readFileSync(f))
    const {routes,counts,origin,destination}=suggestions(day,city)
    const total=day.trips.filter(([,a,b])=>origin===a&&destination===b).reduce((n,t)=>n+t[3],0)
    assert.ok(total>0)
    assert.equal(total,counts[origin][destination])
    checkRoute(day,routes[origin][destination])
    checkRoute(day,routes[destination][origin])
  })
}

test('home map pair takes precedence over introductory demand, including zero-trip routes',()=>{
  const day={lines:[{ids:[0,1,2]},{ids:[2,3]}],names:['A','B','C','D'],trips:[[9,0,3,10000],[12,3,0,7]]}
  for(const [initial,route,count] of [[[3,0],[3,2,1,0],7],[[3,1],[3,2,1],0]]){
    const {routes,counts,origin,destination}=suggestions(day,'bay',initial)
    assert.deepEqual([origin,destination],initial)
    assert.deepEqual(routes[origin][destination],route)
    assert.equal(counts[origin][destination],count)
    checkRoute(day,route)
  }
})
