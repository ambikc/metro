import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {profileDay} from '../src/profiles.ts'
import {simulate,tripRows,stationStats} from '../src/engine.ts'
import {observations,paths} from '../src/analysis.ts'
import {stationPulse} from '../src/insights/pulse.ts'
import {riverData} from '../src/rivers.ts'
import {suggestions} from '../src/stories.ts'

const sum=values=>values.reduce((a,b)=>a+b,0)
const file='private/quarter/switzerland.json'

test('packed trip IDs above 1023 stay distinct across disconnected railway sections',()=>{
  const names=Array.from({length:1027},(_,i)=>String(i))
  const entries=names.map(()=>0)
  entries[0]=entries[1024]=300
  entries[1]=entries[1025]=entries[1026]=1
  const sample={id:'test',label:'Test',modeled:true,entries}
  const profile={
    names,coords:names.map((_,i)=>[8+i/1000,47]),samples:[sample],
    lines:[[0,1],[1024,1025],[1025,1026]].map((ids,i)=>({ids,key:'ch'+i,title:'Test',color:'#444'}))
  }
  const day=profileDay(profile,sample.id)
  assert.deepEqual(day.packed,profileDay(profile,sample.id).packed)
  assert.deepEqual(day.entries,entries)
  const routes=paths(day)
  assert.deepEqual(routes[1024][1026],[1024,1025,1026])
  assert.equal(routes[0][1025],undefined)
  assert.deepEqual(routes[1026][1024],[1026,1025,1024])
  const daily=entries.map(()=>0)
  for(const [h,a,b,n] of tripRows(day)){
    assert.equal(a<1024,b<1024)
    assert.ok(h>=6&&h<=22&&a!==b&&n>0)
    daily[a]+=n
  }
  assert.deepEqual(daily,entries)
  assert.equal(simulate(day).unplaced,0)
  const data=observations(day)
  assert.equal(stationPulse(data,1024).origins,300)
  for(const [h,rows] of data.byHour){
    assert.equal(sum(rows[0]),day.hourlyEntries[0][h])
    assert.equal(sum(rows[1024]),day.hourlyEntries[1024][h])
    assert.equal(rows[1024][1],0)
  }
})

test('Swiss Q3 partial-coverage total survives every modeled trip, transfer and analytical view',{skip:!existsSync(file)},()=>{
  const p=JSON.parse(readFileSync(file))
  const [sample]=p.samples
  assert.equal(sample.id,'2026-Q3')
  assert.match(sample.label,/estimated flows.*partial coverage/i)
  assert.equal(p.quarterlyTotal,138560000)
  const daily=Math.round(p.quarterlyTotal/92)
  const day=profileDay(p,sample.id)
  assert.equal(day.names.length,1710)
  assert.ok(day.packed.byteLength<=day.hours.length*day.names.length*8*8)
  assert.deepEqual(day.entries,sample.entries)
  assert.deepEqual(day.hourlyEntries.map(sum),sample.entries)
  assert.equal(sum(day.exits),daily)
  const {total,local,unplaced,transfers,runs,hours}=simulate(day)
  assert.equal(total,daily)
  assert.equal(sum(hours),daily)
  assert.equal(local,0)
  assert.equal(unplaced,0)
  assert.ok(transfers>0)
  const stops=stationStats(day,runs)
  const entries=stops.map(s=>s.board),exits=stops.map(s=>s.off)
  const at=(run,i)=>{
    const ids=day.lines[run.line].ids
    return ids[run.dir===1?i:ids.length-1-i]
  }
  let connected=0,steps=0
  for(const run of runs){
    assert.ok(run.load.every(n=>n>=0)&&run.load.at(-1)===0)
    steps+=sum(run.load)
    for(const link of run.connections){
      const next=runs[link.next]
      const station=at(run,link.from)
      assert.equal(at(next,link.to),station)
      assert.ok(next.start+link.to*next.step>=run.start+link.from*run.step+3-1e-7)
      connected+=link.count
      entries[station]-=link.count
      exits[station]-=link.count
    }
  }
  assert.equal(connected,transfers)
  assert.deepEqual(entries,day.entries)
  assert.deepEqual(exits,day.exits)
  const demand=observations(day)
  assert.deepEqual(demand.daily.map(sum),entries)
  assert.equal(sum(demand.at.map(sum)),daily)
  assert.equal(sum(riverData(day).daily),steps)
  const {origin,destination,routes}=suggestions(day,'switzerland')
  assert.ok(routes[origin][destination].length>1&&demand.daily[origin][destination]>0)
})
