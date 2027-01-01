import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
const file='private/malaysia/connections.json'
const schedule=existsSync(file)?JSON.parse(readFileSync(file)):{}
import {services,reach,latest} from '../src/travel.ts'
test('through boarding, change allowance and last service',()=>{
  const legs=[[0,1,540,550,0],[1,2,551,558,0],[1,3,554,564,1],[1,4,555,567,2]].map(([from,to,start,end,train])=>({from,to,start,end,train}))
  assert.deepEqual(reach(legs,5,0,540),[0,10,18,Infinity,27])
  assert.equal(latest(legs,5,3)[0],undefined)
  assert.equal(latest(legs,5,4)[0].leg.start,540)
  assert.equal(latest(legs,5,2)[0].next.leg.end,558)
})
for(const [city,n,count] of [['komuter',58,1499],['utara',23,744]])test(city+' historical timetable validates every last connection',{skip:!schedule[city]},()=>{
 const legs=services({},[],city,schedule)
 assert.equal(legs.length,count)
 assert.ok(schedule[city].length)
 for(let id=0;id<n;id++)for(let p of latest(legs,n,id)){
   if(!p)continue
   while(p.next){
     assert.equal(p.leg.to,p.next.leg.from)
     assert.ok(p.leg.end+(p.leg.train===p.next.leg.train?0:5)<=p.next.leg.start)
     p=p.next
   }
   assert.equal(p.leg.to,id)
 }
})

import {nightTimeline,nightTrain} from '../src/night.ts'
test('night playback dwells on through trains, distinguishes transfers and preserves midnight',()=>{
  const legs=[
    {from:0,to:1,start:1430,end:1435,train:1},
    {from:1,to:2,start:1438,end:1443,train:1},
    {from:2,to:3,start:1470,end:1478,train:2}
  ]
  const film=nightTimeline(legs)
  assert.equal(film.sample(0).time,1430)
  const samples=Array.from({length:301},(_,i)=>film.sample(i/300*film.duration))
  assert.ok(samples.every((s,i)=>!i||s.time>=samples[i-1].time))
  assert.ok(samples.some(s=>s.waiting&&!s.change&&s.time>1435&&s.time<1438))
  assert.ok(samples.some(s=>s.waiting&&s.change&&s.time>1443&&s.time<1470))
  assert.ok(samples.every(s=>s.progress>=0&&s.progress<=1&&(!s.waiting||s.progress===0)))
  assert.equal(samples.at(-1).time,1478)
  assert.equal(samples.at(-1).progress,1)
  assert.ok(samples.at(-1).arrived)
})
test('night carriage extents fit even a very short service segment in either direction',()=>{
  for(const length of [8,32,450])for(const direction of [-1,1]){
    const centers=[]
    const ctx={save(){},restore(){},translate(x){centers.push(x)},rotate(){},scale(){},
      beginPath(){},roundRect(){},fill(){},stroke(){},fillRect(){}}
    const legs=[{from:0,to:1,train:4}]
    const path=()=>[[0,0],[0,0],[length*direction,0]]
    for(const progress of [0,.05,.5,.8,1]){
      nightTrain(legs,{step:0,progress,change:false},ctx,path)
    }
    const width=Math.min(length/3,15)
    assert.equal(centers.length,15)
    for(const x of centers){
      assert.ok(x*direction>=width/2-1e-8)
      assert.ok(x*direction<=length-width/2+1e-8)
    }
  }
})
