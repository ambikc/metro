import {test} from 'node:test'
import assert from 'node:assert/strict'
import {indiaModel,split,weights,hours} from '../src/india-model.ts'
import {stationStats,splitDots,dotWeight} from '../src/engine.ts'
const sum=a=>a.reduce((s,x)=>s+x,0)
test('largest remainder distributes all riders deterministically',()=>{
  assert.deepEqual(split(7,[1,1,1]),[3,2,2])
  assert.equal(sum(split(999,weights)),999)
  assert.throws(()=>split(3,[0,0]))
})
for(const [city,date,count] of [
  ['bengaluru','model-2026-12',440000],
  ['delhi','model-2026-12',1265000],
  ['mumbai','model-2026-12',375000],
  ['chennai','model-2026-12',255000],
  ['hyderabad','model-2026-12',280000]
])test(city+' '+date+' balances every modeled person at every station',()=>{
  const {day,runs,total}=indiaModel(city,date),stations=stationStats(day,runs)
  assert.equal(total,count)
  assert.equal(sum(stations.map(x=>x.board)),count)
  assert.equal(sum(stations.map(x=>x.off)),count)
  const unit=dotWeight(runs)
  for(const run of runs){
    let people=0
    run.board.forEach((b,i)=>{
      people+=b-run.off[i]
      assert.ok(people>=0)
      const {groups,singles}=splitDots(run.load[i],unit)
      assert.equal(groups*unit+singles,people)
    })
    assert.equal(people,0)
  }
  const hourly=hours.map(()=>0)
  const pairs=day.names.map(()=>[0,0])
  for(const [h,a,b,n] of day.trips){
    assert.ok(hours.includes(h)&&a!==b&&n>0)
    hourly[h-6]+=n;pairs[a][0]+=n;pairs[b][1]+=n
  }
  assert.deepEqual(pairs,stations.map(s=>[s.board,s.off]))
  assert.ok(hourly.every(n=>n>0))
  assert.deepEqual(hourly,split(count,weights))
  assert.deepEqual(indiaModel(city,date).day.trips,day.trips)
})

import {demand} from '../src/demand.ts'
test('bands combine both directions at the modeled departure hour',()=>{
  const day={lines:[{ids:[1,2,3]}]}
  const {width,peak,hourly}=demand(day,[
    {line:0,dir:1,start:539,step:2,load:[5,7,0]},
    {line:0,dir:-1,start:540,step:2,load:[9,4,0]}
  ])
  assert.equal(peak,16)
  assert.deepEqual([...hourly[8][0]],[5,0])
  assert.deepEqual([...hourly[9][0]],[4,16])
  assert.equal(width(9,0,0),.5)
  assert.equal(width(9,0,1),1)
  assert.equal(width(10,0,1),0)
})
test('long Bengaluru runs distinguish intermediate stops during one peak hour',()=>{
  const {runs}=indiaModel('bengaluru','model-2026-12')
  const run=runs.find(r=>r.line===0&&r.dir===1&&r.start===540)
  assert.ok(new Set(run.board.slice(0,25)).size>5)
})
