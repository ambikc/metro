import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {riverData,stationSegment} from '../src/rivers.ts'
import {paths} from '../src/analysis.ts'
import {releases} from '../scripts/releases.js'
import {networkOnly} from '../src/india.ts'

test('Shared sections combine both directions once and preserve the source hour',()=>{
  const line=(ids,key)=>({key,ids,path:ids.map(i=>[77.5+i*.01,12.9]),indices:ids.map((_,j)=>j)})
  const day={names:['A','B','C','D'],hours:[8,9,24],lines:[line([0,1,2],'red'),line([3,2,1],'blue')],
    trips:[[8,0,3,11],[8,1,1,50],[24,2,0,5],[24,3,0,3]]}
  const {daily,byHour,edges,dailyPeak,hourlyPeak}=riverData(day)
  assert.equal(edges.length,3)
  assert.deepEqual(edges[1].keys,['red','blue'])
  assert.deepEqual([...daily],[11,8,11,8,3,11])
  assert.equal(dailyPeak,19)
  assert.equal(hourlyPeak,11)
  assert.deepEqual([...byHour.get(24)],[0,8,0,8,3,0])
  assert.deepEqual([...byHour.get(9)],[0,0,0,0,0,0])
  assert.equal(byHour.has(10),false)
  assert.throws(()=>riverData({...day,hours:[8,9]}))
})
function verify(day){
  const {daily,byHour,edges}=riverData(day)
  const network=paths(day)
  let steps=0
  for(const [,a,b,n] of day.trips)steps+=n*(network[a][b].length-1)
  assert.equal(daily.reduce((a,b)=>a+b,0),steps)
  const seen=new Set()
  edges.forEach(({a,b,points},i)=>{
    const key=[a,b].sort().join('/')
    assert(!seen.has(key))
    seen.add(key)
    assert.ok(points.length>1&&points.every(p=>p.every(Number.isFinite)))
    for(const j of [2*i,2*i+1]){
      assert.equal(daily[j],[...byHour.values()].reduce((s,v)=>s+v[j],0))
    }
  })
}
for(const city of ['hyderabad','bengaluru','chennai'])test(city+' corridor geometry with test-only endpoint weights',()=>{
  const day=networkOnly(city)
  verify({...day,hours:[7,8],trips:day.lines.map(({ids})=>[7,ids[0],ids.at(-1),2])})
})
for(const [city,r] of Object.entries(releases)){
  const file='public/'+(city==='taipei'?'':city+'/')+r.dates[0]+'.json'
  test(city+' segment counts conserve passenger steps',{skip:!existsSync(file)},()=>verify(JSON.parse(readFileSync(file))))
}
test('Within-line illustrative boarding routes do not take a cross-line shortcut',()=>{
  const line=(ids,key)=>({key,ids,path:ids.map(i=>[77.5+i*.01,12.9]),indices:ids.map((_,j)=>j)})
  const day={names:['A','B','C','D'],hours:[8],lines:[line([0,1,2,3],'red'),line([0,3],'blue')],trips:[[8,0,3,15]]}
  assert.deepEqual([...riverData(day,true).daily],[15,0,15,0,15,0,0,0])
  assert.deepEqual([...riverData(day).daily],[0,0,0,0,0,0,15,0])
  const parallel={...day,trips:[[8,0,3,12],[8,0,3,3]],tripLines:[0,1]}
  assert.deepEqual([...riverData(parallel,true).daily],[12,0,12,0,12,0,3,0])
})

import {indiaModel,models} from '../src/india-model.ts'
for(const [city,dates] of Object.entries(models))for(const date of Object.keys(dates)){
  test(city+' '+date+' modeled rivers agree with every train load by direction',()=>{
    const {day,runs}=indiaModel(city,date)
    const {daily,edges}=riverData(day,true)
    const observed=new Map()
    for(const r of runs){
      const ids=day.lines[r.line].ids.slice()
      if(r.dir===-1)ids.reverse()
      for(let i=0;i<ids.length-1;i++){
        const key=ids[i]+'/'+ids[i+1]
        observed.set(key,(observed.get(key)??0)+r.load[i])
      }
    }
    edges.forEach(({a,b},i)=>{
      assert.equal(daily[2*i],observed.get(a+'/'+b))
      assert.equal(daily[2*i+1],observed.get(b+'/'+a))
    })
  })
}

test('a station opens its busiest adjacent segment and neighboring taps select the shared link',()=>{
  const edges=[{a:0,b:1},{a:1,b:2},{a:3,b:1},{a:3,b:4}]
  const counts=new Float64Array([1,9,5,8,2,5,1000,1000])
  assert.equal(stationSegment(edges,counts,1),1)
  assert.equal(stationSegment(edges,counts,1,1,1),0)
  assert.equal(stationSegment(edges,counts,1,1,0),2)
  assert.equal(stationSegment(edges,counts,3,1,0),2)
  assert.equal(stationSegment(edges,counts,0),0)
  assert.equal(stationSegment(edges,counts,5),-1)
})
