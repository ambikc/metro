import test from 'node:test'
import assert from 'node:assert/strict'
import {observations,paths,scenario} from '../src/analysis.ts'
import {releases} from '../scripts/releases.js'
import {readFileSync,existsSync} from 'node:fs'

const fixture={names:['A','B','C','D','E'],lines:[{ids:[0,1,2]},{ids:[0,3,4,2]}],hours:[8,10],trips:[[8,0,2,100],[8,2,0,27],[10,1,2,55],[10,2,2,1]]}
test('closing an interchange separates disconnected, rerouted and same-station journeys',()=>{
  const base=paths(fixture),{daily,byHour}=observations(fixture)
  assert.equal(byHour.has(9),false)
  assert.deepEqual(scenario(fixture,base,1,-1,daily),{lost:55,changed:127,same:0,steps:127,delta:[0,-182,-55,127,127]})
  assert.deepEqual(scenario(fixture,base,0,2,daily),{lost:0,changed:127,same:55,steps:-127,delta:[0,-127,0,0,0]})
  assert.deepEqual(base[0][2],[0,1,2])
  assert.equal(scenario(fixture,base,0,1).same,20)
})
for(const [city,{dates}] of Object.entries(releases))for(const d of dates){
  const f='public/'+(city==='taipei'?'':city+'/')+d+'.json'
  test(city+' '+d+' hour, daily, pulse and scenario conservation',{skip:!existsSync(f)},()=>{
    const day=JSON.parse(readFileSync(f))
    const {daily,at,byHour}=observations(day),base=paths(day)
    const total=day.trips.reduce((s,t)=>s+t[3],0)
    const sum=row=>row.reduce((a,b)=>a+b,0)
    assert.equal(sum(daily.map(sum)),total)
    assert.equal(sum(at.map(sum)),total)
    for(const [h,rows] of byHour)assert.equal(sum(rows.map(sum)),day.trips.reduce((s,t)=>s+(t[0]===h?t[3]:0),0))
    for(const end of [-1,day.names.length-1]){
      const {changed,lost,same}=scenario(day,base,0,end,daily)
      assert.equal(changed+lost+same,total-sum(daily.map((row,i)=>row[i])))
    }
  })
}
