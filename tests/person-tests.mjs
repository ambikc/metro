import test from 'node:test'
import assert from 'node:assert/strict'
import {personPlanner,personTimeline} from '../src/person.ts'
import {indiaModel} from '../src/india-model.ts'
import {phase,dwell} from '../src/engine.ts'

const day={lines:[{key:'red',ids:[0,1,2]},{key:'blue',ids:[4,3,2]}],names:['A','B','C','D','E']}
const train=(start,line=0)=>({line,dir:line?-1:1,start,step:2,load:[10,6,0],board:[10,1,0],off:[0,5,6]})
test('a simulated rider catches a feasible connection in reverse station order',()=>{
  const runs=[train(535),train(541,1),train(542,1)]
  const planner=personPlanner(day,runs)
  const legs=planner.from(0)[4]
  assert.deepEqual(legs.map(l=>l.run.start),[535,542])
  const trip=personTimeline(day,legs)
  assert.deepEqual(trip.route,[0,1,2,3,4])
  assert.deepEqual(trip.transfers,[2])
  assert.deepEqual(trip.stages.map(s=>s.kind),['wait','board','ride','ride','change','board','ride','ride','exit','city'])
  assert.equal(trip.sample(0).time,533)
  assert.equal(trip.sample(trip.duration).s.kind,'city')
  assert.equal(trip.sample(3).s.end,535+dwell)
  let prior=0
  for(let i=0;i<trip.duration*30;i++){
    const at=i/30
    const {s,time,move}=trip.sample(at)
    assert.ok(time>=prior)
    if(s.kind==='ride')assert.ok(Math.abs(phase(s.run,time).travel-move)<1e-8)
    prior=time
  }
})

test('no phantom rides when calls are too late, empty, or bypass the destination',()=>{
  const noExit={...train(534),off:[0,0,10]}
  const runs=[noExit,train(1259),train(539,1),{...train(546,1),load:[0,0,0]}]
  const paths=personPlanner(day,runs).from(0)
  assert.equal(paths[1].length,0)
  assert.equal(paths[2].length,1)
  assert.equal(paths[4].length,0)
})

for(const [city,date] of [['bengaluru','model-2026-12'],['hyderabad','model-2026-12']]){
  test(city+' opening narrative uses modeled calls without changing counts',()=>{
    const {day,runs}=indiaModel(city,date)
    const original=JSON.stringify(runs)
    const planner=personPlanner(day,runs)
    const routes=planner.from(planner.origin,525)
    const trip=personTimeline(day,routes[planner.suggest(routes)])
    assert.ok(trip.route.length>2)
    assert.equal(new Set(trip.route).size,trip.route.length)
    assert.ok(trip.stages.every(s=>s.begin>=480&&s.end<1260))
    assert.equal(JSON.stringify(runs),original)
  })
}

import {junctions,highlight} from '../src/xray.ts'
test('X-Ray connects reverse-direction calls by stable run identity and preserves counts',()=>{
  const arrival={...train(531),connections:[{from:2,next:7,to:0,count:3}],index:15}
  const departure={...train(542,1),connections:[],index:7}
  const hubs=junctions(day,[departure,arrival])
  assert.deepEqual(hubs.map(h=>h.id),[2])
  const h=hubs[0],{call,walk}=highlight(h,540)
  assert.equal(h.changes,3)
  assert.equal(call.at,535)
  assert.equal(walk.to.at,542)
  assert.equal(walk.to.line,1)
  assert.equal(walk.count,3)
  assert.equal(h.activity,16)
})
for(const [city,date] of [['bengaluru','model-2026-12'],['hyderabad','model-2026-12']]){
  test(city+' station levels stay independent when only gate movements are modeled',()=>{
    const {day,runs}=indiaModel(city,date)
    const hubs=junctions(day,runs)
    assert.ok(hubs.length>=2)
    for(const hub of hubs){
      assert.equal(hub.changes,0)
      assert.equal(highlight(hub,540).walk,undefined)
      assert.ok(hub.activity>0)
      assert.ok(hub.lines.every(i=>day.lines[i].ids.includes(hub.id)))
    }
  })
}
