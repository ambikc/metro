import {todayBasis} from '../src/today.ts'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {simulate,stationStats,dotWeight} from '../src/engine.ts'
import {releases} from '../scripts/releases.js'

const audits={
  bay:[50,[176969,212256,209527,215054,178339],[172768,207702,204997,210125,173371]],
  komuter:[58,[24304,23938,22765],[23221,22922,21787]],
  utara:[23,[14618,14056,17897],[12090,11756,15243]],
  shanghai:[302,[4407423,6643401,6843564],[4406648,6640212,6840822]],
  taipei:[119,[1896474,1900295,1919832],[1867535,1871847,1889438]]
}
for(const [city,release] of Object.entries(releases)){
  const [size,totals,assigned]=audits[city]
  assert.equal(release.dates.length,totals.length)
  for(const [i,date] of release.dates.entries()){
    const path='public/'+(city==='taipei'?'':city+'/')+date+'.json'
    test(city+' '+date+' published network and station accounting',{skip:!existsSync(path)},()=>{
      const d=JSON.parse(readFileSync(path))
      assert.equal(d.date,date)
      assert.equal(d.names.length,size)
      assert.equal(new Set(d.names).size,size)
      assert.deepEqual(new Set(d.lines.flatMap(l=>l.ids)),new Set(d.names.keys()))
      for(const l of d.lines){
        assert.equal(l.indices.length,l.ids.length)
        assert.ok(l.indices.every((v,j)=>v>=0&&v<l.path.length&&(!j||v>l.indices[j-1])))
      }
      for(let h=8;h<=21;h++)assert.ok(d.hours.includes(h))
      const model=simulate(d)
      assert.equal(model.total,totals[i])
      assert.equal(model.total-model.local-model.unplaced,assigned[i])
      const unit=dotWeight(model.runs)
      assert.equal(unit,city==='taipei'?40:city==='shanghai'&&i?80:25)
      const sum=xs=>xs.reduce((a,b)=>a+b,0)
      const stats=stationStats(d,model.runs)
      for(const key of ['board','off'])assert.equal(sum(stats.map(t=>t[key])),assigned[i]+model.transfers)
      const out=Array(size).fill(0),into=out.slice()
      for(const [,a,b,n] of d.trips){out[a]+=n;into[b]+=n}
      for(let j=0;j<size;j++){
        assert.ok(out[j]<=(d.origins??d.entries)[j])
        assert.equal(sum(d.hourlyExits[j]),d.exits[j])
        if(city!=='shanghai')assert.ok(into[j]<=d.exits[j])
        else assert.equal(sum(d.hourlyEntries[j]),d.entries[j])
      }
    })
  }
}
test('inferred entry hours constrain departures rather than destination arrival',()=>{
  const d={basis:'inferredEntry',names:['A','B','C'],lines:[{key:'sh1',ids:[0,1,2]}],trips:[[9,0,2,55],[9,2,0,30]]}
  const {runs,total}=simulate(d)
  assert.equal(total,85)
  assert.ok(runs.every(r=>r.start>=540&&r.start<600))
})

import {networkOnly,illustrativeRuns} from '../src/india.ts'
import {plan} from '../src/lanes.ts'
import {phase} from '../src/engine.ts'

for(const [city,count,sizes,hubs] of [
  ['chennai',51,[26,17,11],['Arignar Anna Alandur','Puratchi Thalaivar Dr. M. G. Ramachandran Central','Vadapalani']],
  ['bengaluru',88,[37,32,16,6],['Jayadeva Hospital','Nadaprabhu Kempegowda, Majestic','Rashtreeya Vidyalaya Road']],
  ['hyderabad',56,[27,23,9],['Ameerpet','MG Bus Station','Parade Ground / JBS Parade Ground']]
])test(city+' network has ordered routes and illustrative trains without passengers',()=>{
  const day=networkOnly(city)
  assert.equal(day.names.length,count)
  assert.deepEqual(day.trips,[])
  assert.equal(day.date,'')
  assert.deepEqual(day.lines.map(l=>new Set(l.ids).size),sizes)
  assert.deepEqual(plan(day).connections.map(([a])=>day.names[a.id]).sort(),hubs)
  for(const {path} of day.lines){
    for(let i=1;i<path.length;i++){
      const km=Math.hypot(path[i][0]-path[i-1][0],path[i][1]-path[i-1][1])*110
      const express=city==='chennai'&&day.names[day.lines[2].ids.at(-2)]==='Porur Junction'&&path===day.lines[2].path&&i===path.length-1
      assert.ok(km>.3&&km<(express?8:3),city+' '+i+' '+km)
    }
  }
  const runs=illustrativeRuns(day)
  for(const r of runs){
    assert.equal(r.connections.length,0)
    for(const counts of [r.load,r.board,r.off,r.transferOn,r.transferOff])assert.ok(counts.every(x=>x===0))
  }
  for(const t of [480,540,842,1260]){
    assert.equal(new Set(runs.filter(r=>phase(r,t)).map(r=>r.line+':'+r.dir)).size,2*sizes.length)
  }
})

import {cutoff,reviewed,snapshots,project} from '../scripts/current-release.js'
import {models,indiaModel} from '../src/india-model.ts'

test('latest replay uses the local date and never substitutes a historic weekday',()=>{
  const midnight=new Date('2026-12-30T01:00Z')
  assert.equal(todayBasis('bay',['2026-11-30'],midnight).today,'2026-12-29')
  assert.equal(todayBasis('taipei',['2026-11-30'],midnight).today,'2026-12-30')
  for(const [city,id] of [['bay','2026-11-30'],['london','avg-2026'],['madrid','2026-10'],['paris','model-2026-12']]){
    assert.equal(todayBasis(city,[id],midnight).id,id)
    assert.equal(todayBasis(city,[],midnight).id,undefined)
  }
})
test('cutoff applies to published station inventories and every measured input',()=>{
  assert.equal(Object.keys(snapshots).length,15)
  for(const [id,meta] of Object.entries(snapshots)){
    assert.ok(meta.stations>=cutoff)
    assert.ok(meta.passengers===null||meta.passengers>=cutoff)
    if(models[id]){
      assert.deepEqual(Object.keys(models[id]),[meta.passengers??'model-2026-12'])
      assert.throws(()=>indiaModel(id,'2025-08-11'))
    }
  }
  const original=snapshots.bay.stations
  try{
    snapshots.bay.stations='2026-06-30'
    assert.throws(()=>reviewed('bay','src/india.ts'),/outdated/)
  }finally{snapshots.bay.stations=original}
})
for(const [city,size] of Object.entries({madrid:240,london:272,helsinki:30,paris:325,shanghai:415,tokyo:216})){
  test(city+' current geography allocates every trip within its connected component',async()=>{
    const {profileDay}=await import('../src/profiles.ts')
    const geo=JSON.parse(reviewed(city,'data/current/'+city+'.json'))
    const data=project(city,geo)
    assert.equal(data.names.length,size)
    assert.equal(data.samples.length,1)
    const sample=data.samples[0]
    const count=city==='london'?3532143:city==='madrid'?2252161:size*5000
    assert.equal(sample.entries.reduce((a,b)=>a+b),count)
    assert.equal(sample.modeled,true)
    const d=profileDay(data,sample.id)
    assert.deepEqual(d.entries,sample.entries)
    const model=simulate(d)
    assert.equal(model.total,count)
    assert.equal(model.unplaced,0)
    assert.equal(model.local,0)
    const stats=stationStats(d,model.runs)
    for(const k of ['board','off'])assert.equal(stats.reduce((a,b)=>a+b[k],0),count+model.transfers)
  })
}
