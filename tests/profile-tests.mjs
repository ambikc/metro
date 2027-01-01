import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {profileDay} from '../src/profiles.ts'
import {simulate,stationStats,tripRows} from '../src/engine.ts'
import {track} from '../src/tracks.ts'
import {plan} from '../src/lanes.ts'
import {openingStages} from '../src/evolution.ts'
import {observations} from '../src/analysis.ts'
const sum=xs=>xs.reduce((a,b)=>a+b,0)
for(const [city,size,counts] of [
  ['london',272,[3532143,4693300,3256834,2260533]],
  ['paris',321,[4298974,4080522,4326884]],
  ['tokyo',216,[7772893,1681300,608317]]
]){
  const path=city==='tokyo'?'private/tokyo/profiles.json':'private/'+city+'/input.json'
  test(city+' source coverage, geography, chronology and passenger conservation',{skip:!existsSync(path)},()=>{
    const p=JSON.parse(readFileSync(path))
    assert.equal(new Set(p.names).size,size)
    assert.equal(p.samples.length,counts.length)
    for(const [i,sample] of p.samples.entries()){
      const d=profileDay(p,sample.id)
      assert.deepEqual(d,profileDay(p,sample.id))
      assert.ok(plan(d).groups.every(g=>g.length))
      for(const line of d.lines){
        const {stops}=track(line)
        assert.equal(line.ids.length,line.years.length)
        assert.equal(new Set(line.ids).size,line.ids.length)
        stops.slice(1).forEach((s,i)=>assert.ok(s-stops[i]>100&&s-stops[i]<(line.key==='lonMetropolitan'&&p.names[line.ids[i]]==='Finchley Road'?7200:6000),[line.key,i,s-stops[i]].join(' ')))
      }
      const history=openingStages(d,city)
      assert.equal(history.snapshots.at(-1).open.size,size)
      const model=simulate(d)
      assert.equal(model.total,counts[i])
      assert.equal(model.local,sample.id==='2021-ic'?15745:0)
      assert.equal(model.unplaced,0)
      let total=0
      for(const [h,a,b,n] of tripRows(d)){
        assert.ok(h<24&&a<size&&b<size&&n>0)
        total+=n
      }
      assert.equal(total,counts[i])
      if(sample.activity){
        assert.equal(sum(sample.activity),15545785)
        assert.equal(sample.missing.length,5)
      }
      const stats=stationStats(d,model.runs)
      assert.ok(model.transfers>0)
      for(const k of ['board','off'])assert.equal(sum(stats.map(s=>s[k])),counts[i]-model.local+model.transfers)
      assert.deepEqual(d.hourlyEntries.map(sum),d.entries)
      if(sample.pairs){
        assert.equal(sample.pairs.length,sample.id==='2021-ic'?29024:4464)
        const {daily}=observations(d)
        for(const [a,b,n] of sample.pairs)assert.equal(daily[a][b],n)
      }else assert.deepEqual(d.entries,sample.entries)
      if(sample.exits)assert.equal(sum(sample.exits),[3532143,4594502,3159447,2189423][i])
      if(sample.hourly)sample.hourly.forEach((w,a)=>w.forEach((v,h)=>{
        if(sample.missing.includes(a))return assert.equal(d.hourlyEntries[a][h],0)
        assert.ok(Math.abs(d.hourlyEntries[a][h]-v*sample.entries[a]/sum(w))<1)
      }))
    }
  })
}

for(const [city,file,size,counts] of [
  ['madrid','madrid',240,[2252161,2119833,1355516]],
  ['helsinki','finland',30,[204658]]
]){
  test(city+' estimated flows preserve daily totals through transfers',()=>{
    const p=JSON.parse(readFileSync('data/'+file+'.json'))
    assert.equal(new Set(p.names).size,size)
    assert.equal(p.samples.length,counts.length)
    for(const [i,sample] of p.samples.entries()){
      assert.equal(sample.modeled,true)
      const d=profileDay(p,sample.id)
      assert.equal(new Set(d.lines.flatMap(line=>line.ids)).size,size)
      for(const line of d.lines){
        assert.equal(new Set(line.ids).size,line.ids.length)
        const {stops}=track(line)
        stops.slice(1).forEach((s,j)=>assert.ok(s-stops[j]>100&&s-stops[j]<10000))
      }
      const model=simulate(d)
      assert.equal(model.total,counts[i])
      assert.equal(model.unplaced,0)
      assert.equal(model.local,0)
      assert.deepEqual(d.hourlyEntries.map(sum),sample.entries)
      const stats=stationStats(d,model.runs)
      assert.ok(model.transfers>0)
      for(const k of ['board','off'])assert.equal(sum(stats.map(s=>s[k])),counts[i]+model.transfers)
    }
  })
}
